import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
const testingV832=process.argv.includes('--v8.3.2'),testingV831=process.argv.includes('--v8.3.1')||testingV832;
const {default:worker}=await import(testingV832?'../worker/car30-api-v8.3.2.mjs':testingV831?'../worker/car30-api-v8.3.1.mjs':'../worker/car30-api-v8.3.mjs');
import {securityEnv,securityHeaders} from './worker-security-fixture.mjs';
const saved={fetch:globalThis.fetch,log:console.log,timer:globalThis.setTimeout};
const env={SYMPL_API_KEY:'synthetic-sympl-key',INQUIRY_CONFIRMATION_SECRET:'synthetic-confirmation-secret-longer-than-32',SEASON_END_MODE:'inclusive',INQUIRY_SUBMISSION_ENABLED:'true',EMAIL_NOTIFICATION_ENABLED:'true',GUEST_EMAIL_ENABLED:'true',RESEND_API_KEY:'re_synthetic_not_real',EMAIL_FROM:'onboarding@resend.dev',EMAIL_TO:'owner@example.invalid',GUEST_EMAIL_TEST_TO:'guest@example.invalid',...securityEnv};
let calls=[],logs=[],used,tokens,mode,rate,passed=0;
function reset(){calls=[];logs=[];used=new Set();tokens={};mode='success';rate=70;}
console.log=(...args)=>logs.push(args.join(' '));
globalThis.fetch=async(url,options={})=>{
 const host=new URL(url).hostname;calls.push({host,...options});assert.equal(options.redirect,'manual');
 if(host==='challenges.cloudflare.com'){
  assert.equal(String(url),'https://challenges.cloudflare.com/turnstile/v0/siteverify');assert.equal(options.headers.Authorization,undefined);const body=JSON.parse(options.body);assert.equal(body.secret,env.TURNSTILE_SECRET_KEY);assert.equal(body.remoteip,securityHeaders['CF-Connecting-IP']);assert.equal(body.idempotency_key,undefined);
  if(mode==='network')throw Error('private provider failure');
  if(mode==='timeout')return new Promise((_,reject)=>options.signal.addEventListener('abort',()=>reject(Error('aborted')),{once:true}));
  if(mode==='body-timeout')return new Response(new ReadableStream({start(c){options.signal.addEventListener('abort',()=>c.error(Error('aborted')),{once:true});}}));
  if(typeof mode==='number')return new Response('private provider body',{status:mode});
  if(mode==='json')return new Response('not JSON');if(mode==='oversize')return new Response('x'.repeat(17000));
  if(used.has(body.response))return Response.json({success:false,'error-codes':['timeout-or-duplicate']});used.add(body.response);
  return Response.json({success:true,hostname:'marijanacreator.github.io',action:'car30_inquiry',challenge_ts:new Date(Date.now()).toISOString(),...tokens});
 }
 if(host==='capi.tokeet.com'){assert.equal(options.headers.Authorization,env.SYMPL_API_KEY);return Response.json({data:{base:{nightly:rate,minimum:1},other:[],promotion:[]}});}
 if(host==='api.sympl.cm')return new Response('BEGIN:VCALENDAR\r\nVERSION:2.0\r\nEND:VCALENDAR');
 if(host==='api.tokeet.com')return new Response('Done.');assert.equal(host,'api.resend.com');return Response.json({id:'11111111-1111-4111-8111-111111111111'});
};
const business=()=>calls.filter(c=>c.host==='api.tokeet.com'||c.host==='api.resend.com');
async function invoke(path,body,configuration=env,headers={},method=body?'POST':'GET'){
 const response=await worker.fetch(new Request('https://worker.example'+path,{method,headers:{Origin:'https://marijanacreator.github.io',...securityHeaders,'Content-Type':'application/json',...headers},...(body!==undefined?{body:typeof body==='string'?body:JSON.stringify(body)}:{})}),configuration);
 return {status:response.status,headers:response.headers,body:response.status===204?null:await response.json()};
}
async function input(){const q=await invoke('/quote?arrival=2030-01-18&departure=2030-01-25&guests=2');assert.equal(q.status,200);return {arrival:'2030-01-18',departure:'2030-01-25',guests:2,name:'Synthetic Guest',email:'guest@example.invalid',phone:'+381600000000',message:'Synthetic message',locale:'sr',quoteToken:q.body.quoteToken,turnstileToken:'synthetic-token-1'};}
async function test(name,fn){reset();try{await fn();passed++;saved.log('PASS '+name);}finally{globalThis.setTimeout=saved.timer;}}
try{
 await test('valid verification before rates, availability and business POSTs',async()=>{const body=await input();calls=[];const result=await invoke('/inquiry',body);assert.equal(result.status,201);assert.deepEqual(calls.map(c=>c.host),['challenges.cloudflare.com','capi.tokeet.com','api.sympl.cm','api.tokeet.com','api.resend.com','api.resend.com']);});
 for(const value of [undefined,'',123,'x'.repeat(2049),'bad\nvalue'])await test('missing or malformed token fails before Siteverify',async()=>{const body=await input();body.turnstileToken=value;calls=[];const r=await invoke('/inquiry',body);assert.ok(r.status>=400);assert.equal(r.body.outcome,'not_sent');assert.equal(calls.length,0);});
 for(const result of [{success:false},{success:false,'error-codes':['invalid-input-response']},{success:false,'error-codes':['timeout-or-duplicate']},{hostname:'evil.example'},{hostname:undefined},{action:'login'},{action:undefined},{challenge_ts:'invalid'},{challenge_ts:new Date(Date.now()-301000).toISOString()},{challenge_ts:new Date(Date.now()+60000).toISOString()}])await test('negative or mismatched Siteverify data blocks business calls',async()=>{const body=await input();tokens=result;calls=[];const r=await invoke('/inquiry',body);assert.equal(r.status,403);assert.equal(r.body.outcome,'not_sent');assert.equal(business().length,0);});
 for(const code of ['internal-error','invalid-input-secret','missing-input-secret'])await test('Siteverify service/config failure '+code,async()=>{const body=await input();tokens={success:false,'error-codes':[code]};const r=await invoke('/inquiry',body);assert.equal(r.status,503);assert.equal(business().length,0);});
 await test('reused token rejected by provider stops second business submission',async()=>{const body=await input();assert.equal((await invoke('/inquiry',body)).status,201);calls=[];const r=await invoke('/inquiry',body);assert.equal(r.body.code,'TURNSTILE_EXPIRED_OR_DUPLICATE');assert.equal(business().length,0);});
 await test('price changed requires fresh Turnstile token and explicit quote consent',async()=>{
  let body=await input();rate=80;let r=await invoke('/inquiry',body);assert.equal(r.body.code,'PRICE_CHANGED');assert.equal(business().length,0);
  body={...body,quoteToken:r.body.quoteToken,confirmPrice:true};r=await invoke('/inquiry',body);assert.equal(r.body.code,'TURNSTILE_EXPIRED_OR_DUPLICATE');assert.equal(business().length,0);
  r=await invoke('/inquiry',{...body,turnstileToken:'synthetic-token-2'});assert.equal(r.status,201);
 });
 await test('allowed hostname still must match request Origin hostname',async()=>{const body=await input();tokens.hostname='localhost';const r=await invoke('/inquiry',body);assert.equal(r.body.code,'TURNSTILE_HOSTNAME_MISMATCH');assert.equal(business().length,0);});
 for(const failure of [302,403,429,500,'network','json','oversize','timeout','body-timeout'])await test('unavailable Siteverify fails closed '+failure,async()=>{
  const body=await input();mode=failure;globalThis.setTimeout=(fn,ms,...args)=>saved.timer(fn,ms===5000?1:ms,...args);
  calls=[];const r=await invoke('/inquiry',body);assert.equal(r.status,503);assert.equal(r.body.outcome,'not_sent');assert.equal(calls.length,1);assert.equal(business().length,0);
 });
 await test('missing secret blocks submission',async()=>{const body=await input();calls=[];const r=await invoke('/inquiry',body,{...env,TURNSTILE_SECRET_KEY:undefined});assert.equal(r.body.code,'TURNSTILE_NOT_CONFIGURED');assert.equal(calls.length,0);});
 for(const binding of ['INQUIRY_RATE_LIMITER','INQUIRY_LOCATION_LIMITER'])await test('POST limiter denies before body/Siteverify '+binding,async()=>{const body=await input();calls=[];const r=await invoke('/inquiry',body,{...env,[binding]:{limit:async()=>({success:false})}});assert.equal(r.status,429);assert.equal(r.headers.get('Retry-After'),'60');assert.equal(r.body.outcome,'not_sent');assert.equal(calls.length,0);});
 await test('GET limiter denies before upstream',async()=>{const r=await invoke('/rates',undefined,{...env,PUBLIC_GET_RATE_LIMITER:{limit:async()=>({success:false})}});assert.equal(r.status,429);assert.equal(calls.length,0);});
 for(const kind of ['missing','throw','invalid','timeout'])await test('broken limiter fails closed '+kind,async()=>{
  const binding=kind==='missing'?undefined:{limit:async()=>{if(kind==='throw')throw Error('private');if(kind==='timeout')return new Promise(()=>{});return {};}};
  globalThis.setTimeout=(fn,ms,...args)=>saved.timer(fn,ms===1500?1:ms,...args);
  const r=await invoke('/rates',undefined,{...env,PUBLIC_GET_RATE_LIMITER:binding});assert.equal(r.status,503);assert.equal(calls.length,0);
 });
 await test('missing CF IP cannot be replaced by spoofed forwarded header',async()=>{const r=await invoke('/rates',undefined,env,{'CF-Connecting-IP':'','X-Forwarded-For':'198.51.100.2'});assert.equal(r.body.code,'CLIENT_IP_UNAVAILABLE');assert.equal(calls.length,0);});
 await test('separate native rate bindings and stable per-IP/location keys',async()=>{
  const keys=[];const config={...env,...Object.fromEntries(['INQUIRY_RATE_LIMITER','INQUIRY_LOCATION_LIMITER','PUBLIC_GET_RATE_LIMITER'].map(name=>[name,{limit:async arg=>{keys.push({name,...arg});return {success:true};}}]))};
  const body=await input();await invoke('/rates',undefined,config);await invoke('/inquiry',body,config);
  assert.deepEqual(keys.map(x=>x.name),['PUBLIC_GET_RATE_LIMITER','INQUIRY_RATE_LIMITER','INQUIRY_LOCATION_LIMITER']);assert.equal(keys[0].key,'car30:203.0.113.10');assert.equal(keys[2].key,'car30-inquiry-location');assert.ok(!logs.join('').includes('203.0.113.10'));
 });
 await test('slow body times out and reader is cancelled before any upstream call',async()=>{
  let cancelled=false;const stream=new ReadableStream({start(c){c.enqueue(new TextEncoder().encode('{'));},cancel(){cancelled=true;}});
  globalThis.setTimeout=(fn,ms,...args)=>saved.timer(fn,ms===5000?1:ms,...args);
  const response=await worker.fetch(new Request('https://worker.example/inquiry',{method:'POST',headers:{...securityHeaders,'Content-Type':'application/json'},body:stream,duplex:'half'}),env);assert.equal(response.status,408);assert.equal((await response.json()).code,'INQUIRY_BODY_TIMEOUT');assert.ok(cancelled);assert.equal(calls.length,0);
 });
 await test('quote resource cap configurable without changing pricing policy',async()=>{
  const path='/quote?arrival=2030-01-01&departure=2031-01-03&guests=2';let r=await invoke(path);assert.equal(r.status,413);assert.equal(r.body.code,'PUBLIC_QUOTE_RANGE_TOO_LARGE');assert.equal(calls.length,0);
  r=await invoke(path,undefined,{...env,MAX_PUBLIC_QUOTE_NIGHTS:'500'});assert.equal(r.status,200);assert.equal(r.body.quote.nights,367);assert.equal(r.body.quote.policy.minimumNights,2);assert.equal(r.body.quote.adjustment.percent,-15);
 });
 await test('bad quote limit configuration fails closed',async()=>{const r=await invoke('/quote?arrival=2030-01-18&departure=2030-01-25&guests=2',undefined,{...env,MAX_PUBLIC_QUOTE_NIGHTS:'invalid'});assert.equal(r.status,503);assert.equal(calls.length,0);});
 for(const method of ['GET','POST','OPTIONS','HEAD'])await test('diagnostic route removed for '+method,async()=>{const r=await invoke('/diagnostics/rates',undefined,env,{},method);assert.equal(r.status,404);assert.equal(r.headers.get('WWW-Authenticate'),null);assert.equal(calls.length,0);});
 await test('v8.2 unchanged; pricing, Sympl payload and email templates unchanged',async()=>{
  const before=(await readFile('worker/car30-api-v8.2.mjs','utf8')).replace(/\r\n/g,'\n'),after=(await readFile(testingV832?'worker/car30-api-v8.3.2.mjs':testingV831?'worker/car30-api-v8.3.1.mjs':'worker/car30-api-v8.3.mjs','utf8')).replace(/\r\n/g,'\n');
  const block=(text,start,end)=>text.slice(text.indexOf(start),text.indexOf(end,text.indexOf(start)));
  assert.equal(block(before,'// Owner-approved pricing policy;','// Inquiry validation'),block(after,'// Owner-approved pricing policy;','// Inquiry validation'));
  assert.equal(block(before,'function draganMessage','const EMAIL_TIMEOUT_MS'),block(after,'function draganMessage','const EMAIL_TIMEOUT_MS'));
  assert.equal(createHash('sha256').update(await readFile('worker/car30-api-v8.2.mjs')).digest('hex').toUpperCase(),'A6FD8A2F4290B81CF40D227B9AF5B7114FC3BE6C83FBF8FD820BFA34825C98A5');
 });
 await test('sensitive verification values absent from logs',async()=>{await invoke('/inquiry',await input());for(const value of [env.TURNSTILE_SECRET_KEY,env.SYMPL_API_KEY,env.RESEND_API_KEY,'synthetic-token-1','guest@example.invalid','Synthetic Guest','203.0.113.10'])assert.ok(!logs.join('').includes(value));});
}finally{globalThis.fetch=saved.fetch;console.log=saved.log;globalThis.setTimeout=saved.timer;}
console.log(`PASS: ${passed} v8.3 security scenarios; native bindings and all upstream requests simulated; zero real submissions.`);
