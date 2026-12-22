import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {securityEnv,securityHeaders,securityToken,turnstileSuccess} from './worker-security-fixture.mjs';
const testingV832=process.argv.includes('--v8.3.2'),testingV831=process.argv.includes('--v8.3.1')||testingV832,testingV83=process.argv.includes('--v8.3')||testingV831;
const {default:worker}=await import(testingV832?'../worker/car30-api-v8.3.2.mjs':testingV831?'../worker/car30-api-v8.3.1.mjs':testingV83?'../worker/car30-api-v8.3.mjs':'../worker/car30-api-v8.2.mjs');
import previous from '../worker/car30-api-v8.1.mjs';
import {INQUIRY_TIMEOUT_MS} from '../src/scripts/worker-inquiry.ts';
const originals={fetch:globalThis.fetch,log:console.log,timer:globalThis.setTimeout};
const env={SYMPL_API_KEY:'synthetic-sympl-key',INQUIRY_CONFIRMATION_SECRET:'synthetic-signing-secret-32-characters-only',SEASON_END_MODE:'inclusive',INQUIRY_SUBMISSION_ENABLED:'true',EMAIL_NOTIFICATION_ENABLED:'true',GUEST_EMAIL_ENABLED:'true',RESEND_API_KEY:'re_synthetic_not_real',EMAIL_FROM:'onboarding@resend.dev',EMAIL_TO:'owner@example.invalid',GUEST_EMAIL_TEST_TO:'guest@example.invalid',...(testingV83?securityEnv:{})};
const ids={owner:'11111111-1111-4111-8111-111111111111',guest:'22222222-2222-4222-8222-222222222222'};
let calls=[],logs=[],modes={},sympl=200,rates,calendar,barrier=[],passed=0;
function reset(){calls=[];logs=[];modes={};sympl=200;rates={data:{base:{nightly:70,minimum:1},other:[],promotion:[]}};calendar='BEGIN:VCALENDAR\r\nVERSION:2.0\r\nEND:VCALENDAR';barrier=[];}
console.log=(...args)=>logs.push(args.join(' '));
globalThis.fetch=async(url,options={})=>{
 const host=new URL(url).hostname;assert.equal(options.redirect,'manual');calls.push({url:String(url),...options});
 if(host==='challenges.cloudflare.com'){assert.ok(testingV83);return turnstileSuccess();}
 if(host==='capi.tokeet.com'){assert.equal(options.method,'GET');assert.equal(options.headers.Authorization,env.SYMPL_API_KEY);return Response.json(rates);}
 if(host==='api.sympl.cm'){assert.equal(options.method,'GET');assert.equal(options.headers.Authorization,undefined);return new Response(calendar);}
 if(host==='api.tokeet.com'){assert.equal(options.method,'POST');assert.equal(options.headers.Authorization,undefined);if(sympl==='network')throw Error('private failure');return new Response('Done.',{status:sympl});}
 assert.equal(String(url),'https://api.resend.com/emails');assert.equal(options.method,'POST');assert.equal(options.headers.Authorization,'Bearer '+env.RESEND_API_KEY);
 const mail=JSON.parse(options.body);assert.equal(mail.to.length,1);const lane=mail.to[0]===env.EMAIL_TO?'owner':'guest',mode=modes[lane]??200;
 if(mode==='network')throw Error('private guest@example.invalid');
 if(mode==='timeout')return new Promise((_,reject)=>options.signal.addEventListener('abort',()=>reject(Error('private timeout')),{once:true}));
 if(mode==='barrier')await new Promise((resolve,reject)=>{options.signal.addEventListener('abort',()=>reject(Error('sequential email calls')),{once:true});barrier.push(resolve);if(barrier.length===2)barrier.forEach(fn=>fn());});
 if(mode==='malformed')return new Response('private guest@example.invalid',{status:200});
 return Response.json(typeof mode==='number'&&mode!==200?{message:'private provider failure'}:{id:ids[lane]},{status:typeof mode==='number'?mode:200});
};
const mails=()=>calls.filter(c=>new URL(c.url).hostname==='api.resend.com').map(c=>JSON.parse(c.body));
const symplCalls=()=>calls.filter(c=>new URL(c.url).hostname==='api.tokeet.com');
async function invoke(path,body,configuration=env,implementation=worker){const response=await implementation.fetch(new Request('https://worker.example'+path,{method:body?'POST':'GET',headers:{Origin:'https://marijanacreator.github.io',...(testingV83?securityHeaders:{}),'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})}),configuration);return {status:response.status,body:await response.json()};}
async function input(locale='sr',departure='2030-01-25'){
 const result=await invoke('/quote?arrival=2030-01-18&departure='+departure+'&guests=2');assert.equal(result.status,200);
 return {arrival:'2030-01-18',departure,guests:2,name:'Sintetički Gost',email:env.GUEST_EMAIL_TEST_TO,phone:'+381600000000',message:'Originalna poruka\nČćšžđ',locale,quoteToken:result.body.quoteToken,...(testingV83?securityToken:{})};
}
function accepted(result){assert.equal(result.status,201);assert.equal(result.body.code,'INQUIRY_ACCEPTED');assert.equal(result.body.outcome,'accepted');assert.equal(result.body.bookingConfirmed,false);assert.equal(result.body.automaticRetryAllowed,false);assert.equal(symplCalls().length,1);}
async function test(name,fn){reset();try{await fn();passed++;originals.log('PASS '+name);}finally{globalThis.setTimeout=originals.timer;}}
try{
 for(const [owner,guest] of [[200,200],[400,200],[200,400],[400,400],['network',200],[200,'network'],['network','network']])await test(`independent email outcomes ${owner}/${guest}`,async()=>{
  modes={owner,guest};const result=await invoke('/inquiry',await input());accepted(result);assert.equal(mails().length,2);
  assert.equal(result.body.emailNotification.status,owner===200?'accepted':owner==='network'?'unknown':'rejected');assert.equal(result.body.guestEmailNotification.status,guest===200?'accepted':guest==='network'?'unknown':'rejected');
  const records=logs.map(x=>JSON.parse(x)).filter(x=>x.stage==='email_notification');assert.equal(records.length,2);assert.deepEqual(records.map(x=>x.recipientType),['owner','guest']);assert.ok(records.every(x=>x.requestId===result.body.requestId));assert.ok(records.every(x=>x.deliveryStatus==='not_confirmed'));
  for(const secret of [env.SYMPL_API_KEY,env.RESEND_API_KEY,env.EMAIL_TO,env.GUEST_EMAIL_TEST_TO,'Sintetički Gost','+381600000000','Originalna poruka']){assert.ok(!logs.join('').includes(secret));assert.ok(!JSON.stringify(result.body).includes(secret));}
 });
 await test('parallel email starts and unchanged request success',async()=>{
  modes={owner:'barrier',guest:'barrier'};globalThis.setTimeout=(fn,ms,...args)=>originals.timer(fn,ms===8000?100:ms,...args);
  const result=await invoke('/inquiry',await input());accepted(result);assert.equal(barrier.length,2);assert.equal(result.body.emailNotification.status,'accepted');assert.equal(result.body.guestEmailNotification.status,'accepted');
 });
 for(const [owner,guest] of [['timeout',200],[200,'timeout'],['timeout','timeout'],['malformed',200],[200,'malformed']])await test(`timeout/unknown independence ${owner}/${guest}`,async()=>{
  modes={owner,guest};globalThis.setTimeout=(fn,ms,...args)=>originals.timer(fn,ms===8000?1:ms,...args);const result=await invoke('/inquiry',await input());accepted(result);assert.equal(mails().length,2);assert.equal(result.body.emailNotification.status,owner===200?'accepted':'unknown');assert.equal(result.body.guestEmailNotification.status,guest===200?'accepted':'unknown');
 });
 for(const locale of ['sr','en'])await test('localized subject, HTML and text '+locale,async()=>{
  const body=await input(locale);const result=await invoke('/inquiry',body);accepted(result);const owner=mails().find(x=>x.to[0]===env.EMAIL_TO),guest=mails().find(x=>x.to[0]===body.email);
  assert.ok(owner.subject.includes('Novi upit'));assert.ok(owner.html.includes('ČAR 30 | REZERVACIJE'));
  const expected=locale==='sr'?['Vaš upit je primljen','Hvala Vam','18.01.2030.','25.01.2030.','Broj noćenja','Broj gostiju','Međuzbir','Popust (10%)','UKUPNO','441,00','Vaša rezervacija još nije potvrđena.','Kontaktiraćemo Vas','Cena je informativna','Apartman ČAR 30']:['We have received your inquiry','Thank you','18 Jan 2030','25 Jan 2030','Nights','Guests','Subtotal','Discount (10%)','TOTAL','441.00','Your reservation is not yet confirmed.','We will contact you','The price is indicative','ČAR 30 Apartment'];
  for(const term of expected){assert.ok(guest.html.includes(term),term+' HTML');assert.ok(guest.text.includes(term),term+' text');}
  assert.ok(guest.html.includes('max-width:560px'));assert.ok(guest.html.includes('width="560"'));assert.ok(guest.html.includes('width="50%"'));assert.ok(guest.html.includes('Kraljevi Čardaci, Kopaonik'));assert.ok(!/<(?:script|img|link|style)\b/i.test(guest.html));assert.ok(!guest.html.includes(env.EMAIL_TO));assert.ok(guest.text.includes(body.message));
  assert.ok(guest.html.includes('mailto:guest@example.invalid'));assert.ok(guest.html.includes('tel:+381600000000'));
  await mkdir('test-results/email-v8.2',{recursive:true});await writeFile(`test-results/email-v8.2/guest-${locale}.html`,guest.html);await writeFile(`test-results/email-v8.2/guest-${locale}.txt`,guest.text);
 });
 for(const locale of ['sr','en'])for(const [departure,label] of [['2030-01-20',locale==='sr'?'Doplata (25%)':'Surcharge (25%)'],['2030-01-21','none']])await test('guest correction and optional message '+locale+'/'+departure,async()=>{
  const body=await input(locale,departure);body.message='';await invoke('/inquiry',body);const mail=mails().find(x=>x.to[0]===body.email);
  if(label==='none'){assert.ok(!mail.html.includes('Doplata ('));assert.ok(!mail.html.includes('Surcharge ('));assert.ok(!mail.html.includes('Popust ('));assert.ok(!mail.html.includes('Discount ('));}else{assert.ok(mail.html.includes(label));assert.ok(mail.text.includes(label));}
  assert.ok(!mail.html.includes(locale==='sr'?'VAŠA PORUKA':'YOUR MESSAGE'));assert.ok(!mail.text.includes(locale==='sr'?'VAŠA PORUKA':'YOUR MESSAGE'));
 });
 await test('legacy omitted locale defaults to Serbian',async()=>{const body=await input();delete body.locale;await invoke('/inquiry',body);assert.ok(mails().find(x=>x.to[0]===body.email).subject.includes('Vaš upit je primljen'));});
 for(const locale of [null,'ru','en-US','SR',false,{},'<script>'])await test('invalid locale rejected '+JSON.stringify(locale),async()=>{const body=await input();body.locale=locale;const result=await invoke('/inquiry',body);assert.equal(result.status,422);assert.equal(result.body.code,'INVALID_LOCALE');assert.equal(symplCalls().length,0);assert.equal(mails().length,0);});
 await test('invalid email rejected before Sympl and both emails',async()=>{const body=await input();body.email='invalid';assert.equal((await invoke('/inquiry',body)).body.code,'INVALID_EMAIL');assert.equal(symplCalls().length,0);assert.equal(mails().length,0);});
 await test('HTML injection escaped in both templates, never controls subject/from/recipient',async()=>{
  const body=await input();body.name='<img src=x onerror="alert(1)"> & \' ';body.message='</p><script>alert("x")</script> &\nČćšžđ';await invoke('/inquiry',body);
  for(const mail of mails()){assert.equal(mail.from,env.EMAIL_FROM);assert.ok(!mail.html.includes('<script>'));assert.ok(!mail.html.includes('<img src=x'));assert.ok(mail.html.includes('&lt;script&gt;'));assert.ok(mail.html.includes('&amp;'));assert.ok(mail.html.includes('<br>Čćšžđ'));assert.ok(mail.text.includes(body.message));assert.ok(!mail.subject.includes('<'));}
  calls=[];assert.equal((await invoke('/inquiry',{...body,html:'arbitrary',to:'other@example.invalid'})).status,400);assert.equal(mails().length,0);
 });
 for(const flag of [undefined,'false',true,'TRUE'])await test('guest flag defaults off '+flag,async()=>{const result=await invoke('/inquiry',await input(),{...env,GUEST_EMAIL_ENABLED:flag});accepted(result);assert.equal(result.body.guestEmailNotification.status,'disabled');assert.equal(mails().length,1);assert.equal(mails()[0].to[0],env.EMAIL_TO);});
 await test('owner disabled does not prevent guest notification',async()=>{const result=await invoke('/inquiry',await input(),{...env,EMAIL_NOTIFICATION_ENABLED:'false'});accepted(result);assert.equal(result.body.emailNotification.status,'disabled');assert.equal(result.body.guestEmailNotification.status,'accepted');assert.equal(mails().length,1);});
 await test('both flags disabled means zero email calls',async()=>{const result=await invoke('/inquiry',await input(),{...env,EMAIL_NOTIFICATION_ENABLED:'false',GUEST_EMAIL_ENABLED:'false'});accepted(result);assert.equal(mails().length,0);});
 for(const testTo of [undefined,'','other@example.invalid','guest@example.invalid,other@example.invalid','Guest@example.invalid'])await test('exact test-recipient restriction '+String(testTo),async()=>{
  const result=await invoke('/inquiry',await input(),{...env,GUEST_EMAIL_TEST_TO:testTo});accepted(result);assert.equal(result.body.guestEmailNotification.code,'GUEST_TEST_RECIPIENT_NOT_ALLOWED');assert.equal(mails().length,1);assert.equal(mails()[0].to[0],env.EMAIL_TO);
 });
 await test('arbitrary guest address is never rewritten to test mailbox',async()=>{const body=await input();body.email='unapproved@example.invalid';const result=await invoke('/inquiry',body);accepted(result);assert.equal(result.body.guestEmailNotification.status,'not_sent');assert.equal(mails().length,1);assert.equal(mails()[0].to[0],env.EMAIL_TO);});
 await test('unsafe legacy mailbox not used as guest recipient',async()=>{const body=await input();body.email='guest?subject=evil@example.invalid';const result=await invoke('/inquiry',body,{...env,GUEST_EMAIL_TEST_TO:body.email});accepted(result);assert.equal(result.body.guestEmailNotification.code,'GUEST_EMAIL_ADDRESS_INVALID');assert.equal(mails().length,1);});
 for(const patch of [{GUEST_EMAIL_MODE:'bad'},{GUEST_EMAIL_MODE:'production'},{GUEST_EMAIL_MODE:'production',GUEST_EMAIL_VERIFIED_DOMAIN:'resend.dev'},{GUEST_EMAIL_MODE:'production',GUEST_EMAIL_VERIFIED_DOMAIN:'car30.example'}])await test('production guest gate fail closed '+JSON.stringify(patch),async()=>{const result=await invoke('/inquiry',await input(),{...env,...patch});accepted(result);assert.equal(result.body.guestEmailNotification.status,'not_sent');assert.equal(mails().length,1);});
 await test('explicit production domain allows validated guest only (simulated verified configuration)',async()=>{const body=await input('en');body.email='approved@example.invalid';const result=await invoke('/inquiry',body,{...env,GUEST_EMAIL_MODE:'production',GUEST_EMAIL_VERIFIED_DOMAIN:'car30.example',EMAIL_FROM:'reservations@car30.example'});accepted(result);assert.equal(result.body.guestEmailNotification.status,'accepted');assert.deepEqual(mails().map(x=>x.to[0]),[env.EMAIL_TO,body.email]);});
 for(const code of [400,500,'network'])await test('Sympl rejection/unknown prevents both emails '+code,async()=>{sympl=code;const result=await invoke('/inquiry',await input());assert.equal(result.status,502);assert.equal(mails().length,0);assert.equal(symplCalls().length,1);});
 await test('busy stay, changed price and disabled inquiry prevent both enabled emails',async()=>{
  const body=await input();calendar='BEGIN:VCALENDAR\r\nVERSION:2.0\r\nBEGIN:VEVENT\r\nDTSTART;VALUE=DATE:20300118\r\nDTEND;VALUE=DATE:20300125\r\nEND:VEVENT\r\nEND:VCALENDAR';assert.equal((await invoke('/inquiry',body)).body.code,'STAY_UNAVAILABLE');
  calendar='BEGIN:VCALENDAR\r\nVERSION:2.0\r\nEND:VCALENDAR';rates.data.base.nightly=80;assert.equal((await invoke('/inquiry',body)).body.code,'PRICE_CHANGED');
  assert.equal((await invoke('/inquiry',body,{...env,INQUIRY_SUBMISSION_ENABLED:'false'})).status,503);assert.equal(mails().length,0);assert.equal(symplCalls().length,0);
 });
 await test('owner design remains identical to stable v8.1 and v8.1 hash preserved',async()=>{
  const body=await input('en');await invoke('/inquiry',body);const current=mails().find(x=>x.to[0]===env.EMAIL_TO);calls=[];const legacy={...body};delete legacy.locale;delete legacy.turnstileToken;await invoke('/inquiry',legacy,env,previous);assert.deepEqual(mails()[0],current);
  assert.equal(createHash('sha256').update(await readFile('worker/car30-api-v8.1.mjs')).digest('hex').toUpperCase(),'B4713F9788B6256E7F9137BC7D1BDEDF8FE8E924C8480AE7C964160466A320E3');
 });
 await test('timeout budget covers sequential upstream checks and parallel email pair',async()=>{assert.ok(INQUIRY_TIMEOUT_MS>=75000);assert.ok(INQUIRY_TIMEOUT_MS>(15000+15000+20000+8000)+10000);});
}finally{globalThis.fetch=originals.fetch;console.log=originals.log;globalThis.setTimeout=originals.timer;}
console.log(`PASS: ${passed} guest/dual-email scenarios; no real inquiries, emails or network calls.`);
