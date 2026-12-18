// Paste this complete JavaScript file into the Cloudflare Worker editor.
// Secrets: SYMPL_API_KEY (existing), DIAGNOSTIC_PASSWORD (temporary).
const VERSION = 'rates-calendar-v6';
const ENDPOINT = 'https://capi.tokeet.com/v1/rate/32877924-310f-4016-87eb-b26824c93a0d-tk2?account=1796336077.8256';
const ORIGINS = new Set(['https://marijanacreator.github.io','http://127.0.0.1:4321','http://localhost:4321']);
const FIELDS = ['nightly','minimum','maximum','maxguests','start','end'];
const NUMERIC = new Set(['nightly','minimum','maximum','maxguests','weekly','monthly','weekend','additionalFeeThreshold','additionalFeeAmount','price','threshold','thresholdfee','low_rate','high_rate','low_threshold','high_threshold']);
const KNOWN = new Set([...NUMERIC,...FIELDS,'data','rates','base','base_rate','baseRate','standard','promotion','dynamic','standard_rates','promotional_rates','dynamic_rates','settings','currency','category','categories','type','dayspecifics','days','threshold_type','total','count','limit','skip','sort','pagination','meta','error','code','message','name','id','pkey','rental_id','account','created','updated','created_on','updated_on']);
class Failure extends Error {
  constructor(code,stage,status=502){super(code);this.code=code;this.stage=stage;this.status=status;}
}
function log(requestId,stage,details={}){
  console.log(JSON.stringify({version:VERSION,requestId,stage,...details}));
}
function kind(value){return value===null?'null':Array.isArray(value)?'array':typeof value;}
async function authorized(request,password){
  const header=request.headers.get('Authorization')||'';
  if(!header.startsWith('Basic ')||header.length>4096)return false;
  let supplied;
  try{supplied=atob(header.slice(6));}catch{return false;}
  const digest=async value=>new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)));
  const [a,b]=await Promise.all([digest(supplied),digest('diagnostics:'+password)]);
  let difference=0;for(let i=0;i<a.length;i++)difference|=a[i]^b[i];
  return difference===0;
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
// Describe the hierarchy. Never return the raw payload, arbitrary scalar values,
// map identifiers, credentials, names, descriptions, or contact details.
function describe(payload,secrets){
  const rows=[];let visited=0,truncated=false;
  const containsSecret=value=>secrets.some(secret=>secret&&String(value).includes(secret));
  function visit(node,path,field='',depth=0,allowValue=true){
    if(++visited>2000||depth>12){truncated=true;return;}
    const type=kind(node),row={path,type};
    if(type==='object')row.propertyCount=Object.keys(node).length;
    if(type==='array')row.length=node.length;
    if(type==='null')row.value=null;
    else if(allowValue&&NUMERIC.has(field)){
      if(type==='number'&&Number.isFinite(node))row.value=node;
      else if(type==='string'&&/^-?\d{1,12}(?:\.\d{1,8})?$/.test(node)&&!containsSecret(node))row.value=node;
    }else if(allowValue&&['start','end'].includes(field)&&type==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(node)&&!containsSecret(node))row.value=node;
    else if(allowValue&&field==='currency'&&type==='string'&&/^[A-Z]{3}$/.test(node)&&!containsSecret(node))row.value=node;
    else if(allowValue&&['category','categories','type','threshold_type'].includes(field)&&type==='string'&&/^[\p{L}\p{N}_ .-]{1,60}$/u.test(node)&&!containsSecret(node))row.value=node;
    else if(allowValue&&field==='days'&&type==='number'&&Number.isInteger(node)&&node>=0&&node<=6)row.value=node;
    if(type!=='object'&&type!=='array'&&!Object.hasOwn(row,'value'))row.valueOmitted=true;
    rows.push(row);
    if(type==='array'){
      const count=Math.min(node.length,20);if(count<node.length)truncated=true;
      for(let i=0;i<count;i++)visit(node[i],`${path}[${i}]`,field,depth+1,allowValue);
    }else if(type==='object'){
      let index=0;
      for(const [key,value] of Object.entries(node)){
        index++;
        // Unknown ordinary field names are shown; map-like keys are masked.
        const safeName=!containsSecret(key)&&(/^[a-z][a-zA-Z_]{0,39}$/.test(key)||KNOWN.has(key));
        const name=safeName?key:`[map-entry-${index}]`;
        const sensitive=/(?:secret|token|password|authorization|api.?key|email|phone|address|description|message|guest|contact)/i.test(key)&&!['maxguests','additionalFeeThreshold','additionalFeeAmount'].includes(key);
        visit(value,`${path}.${name}`,key,depth+1,allowValue&&!sensitive);
        if(visited>2000)break;
      }
    }
  }
  visit(payload,'$');
  return {structure:rows,truncated,limits:{maxNodes:2000,maxDepth:12,maxItemsPerArray:20},
    interpretation:'Only present properties are listed. Explicit null is preserved. Missing fields are not assigned defaults. Map-entry labels hide original map keys.'};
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
export default {
  async fetch(request,env){
    const requestId=crypto.randomUUID(),started=Date.now(),url=new URL(request.url),origin=request.headers.get('Origin');
    const diagnostic=url.pathname==='/diagnostics/rates';
    const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Request-ID':requestId,'Referrer-Policy':'no-referrer','Vary':'Origin'};
    if(!diagnostic&&origin&&ORIGINS.has(origin))Object.assign(headers,{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'GET, OPTIONS','Access-Control-Allow-Headers':'Accept','Access-Control-Expose-Headers':'X-Request-ID'});
    const reply=(body,status=200)=>new Response(JSON.stringify({version:VERSION,requestId,...body},null,2),{status,headers});
    if(!['/','/rates','/quote','/calendar-rates','/diagnostics/rates'].includes(url.pathname))return reply({ok:false,code:'NOT_FOUND'},404);
    if(origin&&!ORIGINS.has(origin))return reply({ok:false,code:'ORIGIN_NOT_ALLOWED'},403);
    if(!diagnostic&&request.method==='OPTIONS')return new Response(null,{status:204,headers});
    if(request.method!=='GET'){headers.Allow=diagnostic?'GET':'GET, OPTIONS';return reply({ok:false,code:'METHOD_NOT_ALLOWED'},405);}
    if(diagnostic){
      if(typeof env.DIAGNOSTIC_PASSWORD!=='string'||env.DIAGNOSTIC_PASSWORD.length<16)return reply({ok:false,code:'DIAGNOSTICS_NOT_CONFIGURED'},503);
      if(!await authorized(request,env.DIAGNOSTIC_PASSWORD)){
        headers['WWW-Authenticate']='Basic realm="CAR30 temporary diagnostics", charset="UTF-8"';
        return reply({ok:false,code:'DIAGNOSTIC_LOGIN_REQUIRED'},401);
      }
    }
    const view=diagnostic?(url.searchParams.get('view')||'default'):'default';
    if(!['default','page1','page2'].includes(view))return reply({ok:false,code:'INVALID_VIEW'},400);
    const controller=new AbortController();let timer,stage='configuration',upstreamStatus=null;
    try{
      const input=url.pathname==='/quote'?quoteInput(url):null;
      const calendar=url.pathname==='/calendar-rates'?calendarInput(url):null;
      const key=env.SYMPL_API_KEY;
      if(typeof key!=='string'||!key.trim())throw new Failure('MISSING_API_KEY',stage,500);
      if(/[\r\n]/.test(key))throw new Failure('INVALID_API_KEY_FORMAT',stage,500);
      const target=new URL(ENDPOINT);
      if(view!=='default'){target.searchParams.set('limit','1');target.searchParams.set('skip',view==='page1'?'0':'1');target.searchParams.set('sort','1');}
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
      if(diagnostic){
        stage='describe';const report=describe(payload,[key,key.trim(),env.DIAGNOSTIC_PASSWORD]);
        log(requestId,'diagnostic_complete',{nodes:report.structure.length,truncated:report.truncated,elapsedMs:Date.now()-started});
        return reply({ok:true,upstreamStatus,view,...report});
      }
      stage='normalize';const normalized=await normalizePayload(payload);
      normalized.capabilities.dateBoundarySemantics=env.SEASON_END_MODE||'unconfirmed';
      normalized.capabilities.dateBoundaryVerification='owner-tested-inclusive-for-standard-seasonal-rates';
      stage=input||calendar?'pricing':'normalize';
      const result=input?{quote:priceQuote(input,normalized,env)}:calendar?{calendar:calendarRates(calendar,normalized,env)}:normalized;
      const serialized=JSON.stringify(result);
      if([key,key.trim(),env.DIAGNOSTIC_PASSWORD].some(secret=>secret&&serialized.includes(secret)))throw new Failure('SENSITIVE_OUTPUT_BLOCKED','output');
      log(requestId,'complete',{rateCount:normalized.rateCount,allFieldsMapped:normalized.mapping.allFieldsMapped,elapsedMs:Date.now()-started});
      return reply({ok:true,upstreamStatus,...result});
    }catch(error){
      const failure=error instanceof Failure?error:new Failure(controller.signal.aborted?'UPSTREAM_TIMEOUT':stage==='upstream_fetch'?'UPSTREAM_FETCH_FAILED':'UNEXPECTED_PROCESSING_ERROR',stage,controller.signal.aborted?504:502);
      log(requestId,'failed',{code:failure.code,failedStage:failure.stage,upstreamStatus,elapsedMs:Date.now()-started});
      return reply({ok:false,code:failure.code,stage:failure.stage,upstreamStatus},failure.status);
    }finally{clearTimeout(timer);}
  }
};
