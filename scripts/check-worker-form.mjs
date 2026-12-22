import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {sendWorkerInquiry,INQUIRY_ENDPOINT} from '../src/scripts/worker-inquiry.ts';
const payload={arrival:'2030-03-01',departure:'2030-03-04',guests:2,name:'Synthetic Guest',email:'guest@example.invalid',phone:'+381600000000',message:'Original message',quoteToken:'signed-display'};
let calls=0;
const send=(status,data)=>sendWorkerInquiry(payload,async(url,options)=>{calls++;assert.equal(url,INQUIRY_ENDPOINT);assert.equal(options.method,'POST');assert.deepEqual(JSON.parse(options.body),payload);assert.equal(options.credentials,'omit');return Response.json(data,{status});});
assert.equal((await send(201,{ok:true,code:'INQUIRY_ACCEPTED',outcome:'accepted'})).kind,'accepted');
for(const code of ['PRICE_CHANGED','QUOTE_EXPIRED','PRICE_CONFIRMATION_REQUIRED'])assert.equal((await send(409,{ok:false,code,outcome:'not_sent',requiresConfirmation:true})).kind,'confirmation');
for(const [status,code] of [[409,'STAY_UNAVAILABLE'],[422,'INVALID_EMAIL'],[503,'RATES_UNAVAILABLE']])assert.equal((await send(status,{ok:false,code,outcome:'not_sent'})).kind,'not_sent');
for(const [status,data] of [[502,{ok:false,outcome:'unknown'}],[200,{ok:true}],[502,{ok:false,outcome:'rejected'}]])assert.equal((await send(status,data)).kind,'uncertain');
assert.equal((await sendWorkerInquiry(payload,async()=>{throw Error('offline');})).kind,'uncertain');
assert.equal((await sendWorkerInquiry(payload,async()=>new Response('invalid'))).kind,'uncertain');
assert.equal((await sendWorkerInquiry(payload,async(_,options)=>new Promise((_,reject)=>options.signal.addEventListener('abort',()=>reject(Error('timeout')))),1)).kind,'uncertain');
assert.equal(calls,10);

