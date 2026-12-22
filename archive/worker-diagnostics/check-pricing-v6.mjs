import assert from 'node:assert/strict';
import worker from './car30-api-v6.mjs';
const originalFetch=globalThis.fetch,originalLog=console.log,logs=[];
console.log=value=>logs.push(value);
const env={SYMPL_API_KEY:'synthetic-private-api-key',DIAGNOSTIC_PASSWORD:'synthetic-private-diagnostic-password'};
let data,calls=0,tests=0;
const reset=()=>{data={data:{base:{nightly:60,weekend:70,minimum:1},other:[],promotion:[]}};};
const standard=(start,end,nightly,extra={})=>({type:'standard',category:'default',key:'internal-'+start,start,end,nightly,minimum:4,...extra});
const transport=async(url,options)=>{calls++;assert.equal(options.redirect,'manual');assert.equal(options.method,'GET');assert.equal(options.headers.Authorization,env.SYMPL_API_KEY);return Response.json(data);};
globalThis.fetch=transport;
const request=async(query,config=env)=>{const response=await worker.fetch(new Request('https://worker.example/quote?'+query),config);return {status:response.status,body:await response.json()};};
const quote=async(arrival,departure,guests=2,config=env)=>request(new URLSearchParams({arrival,departure,guests:String(guests)}).toString(),config);
async function expectCode(query,code,status,config=env){const r=await request(query,config);assert.equal(r.body.code,code);assert.equal(r.status,status);tests++;}
try{
  reset();
  for(const [nights,total,percent] of [[2,150,25],[3,180,0],[6,360,0],[7,378,-10],[13,702,-10],[14,714,-15],[30,1530,-15]]){
    const end=new Date(Date.parse('2027-02-01T12:00:00Z')+nights*86400000).toISOString().slice(0,10);
    const r=await quote('2027-02-01',end);assert.equal(r.status,200);assert.equal(r.body.quote.total,total);assert.equal(r.body.quote.adjustment.percent,percent);assert.equal(r.body.quote.perNight.length,nights);assert.equal(r.body.quote.currency,'EUR');assert(!r.body.quote.perNight.some(n=>n.date===end));tests++;
  }
  // Approved policy ignores the old base weekend value and Sympl minimum.
  data.data.other=[standard('2027-01-01','2027-01-12',85)];
  let r=await quote('2027-01-02','2027-01-04');assert.equal(r.body.quote.total,212.5);assert.equal(r.body.quote.policy.symplStayLimitsApplied,false);tests++;
  reset();r=await quote('2027-01-02','2027-01-04');assert.equal(r.body.quote.total,150);tests++;
  // Crossing two seasons, and crossing a season into the base period.
  data.data.other=[standard('2027-01-01','2027-01-04',80),standard('2027-01-05','2027-01-09',100)];
  const inclusive={...env,SEASON_END_MODE:'inclusive'};
  r=await quote('2027-01-03','2027-01-07',2,inclusive);assert.equal(r.body.quote.subtotal,360);assert.deepEqual(r.body.quote.perNight.map(n=>n.amount),[80,80,100,100]);tests++;
  data.data.other=[standard('2027-01-01','2027-01-04',80)];
  r=await quote('2027-01-03','2027-01-07',2,inclusive);assert.deepEqual(r.body.quote.perNight.map(n=>n.amount),[80,80,60,60]);tests++;
  // No guessing at an unconfirmed seasonal end date.
  await expectCode('arrival=2027-01-03&departure=2027-01-06&guests=2','SEASON_END_SEMANTICS_UNCONFIRMED',409);
  r=await quote('2027-01-01','2027-01-04');assert.equal(r.status,200);tests++;
  r=await quote('2027-01-03','2027-01-06',2,{...env,SEASON_END_MODE:'exclusive'});assert.deepEqual(r.body.quote.perNight.map(n=>n.amount),[80,60,60]);tests++;
  data.data.other.push(standard('2027-01-02','2027-01-08',90));
  await expectCode('arrival=2027-01-02&departure=2027-01-04&guests=2','OVERLAPPING_SEASONAL_TARIFFS',409,inclusive);
  reset();data.data.other=[standard('2027-01-01','2027-01-12',500,{category:'other-channel'})];
  r=await quote('2027-01-02','2027-01-04');assert.equal(r.body.quote.total,150);tests++;
  calls=0;
  for(const [query,code,status] of [
    ['arrival=2027-02-30&departure=2027-03-04&guests=2','INVALID_DATES',400],
    ['arrival=2027-01-03&departure=2027-01-03&guests=2','DEPARTURE_MUST_FOLLOW_ARRIVAL',400],
    ['arrival=2027-01-03&departure=2027-01-02&guests=2','DEPARTURE_MUST_FOLLOW_ARRIVAL',400],
    ['arrival=2027-01-03&departure=2027-01-04&guests=2','MINIMUM_STAY_2_NIGHTS',422],
    ['arrival=2027-01-03&departure=2027-01-05&guests=4','GUESTS_MUST_BE_1_TO_3',422],
    ['arrival=2027-01-03&departure=2027-01-05&guests=0','GUESTS_MUST_BE_1_TO_3',422],
    ['arrival=2027-01-03&departure=2027-01-05&guests=2.5','GUESTS_MUST_BE_1_TO_3',422],
    ['arrival=2027-01-03&departure=2027-01-05','INVALID_QUOTE_PARAMETERS',400],
    ['arrival=2027-01-03&arrival=2027-01-04&departure=2027-01-05&guests=2','INVALID_QUOTE_PARAMETERS',400],
  ])await expectCode(query,code,status);
  assert.equal(calls,0);
  reset();delete data.data.base.nightly;
  await expectCode('arrival=2027-01-03&departure=2027-01-05&guests=2','MISSING_TARIFF_DATA',502);
  reset();data.data.base.nightly=null;
  await expectCode('arrival=2027-01-03&departure=2027-01-05&guests=2','MISSING_TARIFF_DATA',502);
  reset();data.data.base.nightly=0;r=await quote('2027-01-03','2027-01-05');assert.equal(r.body.quote.total,0);tests++;
  reset();data.data.base.nightly=0.01;r=await quote('2027-01-03','2027-01-05');assert.equal(r.body.quote.total,0.03);assert.equal(r.body.quote.adjustment.amount,0.01);tests++;
  reset();data.data.base.nightly=12.345;
  await expectCode('arrival=2027-01-03&departure=2027-01-05&guests=2','UNSUPPORTED_PRICE_PRECISION',502);
  reset();data.data.base.currency='USD';
  await expectCode('arrival=2027-01-03&departure=2027-01-05&guests=2','TARIFF_CURRENCY_CONFLICT',409);
  reset();data.data.promotion=[{type:'promotion',categories:['default'],start:'2027-01-01',end:'2027-01-10',nightly:50}];
  await expectCode('arrival=2027-01-03&departure=2027-01-05&guests=2','PROMOTION_RULES_UNCONFIRMED',409);
  reset();data.data.base.dayspecifics=[{price:70,days:[5,6]}];
  await expectCode('arrival=2027-01-03&departure=2027-01-05&guests=2','DAY_SPECIFIC_RULES_UNCONFIRMED',409);
  reset();data.data.base.additionalFeeAmount=5;
  await expectCode('arrival=2027-01-03&departure=2027-01-05&guests=2','GUEST_SUPPLEMENT_RULES_UNCONFIRMED',409);
  reset();data.data.other=[standard('2027-01-01','2027-01-12',80,{type:'dynamic'})];
  await expectCode('arrival=2027-01-03&departure=2027-01-05&guests=2','UNSUPPORTED_TARIFF_TYPE',409);
  reset();data.data.base.new_rule=true;
  await expectCode('arrival=2027-01-03&departure=2027-01-05&guests=2','UNMAPPED_TARIFF_FIELDS',502);
  reset();r=await quote('2028-02-28','2028-03-01');assert.equal(r.body.quote.nights,2);tests++;
  r=await quote('2027-03-27','2027-03-30');assert.equal(r.body.quote.nights,3);tests++;
  r=await quote('2026-12-31','2027-01-03');assert.equal(r.body.quote.nights,3);tests++;
  globalThis.fetch=async()=>{throw new TypeError('private upstream details');};
  await expectCode('arrival=2027-01-03&departure=2027-01-05&guests=2','UPSTREAM_FETCH_FAILED',502);
  globalThis.fetch=async()=>new Response(null,{status:503});
  await expectCode('arrival=2027-01-03&departure=2027-01-05&guests=2','UPSTREAM_HTTP_ERROR',502);
  globalThis.fetch=async()=>new Response(null,{status:302,headers:{Location:'https://untrusted.example'}});
  await expectCode('arrival=2027-01-03&departure=2027-01-05&guests=2','UPSTREAM_REDIRECT_DETECTED',502);
  globalThis.fetch=async()=>new Response('invalid JSON');
  await expectCode('arrival=2027-01-03&departure=2027-01-05&guests=2','INVALID_JSON',502);
  globalThis.fetch=transport;reset();
  const ratesResponse=await worker.fetch(new Request('https://worker.example/rates'),env);const ratesBody=await ratesResponse.json();assert.equal(ratesBody.tariffs.base.fields.weekend.value,70);assert.equal(ratesBody.rateCount,1);tests++;
  const cors=await worker.fetch(new Request('https://worker.example/quote?arrival=2027-01-03&departure=2027-01-05&guests=2',{headers:{Origin:'https://marijanacreator.github.io'}}),env);assert.equal(cors.headers.get('Access-Control-Allow-Origin'),'https://marijanacreator.github.io');tests++;
  // Owner verified this exact transition in Sympl: the Jan 12 night is seasonal.
  reset();data.data.other=[standard('2026-12-23','2027-01-12',90),standard('2027-01-13','2027-01-31',70)];
  r=await quote('2027-01-11','2027-01-14',2,inclusive);
  assert.equal(r.status,200);assert.equal(r.body.quote.nights,3);assert.equal(r.body.quote.guests,2);
  assert.deepEqual(r.body.quote.perNight.map(n=>[n.date,n.amount]),[['2027-01-11',90],['2027-01-12',90],['2027-01-13',70]]);
  assert.equal(r.body.quote.subtotal,250);assert.equal(r.body.quote.adjustment.percent,0);assert.equal(r.body.quote.total,250);
  assert.equal(r.body.quote.policy.seasonEndMode,'inclusive');tests++;
  const metadata=await worker.fetch(new Request('https://worker.example/rates'),inclusive);
  const metadataBody=await metadata.json();assert.equal(metadataBody.capabilities.dateBoundarySemantics,'inclusive');
  assert.equal(metadataBody.capabilities.dateBoundaryVerification,'owner-tested-inclusive-for-standard-seasonal-rates');tests++;
  assert(!logs.join('').includes(env.SYMPL_API_KEY));assert(!logs.join('').includes('private upstream details'));
}finally{globalThis.fetch=originalFetch;console.log=originalLog;}
console.log(`PASS: ${tests} pricing and endpoint cases. Synthetic responses only; no live inquiries, reservations or deployments.`);

