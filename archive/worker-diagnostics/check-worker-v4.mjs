import assert from 'node:assert/strict';
import worker from './car30-api-v4.mjs';
const env={SYMPL_API_KEY:'synthetic-api-key-never-output',DIAGNOSTIC_PASSWORD:'synthetic-diagnostic-password'};
const originalFetch=globalThis.fetch,originalLog=console.log,logs=[];
console.log=value=>logs.push(value);
const fixture={data:{promotion:[],other:[
  {category:'default',touch:123,rental_id:'internal-rental',type:'standard',minimum:4,nightly:85,account:123,name:'Private label',end:'2027-01-12',start:'2026-12-23',key:'internal-rate-one'},
  {category:'default',touch:124,rental_id:'internal-rental',type:'standard',minimum:2,nightly:60,account:123,name:'Private label 2',end:'2027-01-31',start:'2027-01-18',key:'internal-rate-two'},
],base:{weekend:70,minimum:1,nightly:60}}};
let payload=fixture,calls=0;
globalThis.fetch=async(url,options)=>{
  calls++;assert.equal(options.method,'GET');assert.equal(options.redirect,'manual');assert.equal(options.headers.Authorization,env.SYMPL_API_KEY);
  return Response.json(payload);
};
const invoke=(path='/rates',login=false)=>worker.fetch(new Request('https://worker.example'+path,{headers:login?{Authorization:'Basic '+btoa('diagnostics:'+env.DIAGNOSTIC_PASSWORD)}:{}}),env);
try{
  let response=await invoke();assert.equal(response.status,200);
  let body=await response.json();assert.equal(body.rateCount,3);assert.equal(body.tariffs.base.fields.weekend.value,70);
  assert.equal(body.tariffs.other[0].fields.type.value,'standard');assert.equal(body.tariffs.other[0].fields.maximum.state,'missing');
  assert.equal(body.tariffs.base.fields.currency.state,'missing');assert.equal(body.mapping.allFieldsMapped,true);
  assert.equal(body.rates[0].nightly,85);assert.deepEqual(body.rates[2].missingFields,['maximum','maxguests','start','end']);
  const serialized=JSON.stringify(body);for(const value of ['internal-rate-one','internal-rental','Private label',env.SYMPL_API_KEY,env.DIAGNOSTIC_PASSWORD])assert(!serialized.includes(value));
  assert(body.tariffs.other[0].reference.value.startsWith('rate_'));const reference=body.tariffs.other[0].reference.value;
  response=await invoke();body=await response.json();assert.equal(body.tariffs.other[0].reference.value,reference);
  payload=structuredClone(fixture);payload.data.other[0].maximum=null;payload.data.other[0].weekly=0;payload.data.other[0].maxguests=3;
  payload.data.other[0].dayspecifics=[{price:'95',days:[5,6],threshold:2,thresholdfee:10}];
  response=await invoke();body=await response.json();assert.equal(body.tariffs.other[0].fields.maximum.state,'null');assert.equal(body.tariffs.other[0].fields.weekly.value,0);assert.equal(body.tariffs.other[0].fields.maxguests.value,3);assert.equal(body.tariffs.other[0].fields.dayspecifics.value[0].price.value,'95');
  payload=structuredClone(fixture);payload.data.promotion=[{type:'promotion',categories:['default'],nightly:50,start:'2027-02-01',end:'2027-02-05'}];
  response=await invoke();body=await response.json();assert.equal(body.tariffs.promotion.length,1);assert.equal(body.tariffs.promotion[0].fields.categories.value[0],'default');
  payload={data:{rates:[],base:{nightly:60}}};response=await invoke();body=await response.json();assert.equal(body.code,'UNEXPECTED_RATES_SCHEMA');
  payload=structuredClone(fixture);payload.data.other[0].nightly='85';response=await invoke();body=await response.json();assert.equal(body.code,'UNEXPECTED_RATE_FIELD_TYPE');
  payload=structuredClone(fixture);payload.data.other[0].start='2027-02-30';response=await invoke();body=await response.json();assert.equal(body.code,'UNEXPECTED_RATE_FIELD_TYPE');
  payload=structuredClone(fixture);payload.data.other[0].future_setting=true;response=await invoke();body=await response.json();assert.equal(body.mapping.allFieldsMapped,false);
  calls=0;response=await invoke('/diagnostics/rates');assert.equal(response.status,401);assert.equal(calls,0);
  payload=fixture;response=await invoke('/diagnostics/rates',true);body=await response.json();assert.equal(body.structure[0].path,'$');
  globalThis.fetch=async()=>{calls++;return new Response(null,{status:302,headers:{Location:'https://untrusted.example/'+env.SYMPL_API_KEY}});};calls=0;
  response=await invoke();body=await response.json();assert.equal(body.code,'UPSTREAM_REDIRECT_DETECTED');assert.equal(calls,1);assert(!JSON.stringify(body).includes('untrusted'));
  assert(!logs.join('').includes(env.SYMPL_API_KEY));assert(!logs.join('').includes(env.DIAGNOSTIC_PASSWORD));
}finally{globalThis.fetch=originalFetch;console.log=originalLog;}
console.log('PASS: confirmed envelope, legacy fields, base weekend, absent/null/zero distinction, safe stable IDs, optional documented fields, schema/type/date failures, unknown-field reporting, protected diagnostics and redirect refusal. Synthetic fixtures only.');
