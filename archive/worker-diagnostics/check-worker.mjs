import assert from 'node:assert/strict';
import worker from './car30-api.mjs';
const env={SYMPL_API_KEY:'synthetic-api-secret-12345',DIAGNOSTIC_PASSWORD:'synthetic-diag-pass-12345'};
const authorization='Basic '+btoa('diagnostics:'+env.DIAGNOSTIC_PASSWORD);
const originalFetch=globalThis.fetch,originalLog=console.log;
const logs=[];console.log=value=>logs.push(value);
let calls=0;
const fixture={data:{rates:[{pkey:'private-internal-id',type:'standard',category:'default',nightly:85,minimum:4,start:'2026-12-23',end:'2027-01-12',maximum:null,weekly:0,dayspecifics:[{days:[5,6],price:'95'}],email:'private@example.com',description:'confidential',token:env.SYMPL_API_KEY}],base:{nightly:60,minimum:1}},meta:{count:1},message:env.SYMPL_API_KEY};
globalThis.fetch=async(url,options)=>{
  calls++;
  assert.equal(options.redirect,'manual');assert.equal(options.method,'GET');
  assert.equal(options.headers.Authorization,env.SYMPL_API_KEY);
  assert(!Object.values(options.headers).includes(authorization));
  return Response.json(fixture);
};
const invoke=(path,login=false)=>worker.fetch(new Request('https://worker.example'+path,{headers:login?{Authorization:authorization}:{}}),env);
try{
  let response=await invoke('/diagnostics/rates');assert.equal(response.status,401);assert.equal(calls,0);assert(response.headers.get('WWW-Authenticate'));
  response=await invoke('/rates');let body=await response.json();assert.equal(body.rateCount,2);assert.equal(body.rates[0].nightly,85);assert(!body.rates[0].missingFields.includes('maximum'));assert(body.rates[0].missingFields.includes('maxguests'));
  response=await invoke('/diagnostics/rates',true);const text=await response.text();body=JSON.parse(text);
  for(const privateValue of [env.SYMPL_API_KEY,env.DIAGNOSTIC_PASSWORD,'private-internal-id','private@example.com','confidential'])assert(!text.includes(privateValue));
  assert(body.structure.some(row=>row.path==='$.data.rates[0].maximum'&&row.type==='null'));
  assert(body.structure.some(row=>row.path==='$.data.rates[0].weekly'&&row.value===0));
  assert(body.structure.some(row=>row.path==='$.data.rates[0].dayspecifics[0].price'&&row.value==='95'&&row.type==='string'));
  assert(!response.headers.has('Access-Control-Allow-Origin'));
  let requested;
  globalThis.fetch=async(url)=>{requested=new URL(url);return Response.json(fixture);};
  await invoke('/diagnostics/rates?view=page2',true);assert.equal(requested.searchParams.get('limit'),'1');assert.equal(requested.searchParams.get('skip'),'1');
  calls=0;globalThis.fetch=async()=>{calls++;return new Response(null,{status:302,headers:{Location:'https://untrusted.example/?secret='+env.SYMPL_API_KEY}});};
  response=await invoke('/diagnostics/rates',true);body=await response.json();assert.equal(body.code,'UPSTREAM_REDIRECT_DETECTED');assert.equal(calls,1);assert(!JSON.stringify(body).includes('untrusted'));
  assert(!logs.join('').includes(env.SYMPL_API_KEY));assert(!logs.join('').includes(env.DIAGNOSTIC_PASSWORD));
  globalThis.fetch=async()=>new Response('not json');response=await invoke('/rates');body=await response.json();assert.equal(body.code,'INVALID_JSON');
}finally{globalThis.fetch=originalFetch;console.log=originalLog;}
console.log('PASS: protected diagnostics, unchanged rate fields, safe schema/value reporting, pagination parameters, no secret leakage, manual redirect refusal and invalid JSON handling. Mock requests only.');
