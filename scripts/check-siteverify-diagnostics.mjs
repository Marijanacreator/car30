import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const testingV832=process.argv.includes('--v8.3.2');
const {default:worker}=await import(testingV832?'../worker/car30-api-v8.3.2.mjs':'../worker/car30-api-v8.3.1.mjs');
import {securityEnv,securityHeaders,turnstileSuccess} from './worker-security-fixture.mjs';
const original={fetch:globalThis.fetch,log:console.log,timer:globalThis.setTimeout};
const env={...securityEnv,SYMPL_API_KEY:'synthetic-secret-sympl',INQUIRY_CONFIRMATION_SECRET:'synthetic-confirmation-key-longer-than-32',INQUIRY_SUBMISSION_ENABLED:'true',SEASON_END_MODE:'inclusive'};
let mode,logs,calls,provider,passed=0;
console.log=(...args)=>logs.push(args.join(' '));
globalThis.fetch=async(url,options={})=>{
 const host=new URL(url).hostname;calls.push(host);
 if(host==='challenges.cloudflare.com'){
  assert.equal(String(url),'https://challenges.cloudflare.com/turnstile/v0/siteverify');assert.equal(options.method,'POST');
  assert.equal(options.headers['Content-Type'],'application/json');assert.equal(options.headers.Accept,'application/json');
  assert.deepEqual(Object.keys(options).sort(),['body','headers','method','redirect','signal']);assert.equal(options.redirect,'manual');
  assert.deepEqual(JSON.parse(options.body),{secret:env.TURNSTILE_SECRET_KEY,response:'synthetic-token-private',remoteip:securityHeaders['CF-Connecting-IP']});
  if(mode==='network')throw new TypeError('Private data guest@example.invalid synthetic-token-private '+env.TURNSTILE_SECRET_KEY);
  if(mode==='credentials-runtime')throw new Error("The 'credentials' field on 'RequestInitializerDict' is not implemented. private guest@example.invalid");
  if(mode==='redirect-runtime')throw new TypeError('redirect mode is unsupported private guest@example.invalid');
  if(mode==='other-error'){const error=new Error('private');error.name='guest@example.invalid';throw error;}
  if(mode==='fetch-timeout')return new Promise(()=>{});
  if(mode==='body-timeout')return new Response(new ReadableStream({start(c){options.signal.addEventListener('abort',()=>c.error(Error('private')),{once:true});}}));
  if(mode==='body-error')return new Response(new ReadableStream({start(c){c.error(new TypeError('private '+env.TURNSTILE_SECRET_KEY));}}));
  if(mode==='empty')return new Response(null);if(mode==='oversize')return new Response('x'.repeat(16385));
  if(mode==='utf8')return new Response(new Uint8Array([0xc3,0x28]));if(mode==='json')return new Response('{private');
  if(mode==='http400-body-timeout')return new Response(new ReadableStream({start(c){options.signal.addEventListener('abort',()=>c.error(Error('private')),{once:true});}}),{status:400});
  if(typeof mode==='number')return provider!==undefined?Response.json(provider,{status:mode}):new Response('private upstream body',{status:mode});
  if(provider!==undefined)return Response.json(provider);
  return turnstileSuccess();
 }
 if(host==='capi.tokeet.com')return Response.json({data:{base:{nightly:70,minimum:1},other:[],promotion:[]}});
 if(host==='api.sympl.cm')return new Response('BEGIN:VCALENDAR\r\nVERSION:2.0\r\nEND:VCALENDAR');
 assert.equal(host,'api.tokeet.com');return new Response('Done.');
};
async function invoke(path,body,config=env){const response=await worker.fetch(new Request('https://worker.example'+path,{method:body?'POST':'GET',headers:{...securityHeaders,Origin:'https://marijanacreator.github.io','Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})}),config);return {status:response.status,body:await response.json()};}
async function input(){const response=await invoke('/quote?arrival=2030-01-18&departure=2030-01-25&guests=2');return {arrival:'2030-01-18',departure:'2030-01-25',guests:2,name:'Synthetic Guest',email:'guest@example.invalid',phone:'+381600000000',message:'Private message',quoteToken:response.body.quoteToken,turnstileToken:'synthetic-token-private'};}
const diagnostic=()=>{const list=logs.map(value=>JSON.parse(value)).filter(value=>value.stage==='turnstile_verification');assert.equal(list.length,1);return list[0];};
async function test(name,fn){mode='success';provider=undefined;logs=[];calls=[];try{await fn();passed++;original.log('PASS '+name);}finally{globalThis.setTimeout=original.timer;}}
try{
 for(const [kind,phase,reason,status] of [
  ['network','fetch','FETCH_ERROR',null],['credentials-runtime','fetch','FETCH_ERROR',null],['redirect-runtime','fetch','FETCH_ERROR',null],['other-error','fetch','FETCH_ERROR',null],
  ['fetch-timeout','fetch','TIMEOUT',null],['body-timeout','read_body','TIMEOUT',200],['body-error','read_body','BODY_READ_ERROR',200],
  ['empty','read_body','EMPTY_BODY',200],['oversize','read_body','RESPONSE_TOO_LARGE',200],['utf8','decode_body','INVALID_UTF8',200],['json','parse_json','JSON_PARSE_ERROR',200],
  [302,'http_status','HTTP_ERROR',302],[400,'http_status','HTTP_ERROR',400],[403,'http_status','HTTP_ERROR',403],[429,'http_status','HTTP_ERROR',429],[500,'http_status','HTTP_ERROR',500],
 ])await test('classified failure '+kind,async()=>{
  const body=await input();mode=kind;calls=[];globalThis.setTimeout=(fn,ms,...args)=>original.timer(fn,ms===5000?2:ms,...args);
  const result=await invoke('/inquiry',body),log=diagnostic();assert.equal(result.status,503);assert.equal(result.body.code,'TURNSTILE_UNAVAILABLE');assert.equal(result.body.outcome,'not_sent');assert.equal(log.phase,testingV832&&typeof kind==='number'?'parse_json':phase);assert.equal(log.reason,testingV832&&typeof kind==='number'?'JSON_PARSE_ERROR':reason);assert.equal(log.upstreamStatus,status);assert.equal(log.requestId,result.body.requestId);assert.equal(log.version,testingV832?'inquiry-security-v8.3.2':'inquiry-security-v8.3.1');assert.equal(log.result,'unavailable');
  assert.equal(log.timedOut,String(kind).includes('timeout'));assert.deepEqual(calls,['challenges.cloudflare.com']);
  if(kind==='credentials-runtime')assert.equal(log.runtimeReason,'UNSUPPORTED_CREDENTIALS_OPTION');
  if(kind==='redirect-runtime')assert.equal(log.runtimeReason,'UNSUPPORTED_REDIRECT_OPTION');
  if(kind==='other-error')assert.equal(log.exceptionType,'OtherError');
  for(const value of [env.TURNSTILE_SECRET_KEY,env.SYMPL_API_KEY,'synthetic-token-private','guest@example.invalid','Synthetic Guest','Private message',securityHeaders['CF-Connecting-IP'],'private upstream body'])assert.ok(!logs.join('').includes(value));
 });
 for(const value of [null,[],{},'private',{success:1}])await test('invalid response schema fails closed',async()=>{const body=await input();provider=value;calls=[];const r=await invoke('/inquiry',body);assert.equal(r.status,503);assert.equal(diagnostic().reason,'INVALID_RESPONSE_SCHEMA');assert.deepEqual(calls,['challenges.cloudflare.com']);});
 for(const [code,status] of [['internal-error',503],['missing-input-secret',503],['invalid-input-secret',503],['timeout-or-duplicate',403],['invalid-input-response',403],['bad-request',403],['missing-input-response',403]])await test('allowlisted provider code '+code,async()=>{
  const body=await input();provider={success:false,'error-codes':[code,code,'private '+env.TURNSTILE_SECRET_KEY,123]};calls=[];const r=await invoke('/inquiry',body),log=diagnostic();assert.equal(r.status,status);assert.equal(log.phase,'provider_result');assert.equal(log.reason,'PROVIDER_ERROR');assert.deepEqual(log.providerCodes,[code]);assert.equal(log.unknownProviderCode,true);assert.ok(!logs.join('').includes(env.TURNSTILE_SECRET_KEY));assert.deepEqual(calls,['challenges.cloudflare.com']);
 });
 if(testingV832){
  for(const status of [400,403,429,500])for(const code of ['bad-request','invalid-input-secret','invalid-input-response','timeout-or-duplicate','internal-error'])await test('HTTP '+status+' safely extracts '+code,async()=>{
   const body=await input();mode=status;provider={success:false,'error-codes':[code,code,'guest@example.invalid '+env.TURNSTILE_SECRET_KEY,123],secret:env.TURNSTILE_SECRET_KEY,token:'synthetic-token-private'};calls=[];
   const r=await invoke('/inquiry',body),log=diagnostic();assert.equal(r.status,503);assert.equal(r.body.code,'TURNSTILE_UNAVAILABLE');assert.equal(r.body.outcome,'not_sent');assert.equal(log.phase,'http_status');assert.equal(log.reason,'HTTP_ERROR');assert.equal(log.upstreamStatus,status);assert.deepEqual(log.providerCodes,[code]);assert.equal(log.unknownProviderCode,true);assert.deepEqual(calls,['challenges.cloudflare.com']);assert.equal(r.body.providerCodes,undefined);
   for(const text of [env.TURNSTILE_SECRET_KEY,'synthetic-token-private','guest@example.invalid',securityHeaders['CF-Connecting-IP']])assert.ok(!logs.join('').includes(text));
  });
  for(const value of [{success:true},{'error-codes':['bad-request']},null,[],{'error-codes':'bad-request'},{'error-codes':['unknown-private-provider-code']}])await test('HTTP 400 never accepted regardless of body shape',async()=>{const body=await input();mode=400;provider=value;calls=[];const r=await invoke('/inquiry',body),log=diagnostic();assert.equal(r.status,503);assert.equal(log.reason,'HTTP_ERROR');assert.deepEqual(calls,['challenges.cloudflare.com']);if(value?.['error-codes']?.[0]==='bad-request')assert.deepEqual(log.providerCodes,['bad-request']);assert.ok(!logs.join('').includes('unknown-private-provider-code'));});
  await test('HTTP 400 body still shares verification deadline',async()=>{const body=await input();mode='http400-body-timeout';calls=[];globalThis.setTimeout=(fn,ms,...args)=>original.timer(fn,ms===5000?2:ms,...args);const r=await invoke('/inquiry',body),log=diagnostic();assert.equal(r.status,503);assert.equal(log.upstreamStatus,400);assert.equal(log.reason,'TIMEOUT');assert.equal(log.timedOut,true);assert.deepEqual(calls,['challenges.cloudflare.com']);});
  await test('HTTP 400 oversized body is bounded without logging body',async()=>{const body=await input();mode=400;provider={success:false,'error-codes':['bad-request'],debug:'private-'.repeat(3000)};calls=[];const r=await invoke('/inquiry',body),log=diagnostic();assert.equal(r.status,503);assert.equal(log.upstreamStatus,400);assert.equal(log.reason,'RESPONSE_TOO_LARGE');assert.ok(!logs.join('').includes('private-'));assert.deepEqual(calls,['challenges.cloudflare.com']);});
  await test('v8.3.1 preserved and patch confined to Siteverify/version',async()=>{const before=await readFile('worker/car30-api-v8.3.1.mjs'),after=await readFile('worker/car30-api-v8.3.2.mjs','utf8');assert.equal(createHash('sha256').update(before).digest('hex').toUpperCase(),'C5F264A1CB3BFCB2DB933276E688AF8AA0A004A8CBE952912FED285832559417');const normalize=text=>text.replace(/\r\n/g,'\n').replace(/const VERSION = '[^']+';/,'VERSION').replace(/async function verifyTurnstile\([\s\S]*?\nasync function limitedText/,'SITEVERIFY\nasync function limitedText');assert.equal(normalize(before.toString()),normalize(after));});
 }
 await test('missing secret logged without fetch',async()=>{const body=await input();calls=[];const r=await invoke('/inquiry',body,{...env,TURNSTILE_SECRET_KEY:undefined});assert.equal(r.status,503);assert.equal(diagnostic().reason,'SECRET_NOT_CONFIGURED');assert.equal(diagnostic().result,'configuration_error');assert.deepEqual(calls,[]);});
 await test('success logs metadata and retains one Sympl submission',async()=>{const body=await input();calls=[];const r=await invoke('/inquiry',body),log=diagnostic();assert.equal(r.status,201);assert.equal(log.reason,'VERIFIED');assert.equal(log.result,'accepted');assert.equal(log.requestId,r.body.requestId);assert.equal(calls.filter(host=>host==='api.tokeet.com').length,1);assert.ok(!JSON.stringify(log).includes('marijanacreator.github.io'));});
 await test('v8.3 preserved and only expected Worker blocks changed',async()=>{
  const bytes=await readFile('worker/car30-api-v8.3.mjs');assert.equal(createHash('sha256').update(bytes).digest('hex').toUpperCase(),'8AA0D092F952A1B9FD6869A1D14A2D09AFDD2FA289A74DE286793A5239E1B9B8');
  const normalize=text=>text.replace(/\r\n/g,'\n').replace(/const VERSION = '[^']+';/,'VERSION').replace(/async function verifyTurnstile\([\s\S]*?\nasync function limitedText/,'SITEVERIFY\nasync function limitedText').replace('verifyTurnstile(input.turnstileToken,request,env,requestId)','verifyTurnstile(input.turnstileToken,request,env)');
  assert.equal(normalize(bytes.toString()),normalize(await readFile(testingV832?'worker/car30-api-v8.3.2.mjs':'worker/car30-api-v8.3.1.mjs','utf8')));
 });
}finally{globalThis.fetch=original.fetch;console.log=original.log;globalThis.setTimeout=original.timer;}
console.log(`PASS: ${passed} Siteverify diagnostic/privacy/compatibility scenarios; all transports mocked, zero real submissions.`);
