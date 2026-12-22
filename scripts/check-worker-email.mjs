import {securityEnv,securityHeaders,securityToken,turnstileSuccess} from './worker-security-fixture.mjs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
const testingV832=process.argv.includes('--v8.3.2'),testingV831=process.argv.includes('--v8.3.1')||testingV832,testingV83=process.argv.includes('--v8.3')||testingV831,testingV82=process.argv.includes('--v8.2'),testingV81=process.argv.includes('--v8.1')||testingV82||testingV83;
const {default:worker}=await import(testingV832?'../worker/car30-api-v8.3.2.mjs':testingV831?'../worker/car30-api-v8.3.1.mjs':testingV83?'../worker/car30-api-v8.3.mjs':testingV82?'../worker/car30-api-v8.2.mjs':testingV81?'../worker/car30-api-v8.1.mjs':'../worker/car30-api-v8.mjs');
import originalV8 from '../worker/car30-api-v8.mjs';
import previous from '../worker/car30-api-v7.1.mjs';
const originalFetch=globalThis.fetch,originalLog=console.log,originalTimer=globalThis.setTimeout;
const env={SYMPL_API_KEY:'synthetic-sympl-key',INQUIRY_CONFIRMATION_SECRET:'synthetic-signing-key-longer-than-32-chars',SEASON_END_MODE:'inclusive',INQUIRY_SUBMISSION_ENABLED:'true',EMAIL_NOTIFICATION_ENABLED:'true',RESEND_API_KEY:'re_synthetic_only_not_a_real_key',EMAIL_FROM:'onboarding@resend.dev',EMAIL_TO:'owner@example.invalid',...(testingV83?securityEnv:{})};
const providerId='49a3999c-0ce1-4ea6-ab68-afcd6dc2e794';
const rates={data:{base:{nightly:70,minimum:1},other:[],promotion:[]}};
let calls=[],logs=[],sympl=200,email=200,emailBody={id:providerId},quoteRates=rates,calendar='BEGIN:VCALENDAR\r\nVERSION:2.0\r\nEND:VCALENDAR',passed=0;
console.log=(...args)=>logs.push(args.join(' '));
globalThis.fetch=async(url,options={})=>{
 const address=new URL(url);calls.push({url:String(url),...options});assert.equal(options.redirect,'manual');
 if(address.hostname==='challenges.cloudflare.com'){assert.ok(testingV83);return turnstileSuccess();}
 if(address.hostname==='capi.tokeet.com'){assert.equal(options.method,'GET');assert.equal(options.headers.Authorization,env.SYMPL_API_KEY);return Response.json(quoteRates);}
 if(address.hostname==='api.sympl.cm'){assert.equal(options.method,'GET');assert.equal(options.headers.Authorization,undefined);return new Response(calendar);}
 if(address.hostname==='api.tokeet.com'){
  assert.equal(options.method,'POST');assert.equal(options.headers.Authorization,undefined);
  if(sympl==='network')throw Error('private Sympl error');return new Response('Done.',{status:sympl});
 }
 assert.equal(address.href,'https://api.resend.com/emails');assert.equal(options.method,'POST');
 assert.equal(options.headers.Authorization,'Bearer '+env.RESEND_API_KEY);assert.equal(options.credentials,'omit');
 if(email==='network')throw Error('private network owner@example.invalid');
 if(email==='timeout')return new Promise((_,reject)=>options.signal.addEventListener('abort',()=>reject(new DOMException('timeout','AbortError')),{once:true}));
 if(email==='body-timeout')return new Response(new ReadableStream({start(controller){options.signal.addEventListener('abort',()=>controller.error(Error('private body timeout')),{once:true});}}),{status:200});
 if(email==='oversize')return new Response('x'.repeat(17000),{status:200});
 return typeof emailBody==='string'?new Response(emailBody,{status:email}):Response.json(emailBody,{status:email});
};
const emailCalls=()=>calls.filter(c=>c.url==='https://api.resend.com/emails');
const symplCalls=()=>calls.filter(c=>new URL(c.url).hostname==='api.tokeet.com');
async function invoke(path,body,configuration=env,implementation=worker){const response=await implementation.fetch(new Request('https://worker.example'+path,{method:body?'POST':'GET',headers:{Origin:'https://marijanacreator.github.io',...(testingV83?securityHeaders:{}),'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})}),configuration);return {status:response.status,body:await response.json()};}
async function input(departure='2030-01-25'){const q=await invoke('/quote?arrival=2030-01-18&departure='+departure+'&guests=2');assert.equal(q.status,200);return {arrival:'2030-01-18',departure,guests:2,name:'Synthetic <img src=x> " & \'',email:'guest@example.invalid',phone:'+381600000000',message:'Originalna poruka </p><script>alert("x")</script> & \'\nČćšžđ',quoteToken:q.body.quoteToken,...(testingV83?securityToken:{})};}
async function test(name,fn){calls=[];logs=[];sympl=200;email=200;emailBody={id:providerId};quoteRates=structuredClone(rates);calendar='BEGIN:VCALENDAR\r\nVERSION:2.0\r\nEND:VCALENDAR';try{await fn();passed++;originalLog('PASS '+name);}finally{globalThis.setTimeout=originalTimer;}}
const assertAccepted=result=>{assert.equal(result.status,201);assert.equal(result.body.ok,true);assert.equal(result.body.code,'INQUIRY_ACCEPTED');assert.equal(result.body.outcome,'accepted');assert.equal(result.body.bookingConfirmed,false);assert.equal(result.body.automaticRetryAllowed,false);assert.equal(symplCalls().length,1);};
try{
 await test('successful notification follows Sympl; Serbian HTML/text, escaping and 441 EUR final quote',async()=>{
  const body=await input();calls=[];const r=await invoke('/inquiry',body);assertAccepted(r);assert.equal(r.body.quote.total,441);assert.equal(r.body.emailNotification.status,'accepted');assert.equal(r.body.emailNotification.deliveryStatus,'not_confirmed');
  assert.deepEqual(calls.map(c=>new URL(c.url).hostname),[...(testingV83?['challenges.cloudflare.com']:[]),'capi.tokeet.com','api.sympl.cm','api.tokeet.com','api.resend.com']);assert.equal(emailCalls().length,1);
  const mail=JSON.parse(emailCalls()[0].body);assert.equal(mail.from,env.EMAIL_FROM);assert.deepEqual(mail.to,[env.EMAIL_TO]);assert.equal(mail.subject,'ČAR 30 - Novi upit za boravak');
  for(const heading of ['PODACI O GOSTU','DETALJI BORAVKA','OBRAČUN CENE','PORUKA GOSTA']){assert.ok(mail.html.includes(heading));assert.ok(mail.text.includes('=== '+heading+' ==='));}
  for(const text of ['18.01.2030.','25.01.2030.','Broj gostiju','Broj noćenja','Međuzbir','Popust (10%)','UKUPNO','441,00','Upit nije potvrđena rezervacija.','Cena je informativna'])assert.ok(mail.html.includes(text),text);
  assert.ok(!mail.html.includes('<script>'));assert.ok(!mail.html.includes('<img src=x>'));assert.ok(mail.html.includes('&lt;script&gt;'));assert.ok(mail.html.includes('&quot;'));assert.ok(mail.html.includes('&#39;'));assert.ok(mail.html.includes('&amp;'));assert.ok(mail.html.includes('<br>Čćšžđ'));assert.ok(mail.text.endsWith(body.message));
  const output=logs.join('\n');assert.ok(output.includes(providerId));assert.ok(output.includes('"emailStatus":"accepted"'));assert.ok(!JSON.stringify(r.body).includes(providerId));
  for(const secret of [body.name,body.email,body.phone,body.message,env.RESEND_API_KEY,env.SYMPL_API_KEY,env.EMAIL_TO]){assert.ok(!output.includes(secret));assert.ok(!JSON.stringify(r.body).includes(secret));}
 });
 await test('email supports surcharge, no adjustment and optional empty guest message',async()=>{
  let body=await input('2030-01-20');body.message='';let r=await invoke('/inquiry',body);assertAccepted(r);let mail=JSON.parse(emailCalls()[0].body);assert.ok(mail.html.includes('Doplata (25%)'));assert.ok(mail.html.includes('175,00'));assert.ok(mail.html.includes('(Bez dodatne poruke)'));assert.ok(mail.text.includes('(Bez dodatne poruke)'));
  calls=[];body=await input('2030-01-21');r=await invoke('/inquiry',body);assertAccepted(r);mail=JSON.parse(emailCalls()[0].body);assert.ok(!mail.html.includes('Doplata ('));assert.ok(!mail.html.includes('Popust ('));assert.ok(mail.html.includes('210,00'));
 });
 for(const flag of [undefined,'false',false,'TRUE'])await test('disabled notification '+flag,async()=>{const r=await invoke('/inquiry',await input(),{...env,EMAIL_NOTIFICATION_ENABLED:flag});assertAccepted(r);assert.equal(r.body.emailNotification.status,'disabled');assert.equal(emailCalls().length,0);});
 for(const code of [400,401,403,422,429])await test('Resend HTTP '+code+' never fails accepted inquiry or retries',async()=>{email=code;emailBody={message:'private guest@example.invalid',name:'validation_error'};const r=await invoke('/inquiry',await input());assertAccepted(r);assert.equal(r.body.emailNotification.status,'rejected');assert.equal(emailCalls().length,1);assert.ok(!logs.join('').includes('private'));});
 for(const code of [302,408,500,503,'network','oversize'])await test('unknown email outcome '+code,async()=>{email=code;const r=await invoke('/inquiry',await input());assertAccepted(r);assert.equal(r.body.emailNotification.status,'unknown');assert.equal(emailCalls().length,1);});
 for(const mode of ['timeout','body-timeout'])await test('bounded '+mode+' preserves Sympl acceptance',async()=>{
  email=mode;globalThis.setTimeout=(fn,delay,...args)=>originalTimer(fn,delay===8000?1:delay,...args);
  const r=await invoke('/inquiry',await input());assertAccepted(r);assert.equal(r.body.emailNotification.status,'unknown');assert.equal(r.body.emailNotification.code,'EMAIL_TIMEOUT');assert.equal(emailCalls().length,1);
 });
 for(const body of ['not JSON',{}, {id:'owner@example.invalid\nmalicious log value'}])await test('malformed email acceptance response is unknown',async()=>{emailBody=body;const r=await invoke('/inquiry',await input());assertAccepted(r);assert.equal(r.body.emailNotification.status,'unknown');assert.ok(!logs.join('').includes('malicious'));});
 for(const patch of [{RESEND_API_KEY:''},{RESEND_API_KEY:'bad\nkey'},{EMAIL_FROM:'bad\r\nfrom'},{EMAIL_TO:'one@example.invalid,two@example.invalid'},{EMAIL_TO:undefined}])await test('invalid email configuration does not affect inquiry',async()=>{const r=await invoke('/inquiry',await input(),{...env,...patch});assertAccepted(r);assert.equal(r.body.emailNotification.status,'not_sent');assert.equal(emailCalls().length,0);});
 for(const code of [400,500,'network'])await test('Sympl '+code+' never sends email',async()=>{sympl=code;const r=await invoke('/inquiry',await input());assert.equal(r.status,502);assert.equal(emailCalls().length,0);assert.equal(symplCalls().length,1);});
 await test('validation, blocked dates, price confirmation and disabled inquiries never send email',async()=>{
  const body=await input();assert.equal((await invoke('/inquiry',{...body,guests:4})).status,422);
  calendar='BEGIN:VCALENDAR\r\nVERSION:2.0\r\nBEGIN:VEVENT\r\nDTSTART;VALUE=DATE:20300118\r\nDTEND;VALUE=DATE:20300125\r\nEND:VEVENT\r\nEND:VCALENDAR';assert.equal((await invoke('/inquiry',body)).body.code,'STAY_UNAVAILABLE');
  calendar='BEGIN:VCALENDAR\r\nVERSION:2.0\r\nEND:VCALENDAR';quoteRates.data.base.nightly=80;assert.equal((await invoke('/inquiry',body)).body.code,'PRICE_CHANGED');
  assert.equal((await invoke('/inquiry',body,{...env,INQUIRY_SUBMISSION_ENABLED:'false'})).status,503);assert.equal(emailCalls().length,0);assert.equal(symplCalls().length,0);
 });
 await test('GET endpoints unchanged and do not send email',async()=>{
  for(const path of ['/rates','/quote?arrival=2030-01-18&departure=2030-01-25&guests=2','/calendar-rates?start=2030-01-01&end=2030-02-01']){
   const a=await invoke(path),b=await invoke(path,undefined,env,previous);delete a.body.version;delete b.body.version;delete a.body.requestId;delete b.body.requestId;assert.deepEqual(a,b);
  }assert.equal(emailCalls().length,0);
 });
 await test('v7.1 preserved byte for byte',async()=>{assert.equal(createHash('sha256').update(await readFile('worker/car30-api-v7.1.mjs')).digest('hex').toUpperCase(),'10C31B3FABD887D7796DE326BE45968CF25532E4778B50AEFC0F55DB1AECFCEE');});
 if(testingV81){
  await test('v8 preserved byte for byte',async()=>{assert.equal(createHash('sha256').update(await readFile('worker/car30-api-v8.mjs')).digest('hex').toUpperCase(),'F6BC7BBC4CC33C38C94748B76D90E57BCD9B4BE5C83D11EB6EA7748EC9F2446F');});
  if(!testingV82&&!testingV83)await test('only HTML template and version differ from v8',async()=>{
   const normalize=text=>text.replace(/const VERSION = '[^']+';/,"const VERSION = 'comparison';").replace(/function ownerEmail\(input,quote\)\{[\s\S]*?\nconst EMAIL_TIMEOUT_MS=/,'TEMPLATE\nconst EMAIL_TIMEOUT_MS=').replace(/\r\n/g,'\n');
   assert.equal(normalize(await readFile('worker/car30-api-v8.1.mjs','utf8')),normalize(await readFile('worker/car30-api-v8.mjs','utf8')));
  });
  await test('table-only 560px template, safe links, no assets and unchanged plain-text',async()=>{
   const body=await input();body.name='Marko Petrović';body.email='marko+odmor@example.invalid';body.phone='+381 (63) 109-4408';body.message='Dobar dan,\nZanima nas boravak u Vašem apartmanu.\nHvala!';
   await invoke('/inquiry',body);const mail=JSON.parse(emailCalls().at(-1).body);
   assert.ok(mail.html.includes('ČAR 30 | REZERVACIJE'));assert.ok(mail.html.includes('max-width:560px'));assert.ok(mail.html.includes('width="560"'));assert.ok(mail.html.includes('align="center"'));assert.ok(mail.html.includes('table-layout:fixed'));
   assert.ok(!/<(?:main|div|section|img|script|link|style)\b/i.test(mail.html));assert.ok(!/https?:\/\//.test(mail.html));assert.ok(!/\b(?:flex|grid|@import|@font-face)\b/.test(mail.html));assert.ok(mail.html.includes('bgcolor="#F0EBE2"'));assert.ok(mail.html.includes('#365f43'));
   const links=[...mail.html.matchAll(/href="([^"]+)"/g)].map(m=>m[1]);assert.deepEqual(links,['mailto:marko%2Bodmor@example.invalid','tel:+381631094408']);assert.equal(mail.html.match(/width="50%"/g).length,2);
   calls=[];const legacyBody={...body};delete legacyBody.turnstileToken;await invoke('/inquiry',legacyBody,env,originalV8);const before=JSON.parse(emailCalls().at(-1).body);assert.equal(mail.text,before.text);assert.equal(mail.subject,before.subject);assert.equal(mail.from,before.from);assert.deepEqual(mail.to,before.to);
   await mkdir('test-results/email-v8.1',{recursive:true});await writeFile('test-results/email-v8.1/discount.html',mail.html);await writeFile('test-results/email-v8.1/plain-text.txt',mail.text);
  });
  await test('HTML detail rows conditional on adjustment; surcharge and no-correction previews',async()=>{
   for(const [departure,kind] of [['2030-01-20','surcharge'],['2030-01-21','none']]){
    calls=[];const body=await input(departure);body.name='Marko Petrović';body.message='Hvala na informacijama.';await invoke('/inquiry',body);const mail=JSON.parse(emailCalls()[0].body);
    assert.ok(mail.html.includes('UKUPNO'));if(kind==='none'){assert.ok(!mail.html.includes('Međuzbir'));assert.ok(!mail.html.includes('Popust ('));assert.ok(!mail.html.includes('Doplata ('));}else{assert.ok(mail.html.includes('Međuzbir'));assert.equal((mail.html.match(/Doplata \(25%\)/g)||[]).length,2);assert.ok(!mail.html.includes('color:#365f43'));}
    await writeFile(`test-results/email-v8.1/${kind}.html`,mail.html);
   }
  });
  await test('unusual validated guest email stays escaped text, no injected link',async()=>{
   const body=await input();body.email='guest?subject=evil@example.invalid';await invoke('/inquiry',body);const html=JSON.parse(emailCalls()[0].body).html;assert.ok(!html.includes('mailto:'));assert.ok(html.includes('guest?subject=evil@example.invalid'));assert.equal((html.match(/href=/g)||[]).length,1);
  });
 }
}finally{globalThis.fetch=originalFetch;console.log=originalLog;globalThis.setTimeout=originalTimer;}
console.log(`PASS: ${passed} email scenarios; all requests mocked; zero real inquiries or emails.`);
