import assert from 'node:assert/strict';
import {securityEnv,securityHeaders,securityToken,turnstileSuccess} from './worker-security-fixture.mjs';
const testingV832=process.argv.includes('--v8.3.2'),testingV831=process.argv.includes('--v8.3.1')||testingV832,testingV83=process.argv.includes('--v8.3')||testingV831,testingV82=process.argv.includes('--v8.2'),testingV81=process.argv.includes('--v8.1'),testingV8=process.argv.includes('--v8')||testingV81||testingV82||testingV83;
const {default:worker,inquiryBusyRanges}=await import(testingV832?'../worker/car30-api-v8.3.2.mjs':testingV831?'../worker/car30-api-v8.3.1.mjs':testingV83?'../worker/car30-api-v8.3.mjs':testingV82?'../worker/car30-api-v8.2.mjs':testingV81?'../worker/car30-api-v8.1.mjs':testingV8?'../worker/car30-api-v8.mjs':'../worker/car30-api-v7.1.mjs');
import previous from '../worker/car30-api.mjs';

// Every fetch is replaced. These tests cannot reach Sympl or create inquiries.
const originalFetch=globalThis.fetch, originalLog=console.log, originalNow=Date.now;
const env={SYMPL_API_KEY:'synthetic-api-secret',INQUIRY_CONFIRMATION_SECRET:'synthetic-signing-secret-32-characters-only',SEASON_END_MODE:'inclusive',INQUIRY_SUBMISSION_ENABLED:'true',...(testingV83?securityEnv:{})};
const origin='https://marijanacreator.github.io';
const fixture=()=>({data:{base:{nightly:50,minimum:1},other:[{type:'standard',category:'default',start:'2030-01-01',end:'2030-01-12',nightly:90},{type:'standard',category:'default',start:'2030-01-13',end:'2030-02-28',nightly:70}],promotion:[]}});
const calendar=(events='')=>`BEGIN:VCALENDAR\r\nVERSION:2.0\r\n${events}END:VCALENDAR`;
const event=(start,end,extra='')=>`BEGIN:VEVENT\r\nDTSTART;VALUE=DATE:${start}\r\nDTEND;VALUE=DATE:${end}\r\n${extra}END:VEVENT\r\n`;
let rates,ics,calls,postMode,logs=[],passed=0;
function reset(){rates=fixture();ics=calendar();calls=[];postMode=200;}
console.log=(...args)=>logs.push(args.join(' '));
globalThis.fetch=async(url,options={})=>{
 const address=new URL(url),method=options.method||'GET';calls.push({url:String(url),...options,method});
 assert.equal(options.redirect,'manual');
 if(address.hostname==='challenges.cloudflare.com'){assert.ok(testingV83);return turnstileSuccess();}
 if(address.hostname==='capi.tokeet.com'){
  assert.equal(method,'GET');assert.equal(options.headers.Authorization,env.SYMPL_API_KEY);
  if(rates instanceof Error)throw rates;
  return typeof rates==='number'?new Response('private upstream error',{status:rates}):typeof rates==='string'?new Response(rates):Response.json(rates);
 }
 assert.equal(options.headers.Authorization,undefined);
 if(address.hostname==='api.sympl.cm'){
  assert.equal(method,'GET');assert.equal(options.cache,'no-store');
  return typeof ics==='number'?new Response('private calendar error',{status:ics}):new Response(ics);
 }
 assert.equal(address.hostname,'api.tokeet.com');assert.equal(method,'POST');
 assert.equal(address.pathname,'/web/inquiry/1796336077.8256/32877924-310f-4016-87eb-b26824c93a0d-tk2');
 if(postMode==='network')throw Error('private network failure');
 if(postMode==='timeout'){
  // Abort without waiting twenty seconds; no second attempt is allowed.
  throw new DOMException('Aborted','AbortError');
 }
 return new Response(postMode===200?'Done.':'private provider response',{status:postMode});
};
const posts=()=>calls.filter(c=>c.method==='POST'&&new URL(c.url).hostname==='api.tokeet.com');
async function invoke(path,options={},configuration=env,implementation=worker){
 const response=await implementation.fetch(new Request('https://worker.example'+path,{...options,headers:{Origin:origin,...(testingV83?securityHeaders:{}),...options.headers}}),configuration);
 return {status:response.status,headers:response.headers,body:response.status===204?null:await response.json()};
}
async function quote(arrival='2030-03-01',departure='2030-03-04',guests=2){
 const result=await invoke(`/quote?arrival=${arrival}&departure=${departure}&guests=${guests}`);assert.equal(result.status,200);return result.body;
}
async function input(arrival='2030-03-01',departure='2030-03-04',guests=2){
 const q=await quote(arrival,departure,guests);return {arrival,departure,guests,name:'Sintetički Gost',email:'synthetic@example.invalid',phone:'+381 60 0000000',message:'Originalna poruka\nČćšžđ',quoteToken:q.quoteToken,...(testingV83?securityToken:{})};
}
const submit=(body,configuration=env,headers={})=>invoke('/inquiry',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',...headers},body:typeof body==='string'?body:JSON.stringify(body)},configuration);
async function test(name,fn){reset();await fn();passed++;originalLog('PASS '+name);}
try{
 await test('accepted inquiry: fresh rates, then availability, then exactly one POST',async()=>{
  const body=await input();calls=[];const result=await submit(body);
  assert.equal(result.status,201);assert.equal(result.body.code,'INQUIRY_ACCEPTED');assert.equal(result.body.bookingConfirmed,false);
  assert.equal(result.body.automaticRetryAllowed,false);assert.deepEqual(calls.map(c=>new URL(c.url).hostname),[...(testingV83?['challenges.cloudflare.com']:[]),'capi.tokeet.com','api.sympl.cm','api.tokeet.com']);
  const payload=JSON.parse(posts()[0].body);assert.equal(payload.name,body.name);assert.equal(payload.num_adults,2);assert.equal(payload.num_child,0);
  assert.equal(payload.guest_arrive,Date.parse('2030-03-01T12:00:00Z')/1000);
  assert.match(payload.message_txt,/Primalac: Dragan/);assert.match(payload.message_txt,/Međuzbir:/);assert.match(payload.message_txt,/UKUPNO:/);
  assert.equal(result.body.version,testingV832?'inquiry-security-v8.3.2':testingV831?'inquiry-security-v8.3.1':testingV83?'inquiry-security-v8.3':testingV82?'inquiry-email-v8.2':testingV81?'inquiry-email-v8.1':testingV8?'inquiry-email-v8':'inquiry-validation-v7.1');
  assert.deepEqual([...payload.message_txt.matchAll(/^=== (.+) ===$/gm)].map(match=>match[1]),['PODACI O GOSTU','DETALJI BORAVKA','OBRAČUN CENE','PORUKA GOSTA']);
  assert.ok(payload.message_txt.includes(`Gost: ${body.name} | Email: ${body.email} | Telefon: ${body.phone}`));
  assert.match(payload.message_txt,/Dolazak: .* \| Odlazak: .* \| Broj gostiju: 2 \| Broj noćenja: 3/);
  assert.match(payload.message_txt,/^>>> UKUPNO: .+ <<<$/m);
  assert.ok(payload.message_txt.includes('Cena je informativna i može biti korigovana u dogovoru sa vlasnikom.\nUpit nije potvrđena rezervacija.'));
  assert.ok(payload.message_txt.endsWith(body.message));assert.equal(payload.confirmed,undefined);
  assert.equal(result.headers.get('Cache-Control'),'no-store');assert.equal(result.headers.get('Access-Control-Allow-Origin'),origin);
 });
 await test('submission disabled by default; GET remains functional without signing secret',async()=>{
  const body=await input();calls=[];assert.equal((await submit(body,{...env,INQUIRY_SUBMISSION_ENABLED:undefined})).body.code,'INQUIRY_SUBMISSION_DISABLED');assert.equal(calls.length,0);
  assert.equal((await submit(body,{...env,INQUIRY_CONFIRMATION_SECRET:undefined})).status,503);
  const q=await invoke('/quote?arrival=2030-03-01&departure=2030-03-04&guests=2',{}, {...env,INQUIRY_CONFIRMATION_SECRET:undefined});assert.equal(q.status,200);assert.equal(q.body.quoteToken,undefined);
 });
 const invalid=[['name',''],['name','a'.repeat(121)],['email','invalid'],['phone','123'],['message','a'.repeat(2001)],['guests',0],['guests',4],['guests','2'],['arrival','2030-02-30'],['departure','2030-03-02'],['departure','2030-02-28'],['arrival','2020-01-01'],['quoteToken','bad'],['confirmPrice','yes'],['name','Header\nInjection']];
 for(const [field,value] of invalid)await test('reject invalid '+field+' '+String(value).slice(0,16),async()=>{
  const body=await input();body[field]=value;calls=[];assert.ok((await submit(body)).status>=400);assert.equal(posts().length,0);
 });
 await test('reject client prices, rental overrides and malformed JSON',async()=>{
  const body=await input();for(const extra of [{total:1},{rental_id:'other'},{quote:{total:1}}])assert.equal((await submit({...body,...extra})).body.code,'UNKNOWN_INQUIRY_FIELD');
  assert.equal((await submit('{')).body.code,'INVALID_JSON_BODY');assert.equal((await submit('[]')).body.code,'INVALID_INQUIRY_BODY');assert.equal(posts().length,0);
 });
 await test('bounded UTF-8 body, declared size and content type',async()=>{
  assert.equal((await submit(' '.repeat(16385))).status,413);
  assert.equal((await submit('č'.repeat(9000))).status,413);
  assert.equal((await submit('{}',env,{'Content-Length':'20000'})).status,413);
  assert.equal((await submit('{}',env,{'Content-Type':'text/plain'})).status,415);
  assert.equal((await submit('{}',env,{'Content-Encoding':'gzip'})).status,415);assert.equal(posts().length,0);
 });
 await test('changed price requires explicit confirmation; changes rechecked again',async()=>{
  let body=await input();rates.data.base.nightly=60;
  let result=await submit(body);assert.equal(result.status,409);assert.equal(result.body.code,'PRICE_CHANGED');assert.equal(result.body.quote.total,180);assert.equal(posts().length,0);
  body={...body,quoteToken:result.body.quoteToken};result=await submit(body);assert.equal(result.body.code,'PRICE_CONFIRMATION_REQUIRED');assert.equal(posts().length,0);
  rates.data.base.nightly=65;result=await submit({...body,confirmPrice:true});assert.equal(result.body.code,'PRICE_CHANGED');assert.equal(posts().length,0);
  result=await submit({...body,quoteToken:result.body.quoteToken,confirmPrice:true});assert.equal(result.status,201);assert.equal(result.body.quote.total,195);assert.equal(posts().length,1);
 });
 await test('expired quote requires confirmation; tampered and mismatched tokens rejected',async()=>{
  const body=await input();Date.now=()=>originalNow()+901000;
  try{assert.equal((await submit(body)).body.code,'QUOTE_EXPIRED');}finally{Date.now=originalNow;}
  assert.equal((await submit({...body,quoteToken:'x'+body.quoteToken.slice(1)})).body.code,'INVALID_QUOTE_TOKEN');
  assert.equal((await submit({...body,guests:3})).body.code,'INVALID_QUOTE_TOKEN');assert.equal(posts().length,0);
 });
 for(const status of ['CONFIRMED','TENTATIVE','PENDING'])await test('busy '+status+' night rejects entire stay',async()=>{
  const body=await input();ics=calendar(event('20300302','20300303',`STATUS:${status}\r\n`));assert.equal((await submit(body)).body.code,'STAY_UNAVAILABLE');assert.equal(posts().length,0);
 });
 await test('ICS checkout exclusive, cancelled and transparent events do not block',async()=>{
  const body=await input();ics=calendar(event('20300228','20300301')+event('20300304','20300306')+event('20300301','20300304','STATUS:CANCELLED\r\n')+event('20300301','20300304','TRANSP:TRANSPARENT\r\n'));
  assert.equal((await submit(body)).status,201);
 });
 for(const unavailable of [503,'broken calendar',calendar(event('20300301','20300304','RRULE:FREQ=DAILY\r\n')),calendar('BEGIN:VEVENT\r\nDTSTART:20300301T120000Z\r\nDTEND:20300304T120000Z\r\nEND:VEVENT\r\n')])await test('unreadable or unsupported availability fails closed',async()=>{
  const body=await input();ics=unavailable;assert.equal((await submit(body)).status,503);assert.equal(posts().length,0);
 });
 for(const failure of [503,'not JSON',new Error('private error'),{data:{base:{minimum:1},other:[],promotion:[]}}])await test('rates failure never forwards inquiry',async()=>{
  const body=await input();rates=failure;assert.ok((await submit(body)).status>=400);assert.equal(posts().length,0);
 });
 await test('overlapping seasons fail closed',async()=>{
  const body=await input('2030-01-11','2030-01-14');rates.data.other.push({...rates.data.other[0]});assert.ok((await submit(body)).status>=400);assert.equal(posts().length,0);
 });
 for(const mode of [400,429,500,408,302,'network','timeout'])await test('single POST attempt on '+mode,async()=>{
  const body=await input();postMode=mode;const result=await submit(body);assert.equal(result.status,502);assert.equal(posts().length,1);assert.equal(result.body.automaticRetryAllowed,false);
  assert.equal(result.body.outcome,[400,429].includes(mode)?'rejected':'unknown');assert.ok(!JSON.stringify(result.body).includes('private'));
 });
 await test('CORS and methods preserved',async()=>{
  assert.equal((await invoke('/inquiry',{method:'OPTIONS',headers:{Origin:origin}})).headers.get('Access-Control-Allow-Methods'),'POST, OPTIONS');
  assert.equal((await invoke('/inquiry')).status,405);assert.equal((await invoke('/rates',{method:'POST'})).status,405);
  assert.equal((await submit('{}',env,{Origin:'https://untrusted.example'})).status,403);assert.equal(posts().length,0);
 });
 await test('v6 GET parity: all stay bands and inclusive seasonal boundary',async()=>{
  for(const nights of [2,3,6,7,13,14,30]){
   const departure=new Date(Date.parse('2030-03-01T12:00:00Z')+nights*86400000).toISOString().slice(0,10);
   const path=`/quote?arrival=2030-03-01&departure=${departure}&guests=2`;
   assert.deepEqual((await invoke(path)).body.quote,(await invoke(path,{},env,previous)).body.quote);
  }
  assert.equal((await quote('2030-01-11','2030-01-14')).quote.total,250);
  for(const path of ['/rates','/calendar-rates?start=2030-01-01&end=2030-02-01']){
   const a=(await invoke(path)).body,b=(await invoke(path,{},env,previous)).body;delete a.version;delete b.version;delete a.requestId;delete b.requestId;assert.deepEqual(a,b);
  }
 });
 await test('structured surcharge and discount messages use server totals',async()=>{
  for(const [departure,label] of [['2030-03-03','Doplata (25%)'],['2030-03-08','Popust (10%)'],['2030-03-15','Popust (15%)']]){
   calls=[];const body=await input('2030-03-01',departure);assert.equal((await submit(body)).status,201);assert.ok(JSON.parse(posts()[0].body).message_txt.includes(label));
  }
 });
 await test('no secrets or guest data in logs; calendar duration supported',async()=>{
  const output=logs.join('\n');for(const secret of [env.SYMPL_API_KEY,env.INQUIRY_CONFIRMATION_SECRET,'synthetic@example.invalid','Sintetički Gost','+381 60 0000000','Originalna poruka','private'])assert.ok(!output.includes(secret));
  assert.deepEqual(inquiryBusyRanges(calendar('BEGIN:VEVENT\r\nDTSTART;VALUE=DATE:20300301\r\nDURATION:P2D\r\nEND:VEVENT\r\n')),[{start:'2030-03-01',end:'2030-03-03'}]);
 });
}finally{globalThis.fetch=originalFetch;console.log=originalLog;Date.now=originalNow;}
console.log(`PASS: ${passed} inquiry/compatibility scenarios; all upstream requests mocked; zero real network requests.`);
