import assert from 'node:assert/strict';
import worker from '../worker/car30-api.mjs';
const env={SYMPL_API_KEY:'synthetic-key',SEASON_END_MODE:'inclusive'};
const originalFetch=globalThis.fetch,originalLog=console.log;
let calls=0;console.log=()=>{};
globalThis.fetch=async()=>{calls++;return Response.json({data:{base:{nightly:50,minimum:2},other:[{type:'standard',category:'default',start:'2026-12-23',end:'2027-01-12',nightly:90},{type:'standard',category:'default',start:'2027-01-13',end:'2027-02-28',nightly:70}],promotion:[]}});};
const invoke=async path=>{const response=await worker.fetch(new Request('https://worker.example'+path),env);return {response,body:await response.json()};};
try{
 const result=await invoke('/calendar-rates?start=2027-01-01&end=2027-02-01');assert.equal(result.response.status,200);assert.equal(calls,1);assert.equal(result.body.calendar.prices.length,31);assert.equal(result.body.calendar.prices[11].amount,90);assert.equal(result.body.calendar.prices[12].amount,70);
 const quote=await invoke('/quote?arrival=2027-01-11&departure=2027-01-14&guests=2');assert.equal(quote.body.quote.total,250);assert.deepEqual(quote.body.quote.perNight.map(n=>n.amount),result.body.calendar.prices.slice(10,13).map(n=>n.amount));
 const one=await invoke('/calendar-rates?start=2027-01-12&end=2027-01-13');assert.equal(one.body.calendar.prices.length,1);assert.equal(one.body.calendar.prices[0].amount,90);
 const invalid=await invoke('/calendar-rates?start=2027-01-01&end=2028-01-01');assert.equal(invalid.response.status,400);
 const bad=await invoke('/calendar-rates?start=2027-02-30&end=2027-03-05');assert.equal(bad.response.status,400);
}finally{globalThis.fetch=originalFetch;console.log=originalLog;}
console.log('PASS: calendar and quote share nightly engine, inclusive transition, one upstream GET per month, one-day calendar and invalid ranges.');
