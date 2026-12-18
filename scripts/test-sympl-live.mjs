// Explicitly invoked only. Not part of npm test or build. Sends ONE real test inquiry.
import {mkdir,writeFile} from 'node:fs/promises';
import {inquiryPayload,sendInquiry} from '../src/scripts/sympl-inquiry.ts';
if(!process.argv.includes('--send'))throw new Error('Use --send to send one synthetic inquiry.');
const marker=`CAR30-LOCAL-TEST-${new Date().toISOString()}`;
const payload=inquiryPayload({arrival:'2026-12-10',departure:'2026-12-12',guests:2,
 name:`TEST ONLY ČAR 30 ${marker}`,email:'inquiry-test@example.com',phone:'+12025550123',
 message:`${marker}. Synthetic integration test, not a reservation. No real guest. Please ignore and do not contact.`});
let headers={};
const result=await sendInquiry(payload,async(url,options)=>{
 const response=await fetch(url,{...options,headers:{...options.headers,Origin:'http://127.0.0.1:4321'}});
 headers={contentType:response.headers.get('content-type'),allowOrigin:response.headers.get('access-control-allow-origin')};
 return response;
});
const report={testedAt:new Date().toISOString(),marker,payload,...result,responseHeaders:headers};
await mkdir('test-results',{recursive:true});
await writeFile('test-results/sympl-live.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report,null,2));
