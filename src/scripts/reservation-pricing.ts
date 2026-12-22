const BASE=import.meta.env?.DEV?'/__pricing':'https://car30-api.marijana-zdravkovic01.workers.dev';
type Price={date:string;amount:number;amountCents:number};
export type Quote={arrival:string;departure:string;guests:number;nights:number;currency:string;subtotal:number;subtotalCents:number;total:number;totalCents:number;adjustment:{kind:string;percent:number;amount:number;amountCents:number};policy:{minimumNights:number};quoteToken?:string;quoteTokenExpiresAt?:number};
export class PricingError extends Error {code:string;constructor(code:string){super(code);this.code=code;}}
export class LatestRequest {
 private sequence=0;private controller:AbortController|null=null;
 cancel(){this.sequence++;this.controller?.abort();this.controller=null;}
 async run<T>(task:(signal:AbortSignal)=>Promise<T>,accept:(value:T)=>void,reject:(error:unknown)=>void){
  this.cancel();const sequence=this.sequence,controller=new AbortController();this.controller=controller;
  try{const value=await task(controller.signal);if(sequence===this.sequence)accept(value);}
  catch(error){if(sequence===this.sequence)reject(error);}
 }
}
async function json(path:string,signal:AbortSignal,transport:typeof fetch=fetch){
 const controller=new AbortController(),abort=()=>controller.abort();signal.addEventListener('abort',abort,{once:true});if(signal.aborted)controller.abort();
 const timer=setTimeout(abort,18000);
 try{
  const response=await transport(BASE+path,{method:'GET',credentials:'omit',cache:'no-store',headers:{Accept:'application/json'},signal:controller.signal});
  const data=await response.json();if(!response.ok||data.ok!==true)throw new PricingError(typeof data.code==='string'?data.code:'PRICING_UNAVAILABLE');return data;
 }finally{clearTimeout(timer);signal.removeEventListener('abort',abort);}
}
const validMoney=(value:unknown,cents:unknown)=>typeof value==='number'&&Number.isFinite(value)&&typeof cents==='number'&&Number.isSafeInteger(cents)&&Math.abs(value*100-cents)<0.00001;
export async function fetchCalendar(start:string,end:string,signal:AbortSignal,transport?:typeof fetch):Promise<{currency:string;prices:Price[]}>{
 const data=(await json('/calendar-rates?'+new URLSearchParams({start,end}),signal,transport)).calendar;
 if(!data||data.start!==start||data.end!==end||data.currency!=='EUR'||!Array.isArray(data.prices))throw new PricingError('INVALID_RESPONSE');
 const expected:number=(Date.parse(end)-Date.parse(start))/86400000;
 if(data.prices.length!==expected)throw new PricingError('INVALID_RESPONSE');
 for(let i=0;i<data.prices.length;i++){
  const row=data.prices[i],key=new Date(Date.parse(start)+i*86400000).toISOString().slice(0,10);
  if(row.date!==key||!validMoney(row.amount,row.amountCents)||row.amount<0)throw new PricingError('INVALID_RESPONSE');
 }
 return data;
}
export function checkedQuote(quote:Quote,arrival:string,departure:string,guests:number):Quote{
 if(!quote||quote.arrival!==arrival||quote.departure!==departure||quote.guests!==guests||quote.currency!=='EUR'||!Number.isInteger(quote.nights)||quote.nights<1||quote.nights!==(Date.parse(departure)-Date.parse(arrival))/86400000||!validMoney(quote.subtotal,quote.subtotalCents)||!validMoney(quote.total,quote.totalCents)||quote.total<0||!quote.adjustment||!validMoney(quote.adjustment.amount,quote.adjustment.amountCents)||!Number.isFinite(quote.adjustment.percent)||!Number.isInteger(quote.policy?.minimumNights)||quote.policy.minimumNights<1)throw new PricingError('INVALID_RESPONSE');
 return quote;
}
export async function fetchQuote(arrival:string,departure:string,guests:number,signal:AbortSignal,transport?:typeof fetch):Promise<Quote>{
 const data=await json('/quote?'+new URLSearchParams({arrival,departure,guests:String(guests)}),signal,transport);
 return {...checkedQuote(data.quote,arrival,departure,guests),quoteToken:typeof data.quoteToken==='string'?data.quoteToken:undefined,quoteTokenExpiresAt:data.quoteTokenExpiresAt};
}
export function mountPricing(root:HTMLElement){
 const sr=root.dataset.locale==='sr',locale=sr?'sr-Latn-RS':'en-GB';
 const money=new Intl.NumberFormat(locale,{style:'currency',currency:'EUR',minimumFractionDigits:0,maximumFractionDigits:2});
 const calendarStatus=root.querySelector<HTMLElement>('[data-pricing-status]')!,calendarRetry=root.querySelector<HTMLButtonElement>('[data-retry-prices]')!;
 const quoteStatus=root.querySelector<HTMLElement>('[data-quote-status]')!,quoteRetry=root.querySelector<HTMLButtonElement>('[data-retry-quote]')!,quoteResult=root.querySelector<HTMLElement>('[data-quote-result]')!;
 const compactSummary=root.querySelector<HTMLElement>('[data-calendar-quote-summary]')!,compactTotal=root.querySelector<HTMLElement>('[data-calendar-quote-total]')!;
 const arrival=root.querySelector<HTMLInputElement>('[data-arrival]')!,departure=root.querySelector<HTMLInputElement>('[data-departure]')!,guests=root.querySelector<HTMLSelectElement>('#guests')!;
 const calendarRequest=new LatestRequest(),quoteRequest=new LatestRequest();
 let monthKey='',priceMap=new Map<string,number>(),activeMonth=new Date(),quoteKey='',quoteTimer:ReturnType<typeof setTimeout>|undefined,validSelection=false,currentQuote:Quote|null=null;
 const field=(key:string)=>root.querySelector<HTMLElement>(`[data-price-${key}]`)!;
 function priceCells(){
  root.querySelectorAll<HTMLButtonElement>('[data-date]').forEach(button=>{
   button.querySelector('.calendar-night-price')?.remove();
   const original=button.dataset.priceBaseLabel||button.getAttribute('aria-label')||'';button.dataset.priceBaseLabel=original;
   const amount=priceMap.get(button.dataset.date!);
   if(amount===undefined||button.dataset.state==='departure'||button.dataset.availability==='busy'||button.dataset.availability==='past'){button.setAttribute('aria-label',original);return;}
   const label=document.createElement('span');label.className='calendar-night-price';label.textContent=money.format(amount);label.setAttribute('aria-hidden','true');button.append(label);
   button.setAttribute('aria-label',`${original}, ${money.format(amount)} ${sr?'po noćenju':'per night'}`);
  });
 }
 function loadCalendar(month:Date,force=false){
  activeMonth=new Date(month);const start=`${month.getFullYear()}-${String(month.getMonth()+1).padStart(2,'0')}-01`;
  if(!force&&start===monthKey){priceCells();return;}
  monthKey=start;priceMap.clear();priceCells();calendarRetry.hidden=true;
  calendarStatus.dataset.pricingState='loading';calendarStatus.textContent=sr?'Učitavanje cena noćenja…':'Loading nightly prices…';
  const next=new Date(month.getFullYear(),month.getMonth()+1,1),end=`${next.getFullYear()}-${String(next.getMonth()+1).padStart(2,'0')}-01`;
  void calendarRequest.run(signal=>fetchCalendar(start,end,signal),data=>{
   priceMap=new Map(data.prices.map(price=>[price.date,price.amount]));priceCells();
   calendarStatus.dataset.pricingState='ready';calendarStatus.textContent=sr?'Cene su po noćenju, pre doplata i popusta za dužinu boravka.':'Nightly prices before length-of-stay surcharges and discounts.';
  },()=>{priceMap.clear();priceCells();calendarStatus.dataset.pricingState='error';calendarStatus.textContent=sr?'Cene trenutno nisu dostupne. Dostupnost termina prikazuje se nezavisno.':'Prices are currently unavailable. Date availability is shown independently.';calendarRetry.hidden=false;});
 }
 function updateQuote(force=false){
  const key=validSelection?`${arrival.value}|${departure.value}|${guests.value}`:'';
  if(!force&&key===quoteKey)return;
  quoteKey=key;currentQuote=null;clearTimeout(quoteTimer);quoteRequest.cancel();quoteResult.hidden=true;quoteRetry.hidden=true;compactSummary.hidden=true;compactTotal.textContent='';
  if(!key){quoteStatus.textContent=sr?'Izaberite dolazak i odlazak za okvirni obračun.':'Select check-in and check-out for an indicative quote.';return;}
  const a=arrival.value,d=departure.value,g=Number(guests.value);
  quoteStatus.textContent=sr?'Obračun cene…':'Calculating your stay…';
  quoteTimer=setTimeout(()=>{void quoteRequest.run(signal=>fetchQuote(a,d,g,signal),quote=>{
   showQuote(quote);
  },error=>{
   quoteResult.hidden=true;
   if(error instanceof PricingError&&error.code==='PUBLIC_QUOTE_RANGE_TOO_LARGE'){quoteStatus.textContent=sr?'Za obračun veoma dugog boravka kontaktirajte nas direktno.':'Please contact us directly for a quote for an extended stay.';quoteRetry.hidden=true;return;}
   quoteStatus.textContent=error instanceof PricingError&&error.code==='MINIMUM_STAY_2_NIGHTS'?(sr?'Za obračun izaberite najmanje dve noći.':'Select at least two nights for a quote.'):(sr?'Cena nije mogla da se obračuna. Pokušajte ponovo.':'The price could not be calculated. Please try again.');
   quoteRetry.hidden=error instanceof PricingError&&error.code==='MINIMUM_STAY_2_NIGHTS';
  });},180);
 }
 function showQuote(quote:Quote){
   currentQuote=quote;
   field('nights').textContent=String(quote.nights);field('subtotal').textContent=money.format(quote.subtotal);field('total').textContent=money.format(quote.total);
   const adjustment=root.querySelector<HTMLElement>('[data-price-adjustment-row]')!;adjustment.hidden=quote.adjustment.kind==='none';
   root.querySelector<HTMLElement>('[data-price-subtotal-row]')!.hidden=adjustment.hidden;
   adjustment.dataset.kind=quote.adjustment.kind;
   field('adjustment-label').textContent=`${quote.adjustment.percent>0?(sr?'Doplata':'Surcharge'):(sr?'Popust':'Discount')} (${Math.abs(quote.adjustment.percent)}%)`;
   field('adjustment').textContent=`${quote.adjustment.percent>0?'+':''}${money.format(quote.adjustment.amount)}`;
   field('minimum').textContent=sr?`Minimalni boravak: ${quote.policy.minimumNights} noćenja.`:`Minimum stay: ${quote.policy.minimumNights} nights.`;
   compactTotal.textContent=money.format(quote.total);compactSummary.hidden=false;
   quoteStatus.textContent='';quoteResult.hidden=false;
 }
 calendarRetry.addEventListener('click',()=>loadCalendar(activeMonth,true));
 quoteRetry.addEventListener('click',()=>updateQuote(true));
 return {getQuote(){return currentQuote;},acceptQuote(quote:Quote){clearTimeout(quoteTimer);quoteRequest.cancel();quoteKey=`${quote.arrival}|${quote.departure}|${quote.guests}`;quoteRetry.hidden=true;showQuote(quote);},render(month:Date,valid:boolean){validSelection=valid;loadCalendar(month);updateQuote();},refresh(){loadCalendar(activeMonth,true);updateQuote(true);}};
}
