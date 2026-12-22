// Paste this complete JavaScript file into the Cloudflare Worker editor.
// Secrets: SYMPL_API_KEY, INQUIRY_CONFIRMATION_SECRET (32+ characters), TURNSTILE_SECRET_KEY.
// Required native bindings: INQUIRY_RATE_LIMITER, INQUIRY_LOCATION_LIMITER, PUBLIC_GET_RATE_LIMITER.
// POST forwarding is OFF unless INQUIRY_SUBMISSION_ENABLED is exactly "true".
// Optional email: RESEND_API_KEY / EMAIL_TO secrets, EMAIL_FROM variable.
// Owner email is OFF unless EMAIL_NOTIFICATION_ENABLED is exactly "true".
// Guest email is separately OFF unless GUEST_EMAIL_ENABLED is exactly "true".
// GUEST_EMAIL_MODE defaults to test; GUEST_EMAIL_TEST_TO is an exact allowlisted Secret.
// Production guest mode also requires GUEST_EMAIL_VERIFIED_DOMAIN matching EMAIL_FROM.
const VERSION = 'inquiry-security-v8.3.2';
const ENDPOINT = 'https://capi.tokeet.com/v1/rate/32877924-310f-4016-87eb-b26824c93a0d-tk2?account=1796336077.8256';
const ORIGINS = new Set(['https://marijanacreator.github.io','http://127.0.0.1:4321','http://localhost:4321']);
const FIELDS = ['nightly','minimum','maximum','maxguests','start','end'];
class Failure extends Error {
  constructor(code,stage,status=502){super(code);this.code=code;this.stage=stage;this.status=status;}
}
function log(requestId,stage,details={}){
  console.log(JSON.stringify({version:VERSION,requestId,stage,...details}));
}
async function readBody(response){
  if(!response.body)throw new Failure('EMPTY_RESPONSE','read_body');
  const reader=response.body.getReader(),decoder=new TextDecoder();let size=0,text='';
  try{
    while(true){
      const {done,value}=await reader.read();if(done)break;
      size+=value.byteLength;
      if(size>2000000){await reader.cancel();throw new Failure('RESPONSE_TOO_LARGE','read_body');}
      text+=decoder.decode(value,{stream:true});
    }
    return text+decoder.decode();
  }finally{reader.releaseLock();}
}
// Explicit parsing of the owner-confirmed response envelope; no recursive search.
const isObject=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const missing=()=>({state:'missing'});
function readField(record,name,validate){
  if(!Object.hasOwn(record,name))return missing();
  const value=record[name];
  if(value===null)return {state:'null',value:null};
  if(!validate(value))throw new Failure('UNEXPECTED_RATE_FIELD_TYPE','normalize');
  return {state:'value',value};
}
const finite=value=>typeof value==='number'&&Number.isFinite(value);
const text=value=>typeof value==='string'&&value.length<=200;
const date=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value+'T12:00:00Z'))&&new Date(value+'T12:00:00Z').toISOString().slice(0,10)===value;
const numericFields=['nightly','weekend','weekly','monthly','minimum','maximum','maxguests','additionalFeeThreshold','additionalFeeAmount','low_rate','high_rate','low_threshold','high_threshold'];
const stringFields=['type','category','currency','threshold_type'];
const knownRateFields=new Set([...numericFields,...stringFields,'start','end','categories','dayspecifics','key','name','touch','rental_id','account']);
async function normalizeRecord(record,source){
  if(!isObject(record))throw new Failure('UNEXPECTED_RATE_RECORD','normalize');
  const fields={};
  for(const field of numericFields)fields[field]=readField(record,field,finite);
  for(const field of stringFields)fields[field]=readField(record,field,text);
  for(const field of ['start','end'])fields[field]=readField(record,field,date);
  fields.categories=readField(record,'categories',value=>Array.isArray(value)&&value.length<=100&&value.every(text));
  fields.dayspecifics=readField(record,'dayspecifics',value=>Array.isArray(value)&&value.length<=100);
  if(fields.dayspecifics.state==='value'){
    fields.dayspecifics.value=fields.dayspecifics.value.map(item=>{
      if(!isObject(item))throw new Failure('UNEXPECTED_DAY_SPECIFIC_RECORD','normalize');
      return {
        price:readField(item,'price',value=>finite(value)||(typeof value==='string'&&/^-?\d{1,12}(?:\.\d{1,8})?$/.test(value))),
        days:readField(item,'days',value=>Array.isArray(value)&&value.length<=7&&value.every(day=>Number.isInteger(day)&&day>=0&&day<=6)),
        threshold:readField(item,'threshold',finite),
        thresholdfee:readField(item,'thresholdfee',finite),
        unmappedFieldCount:Object.keys(item).filter(key=>!['price','days','threshold','thresholdfee'].includes(key)).length,
      };
    });
  }
  // Stable opaque reference; the original internal ID is never returned.
  let reference={state:'missing'};
  if(Object.hasOwn(record,'key')){
    if(record.key===null)reference={state:'null',value:null};
    else{
      if(!text(record.key)||!record.key.length)throw new Failure('INVALID_RATE_REFERENCE','normalize');
      const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode('car30-rate:'+record.key)));
      reference={state:'value',value:'rate_'+Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('')};
    }
  }
  return {source,reference,fields,unmappedFieldCount:Object.keys(record).filter(key=>!knownRateFields.has(key)).length};
}
async function normalizePayload(payload){
  // Confirmed by owner-supplied complete, untruncated diagnostics.
  if(!isObject(payload)||!isObject(payload.data)||!isObject(payload.data.base)||!Array.isArray(payload.data.other)||!Array.isArray(payload.data.promotion))throw new Failure('UNEXPECTED_RATES_SCHEMA','normalize');
  const {data}=payload;
  if(data.other.length+data.promotion.length>2000)throw new Failure('TOO_MANY_RATES','normalize');
  const base=await normalizeRecord(data.base,'data.base');
  const other=[],promotion=[];
  for(const record of data.other)other.push(await normalizeRecord(record,'data.other'));
  for(const record of data.promotion)promotion.push(await normalizeRecord(record,'data.promotion'));
  const unknown=Object.keys(data).filter(key=>!['base','other','promotion'].includes(key)).length;
  const records=[...other,...promotion,base];
  // Compatibility list preserves the old six fields and missingFields behavior.
  const rates=records.map(record=>{
    const result={};
    for(const field of FIELDS)result[field]=record.fields[field].state==='value'?record.fields[field].value:null;
    result.missingFields=FIELDS.filter(field=>record.fields[field].state==='missing');return result;
  });
  const incomplete=unknown>0||records.some(record=>record.unmappedFieldCount>0||record.fields.dayspecifics.state==='value'&&record.fields.dayspecifics.value.some(day=>day.unmappedFieldCount>0));
  return {rateCount:rates.length,rates,tariffs:{base,other,promotion},
    mapping:{schema:'sympl-data-base-other-promotion-v1',allFieldsMapped:!incomplete,unmappedDataFieldCount:unknown},
    pagination:{strategy:'single-default-request',limitSkipEffect:'not-observed-in-two-owner-tests',serverCompleteness:'not-guaranteed',automaticPageLoop:false},
    capabilities:{calculationImplemented:true,dateBoundarySemantics:'unconfirmed',crossPeriodStayRules:'owner-global-minimum-2',promotionRecordsTested:false,daySpecificRecordsTested:false},
    notes:['Missing, null and explicit values are distinct. No default limits or currency are inferred.','Other records retain their actual type/category. Collection membership does not establish pricing priority.','Compatibility rates omit extended fields; use tariffs for the structured data.','Nonempty promotions and day-specific pricing are mapped only by documented field names; verify their actual source shape before calculation.']};
}
// Owner-approved pricing policy; Sympl provides nightly amounts and periods.
const POLICY={currency:'EUR',minimumNights:2,maximumGuests:3,rateCategory:'default'};
// Resource guard for the per-night JSON response, not a rental maximum stay.
const MAX_QUOTE_NIGHTS=10000;
const DAY=86400000;
function quoteInput(url){
  const one=name=>{const values=url.searchParams.getAll(name);if(values.length!==1||!values[0])throw new Failure('INVALID_QUOTE_PARAMETERS','input',400);return values[0];};
  const arrival=one('arrival'),departure=one('departure'),guestText=one('guests');
  if(!date(arrival)||!date(departure))throw new Failure('INVALID_DATES','input',400);
  const start=Date.parse(arrival+'T12:00:00Z'),end=Date.parse(departure+'T12:00:00Z');
  if(end<=start)throw new Failure('DEPARTURE_MUST_FOLLOW_ARRIVAL','input',400);
  if(!/^[1-3]$/.test(guestText))throw new Failure('GUESTS_MUST_BE_1_TO_3','input',422);
  const nights=(end-start)/DAY;
  if(nights<POLICY.minimumNights)throw new Failure('MINIMUM_STAY_2_NIGHTS','input',422);
  if(nights>MAX_QUOTE_NIGHTS)throw new Failure('QUOTE_RESPONSE_TOO_LARGE','input',413);
  return {arrival,departure,guests:Number(guestText),nights,start,end};
}
function required(record,name){
  const field=record.fields[name];
  if(!field||field.state!=='value')throw new Failure('MISSING_TARIFF_DATA','pricing');
  return field.value;
}
function cents(value){
  if(!finite(value)||value<0)throw new Failure('INVALID_NIGHTLY_PRICE','pricing');
  const scaled=value*100,rounded=Math.round(scaled);
  if(!Number.isSafeInteger(rounded)||Math.abs(scaled-rounded)>0.000001)throw new Failure('UNSUPPORTED_PRICE_PRECISION','pricing');
  return BigInt(rounded);
}
function amount(value){
  if(value>BigInt(Number.MAX_SAFE_INTEGER)||value<BigInt(Number.MIN_SAFE_INTEGER))throw new Failure('QUOTE_AMOUNT_TOO_LARGE','pricing');
  return Number(value)/100;
}
function rulePercent(nights){return nights===2?25:nights>=14?-15:nights>=7?-10:0;}
function nightlyPrices(input,normalized,env){
  if(!normalized.mapping.allFieldsMapped)throw new Failure('UNMAPPED_TARIFF_FIELDS','pricing');
  const mode=env.SEASON_END_MODE||'unconfirmed';
  if(!['unconfirmed','inclusive','exclusive'].includes(mode))throw new Failure('INVALID_SEASON_END_MODE','configuration',500);
  const periods=[];
  // Category/type selection is explicit; ordering of API records has no priority.
  for(const record of normalized.tariffs.other){
    const category=required(record,'category');
    if(category!==POLICY.rateCategory)continue;
    const start=required(record,'start'),end=required(record,'end');
    if(start>end)throw new Failure('INVALID_TARIFF_PERIOD','pricing');
    const overlaps=start<input.departure&&end>=input.arrival;
    if(!overlaps)continue;
    if(mode==='unconfirmed'&&end>=input.arrival&&end<input.departure)throw new Failure('SEASON_END_SEMANTICS_UNCONFIRMED','pricing',409);
    if(mode==='exclusive'&&start===end)throw new Failure('INVALID_TARIFF_PERIOD','pricing');
    if(required(record,'type')!=='standard')throw new Failure('UNSUPPORTED_TARIFF_TYPE','pricing',409);
    periods.push({record,start,end});
  }
  // No promotion precedence was approved. Do not invent it.
  for(const record of normalized.tariffs.promotion){
    let categories;
    if(record.fields.categories.state==='value')categories=record.fields.categories.value;
    else if(record.fields.category.state==='value')categories=[record.fields.category.value];
    else throw new Failure('MISSING_PROMOTION_CATEGORY','pricing');
    if(!categories.includes(POLICY.rateCategory))continue;
    const start=required(record,'start'),end=required(record,'end');
    if(start>end)throw new Failure('INVALID_TARIFF_PERIOD','pricing');
    if(start<input.departure&&end>=input.arrival)throw new Failure('PROMOTION_RULES_UNCONFIRMED','pricing',409);
  }
  const perNight=[];
  for(let stamp=input.start;stamp<input.end;stamp+=DAY){
    const night=new Date(stamp).toISOString().slice(0,10);
    const matches=periods.filter(period=>night>=period.start&&(mode==='exclusive'?night<period.end:night<=period.end));
    if(matches.length>1)throw new Failure('OVERLAPPING_SEASONAL_TARIFFS','pricing',409);
    const record=matches.length?matches[0].record:normalized.tariffs.base;
    if(record.fields.currency.state==='value'&&record.fields.currency.value!==POLICY.currency)throw new Failure('TARIFF_CURRENCY_CONFLICT','pricing',409);
    // Day-specific prices and guest supplements were not included in the approved policy.
    if(record.fields.dayspecifics.state==='null'||record.fields.dayspecifics.state==='value'&&record.fields.dayspecifics.value.length)throw new Failure('DAY_SPECIFIC_RULES_UNCONFIRMED','pricing',409);
    if(record.fields.additionalFeeAmount.state==='null'||record.fields.additionalFeeAmount.state==='value'&&record.fields.additionalFeeAmount.value!==0)throw new Failure('GUEST_SUPPLEMENT_RULES_UNCONFIRMED','pricing',409);
    const price=cents(required(record,'nightly'));
    perNight.push({date:night,amount:amount(price),amountCents:Number(price),tariff:matches.length?'seasonal':'base',reference:record.reference.state==='value'?record.reference.value:null});
  }
  return {perNight,mode};
}
function priceQuote(input,normalized,env){
  const {perNight,mode}=nightlyPrices(input,normalized,env);
  const subtotal=perNight.reduce((sum,night)=>sum+BigInt(night.amountCents),0n);
  const percent=rulePercent(input.nights);
  // Round once, to the nearest cent, half up. Integer arithmetic avoids float drift.
  const magnitude=BigInt(Math.abs(percent));
  const correctionAbs=(subtotal*magnitude+50n)/100n;
  const correction=percent<0?-correctionAbs:correctionAbs;
  const total=subtotal+correction;
  return {
    arrival:input.arrival,departure:input.departure,guests:input.guests,nights:input.nights,
    currency:POLICY.currency,currencySource:'owner-property-configuration',perNight,
    subtotal:amount(subtotal),subtotalCents:Number(subtotal),
    adjustment:{kind:percent>0?'surcharge':percent<0?'discount':'none',percent,amount:amount(correction),amountCents:Number(correction)},
    total:amount(total),totalCents:Number(total),rounding:'adjustment-to-nearest-cent-half-up',
    policy:{...POLICY,seasonEndMode:mode,departureNightCharged:false,weekendPricingApplied:false,weeklyMonthlyPricingApplied:false,symplStayLimitsApplied:false},
    availabilityChecked:false,informative:true,
    notice:{sr:'Prikazana cena je informativna i može biti korigovana u dogovoru sa vlasnikom.',en:'The displayed price is indicative and may be adjusted by agreement with the owner.'},
  };
}
export function calendarInput(url){
  const one=name=>{const values=url.searchParams.getAll(name);if(values.length!==1||!values[0])throw new Failure('INVALID_CALENDAR_PARAMETERS','input',400);return values[0];};
  const arrival=one('start'),departure=one('end');
  if(!date(arrival)||!date(departure))throw new Failure('INVALID_DATES','input',400);
  const start=Date.parse(arrival+'T12:00:00Z'),end=Date.parse(departure+'T12:00:00Z');
  const nights=(end-start)/DAY;
  if(nights<1||nights>93)throw new Failure('CALENDAR_RANGE_MUST_BE_1_TO_93_DAYS','input',400);
  return {arrival,departure,start,end,nights};
}
export function calendarRates(input,normalized,env){
  const {perNight,mode}=nightlyPrices(input,normalized,env);
  return {start:input.arrival,end:input.departure,currency:POLICY.currency,minimumNights:POLICY.minimumNights,maximumGuests:POLICY.maximumGuests,seasonEndMode:mode,
    prices:perNight.map(({date,amount,amountCents})=>({date,amount,amountCents})),
    description:'Unadjusted nightly amounts; length-of-stay adjustments are returned only by /quote.'};
}
// Inquiry validation uses the SAME normalizer and priceQuote function as GET /quote.
// No client amount participates in the calculation. Tokens contain no contact data.
const TEST_PROPERTY='car30-test-32877924-310f-4016-87eb-b26824c93a0d-tk2';
const INQUIRY_URL='https://api.tokeet.com/web/inquiry/1796336077.8256/32877924-310f-4016-87eb-b26824c93a0d-tk2';
const CALENDAR_URL='https://api.sympl.cm/calendar/rental/1796336077.8256/32877924-310f-4016-87eb-b26824c93a0d-tk2';
const TOKEN_TTL=15*60,MAX_INQUIRY_BYTES=16384;
function confirmationSecret(env){
 const secret=env.INQUIRY_CONFIRMATION_SECRET;
 if(typeof secret!=='string'||secret.length<32||secret.length>4096)throw new Failure('CONFIRMATION_SECRET_NOT_CONFIGURED','configuration',503);
 return secret;
}
function base64url(bytes){return btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');}
function unbase64url(value){
 if(!/^[A-Za-z0-9_-]+$/.test(value))throw new Error('Invalid encoding');
 const raw=atob(value.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-value.length%4)%4));
 return Uint8Array.from(raw,char=>char.charCodeAt(0));
}
async function signingKey(env){return crypto.subtle.importKey('raw',new TextEncoder().encode(confirmationSecret(env)),{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);}
async function quoteFingerprint(quote){
 const snapshot={arrival:quote.arrival,departure:quote.departure,guests:quote.guests,nights:quote.nights,currency:quote.currency,
  nightsCents:quote.perNight.map(night=>[night.date,night.amountCents]),subtotalCents:quote.subtotalCents,
  adjustment:quote.adjustment,totalCents:quote.totalCents,policy:quote.policy};
 return base64url(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(snapshot)))));
}
async function issueQuoteToken(quote,env,purpose='display'){
 const issuedAt=Math.floor(Date.now()/1000),expiresAt=issuedAt+TOKEN_TTL;
 const payload={v:1,property:TEST_PROPERTY,purpose,arrival:quote.arrival,departure:quote.departure,guests:quote.guests,
  fingerprint:await quoteFingerprint(quote),issuedAt,expiresAt};
 const encoded=base64url(new TextEncoder().encode(JSON.stringify(payload)));
 const signature=await crypto.subtle.sign('HMAC',await signingKey(env),new TextEncoder().encode(encoded));
 return {quoteToken:encoded+'.'+base64url(new Uint8Array(signature)),quoteTokenExpiresAt:expiresAt};
}
async function verifyQuoteToken(token,input,env){
 try{
  const parts=token.split('.');if(parts.length!==2)throw new Error();
  if(!await crypto.subtle.verify('HMAC',await signingKey(env),unbase64url(parts[1]),new TextEncoder().encode(parts[0])))throw new Error();
  const value=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(unbase64url(parts[0])));
  if(!isObject(value)||value.v!==1||value.property!==TEST_PROPERTY||!['display','confirmation'].includes(value.purpose)
   ||value.arrival!==input.arrival||value.departure!==input.departure||value.guests!==input.guests
   ||typeof value.fingerprint!=='string'||! /^[A-Za-z0-9_-]{43}$/.test(value.fingerprint)
   ||!Number.isSafeInteger(value.issuedAt)||!Number.isSafeInteger(value.expiresAt)||value.expiresAt-value.issuedAt!==TOKEN_TTL
   ||value.issuedAt>Math.floor(Date.now()/1000)+30)throw new Error();
  return {...value,expired:value.expiresAt<=Math.floor(Date.now()/1000)};
 }catch{throw new Failure('INVALID_QUOTE_TOKEN','input',422);}
}
const BODY_READ_TIMEOUT_MS=5000,TURNSTILE_TIMEOUT_MS=5000,RATE_LIMIT_TIMEOUT_MS=1500;
const TURNSTILE_ACTION='car30_inquiry';
const TURNSTILE_HOSTNAMES=new Set([...ORIGINS].map(origin=>new URL(origin).hostname));
async function readInquiryBody(stream){
 if(!stream)throw new Failure('INVALID_JSON_BODY','input',400);
 const reader=stream.getReader();let timer;
 const reading=(async()=>{let size=0;const chunks=[];
  try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;
   if(size>MAX_INQUIRY_BYTES){void reader.cancel().catch(()=>{});throw new Failure('INQUIRY_TOO_LARGE','input',413);}chunks.push(value);}
   const bytes=new Uint8Array(size);let offset=0;for(const value of chunks){bytes.set(value,offset);offset+=value.byteLength;}
   try{return new TextDecoder('utf-8',{fatal:true}).decode(bytes);}catch{throw new Failure('INVALID_JSON_BODY','input',400);}
  }finally{reader.releaseLock();}
 })();
 try{return await Promise.race([reading,new Promise((_,reject)=>{timer=setTimeout(()=>{void reader.cancel().catch(()=>{});reject(new Failure('INQUIRY_BODY_TIMEOUT','input',408));},BODY_READ_TIMEOUT_MS);})]);}
 finally{clearTimeout(timer);}
}
async function boundedBinding(task){let timer;try{return await Promise.race([Promise.resolve().then(task),new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Failure('RATE_LIMIT_UNAVAILABLE','rate_limiting',503)),RATE_LIMIT_TIMEOUT_MS);})]);}finally{clearTimeout(timer);}}
async function enforceRateLimits(request,env,inquiry){
 const names=inquiry?['INQUIRY_RATE_LIMITER','INQUIRY_LOCATION_LIMITER']:['PUBLIC_GET_RATE_LIMITER'];
 if(names.some(name=>typeof env[name]?.limit!=='function'))throw new Failure('RATE_LIMIT_NOT_CONFIGURED','configuration',503);
 const ip=request.headers.get('CF-Connecting-IP');
 if(!ip||ip.length>64||! /^[0-9a-f:.]+$/i.test(ip))throw new Failure('CLIENT_IP_UNAVAILABLE','rate_limiting',503);
 try{
  const results=await Promise.all(names.map(name=>boundedBinding(()=>env[name].limit({key:name==='INQUIRY_LOCATION_LIMITER'?'car30-inquiry-location':'car30:'+ip}))));
  if(results.some(value=>value?.success===false))throw new Failure('RATE_LIMITED','rate_limiting',429);
  if(results.some(value=>value?.success!==true))throw new Failure('RATE_LIMIT_UNAVAILABLE','rate_limiting',503);
 }catch(error){if(error instanceof Failure)throw error;throw new Failure('RATE_LIMIT_UNAVAILABLE','rate_limiting',503);}
}
function checkPublicQuoteRange(input,env){
 const raw=env.MAX_PUBLIC_QUOTE_NIGHTS??'366';
 if(!/^\d{1,5}$/.test(String(raw))||Number(raw)<2||Number(raw)>MAX_QUOTE_NIGHTS)throw new Failure('INVALID_PUBLIC_QUOTE_LIMIT','configuration',503);
 if(input.nights>Number(raw))throw new Failure('PUBLIC_QUOTE_RANGE_TOO_LARGE','input',413);
}
async function verifyTurnstile(token,request,env,requestId){
 const started=Date.now(),controller=new AbortController();let timer,reader;
 // Only allowlisted metadata is logged. Never log exceptions/messages, headers,
 // response bodies, request payloads, tokens, IPs, hostnames or secret values.
 const diagnostic={phase:'configuration',result:'unavailable',reason:null,upstreamStatus:null,timedOut:false,exceptionType:null,runtimeReason:null,providerCodes:[],unknownProviderCode:false};
 const fail=(code,status,reason,stage='turnstile')=>{diagnostic.reason=reason;throw new Failure(code,stage,status);};
 try{
  const secret=env.TURNSTILE_SECRET_KEY;
  if(typeof secret!=='string'||!secret.trim()||secret.length>4096||/[\r\n]/.test(secret))fail('TURNSTILE_NOT_CONFIGURED',503,'SECRET_NOT_CONFIGURED','configuration');
  const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>{
   diagnostic.timedOut=true;controller.abort();void reader?.cancel().catch(()=>{});
   reject(new Failure('TURNSTILE_UNAVAILABLE','turnstile',503));
  },TURNSTILE_TIMEOUT_MS);});
  await Promise.race([(async()=>{
   diagnostic.phase='fetch';
   // Workers has no browser cookie jar. Omit the browser-only credentials option;
   // construct fresh headers and retain manual redirect refusal.
   const response=await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify',{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify({secret:secret.trim(),response:token,remoteip:request.headers.get('CF-Connecting-IP')}),redirect:'manual',signal:controller.signal});
   if(controller.signal.aborted){void response.body?.cancel().catch(()=>{});throw new Failure('TURNSTILE_UNAVAILABLE','turnstile',503);}
   diagnostic.upstreamStatus=response.status;diagnostic.phase='http_status';
   // Read bounded error responses too, solely to extract allowlisted codes.
   // An unsuccessful HTTP status can NEVER become a successful verification.
   diagnostic.phase='read_body';
   if(!response.body)fail('TURNSTILE_UNAVAILABLE',503,'EMPTY_BODY');
   reader=response.body.getReader();const chunks=[];let size=0;
   try{
    while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;
     if(size>16384){void reader.cancel().catch(()=>{});fail('TURNSTILE_UNAVAILABLE',503,'RESPONSE_TOO_LARGE');}chunks.push(value);}
   }finally{reader.releaseLock();reader=null;}
   if(controller.signal.aborted)throw new Failure('TURNSTILE_UNAVAILABLE','turnstile',503);
   if(size===0)fail('TURNSTILE_UNAVAILABLE',503,'EMPTY_BODY');
   diagnostic.phase='decode_body';const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
   let text;try{text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}catch{fail('TURNSTILE_UNAVAILABLE',503,'INVALID_UTF8');}
   diagnostic.phase='parse_json';let data;try{data=JSON.parse(text);}catch{fail('TURNSTILE_UNAVAILABLE',503,'JSON_PARSE_ERROR');}
   const known=new Set(['missing-input-secret','invalid-input-secret','missing-input-response','invalid-input-response','bad-request','timeout-or-duplicate','internal-error']);
   const codes=isObject(data)&&Array.isArray(data['error-codes'])?data['error-codes']:[];
   diagnostic.providerCodes=[...new Set(codes.filter(code=>typeof code==='string'&&known.has(code)))];
   diagnostic.unknownProviderCode=codes.some(code=>typeof code!=='string'||!known.has(code));
   if(!response.ok){diagnostic.phase='http_status';fail('TURNSTILE_UNAVAILABLE',503,'HTTP_ERROR');}
   diagnostic.phase='response_schema';
   if(!isObject(data)||typeof data.success!=='boolean')fail('TURNSTILE_UNAVAILABLE',503,'INVALID_RESPONSE_SCHEMA');
   diagnostic.phase='provider_result';
   if(data.success!==true){
    if(diagnostic.providerCodes.includes('invalid-input-secret')||diagnostic.providerCodes.includes('missing-input-secret'))fail('TURNSTILE_NOT_CONFIGURED',503,'PROVIDER_ERROR','configuration');
    if(diagnostic.providerCodes.includes('internal-error'))fail('TURNSTILE_UNAVAILABLE',503,'PROVIDER_ERROR');
    fail(diagnostic.providerCodes.includes('timeout-or-duplicate')?'TURNSTILE_EXPIRED_OR_DUPLICATE':'TURNSTILE_REJECTED',403,'PROVIDER_ERROR');
   }
   diagnostic.phase='claims';const origin=request.headers.get('Origin');
   if(!TURNSTILE_HOSTNAMES.has(data.hostname)||(origin&&new URL(origin).hostname!==data.hostname))fail('TURNSTILE_HOSTNAME_MISMATCH',403,'HOSTNAME_MISMATCH');
   if(data.action!==TURNSTILE_ACTION)fail('TURNSTILE_ACTION_MISMATCH',403,'ACTION_MISMATCH');
   const stamp=typeof data.challenge_ts==='string'?Date.parse(data.challenge_ts):NaN,age=Date.now()-stamp;
   if(!Number.isFinite(stamp)||age>300000||age< -30000)fail('TURNSTILE_EXPIRED_OR_DUPLICATE',403,'CHALLENGE_TIMESTAMP_INVALID');
   diagnostic.result='accepted';diagnostic.reason='VERIFIED';
  })(),deadline]);
 }catch(error){
  if(diagnostic.timedOut||controller.signal.aborted){diagnostic.timedOut=true;diagnostic.reason='TIMEOUT';}
  if(!(error instanceof Failure)){
   diagnostic.exceptionType=['TypeError','Error','AbortError','SyntaxError','RangeError'].includes(error?.name)?error.name:'OtherError';
   // Recognize fixed runtime signatures without retaining/logging their text.
   const message=typeof error?.message==='string'?error.message:'';
   if(message.includes('credentials')&&message.includes('not implemented'))diagnostic.runtimeReason='UNSUPPORTED_CREDENTIALS_OPTION';
   else if(message.includes('redirect')&&(/not implemented|unsupported|not supported/i.test(message)))diagnostic.runtimeReason='UNSUPPORTED_REDIRECT_OPTION';
  }
  if(!diagnostic.reason)diagnostic.reason=diagnostic.phase==='fetch'?'FETCH_ERROR':diagnostic.phase==='read_body'?'BODY_READ_ERROR':'PROCESSING_ERROR';
  const failure=error instanceof Failure?error:new Failure('TURNSTILE_UNAVAILABLE','turnstile',503);
  diagnostic.result=failure.status===403?'rejected':failure.code==='TURNSTILE_NOT_CONFIGURED'?'configuration_error':'unavailable';
  throw failure;
 }finally{
  clearTimeout(timer);
  log(requestId,'turnstile_verification',{...diagnostic,elapsedMs:Math.max(0,Date.now()-started)});
 }
}
async function limitedText(stream,limit,code,stage,status){
 if(!stream)throw new Failure(code,stage,status);
 const reader=stream.getReader(),chunks=[];let size=0;
 try{
  while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;
   if(size>limit){await reader.cancel();throw new Failure(code,stage,status);}chunks.push(value);}
 }finally{reader.releaseLock();}
 const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
 try{return new TextDecoder('utf-8',{fatal:true}).decode(bytes);}catch{throw new Failure(code,stage,status);}
}
async function inquiryInput(request){
 if(!/^application\/json(?:\s*;\s*charset=utf-8)?\s*$/i.test(request.headers.get('Content-Type')||''))throw new Failure('JSON_CONTENT_TYPE_REQUIRED','input',415);
 const encoding=request.headers.get('Content-Encoding');if(encoding&&encoding!=='identity')throw new Failure('CONTENT_ENCODING_NOT_SUPPORTED','input',415);
 const length=request.headers.get('Content-Length');if(length&&(!/^\d+$/.test(length)||Number(length)>MAX_INQUIRY_BYTES))throw new Failure('INQUIRY_TOO_LARGE','input',413);
 let body;const raw=await readInquiryBody(request.body);
 try{body=JSON.parse(raw);}catch{throw new Failure('INVALID_JSON_BODY','input',400);}
 if(!isObject(body))throw new Failure('INVALID_INQUIRY_BODY','input',400);
 const allowed=new Set(['arrival','departure','guests','name','email','phone','message','quoteToken','confirmPrice','locale','turnstileToken']);
 if(Object.keys(body).some(key=>!allowed.has(key)))throw new Failure('UNKNOWN_INQUIRY_FIELD','input',400);
 const field=(key,max,optional=false,multiline=false)=>{
  const value=body[key];if(value===undefined&&optional)return '';
  if(typeof value!=='string'||value.length>max||(!optional&&!value.trim())||(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value))||(!multiline&&/[\r\n\t]/.test(value)))throw new Failure('INVALID_'+key.toUpperCase(),'input',422);
  return multiline?value:value.trim();
 };
 const arrival=field('arrival',10),departure=field('departure',10),name=field('name',120),email=field('email',180),phone=field('phone',40),message=field('message',2000,true,true),quoteToken=field('quoteToken',2048);
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(email))throw new Failure('INVALID_EMAIL','input',422);
 if(!/^\+?[0-9 ()-]+$/.test(phone)||phone.replace(/\D/g,'').length<6||phone.replace(/\D/g,'').length>15)throw new Failure('INVALID_PHONE','input',422);
 if(!Number.isInteger(body.guests)||body.guests<1||body.guests>3)throw new Failure('GUESTS_MUST_BE_1_TO_3','input',422);
 if(body.confirmPrice!==undefined&&typeof body.confirmPrice!=='boolean')throw new Failure('INVALID_PRICE_CONFIRMATION','input',422);
 const url=new URL('https://car30.invalid/quote');url.search=new URLSearchParams({arrival,departure,guests:String(body.guests)}).toString();
 const stay=quoteInput(url);
 const parts=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Belgrade',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
 const part=type=>parts.find(item=>item.type===type).value;
 if(arrival<`${part('year')}-${part('month')}-${part('day')}`)throw new Failure('ARRIVAL_IN_PAST','input',422);
 const locale=body.locale===undefined?'sr':body.locale;
 if(locale!=='sr'&&locale!=='en')throw new Failure('INVALID_LOCALE','input',422);
 const turnstileToken=field('turnstileToken',2048,true);
 if(!turnstileToken)throw new Failure('TURNSTILE_REQUIRED','turnstile',422);
 return {...stay,name,email,phone,message,quoteToken,locale,turnstileToken,confirmPrice:body.confirmPrice===true};
}
// Safe GET-only retrieval, with no automatic redirect or credential forwarding.
async function inquiryGet(url,headers,stage){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);
 try{
  const response=await fetch(url,{method:'GET',headers,redirect:'manual',cache:'no-store',credentials:'omit',signal:controller.signal});
  if(!response.ok){await response.body?.cancel();throw new Failure(stage.toUpperCase()+'_UNAVAILABLE',stage,503);}
  return await limitedText(response.body,2000000,stage.toUpperCase()+'_INVALID_RESPONSE',stage,503);
 }catch(error){if(error instanceof Failure)throw error;throw new Failure(controller.signal.aborted?stage.toUpperCase()+'_TIMEOUT':stage.toUpperCase()+'_UNAVAILABLE',stage,503);}
 finally{clearTimeout(timer);}
}
async function inquiryQuote(input,env){
 const key=env.SYMPL_API_KEY;
 if(typeof key!=='string'||!key.trim()||/[\r\n]/.test(key))throw new Failure('INVALID_API_KEY_CONFIGURATION','configuration',503);
 const raw=await inquiryGet(ENDPOINT,{Authorization:key.trim(),Accept:'application/json'},'rates');
 let payload;try{payload=JSON.parse(raw);}catch{throw new Failure('INVALID_RATES_JSON','rates',503);}
 if(isObject(payload)&&payload.error!=null&&payload.error!==false)throw new Failure('RATES_API_ERROR','rates',503);
 return priceQuote(input,await normalizePayload(payload),env);
}
export function inquiryBusyRanges(ics){
 const text=ics.replace(/\r?\n[ \t]/g,'').trim();
 if(!text.startsWith('BEGIN:VCALENDAR')||!text.endsWith('END:VCALENDAR')||!/^VERSION:2\.0\r?$/m.test(text)||/BEGIN:VFREEBUSY/.test(text))throw new Failure('INVALID_AVAILABILITY_CALENDAR','availability',503);
 const events=[...text.matchAll(/BEGIN:VEVENT\r?\n([\s\S]*?)END:VEVENT/g)];
 if(events.length>2000||events.length!==(text.match(/BEGIN:VEVENT/g)||[]).length||events.length!==(text.match(/END:VEVENT/g)||[]).length)throw new Failure('INVALID_AVAILABILITY_CALENDAR','availability',503);
 const ranges=[];
 for(const event of events){
  const lines=event[1].split(/\r?\n/).filter(Boolean),properties=name=>lines.filter(line=>line.startsWith(name+':')||line.startsWith(name+';'));
  if(properties('STATUS').includes('STATUS:CANCELLED')||properties('TRANSP').includes('TRANSP:TRANSPARENT'))continue;
  if(['RRULE','RDATE','EXDATE','RECURRENCE-ID'].some(name=>properties(name).length)||lines.some(line=>line.startsWith('BEGIN:')))throw new Failure('UNSUPPORTED_AVAILABILITY_CALENDAR','availability',503);
  const readDate=name=>{const values=properties(name);if(values.length!==1)throw new Failure('INVALID_AVAILABILITY_CALENDAR','availability',503);
   const match=/^[A-Z]+;VALUE=DATE:(\d{4})(\d{2})(\d{2})$/.exec(values[0]);const key=match?`${match[1]}-${match[2]}-${match[3]}`:'';
   if(!date(key))throw new Failure('UNSUPPORTED_AVAILABILITY_CALENDAR','availability',503);return key;};
  const start=readDate('DTSTART');let end;
  if(properties('DTEND').length){if(properties('DURATION').length)throw new Failure('INVALID_AVAILABILITY_CALENDAR','availability',503);end=readDate('DTEND');}
  else{const duration=properties('DURATION');let days=1;
   if(duration.length){const match=duration.length===1&&/^DURATION:P(\d+)D$/.exec(duration[0]);if(!match||Number(match[1])>3660)throw new Failure('UNSUPPORTED_AVAILABILITY_CALENDAR','availability',503);days=Number(match[1]);}
   end=new Date(Date.parse(start+'T12:00:00Z')+days*DAY).toISOString().slice(0,10);}
  if(end<=start||Date.parse(end)-Date.parse(start)>3660*DAY)throw new Failure('INVALID_AVAILABILITY_CALENDAR','availability',503);
  ranges.push({start,end});
 }
 return ranges;
}
async function requireAvailable(input){
 const raw=await inquiryGet(CALENDAR_URL,{Accept:'text/calendar','Cache-Control':'no-cache'},'availability');
 if(inquiryBusyRanges(raw).some(range=>range.start<input.departure&&range.end>input.arrival))throw new Failure('STAY_UNAVAILABLE','availability',409);
}
function draganMessage(input,quote){
 const money=value=>new Intl.NumberFormat('sr-Latn-RS',{style:'currency',currency:'EUR',minimumFractionDigits:2}).format(value);
 const day=key=>key.slice(8,10)+'.'+key.slice(5,7)+'.'+key.slice(0,4)+'.';
 const lines=['UPIT ZA BORAVAK - ČAR 30','Primalac: Dragan','',
  '=== PODACI O GOSTU ===',`Gost: ${input.name} | Email: ${input.email} | Telefon: ${input.phone}`,'',
  '=== DETALJI BORAVKA ===',`Dolazak: ${day(input.arrival)} | Odlazak: ${day(input.departure)} | Broj gostiju: ${input.guests} | Broj noćenja: ${quote.nights}`,'',
  '=== OBRAČUN CENE ==='];
 const calculation=[`Međuzbir: ${money(quote.subtotal)}`];
 if(quote.adjustment.kind!=='none')calculation.push(`${quote.adjustment.kind==='discount'?'Popust':'Doplata'} (${Math.abs(quote.adjustment.percent)}%): ${money(quote.adjustment.amount)}`);
 lines.push(calculation.join(' | '),`>>> UKUPNO: ${money(quote.total)} <<<`,'Cena je informativna i može biti korigovana u dogovoru sa vlasnikom.','Upit nije potvrđena rezervacija.','',
  '=== PORUKA GOSTA ===','Originalna poruka gosta:',input.message||'(Bez dodatne poruke)');
 return lines.join('\n');
}
async function forwardInquiry(input,quote){
 const payload={guest_arrive:input.start/1000,guest_depart:input.end/1000,name:input.name,email:input.email,phone:input.phone,num_adults:input.guests,num_child:0,
  source:'https://marijanacreator.github.io/car30/ widget',channel_id:'00000000-0000-0000-0000-000000000000-tokeetwebsite',message_txt:draganMessage(input,quote)};
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),20000);
 try{
  // Exactly ONE attempt. No retry, no redirects, no Authorization header.
  const response=await fetch(INQUIRY_URL,{method:'POST',headers:{'Content-Type':'application/json',Accept:'text/plain'},body:JSON.stringify(payload),redirect:'manual',credentials:'omit',signal:controller.signal});
  try{await response.body?.cancel();}catch{/* A received HTTP status remains usable. */}
  if(response.ok)return {outcome:'accepted',upstreamStatus:response.status};
  if(response.status>=400&&response.status<500&&response.status!==408)return {outcome:'rejected',upstreamStatus:response.status};
  return {outcome:'unknown',upstreamStatus:response.status};
 }catch{return {outcome:'unknown',upstreamStatus:null};}
 finally{clearTimeout(timer);}
}
function escapeHtml(value){return String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));}
function ownerEmail(input,quote){
 const money=value=>new Intl.NumberFormat('sr-Latn-RS',{style:'currency',currency:'EUR',minimumFractionDigits:2}).format(value);
 const day=value=>value.slice(8,10)+'.'+value.slice(5,7)+'.'+value.slice(0,4)+'.';
 const e=escapeHtml,wrap='overflow-wrap:anywhere;word-wrap:break-word;word-break:break-word;';
 // Link validation affects presentation only. Unusual contacts remain escaped text;
 // the server's existing inquiry validation and accepted contact data are unchanged.
 const email=input.email;
 const mailLink=email.length<=254&&/^[A-Za-z0-9._+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,63}$/.test(email)&&!email.includes('..');
 const emailHref=mailLink?'mailto:'+email.split('@').map(encodeURIComponent).join('@'):null;
 const digits=input.phone.replace(/\D/g,'');
 const phoneLink=/^\+?[0-9 ()-]+$/.test(input.phone)&&digits.length>=6&&digits.length<=15;
 const phoneHref=phoneLink?'tel:'+(input.phone.startsWith('+')?'+':'')+digits:null;
 const link=(href,value)=>href?`<a href="${e(href)}" style="color:#302c26;text-decoration:underline;text-underline-offset:3px;${wrap}">${e(value)}</a>`:e(value);
 const table=rows=>`<table width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;table-layout:fixed;border-collapse:collapse;font-size:15px;line-height:1.5">${rows}</table>`;
 const row=(label,value,options={})=>`<tr><th width="42%" scope="row" style="width:42%;text-align:left;vertical-align:top;padding:6px 10px 6px 0;font-weight:${options.total?'700':'400'};color:${options.total?'#302c26':'#74695c'};${wrap}${options.total?'border-top:1px solid #d4c9bb;':''}">${e(label)}</th><td style="padding:6px 0;vertical-align:top;color:${options.discount?'#365f43':'#302c26'};font-weight:${options.total?'700':'400'};${wrap}${options.total?'border-top:1px solid #d4c9bb;font-size:20px;':''}">${options.safeHtml??e(value)}</td></tr>`;
 const title=text=>`<h2 style="font-family:Arial,sans-serif;font-size:12px;line-height:1.5;letter-spacing:1px;margin:0 0 8px;color:#74695c;font-weight:600">${e(text)}</h2>`;
 const section=(name,content)=>`<tr><td style="padding:20px 18px 0;${wrap}">${title(name)}${content}</td></tr>`;
 const adjusted=quote.adjustment.kind!=='none',discount=quote.adjustment.kind==='discount';
 const adjustmentLabel=`${discount?'Popust':'Doplata'} (${Math.abs(quote.adjustment.percent)}%)`;
 const adjustmentText=adjusted?`${adjustmentLabel}: ${money(quote.adjustment.amount)}`:'';
 const dateColumn=(label,value)=>`<td width="50%" valign="top" style="width:50%;padding:0 6px 0 0;${wrap}"><p style="font-size:12px;line-height:1.5;color:#74695c;margin:0 0 4px">${e(label)}</p><p style="font-size:17px;line-height:1.4;font-weight:600;margin:0">${e(day(value))}</p></td>`;
 const summary=`<tr><td style="padding:0 18px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#F0EBE2" style="width:100%;table-layout:fixed;border-collapse:collapse;background:#f0ebe2"><tr><td style="padding:16px">${title('DETALJI BORAVKA')}${table(`<tr>${dateColumn('Dolazak',input.arrival)}${dateColumn('Odlazak',input.departure)}</tr>`)}<p style="font-size:13px;line-height:1.6;color:#74695c;margin:12px 0">Broj noćenja: ${e(quote.nights)} &nbsp;|&nbsp; Broj gostiju: ${e(input.guests)}</p><p style="font-size:11px;line-height:1.5;letter-spacing:1px;margin:0 0 3px;color:#74695c">UKUPNO</p><p style="font-size:32px;line-height:1.2;font-weight:700;margin:0;${wrap}">${e(money(quote.total))}</p>${adjusted?`<p style="font-size:13px;line-height:1.5;margin:8px 0 0;color:${discount?'#365f43':'#302c26'}">${e(adjustmentText)}</p>`:''}</td></tr></table></td></tr>`;
 const contacts=table(row('Ime i prezime',input.name)+row('Email',input.email,{safeHtml:link(emailHref,input.email)})+row('Telefon',input.phone,{safeHtml:link(phoneHref,input.phone)}));
 // No correction means no redundant subtotal row in the HTML detail section.
 const calculation=table((adjusted?row('Međuzbir',money(quote.subtotal))+row(adjustmentLabel,money(quote.adjustment.amount),{discount}):'')+row('UKUPNO',money(quote.total),{total:true}));
 const message=`<p style="font-size:15px;line-height:1.65;margin:0;${wrap}">${e(input.message||'(Bez dodatne poruke)').replace(/\r\n|\r|\n/g,'<br>')}</p>`;
 const html=`<!doctype html><html lang="sr-Latn"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="x-apple-disable-message-reformatting"></head><body style="margin:0;padding:0;width:100%;background:#f5f1ea;color:#302c26;font-family:Arial,sans-serif;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#F5F1EA" style="width:100%;border-collapse:collapse"><tr><td align="center" style="padding:12px 8px"><!--[if mso]><table role="presentation" width="560" align="center" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]--><table role="presentation" width="100%" align="center" cellpadding="0" cellspacing="0" border="0" bgcolor="#FFFFFF" style="width:100%;max-width:560px;table-layout:fixed;border-collapse:collapse;margin:0 auto;background:#ffffff"><tr><td style="padding:22px 18px 18px;${wrap}"><p style="font-size:11px;line-height:1.5;letter-spacing:1.5px;margin:0 0 8px;color:#74695c">ČAR 30 | REZERVACIJE</p><h1 style="font-family:Georgia,'Times New Roman',serif;font-size:28px;line-height:1.2;font-weight:400;margin:0 0 10px">Novi upit za boravak</h1><p style="font-size:13px;line-height:1.6;margin:0;color:#74695c">Upit je prihvaćen u Sympl-u. Upit nije potvrđena rezervacija.</p></td></tr>${summary}${section('PODACI O GOSTU',contacts)}${section('OBRAČUN CENE',calculation)}${section('PORUKA GOSTA',message)}<tr><td style="padding:18px;font-size:12px;line-height:1.6;color:#74695c;${wrap}"><p style="margin:0 0 5px">Cena je informativna i može biti korigovana u dogovoru sa vlasnikom.</p><p style="margin:0">Upit nije potvrđena rezervacija.</p></td></tr></table><!--[if mso]></td></tr></table><![endif]--></td></tr></table></body></html>`;
 return {subject:'ČAR 30 - Novi upit za boravak',html,text:draganMessage(input,quote)};
}
function guestRecipientAddress(value){
 // Deliberately plain ASCII mailbox syntax: no headers, display names or lists.
 return typeof value==='string'&&value.length<=254&&/^[A-Za-z0-9._+\-]+@[A-Za-z0-9](?:[A-Za-z0-9.\-]*[A-Za-z0-9])?\.[A-Za-z]{2,63}$/.test(value)&&!value.includes('..')&&!value.startsWith('.')&&!value.split('@')[0].endsWith('.');
}
function guestEmail(input,quote){
 const sr=input.locale==='sr',e=escapeHtml;
 const t=sr?{
  title:'Vaš upit je primljen',thanks:'Hvala Vam na interesovanju za apartman ČAR 30.',brand:'ČAR 30 | REZERVACIJE',details:'DETALJI BORAVKA',arrival:'Dolazak',departure:'Odlazak',nights:'Broj noćenja',guests:'Broj gostiju',contact:'VAŠI PODACI',name:'Ime i prezime',email:'Email',phone:'Telefon',pricing:'OBRAČUN CENE',subtotal:'Međuzbir',discount:'Popust',surcharge:'Doplata',total:'UKUPNO',message:'VAŠA PORUKA',notice:'Vaša rezervacija još nije potvrđena. Kontaktiraćemo Vas u najkraćem mogućem roku radi potvrde dostupnosti i dogovora o rezervaciji.',priceNotice:'Cena je informativna i može biti korigovana u dogovoru sa vlasnikom.',signature:'Apartman ČAR 30'
 }:{
  title:'We have received your inquiry',thanks:'Thank you for your interest in ČAR 30 Apartment.',brand:'ČAR 30 | RESERVATIONS',details:'STAY DETAILS',arrival:'Check-in',departure:'Check-out',nights:'Nights',guests:'Guests',contact:'YOUR DETAILS',name:'Full name',email:'Email',phone:'Phone',pricing:'PRICE BREAKDOWN',subtotal:'Subtotal',discount:'Discount',surcharge:'Surcharge',total:'TOTAL',message:'YOUR MESSAGE',notice:'Your reservation is not yet confirmed. We will contact you as soon as possible to confirm availability and discuss your reservation.',priceNotice:'The price is indicative and may be adjusted by agreement with the owner.',signature:'ČAR 30 Apartment'
 };
 const money=value=>new Intl.NumberFormat(sr?'sr-Latn-RS':'en-GB',{style:'currency',currency:'EUR',minimumFractionDigits:2}).format(value);
 const day=value=>sr?value.slice(8,10)+'.'+value.slice(5,7)+'.'+value.slice(0,4)+'.':new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(value+'T12:00:00Z'));
 const wrap='overflow-wrap:anywhere;word-wrap:break-word;word-break:break-word;';
 const table=rows=>`<table width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;table-layout:fixed;border-collapse:collapse;font-size:15px;line-height:1.5">${rows}</table>`;
 const row=(label,value,{total=false,discount=false,href=null}={})=>`<tr><th width="42%" scope="row" style="width:42%;text-align:left;vertical-align:top;padding:6px 10px 6px 0;font-weight:${total?'700':'400'};color:#74695c;${wrap}${total?'border-top:1px solid #d4c9bb;':''}">${e(label)}</th><td style="padding:6px 0;vertical-align:top;color:${discount?'#365f43':'#302c26'};font-weight:${total?'700':'400'};${wrap}${total?'border-top:1px solid #d4c9bb;font-size:20px;':''}">${href?`<a href="${e(href)}" style="color:#302c26;text-decoration:underline;${wrap}">${e(value)}</a>`:e(value)}</td></tr>`;
 const title=label=>`<h2 style="font-size:12px;line-height:1.5;letter-spacing:1px;margin:0 0 8px;color:#74695c;font-weight:600">${e(label)}</h2>`;
 const section=(label,content)=>`<tr><td style="padding:20px 18px 0;${wrap}">${title(label)}${content}</td></tr>`;
 const adjusted=quote.adjustment.kind!=='none',discount=quote.adjustment.kind==='discount',adjustmentLabel=`${discount?t.discount:t.surcharge} (${Math.abs(quote.adjustment.percent)}%)`;
 const dateColumn=(label,value)=>`<td width="50%" valign="top" style="width:50%;padding:0 6px 0 0;${wrap}"><p style="font-size:12px;line-height:1.5;color:#74695c;margin:0 0 4px">${e(label)}</p><p style="font-size:17px;line-height:1.4;font-weight:600;margin:0">${e(day(value))}</p></td>`;
 const summary=`<tr><td style="padding:0 18px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#F0EBE2" style="width:100%;table-layout:fixed;border-collapse:collapse;background:#f0ebe2"><tr><td style="padding:16px">${title(t.details)}${table(`<tr>${dateColumn(t.arrival,input.arrival)}${dateColumn(t.departure,input.departure)}</tr>`)}<p style="font-size:13px;line-height:1.6;color:#74695c;margin:12px 0">${e(t.nights)}: ${e(quote.nights)} &nbsp;|&nbsp; ${e(t.guests)}: ${e(input.guests)}</p><p style="font-size:11px;line-height:1.5;letter-spacing:1px;margin:0 0 3px;color:#74695c">${e(t.total)}</p><p style="font-size:32px;line-height:1.2;font-weight:700;margin:0;${wrap}">${e(money(quote.total))}</p>${adjusted?`<p style="font-size:13px;line-height:1.5;margin:8px 0 0;color:${discount?'#365f43':'#302c26'}">${e(adjustmentLabel)}: ${e(money(quote.adjustment.amount))}</p>`:''}</td></tr></table></td></tr>`;
 const mailHref=guestRecipientAddress(input.email)?'mailto:'+input.email.split('@').map(encodeURIComponent).join('@'):null;
 const phoneHref=/^\+?[0-9 ()-]+$/.test(input.phone)?'tel:'+(input.phone.startsWith('+')?'+':'')+input.phone.replace(/\D/g,''):null;
 const contact=table(row(t.name,input.name)+row(t.email,input.email,{href:mailHref})+row(t.phone,input.phone,{href:phoneHref}));
 const calculation=table((adjusted?row(t.subtotal,money(quote.subtotal))+row(adjustmentLabel,money(quote.adjustment.amount),{discount}):'')+row(t.total,money(quote.total),{total:true}));
 const message=input.message?section(t.message,`<p style="font-size:15px;line-height:1.65;margin:0;${wrap}">${e(input.message).replace(/\r\n|\r|\n/g,'<br>')}</p>`):'';
 const html=`<!doctype html><html lang="${sr?'sr-Latn':'en'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="x-apple-disable-message-reformatting"></head><body style="margin:0;padding:0;width:100%;background:#f5f1ea;color:#302c26;font-family:Arial,sans-serif;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#F5F1EA" style="width:100%;border-collapse:collapse"><tr><td align="center" style="padding:12px 8px"><!--[if mso]><table role="presentation" width="560" align="center" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]--><table role="presentation" width="100%" align="center" cellpadding="0" cellspacing="0" border="0" bgcolor="#FFFFFF" style="width:100%;max-width:560px;table-layout:fixed;border-collapse:collapse;margin:0 auto;background:#ffffff"><tr><td style="padding:22px 18px 18px;${wrap}"><p style="font-size:11px;line-height:1.5;letter-spacing:1.5px;margin:0 0 8px;color:#74695c">${e(t.brand)}</p><h1 style="font-family:Georgia,'Times New Roman',serif;font-size:28px;line-height:1.2;font-weight:400;margin:0 0 10px">${e(t.title)}</h1><p style="font-size:14px;line-height:1.6;margin:0;color:#74695c">${e(t.thanks)}</p></td></tr>${summary}${section(t.contact,contact)}${section(t.pricing,calculation)}${message}<tr><td style="padding:18px;font-size:13px;line-height:1.6;${wrap}"><p style="margin:0 0 10px;font-weight:600">${e(t.notice)}</p><p style="margin:0 0 14px;color:#74695c;font-size:12px">${e(t.priceNotice)}</p><p style="margin:0">${e(t.signature)}<br>Kraljevi Čardaci, Kopaonik</p></td></tr></table><!--[if mso]></td></tr></table><![endif]--></td></tr></table></body></html>`;
 const text=[t.title,t.thanks,'',`=== ${t.details} ===`,`${t.arrival}: ${day(input.arrival)} | ${t.departure}: ${day(input.departure)}`,`${t.nights}: ${quote.nights} | ${t.guests}: ${input.guests}`,'',`=== ${t.contact} ===`,`${t.name}: ${input.name} | ${t.email}: ${input.email} | ${t.phone}: ${input.phone}`,'',`=== ${t.pricing} ===`,`${t.subtotal}: ${money(quote.subtotal)}`,...(adjusted?[`${adjustmentLabel}: ${money(quote.adjustment.amount)}`]:[]),`>>> ${t.total}: ${money(quote.total)} <<<`,...(input.message?['',`=== ${t.message} ===`,input.message]:[]),'',t.notice,t.priceNotice,'',t.signature,'Kraljevi Čardaci, Kopaonik'].join('\n');
 return {subject:sr?'ČAR 30 - Vaš upit je primljen':'ČAR 30 - We have received your inquiry',html,text};
}
const EMAIL_TIMEOUT_MS=8000;
async function notifyEmail(input,quote,env,recipient){
 const status=(state,code,httpStatus=null,resendId=null)=>({status:state,code,httpStatus,resendId,deliveryStatus:'not_confirmed',automaticRetryAllowed:false});
 if((recipient==='guest'?env.GUEST_EMAIL_ENABLED:env.EMAIL_NOTIFICATION_ENABLED)!=='true')return status('disabled','EMAIL_DISABLED');
 const key=env.RESEND_API_KEY,from=env.EMAIL_FROM,to=recipient==='guest'?input.email:env.EMAIL_TO;
 // One recipient per message; owner is fixed, guest is validated and mode-gated below.
 const address=value=>typeof value==='string'&&value.length<=254&&/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/u.test(value);
 if(typeof key!=='string'||!key.trim()||key.length>4096||/[\r\n]/.test(key)||!address(from)||!address(to))return status('not_sent','EMAIL_CONFIGURATION_INVALID');
 if(recipient==='guest'){
  if(!guestRecipientAddress(to))return status('not_sent','GUEST_EMAIL_ADDRESS_INVALID');
  const mode=env.GUEST_EMAIL_MODE===undefined?'test':env.GUEST_EMAIL_MODE;
  if(mode==='test'){
   // Never rewrite an arbitrary guest recipient to the test address.
   if(!guestRecipientAddress(env.GUEST_EMAIL_TEST_TO)||to!==env.GUEST_EMAIL_TEST_TO)return status('not_sent','GUEST_TEST_RECIPIENT_NOT_ALLOWED');
  }else if(mode==='production'){
   const domain=typeof env.GUEST_EMAIL_VERIFIED_DOMAIN==='string'?env.GUEST_EMAIL_VERIFIED_DOMAIN.toLowerCase():'';
   if(!/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,63}$/.test(domain)||domain==='resend.dev'||domain.endsWith('.resend.dev')||from.split('@')[1]?.toLowerCase()!==domain)return status('not_sent','GUEST_VERIFIED_DOMAIN_REQUIRED');
  }else return status('not_sent','GUEST_EMAIL_MODE_INVALID');
 }
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),EMAIL_TIMEOUT_MS);
 let httpStatus=null;
 try{
  const body={from,to:[to],...(recipient==='guest'?guestEmail(input,quote):ownerEmail(input,quote))};
  // Single attempt only. Never follow redirects with the Resend Authorization header.
  const response=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+key.trim(),'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify(body),credentials:'omit',redirect:'manual',signal:controller.signal});
  httpStatus=response.status;
  let data;try{data=JSON.parse(await limitedText(response.body,16384,'EMAIL_INVALID_RESPONSE','email',502));}catch{/* Do not log provider content or errors. */}
  // Log only a structurally valid provider UUID; never arbitrary provider text.
  const id=typeof data?.id==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(data.id)?data.id:null;
  if(response.ok&&id)return status('accepted','EMAIL_ACCEPTED',httpStatus,id);
  if(httpStatus>=400&&httpStatus<500&&httpStatus!==408)return status('rejected','EMAIL_REJECTED',httpStatus,id);
  return status('unknown',controller.signal.aborted?'EMAIL_TIMEOUT':'EMAIL_OUTCOME_UNKNOWN',httpStatus,id);
 }catch{return status('unknown',controller.signal.aborted?'EMAIL_TIMEOUT':'EMAIL_NETWORK_ERROR',httpStatus);}
 finally{clearTimeout(timer);}
}
async function handleInquiry(request,env,reply,requestId){
 let forwarded=false;
 const safe={bookingConfirmed:false,automaticRetryAllowed:false};
 try{
  // Deliberate runtime opt-in. No actual request can be forwarded by default.
  if(env.INQUIRY_SUBMISSION_ENABLED!=='true')throw new Failure('INQUIRY_SUBMISSION_DISABLED','configuration',503);
  await enforceRateLimits(request,env,true);
  confirmationSecret(env);
  const input=await inquiryInput(request),token=await verifyQuoteToken(input.quoteToken,input,env);
  await verifyTurnstile(input.turnstileToken,request,env,requestId);
  const quote=await inquiryQuote(input,env);
  // Final network read before forwarding: no memoized calendar or frontend availability.
  await requireAvailable(input);quote.availabilityChecked=true;
  const changed=token.fingerprint!==await quoteFingerprint(quote);
  if(changed||token.expired||token.purpose==='confirmation'&&!input.confirmPrice){
   const code=changed?'PRICE_CHANGED':token.expired?'QUOTE_EXPIRED':'PRICE_CONFIRMATION_REQUIRED';
   return reply({ok:false,code,stage:'price_confirmation',outcome:'not_sent',requiresConfirmation:true,quote,...await issueQuoteToken(quote,env,'confirmation'),...safe},409);
  }
  forwarded=true;const result=await forwardInquiry(input,quote);
  log(requestId,'inquiry_result',{outcome:result.outcome,upstreamStatus:result.upstreamStatus});
  if(result.outcome==='accepted'){
   // Email failure must NEVER reclassify an already accepted Sympl inquiry.
   // Parallel independent attempts: at most eight seconds for BOTH, not sixteen.
   const settled=await Promise.allSettled([notifyEmail(input,quote,env,'owner'),notifyEmail(input,quote,env,'guest')]);
   const results=settled.map(result=>result.status==='fulfilled'?result.value:{status:'unknown',code:'EMAIL_PROCESSING_ERROR',httpStatus:null,resendId:null,deliveryStatus:'not_confirmed',automaticRetryAllowed:false});
   results.forEach((email,index)=>log(requestId,'email_notification',{recipientType:index===0?'owner':'guest',emailStatus:email.status,emailCode:email.code,emailHttpStatus:email.httpStatus,resendId:email.resendId,deliveryStatus:email.deliveryStatus}));
   const metadata=email=>({status:email.status,code:email.code,deliveryStatus:email.deliveryStatus,automaticRetryAllowed:false});
   // Only additive metadata: existing frontend success contract is unchanged.
   return reply({ok:true,code:'INQUIRY_ACCEPTED',outcome:'accepted',quote,emailNotification:metadata(results[0]),guestEmailNotification:metadata(results[1]),...safe},201);
  }
  return reply({ok:false,code:result.outcome==='unknown'?'INQUIRY_OUTCOME_UNKNOWN':'SYMPL_INQUIRY_REJECTED',stage:'inquiry_submission',outcome:result.outcome,...safe},502);
 }catch(error){
  const failure=error instanceof Failure?error:new Failure('INQUIRY_PROCESSING_ERROR','inquiry',503);
  log(requestId,'inquiry_failed',{code:failure.code,failedStage:failure.stage});
  return reply({ok:false,code:forwarded?'INQUIRY_OUTCOME_UNKNOWN':failure.code,stage:failure.stage,outcome:forwarded?'unknown':'not_sent',...safe},failure.status);
 }
}
export default {
  async fetch(request,env){
    const requestId=crypto.randomUUID(),started=Date.now(),url=new URL(request.url),origin=request.headers.get('Origin');
    const inquiry=url.pathname==='/inquiry';
    const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Request-ID':requestId,'Referrer-Policy':'no-referrer','Vary':'Origin'};
    if(origin&&ORIGINS.has(origin))Object.assign(headers,{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':inquiry?'POST, OPTIONS':'GET, OPTIONS','Access-Control-Allow-Headers':inquiry?'Accept, Content-Type':'Accept','Access-Control-Expose-Headers':'X-Request-ID, Retry-After'});
    const reply=(body,status=200)=>new Response(JSON.stringify({version:VERSION,requestId,...body},null,2),{status,headers:{...headers,...(status===429?{'Retry-After':'60'}:{})}});
    if(!['/','/rates','/quote','/calendar-rates','/inquiry'].includes(url.pathname))return reply({ok:false,code:'NOT_FOUND'},404);
    if(origin&&!ORIGINS.has(origin))return reply({ok:false,code:'ORIGIN_NOT_ALLOWED'},403);
    if(request.method==='OPTIONS')return new Response(null,{status:204,headers});
    if(inquiry){
      if(request.method!=='POST'){headers.Allow='POST, OPTIONS';return reply({ok:false,code:'METHOD_NOT_ALLOWED'},405);}
      return handleInquiry(request,env,reply,requestId);
    }
    if(request.method!=='GET'){headers.Allow='GET, OPTIONS';return reply({ok:false,code:'METHOD_NOT_ALLOWED'},405);}
    const controller=new AbortController();let timer,stage='configuration',upstreamStatus=null;
    try{
      const input=url.pathname==='/quote'?quoteInput(url):null;
      if(input)checkPublicQuoteRange(input,env);
      const calendar=url.pathname==='/calendar-rates'?calendarInput(url):null;
      await enforceRateLimits(request,env,false);
      const key=env.SYMPL_API_KEY;
      if(typeof key!=='string'||!key.trim())throw new Failure('MISSING_API_KEY',stage,500);
      if(/[\r\n]/.test(key))throw new Failure('INVALID_API_KEY_FORMAT',stage,500);
      const target=new URL(ENDPOINT);
      timer=setTimeout(()=>controller.abort(),15000);stage='upstream_fetch';
      // Do not copy incoming headers, especially diagnostic Basic credentials.
      const response=await fetch(target.href,{method:'GET',headers:{Authorization:key.trim(),Accept:'application/json'},redirect:'manual',signal:controller.signal});
      upstreamStatus=response.status;log(requestId,'upstream_response',{upstreamStatus});stage='upstream_status';
      if([301,302,303,307,308].includes(response.status)){
        log(requestId,'redirect_detected',{upstreamStatus,locationPresent:Boolean(response.headers.get('Location')),followed:false});
        if(response.body)await response.body.cancel();throw new Failure('UPSTREAM_REDIRECT_DETECTED','redirect');
      }
      if(!response.ok){
        if(response.body)await response.body.cancel();
        throw new Failure(({401:'UPSTREAM_UNAUTHORIZED',403:'UPSTREAM_FORBIDDEN',404:'UPSTREAM_NOT_FOUND',429:'UPSTREAM_RATE_LIMITED'})[response.status]||'UPSTREAM_HTTP_ERROR',stage);
      }
      stage='read_body';const text=await readBody(response);clearTimeout(timer);
      if(!text.trim())throw new Failure('EMPTY_RESPONSE',stage);
      stage='parse_json';let payload;try{payload=JSON.parse(text);}catch{throw new Failure('INVALID_JSON',stage);}
      stage='api_response';
      if(payload&&typeof payload==='object'&&!Array.isArray(payload)&&payload.error!=null&&payload.error!==false)throw new Failure('UPSTREAM_API_ERROR',stage);
      stage='normalize';const normalized=await normalizePayload(payload);
      normalized.capabilities.dateBoundarySemantics=env.SEASON_END_MODE||'unconfirmed';
      normalized.capabilities.dateBoundaryVerification='owner-tested-inclusive-for-standard-seasonal-rates';
      stage=input||calendar?'pricing':'normalize';
      const result=input?{quote:priceQuote(input,normalized,env)}:calendar?{calendar:calendarRates(calendar,normalized,env)}:normalized;
      // Additive metadata only. Existing quote fields and every pricing rule stay unchanged.
      if(input&&typeof env.INQUIRY_CONFIRMATION_SECRET==='string'&&env.INQUIRY_CONFIRMATION_SECRET.length>=32&&env.INQUIRY_CONFIRMATION_SECRET.length<=4096)Object.assign(result,await issueQuoteToken(result.quote,env));
      const serialized=JSON.stringify(result);
      if([key,key.trim()].some(secret=>secret&&serialized.includes(secret)))throw new Failure('SENSITIVE_OUTPUT_BLOCKED','output');
      log(requestId,'complete',{rateCount:normalized.rateCount,allFieldsMapped:normalized.mapping.allFieldsMapped,elapsedMs:Date.now()-started});
      return reply({ok:true,upstreamStatus,...result});
    }catch(error){
      const failure=error instanceof Failure?error:new Failure(controller.signal.aborted?'UPSTREAM_TIMEOUT':stage==='upstream_fetch'?'UPSTREAM_FETCH_FAILED':'UNEXPECTED_PROCESSING_ERROR',stage,controller.signal.aborted?504:502);
      log(requestId,'failed',{code:failure.code,failedStage:failure.stage,upstreamStatus,elapsedMs:Date.now()-started});
      return reply({ok:false,code:failure.code,stage:failure.stage,upstreamStatus},failure.status);
    }finally{clearTimeout(timer);}
  }
};
