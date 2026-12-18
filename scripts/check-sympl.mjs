import assert from 'node:assert/strict';
import {inquiryPayload,sendInquiry} from '../src/scripts/sympl-inquiry.ts';
const input={arrival:'2026-12-10',departure:'2026-12-12',guests:2,name:'TEST ČAR 30',email:'inquiry-test@example.com',phone:'+12025550123',message:'Synthetic integration test only.'};
const payload=inquiryPayload(input);
assert.equal(payload.guest_arrive,Date.UTC(2026,11,10,12)/1000);
assert.equal(payload.guest_depart-payload.guest_arrive,2*86400);
assert.equal(payload.num_adults,2);assert.equal(payload.num_child,0);
assert.equal(payload.phone,input.phone);assert.equal(payload.message_txt,input.message);
assert.throws(()=>inquiryPayload({...input,arrival:'2026-02-30'}));
assert.throws(()=>inquiryPayload({...input,guests:4}));
assert.throws(()=>inquiryPayload({...input,departure:input.arrival}));
let calls=0;
const success=await sendInquiry(payload,async(url,options)=>{
 calls++;assert(url.startsWith('https://api.tokeet.com/web/inquiry/'));
 assert.equal(options.method,'POST');assert.equal(options.headers['Content-Type'],'application/json');
 assert.equal(options.credentials,'omit');assert.deepEqual(JSON.parse(options.body),payload);
 return new Response('',{status:200});
});
assert.equal(success.kind,'accepted');assert.equal(calls,1);
const rejected=await sendInquiry(payload,async()=>new Response('{"error":"test"}',{status:422}));
assert.equal(rejected.kind,'rejected');assert.equal(rejected.status,422);
const network=await sendInquiry(payload,async()=>{throw new TypeError('Network error')});
assert.equal(network.kind,'uncertain');
const timeout=await sendInquiry(payload,async(_url,options)=>new Promise((_resolve,reject)=>{
 options.signal.addEventListener('abort',()=>reject(new Error('Abort')),{once:true});
}),5);
assert.equal(timeout.kind,'uncertain');
console.log('PASS: Sympl payload, UTC dates, HTTP success/rejection, network failure and timeout. No live requests.');
