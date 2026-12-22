import {loadAvailability} from './sympl-availability';
import {addDays,dateKey,fromKey,validStay,turnoverDates,chooseStayDate} from './reservation-dates';
import {sendWorkerInquiry} from './worker-inquiry';
import {mountPricing,checkedQuote} from './reservation-pricing';
import type {Quote} from './reservation-pricing';
import {mountTurnstile} from './turnstile';

const mounted=new WeakSet<HTMLElement>();
export function mountReservation(root:HTMLElement){
 if(mounted.has(root))return;
 mounted.add(root);
 const sr=root.dataset.locale==='sr';
 const locale=sr?'sr-Latn-RS':'en-GB';
 const now=new Date(),today=dateKey(now);
 const minimumMonth=new Date(now.getFullYear(),now.getMonth(),1);
 let month=new Date(minimumMonth);
 let unavailable=new Set<string>();
 let availabilityReady=false,loading=true,availabilityRequest:Promise<boolean>|null=null;
 const body=root.querySelector<HTMLTableSectionElement>('[data-calendar-body]')!;
 const heading=root.querySelector<HTMLElement>('[data-calendar-month]')!;
 const prev=root.querySelector<HTMLButtonElement>('[data-calendar-prev]')!;
 const next=root.querySelector<HTMLButtonElement>('[data-calendar-next]')!;
 const summary=root.querySelector<HTMLElement>('[data-calendar-selection]')!;
 const arrival=root.querySelector<HTMLInputElement>('[data-arrival]')!;
 const departure=root.querySelector<HTMLInputElement>('[data-departure]')!;
 const form=root.querySelector<HTMLFormElement>('form')!;
 const symplLocal=import.meta.env.DEV&&root.dataset.symplLocal==='true';
 const submit=form.querySelector<HTMLButtonElement>('button[type=submit]')!;
 const submitLabel=submit.textContent!;
 let pending=false,lastAccepted='',uncertain=false;
 let confirmation:Quote|null=null;
 const confirmPrice=root.querySelector<HTMLInputElement>('[data-confirm-price]')!;
 const confirmationPanel=root.querySelector<HTMLElement>('[data-price-confirmation]')!;
 function clearConfirmation(){confirmation=null;confirmPrice.checked=false;confirmationPanel.hidden=true;}
 const feedback=root.querySelector<HTMLElement>('[data-inquiry-feedback]')!;
 const clearDates=root.querySelector<HTMLButtonElement>('[data-clear-dates]')!;
 const pricing=mountPricing(root);
 const turnstile=mountTurnstile(root);
 const shortDate=new Intl.DateTimeFormat(locale,{day:'numeric',month:'short'});
 const fullDate=new Intl.DateTimeFormat(locale,{day:'numeric',month:'long',year:'numeric'});
 const invalid=sr?'Izaberite dostupne datume.':'Select available dates.';
 const occupiedPeriod=sr?'Izabrani period obuhvata zauzete noći. Izaberite drugi datum odlaska ili obrišite izabrane datume za novi boravak.':'The selected period includes booked nights. Choose another check-out date or clear the selected dates to start a new stay.';
 let selectionMessage='';
 const available=(key:string)=>availabilityReady&&key>=today&&!unavailable.has(key);
 const selectionValid=()=>availabilityReady&&(!arrival.value||available(arrival.value))&&(!arrival.value||!departure.value||validStay(arrival.value,departure.value,today,unavailable));
 const selected=(key:string)=>!selectionValid()?'':key===arrival.value?'arrival':key===departure.value?'departure':arrival.value&&departure.value&&key>arrival.value&&key<departure.value?'range':'';

 function render(focusKey?:string){
  const turnover=availabilityReady?turnoverDates(unavailable):new Set<string>();
  heading.textContent=new Intl.DateTimeFormat(locale,{month:'long',year:'numeric'}).format(month);
  prev.disabled=month<=minimumMonth;next.disabled=false;
  const offset=(month.getDay()+6)%7;
  const total=new Date(month.getFullYear(),month.getMonth()+1,0).getDate();
  const fragment=document.createDocumentFragment();
  let tabStopSet=false;
  for(let row=0;row<Math.ceil((offset+total)/7);row++){
   const tr=document.createElement('tr');
   for(let col=0;col<7;col++){
    const td=document.createElement('td'),day=row*7+col-offset+1;
    if(day>0&&day<=total){
     const date=new Date(month.getFullYear(),month.getMonth(),day),key=dateKey(date),button=document.createElement('button');
     const checkout=availabilityReady&&Boolean(arrival.value&&key>arrival.value&&validStay(arrival.value,key,today,unavailable));
     button.type='button';button.textContent=String(day);button.dataset.date=key;
     button.dataset.availability=!availabilityReady?'unknown':key<today?'past':unavailable.has(key)?'busy':'available';
     button.disabled=!available(key)&&!checkout;
     const changeover=key>=today&&turnover.has(key);
     if(changeover){
      button.dataset.turnover='true';
      button.title=sr?'Dan odjave / završetka blokade. Moguć je novi dolazak.':'Check-out / end of a blocked period. A new check-in is possible.';
     }
     const state=selected(key);if(state)button.dataset.state=state;
     if(state==='departure'){
      const label=document.createElement('span');label.className='calendar-checkout-label';label.textContent=sr?'Odjava':'Check-out';label.setAttribute('aria-hidden','true');button.append(label);
      button.title=sr?'Datum odlaska - ova noć se ne naplaćuje.':'Check-out date - this night is not charged.';
     }
     button.setAttribute('aria-pressed',String(Boolean(state)));
     const status=!availabilityReady?(sr?'dostupnost nije proverena':'availability not verified'):state==='arrival'?(sr?'dolazak':'check-in'):state==='departure'?(sr?'odlazak':'check-out'):key<today?(sr?'prošli datum':'past date'):button.disabled?(sr?'zauzeta noć':'booked night'):checkout&&unavailable.has(key)?(sr?'samo odlazak':'check-out only'):(sr?'dostupno':'available');
     button.setAttribute('aria-label',`${fullDate.format(date)}, ${status}${state==='departure'?(sr?', ova noć se ne naplaćuje':', this night is not charged'):''}${changeover?(sr?', dan odjave ili završetka blokade, moguć novi dolazak':', check-out or end of blocked period, new check-in possible'):''}`);
     if(key===today)button.setAttribute('aria-current','date');
     button.tabIndex=-1;
     if(!button.disabled&&(!tabStopSet||key===focusKey||(!focusKey&&key===arrival.value))){
      tr.querySelectorAll('button').forEach(b=>b.tabIndex=-1);
      fragment.querySelectorAll('button').forEach(b=>b.tabIndex=-1);
      button.tabIndex=0;tabStopSet=true;
     }
     td.append(button);
    }
    tr.append(td);
   }
   fragment.append(tr);
  }
  body.replaceChildren(fragment);
  arrival.min=today;departure.min=arrival.value?addDays(arrival.value,1):addDays(today,1);
  arrival.removeAttribute('max');departure.removeAttribute('max');
  clearDates.hidden=!arrival.value&&!departure.value;
  if(!availabilityReady){summary.textContent=loading?(sr?'Učitavanje dostupnosti…':'Loading availability…'):(sr?'Dostupnost nije moguće proveriti. Osvežite prikaz ili nas kontaktirajte.':'Availability could not be verified. Refresh or contact us.');}
  else if(selectionMessage){summary.textContent=selectionMessage;}
  else if(!selectionValid()){summary.textContent=invalid;}
  else if(arrival.value&&departure.value){
   const nights=Math.round((fromKey(departure.value).getTime()-fromKey(arrival.value).getTime())/86400000);
   summary.textContent=`${shortDate.format(fromKey(arrival.value))} - ${shortDate.format(fromKey(departure.value))} · ${nights} ${sr?(nights%10===1&&nights%100!==11?'noćenje':'noćenja'):(nights===1?'night':'nights')}`;
  }else summary.textContent=arrival.value?(sr?'Dolazak je označen. Izaberite datum odlaska da označite ceo boravak.':'Check-in is selected. Choose your check-out date to select the entire stay.'):(sr?'Kliknite na slobodan datum dolaska. Precrtane noći su zauzete.':'Click an available check-in date. Crossed-out nights are booked.');
  if(focusKey)body.querySelector<HTMLButtonElement>(`[data-date="${focusKey}"]`)?.focus();
  const valid=Boolean(availabilityReady&&arrival.value&&departure.value&&selectionValid());
  pricing.render(month,valid);
  // Background availability refresh must not replace the quote awaiting consent.
  if(valid&&confirmation&&confirmation.arrival===arrival.value&&confirmation.departure===departure.value&&confirmation.guests===Number(root.querySelector<HTMLSelectElement>('#guests')!.value))pricing.acceptQuote(confirmation);
 }
 function note(text:string){feedback.hidden=false;feedback.textContent=text;}
 function clearFeedback(){selectionMessage='';if(!pending){feedback.hidden=uncertain?false:true;if(!uncertain)feedback.textContent='';submit.disabled=uncertain||!availabilityReady;}arrival.setCustomValidity('');departure.setCustomValidity('');}
 function select(key:string){
  if(!availabilityReady||pending)return;
  clearConfirmation();
  clearFeedback();
  const choice=chooseStayDate(arrival.value,departure.value,key,today,unavailable);
  arrival.value=choice.arrival;departure.value=choice.departure;
  if(choice.blocked)selectionMessage=occupiedPeriod;
  render(key);
 }
 body.addEventListener('click',event=>{const button=(event.target as Element).closest<HTMLButtonElement>('button[data-date]');if(button&&!button.disabled)select(button.dataset.date!);});
 body.addEventListener('keydown',event=>{
  const button=(event.target as Element).closest<HTMLButtonElement>('button[data-date]');if(!button)return;
  const step=({ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7} as Record<string,number>)[event.key];
  if(!step||!availabilityReady||pending)return;event.preventDefault();
  let key=addDays(button.dataset.date!,step);
  for(let i=0;i<370;i++,key=addDays(key,step)){
   const date=fromKey(key),candidate=new Date(date.getFullYear(),date.getMonth(),1);
   if(candidate<minimumMonth||key<today)return;
   const checkout=availabilityReady&&arrival.value&&validStay(arrival.value,key,today,unavailable);
   if(available(key)||checkout){month=candidate;render(key);break;}
  }
 });
 clearDates.addEventListener('click',()=>{if(pending)return;clearConfirmation();arrival.value='';departure.value='';clearFeedback();render();body.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus();});
 prev.addEventListener('click',()=>{month=new Date(month.getFullYear(),month.getMonth()-1,1);render();});
 next.addEventListener('click',()=>{month=new Date(month.getFullYear(),month.getMonth()+1,1);render();});
 function syncFields(){
  clearFeedback();
  if(availabilityReady&&arrival.value&&!available(arrival.value)){arrival.setCustomValidity(invalid);}
  else if(availabilityReady&&arrival.value&&departure.value&&!validStay(arrival.value,departure.value,today,unavailable)){
   const message=validStay(arrival.value,departure.value,today,new Set<string>())?occupiedPeriod:invalid;
   selectionMessage=message;departure.setCustomValidity(message);
  }
  if(arrival.value){const date=fromKey(arrival.value),candidate=new Date(date.getFullYear(),date.getMonth(),1);if(candidate>=minimumMonth)month=candidate;}
  render();
 }
 arrival.addEventListener('change',()=>{clearConfirmation();syncFields();});departure.addEventListener('change',()=>{clearConfirmation();syncFields();});
 root.querySelector('#guests')?.addEventListener('change',()=>{clearConfirmation();render();});
 form.addEventListener('input',()=>{if(!pending&&!uncertain){feedback.hidden=true;submit.disabled=!availabilityReady;}});
 async function refreshAvailability():Promise<boolean>{
  if(availabilityRequest)return availabilityRequest;
  availabilityReady=false;loading=true;submit.disabled=true;render();
  availabilityRequest=(async()=>{
   try{unavailable=await loadAvailability();availabilityReady=true;return true;}
   catch{unavailable=new Set();availabilityReady=false;return false;}
   finally{loading=false;availabilityRequest=null;syncFields();submit.disabled=pending||uncertain||!availabilityReady;}
  })();
  return availabilityRequest;
 }
 root.querySelector('[data-refresh-availability]')?.addEventListener('click',()=>{if(!pending){void refreshAvailability();pricing.refresh();}});
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&!pending)void refreshAvailability();});
 form.addEventListener('submit',async event=>{
  event.preventDefault();
  if(pending||uncertain||!form.reportValidity())return;
  if(!availabilityReady||!validStay(arrival.value,departure.value,today,unavailable)){departure.setCustomValidity(invalid);departure.reportValidity();return;}
  const displayed=confirmation||pricing.getQuote();
  const guests=Number(root.querySelector<HTMLSelectElement>('#guests')!.value);
  if(!displayed?.quoteToken||displayed.arrival!==arrival.value||displayed.departure!==departure.value||displayed.guests!==guests){note(sr?'Sačekajte važeći obračun cene ili ponovite obračun pre slanja.':'Wait for a valid quote or retry the calculation before sending.');return;}
  if(confirmation&&!confirmPrice.checked){note(sr?'Pregledajte novi obračun i potvrdite cenu pre slanja upita.':'Review the updated quote and confirm the price before sending your inquiry.');confirmPrice.focus();return;}
  const turnstileToken=turnstile.getToken();
  if(symplLocal&&!turnstileToken){note(sr?'Sačekajte ili ponovite bezbednosnu proveru pre slanja.':'Wait for or retry the security check before sending.');return;}
  const payload={arrival:arrival.value,departure:departure.value,guests,locale:sr?'sr' as const:'en' as const,name:root.querySelector<HTMLInputElement>('#guest-name')!.value,email:root.querySelector<HTMLInputElement>('#guest-email')!.value,phone:root.querySelector<HTMLInputElement>('#guest-phone')!.value,message:root.querySelector<HTMLTextAreaElement>('#guest-message')!.value,quoteToken:displayed.quoteToken,turnstileToken,...(confirmation?{confirmPrice:true}:{})};
  const fingerprint=JSON.stringify([payload.arrival,payload.departure,payload.guests,payload.name,payload.email,payload.phone,payload.message]);
  if(fingerprint===lastAccepted){note(sr?'Ovaj upit je već poslat.':'This inquiry has already been sent.');return;}
  pending=true;submit.disabled=true;submit.textContent=sr?'Provera dostupnosti…':'Checking availability…';form.setAttribute('aria-busy','true');
  const controls=Array.from(form.querySelectorAll<HTMLInputElement|HTMLSelectElement|HTMLTextAreaElement>('input,select,textarea'));
  controls.forEach(control=>{if('readOnly' in control)control.readOnly=true;});
  root.querySelector<HTMLSelectElement>('#guests')!.disabled=true;
  try{
   if(!await refreshAvailability()){note(sr?'Dostupnost nije moguće proveriti. Upit nije poslat. Pokušajte kasnije ili nas kontaktirajte.':'Availability could not be verified. Your inquiry was not sent. Please try later or contact us.');return;}
   if(!validStay(arrival.value,departure.value,today,unavailable)||!form.reportValidity()){
    note(sr?'Izabrani termin nije dostupan. Izaberite drugi period. Upit nije poslat.':'Your selected dates are unavailable. Please choose another period. Your inquiry was not sent.');return;
   }
   if(!symplLocal){note(sr?'Upit je spreman za pregled. Podaci nisu poslati i rezervacija nije kreirana.':'Your inquiry is ready to preview. No data was sent and no reservation was created.');return;}
   submit.textContent=sr?'Slanje upita…':'Sending inquiry…';note(sr?'Vaš upit se šalje.':'Your inquiry is being sent.');
   turnstile.consume();
   const result=await sendWorkerInquiry(payload);
   if(result.kind!=='uncertain')turnstile.reset();
   feedback.dataset.result=result.kind;
   if(result.kind==='accepted'){
    lastAccepted=fingerprint;
    clearConfirmation();note(sr?'Vaš upit je uspešno primljen. Rezervacija još nije potvrđena.':'Your inquiry has been received successfully. Your reservation is not yet confirmed.');
   }else if(result.kind==='confirmation'){
    try{
     const quote=checkedQuote(result.data.quote,payload.arrival,payload.departure,payload.guests);
     if(typeof result.data.quoteToken!=='string'||!result.data.quoteToken)throw Error();
     confirmation={...quote,quoteToken:result.data.quoteToken,quoteTokenExpiresAt:result.data.quoteTokenExpiresAt};
     pricing.acceptQuote(confirmation);confirmPrice.checked=false;confirmationPanel.hidden=false;
     note(sr?'Cena je ažurirana ili je prethodni obračun istekao. Pregledajte novi obračun, potvrdite cenu i ponovo kliknite „Pošaljite upit“. Upit još nije poslat.':'The price has been updated or your previous quote has expired. Review the new quote, confirm the price, then click “Send inquiry” again. Your inquiry has not been sent.');
     confirmPrice.focus();
    }catch{clearConfirmation();note(sr?'Novi obračun nije moguće proveriti. Ponovite obračun. Upit nije poslat.':'The updated quote could not be verified. Retry the calculation. Your inquiry was not sent.');}
   }else if(result.kind==='uncertain'){
    uncertain=true;note(sr?'Nije moguće potvrditi da li je upit primljen. Slanje je zaustavljeno da se upit ne bi duplirao. Proverite sa domaćinom pre novog pokušaja.':'We could not confirm whether your inquiry was received. Sending is paused to avoid duplicates. Please check with the host before trying again.');
   }else{
    const code=result.code;
    if(code==='TURNSTILE_UNAVAILABLE'||code==='TURNSTILE_NOT_CONFIGURED')note(sr?'Servis za bezbednosnu proveru trenutno nije dostupan. Upit nije poslat. Pokušajte kasnije ili nas kontaktirajte.':'The security verification service is currently unavailable. Your inquiry was not sent. Please try later or contact us.');
    else if(code==='TURNSTILE_EXPIRED_OR_DUPLICATE')note(sr?'Bezbednosna provera je istekla ili je već iskorišćena. Ponovite proveru pre slanja. Upit nije poslat.':'The security check expired or was already used. Complete a new check before sending. Your inquiry was not sent.');
    else if(code.startsWith('TURNSTILE_')||code==='INVALID_TURNSTILETOKEN')note(sr?'Bezbednosna provera nije prihvaćena. Ponovite proveru i pokušajte ponovo. Upit nije poslat.':'The security check was not accepted. Complete a new check and try again. Your inquiry was not sent.');
    else if(code==='RATE_LIMITED')note(sr?'Previše pokušaja u kratkom periodu. Sačekajte minut pre novog pokušaja. Upit nije poslat.':'Too many attempts in a short period. Wait a minute before trying again. Your inquiry was not sent.');
    else if(code==='INQUIRY_BODY_TIMEOUT')note(sr?'Zahtev nije u celosti primljen. Pokušajte ponovo. Upit nije poslat.':'The complete request was not received. Please try again. Your inquiry was not sent.');
    else if(code==='STAY_UNAVAILABLE'){clearConfirmation();note(sr?'Izabrani termin više nije dostupan. Izaberite drugi period. Upit nije poslat.':'Your selected dates are no longer available. Choose another stay. Your inquiry was not sent.');}
    else if(code==='INVALID_QUOTE_TOKEN'){clearConfirmation();pricing.refresh();note(sr?'Ponovite obračun cene pre slanja. Upit nije poslat.':'Refresh the quote before sending. Your inquiry was not sent.');}
    else if(/^(INVALID_|GUESTS_|MINIMUM_|ARRIVAL_|UNKNOWN_|INQUIRY_TOO_LARGE)/.test(code))note(sr?'Proverite kontakt podatke, datume i broj gostiju. Minimalni boravak je dve noći, za najviše tri gosta. Upit nije poslat.':'Check your contact details, dates and guest count. The minimum stay is two nights, for up to three guests. Your inquiry was not sent.');
    else note(sr?'Servis trenutno nije dostupan. Upit nije poslat. Pokušajte kasnije ili nas kontaktirajte.':'The service is currently unavailable. Your inquiry was not sent. Please try later or contact us.');
   }
  }finally{pending=false;controls.forEach(control=>{if('readOnly' in control)control.readOnly=false;});root.querySelector<HTMLSelectElement>('#guests')!.disabled=false;form.removeAttribute('aria-busy');submit.textContent=submitLabel;submit.disabled=uncertain||!availabilityReady;}
 });
 render();
 void refreshAvailability();
}