// Minimal DOM harness exercises the actual bundled reservation controller, not a copy.
// All fetches are intercepted. No browser or real service is contacted.
class Node {
 constructor(tag='div'){this.tagName=tag;this.children=[];this.dataset={};this.attrs={};this.events={};this.hidden=false;this.disabled=false;this.value='';this.textContent='';this.readOnly=false;this.checked=false;this.validity='';this.tabIndex=-1;}
 append(...nodes){this.children.push(...nodes);}
 replaceChildren(...nodes){this.children=[];for(const node of nodes)this.children.push(...(node.tagName==='fragment'?node.children:[node]));}
 setAttribute(k,v){this.attrs[k]=v;}getAttribute(k){return this.attrs[k]??null;}removeAttribute(k){delete this.attrs[k];}
 setCustomValidity(v){this.validity=v;}reportValidity(){return !this.validity;}focus(){this.focused=true;}remove(){}
 addEventListener(name,fn){(this.events[name]??=[]).push(fn);}
 async emit(name){for(const fn of this.events[name]??[])await fn({target:this,preventDefault(){}});}
 querySelectorAll(selector){const list=this.children.flatMap(c=>[c,...c.querySelectorAll('*')]);if(selector==='*')return list;
  if(selector==='button'||selector==='button:not(:disabled)')return list.filter(n=>n.tagName==='button'&&(!selector.includes(':not')||!n.disabled));
  if(selector==='[data-date]')return list.filter(n=>n.dataset.date);return [];}
 querySelector(selector){return this.querySelectorAll(selector)[0]??null;}
}
function dom(locale){
 const root=new Node(),nodes=new Map();root.dataset={locale,symplLocal:'true'};
 const selectors=['data-calendar-body','data-calendar-month','data-calendar-prev','data-calendar-next','data-calendar-selection','data-arrival','data-departure','data-inquiry-feedback','data-clear-dates','data-pricing-status','data-retry-prices','data-quote-status','data-retry-quote','data-quote-result','data-calendar-quote-summary','data-calendar-quote-total','data-price-adjustment-row','data-price-subtotal-row','data-confirm-price','data-price-confirmation','data-refresh-availability','data-turnstile-widget','data-turnstile-status','data-turnstile-retry'];
 for(const key of selectors)nodes.set(`[${key}]`,new Node(key==='data-calendar-body'?'tbody':'div'));
 for(const key of ['nights','subtotal','total','adjustment-label','adjustment','minimum'])nodes.set(`[data-price-${key}]`,new Node());
 for(const key of ['guests','guest-name','guest-email','guest-phone','guest-message'])nodes.set('#'+key,new Node(key==='guests'?'select':'input'));
 const form=new Node('form'),submit=new Node('button');submit.textContent='Send inquiry';nodes.set('form',form);
 form.querySelector=selector=>selector==='button[type=submit]'?submit:nodes.get(selector)||null;
 const fields=['[data-arrival]','[data-departure]','#guests','#guest-name','#guest-email','#guest-phone','#guest-message','[data-confirm-price]'];
 form.querySelectorAll=()=>fields.map(s=>nodes.get(s));form.reportValidity=()=>fields.every(s=>!nodes.get(s).validity);
 root.querySelector=selector=>nodes.get(selector)||null;root.querySelectorAll=selector=>nodes.get('[data-calendar-body]').querySelectorAll(selector);
 nodes.get('#guests').value='2';for(const [key,val] of [['guest-name',payload.name],['guest-email',payload.email],['guest-phone',payload.phone],['guest-message',payload.message]])nodes.get('#'+key).value=val;
 return {root,nodes,form,submit};
}
const bundled=await build({entryPoints:['src/scripts/reservation.ts'],bundle:true,write:false,format:'esm',platform:'browser',define:{'import.meta.env.DEV':'true'}});
const {mountReservation}=await import('data:text/javascript;base64,'+Buffer.from(bundled.outputFiles[0].text).toString('base64'));
const originalFetch=globalThis.fetch,originalDocument=globalThis.document,originalTurnstile=globalThis.turnstile;
let widgetCount=0,tokenCount=0;const widgets=new Map();
globalThis.turnstile={render(node,options){const id=String(++widgetCount);widgets.set(id,options);queueMicrotask(()=>options.callback('mock-turnstile-'+(++tokenCount)));return id;},reset(id){queueMicrotask(()=>widgets.get(id)?.callback('mock-turnstile-'+(++tokenCount)));},remove(id){widgets.delete(id);}};
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const quote=(a,d,g,total=150)=>({arrival:a,departure:d,guests:g,nights:(Date.parse(d)-Date.parse(a))/86400000,currency:'EUR',subtotal:total,subtotalCents:total*100,total,totalCents:total*100,adjustment:{kind:'none',percent:0,amount:0,amountCents:0},policy:{minimumNights:2}});
let scenario='changed',postCalls=[],hold;
globalThis.document={createElement:tag=>new Node(tag),createDocumentFragment:()=>new Node('fragment'),addEventListener(){},visibilityState:'visible'};
globalThis.fetch=async(url,options={})=>{
 if(options.method==='POST'){
  assert.equal(url,INQUIRY_ENDPOINT);postCalls.push(JSON.parse(options.body));
  if(scenario==='hold')await new Promise(resolve=>{hold=resolve;});
  if(scenario==='unknown')throw Error('offline after sending');
  if(scenario==='unavailable')return Response.json({ok:false,code:'STAY_UNAVAILABLE',outcome:'not_sent'},{status:409});
  if(scenario==='invalid')return Response.json({ok:false,code:'INVALID_PHONE',outcome:'not_sent'},{status:422});
  if(scenario==='service')return Response.json({ok:false,code:'RATES_UNAVAILABLE',outcome:'not_sent'},{status:503});
  if(scenario.startsWith('TURNSTILE_'))return Response.json({ok:false,code:scenario,outcome:'not_sent'},{status:['TURNSTILE_UNAVAILABLE','TURNSTILE_NOT_CONFIGURED'].includes(scenario)?503:403});
  if(['changed','expired'].includes(scenario))return Response.json({ok:false,code:scenario==='changed'?'PRICE_CHANGED':'QUOTE_EXPIRED',outcome:'not_sent',requiresConfirmation:true,quote:quote(payload.arrival,payload.departure,2,180),quoteToken:'signed-confirmation'},{status:409});
  return Response.json({ok:true,code:'INQUIRY_ACCEPTED',outcome:'accepted'},{status:201});
 }
 if(String(url).includes('/calendar/rental/'))return new Response('BEGIN:VCALENDAR\r\nVERSION:2.0\r\nEND:VCALENDAR');
 const address=new URL(url,'https://local.invalid');
 if(address.pathname.endsWith('/calendar-rates')){
  const start=address.searchParams.get('start'),end=address.searchParams.get('end'),prices=[];
  for(let time=Date.parse(start);time<Date.parse(end);time+=86400000)prices.push({date:new Date(time).toISOString().slice(0,10),amount:50,amountCents:5000});
  return Response.json({ok:true,calendar:{start,end,currency:'EUR',prices}});
 }
 assert.ok(address.pathname.endsWith('/quote'));return Response.json({ok:true,quote:quote(address.searchParams.get('arrival'),address.searchParams.get('departure'),Number(address.searchParams.get('guests'))),quoteToken:'signed-display'});
};
async function ready(locale){const ui=dom(locale);mountReservation(ui.root);await sleep(20);ui.nodes.get('[data-arrival]').value=payload.arrival;ui.nodes.get('[data-departure]').value=payload.departure;await ui.nodes.get('[data-departure]').emit('change');await sleep(210);return ui;}
try{
 for(const locale of ['sr','en']){
  for(const mode of ['changed','expired']){
   scenario=mode;postCalls=[];const ui=await ready(locale);await ui.form.emit('submit');
   assert.equal(postCalls.length,1);assert.equal(postCalls[0].quoteToken,'signed-display');assert.equal(postCalls[0].confirmPrice,undefined);assert.equal(postCalls[0].locale,locale);
   assert.ok(postCalls[0].turnstileToken.startsWith('mock-turnstile-'));
   assert.equal(ui.nodes.get('[data-price-confirmation]').hidden,false);assert.ok(ui.nodes.get('[data-price-total]').textContent.includes('180'));
   assert.equal(ui.nodes.get('[data-calendar-quote-total]').textContent,ui.nodes.get('[data-price-total]').textContent);
   assert.equal(ui.nodes.get('#guest-message').value,payload.message);
   await ui.form.emit('submit');assert.equal(postCalls.length,1,'unchecked confirmation never sends');
   ui.nodes.get('[data-confirm-price]').checked=true;scenario='accepted';await ui.form.emit('submit');
   assert.equal(postCalls.length,2);assert.equal(postCalls[1].quoteToken,'signed-confirmation');assert.equal(postCalls[1].confirmPrice,true);assert.equal(postCalls[1].locale,locale);
   assert.notEqual(postCalls[1].turnstileToken,postCalls[0].turnstileToken,'price confirmation requires a fresh security token');
   assert.ok(ui.nodes.get('[data-inquiry-feedback]').textContent.includes(locale==='sr'?'još nije potvrđena':'not yet confirmed'));
   await sleep(210);await ui.form.emit('submit');assert.equal(postCalls.length,2,'accepted duplicate prevented');
  }
  scenario='hold';postCalls=[];const ui=await ready(locale);const sending=ui.form.emit('submit');await sleep(15);assert.equal(ui.submit.disabled,true);await ui.form.emit('submit');assert.equal(postCalls.length,1);hold();await sending;
  scenario='unknown';postCalls=[];const uncertainUI=await ready(locale);await uncertainUI.form.emit('submit');assert.equal(uncertainUI.submit.disabled,true);await uncertainUI.form.emit('submit');await uncertainUI.form.emit('input');assert.equal(postCalls.length,1);assert.equal(uncertainUI.submit.disabled,true);
  scenario='changed';postCalls=[];const changedUI=await ready(locale);await changedUI.form.emit('submit');changedUI.nodes.get('[data-confirm-price]').checked=true;
  changedUI.nodes.get('[data-departure]').value='2030-03-05';await changedUI.nodes.get('[data-departure]').emit('change');assert.equal(changedUI.nodes.get('[data-price-confirmation]').hidden,true);assert.equal(changedUI.nodes.get('[data-confirm-price]').checked,false);await sleep(210);
  scenario='accepted';await changedUI.form.emit('submit');assert.equal(postCalls[1].departure,'2030-03-05');assert.equal(postCalls[1].confirmPrice,undefined);
  for(const mode of ['unavailable','invalid','service']){scenario=mode;postCalls=[];const ui=await ready(locale);await ui.form.emit('submit');assert.equal(postCalls.length,1);assert.equal(ui.nodes.get('[data-inquiry-feedback]').hidden,false);assert.equal(ui.nodes.get('#guest-name').value,payload.name);}
  for(const code of ['TURNSTILE_UNAVAILABLE','TURNSTILE_NOT_CONFIGURED','TURNSTILE_EXPIRED_OR_DUPLICATE','TURNSTILE_REJECTED','TURNSTILE_HOSTNAME_MISMATCH']){
   scenario=code;postCalls=[];const ui=await ready(locale);await ui.form.emit('submit');assert.equal(postCalls.length,1);assert.equal(ui.submit.disabled,false);assert.equal(ui.nodes.get('#guest-name').value,payload.name);
   const text=ui.nodes.get('[data-inquiry-feedback]').textContent;
   if(['TURNSTILE_UNAVAILABLE','TURNSTILE_NOT_CONFIGURED'].includes(code)){assert.ok(text.includes(locale==='sr'?'trenutno nije dostupan':'currently unavailable'));assert.ok(!/istekla|expired/.test(text));}
   else if(code==='TURNSTILE_EXPIRED_OR_DUPLICATE')assert.ok(text.includes(locale==='sr'?'istekla':'expired'));
   else assert.ok(text.includes(locale==='sr'?'nije prihvaćena':'not accepted'));
   await sleep(5);assert.equal(postCalls.length,1,'known security failure never retries POST automatically');
  }
  scenario='accepted';postCalls=[];const securityUI=await ready(locale);const options=[...widgets.values()].at(-1);options['expired-callback']();await securityUI.form.emit('submit');assert.equal(postCalls.length,0,'expired browser token blocks sending');await securityUI.nodes.get('[data-turnstile-retry]').emit('click');await Promise.resolve();await securityUI.form.emit('submit');assert.equal(postCalls.length,1);
 }
 const productionBundle=await build({entryPoints:['src/scripts/reservation.ts'],bundle:true,write:false,format:'esm',platform:'browser',define:{'import.meta.env.DEV':'false'}});
 const production=await import('data:text/javascript;base64,'+Buffer.from(productionBundle.outputFiles[0].text).toString('base64'));
 postCalls=[];const productionUI=dom('sr');production.mountReservation(productionUI.root);await sleep(20);productionUI.nodes.get('[data-arrival]').value=payload.arrival;productionUI.nodes.get('[data-departure]').value=payload.departure;await productionUI.nodes.get('[data-departure]').emit('change');await sleep(210);await productionUI.form.emit('submit');assert.equal(postCalls.length,0,'production sending safeguard remains enabled');
}finally{globalThis.fetch=originalFetch;globalThis.document=originalDocument;globalThis.turnstile=originalTurnstile;}
console.log('PASS: Worker transport and actual SR/EN form controller: tokens, changed/expired quotes, explicit confirmation, shared totals, preserved fields, duplicate click, accepted duplicate, unknown-outcome lock and busy/invalid/offline states. All requests mocked.');
