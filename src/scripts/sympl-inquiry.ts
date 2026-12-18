// Public widget identifiers, not credentials. Local development only.
// Request contract: https://widgets.sympl.cm/inquiry/simple/simple.min.js
// Additional phone/message/guest fields: Sympl Inquiry Widget Advanced Configuration.
export const symplTestRental = {
 account: '1796336077.8256',
 rental: '32877924-310f-4016-87eb-b26824c93a0d-tk2',
 source: 'https://marijanacreator.github.io/car30/ widget',
};
export type InquiryInput = {arrival:string; departure:string; guests:number; name:string; email:string; phone:string; message:string};
function epochNoon(key:string):number {
 if(!/^\d{4}-\d{2}-\d{2}$/.test(key))throw new Error('Invalid date');
 const value=Date.parse(`${key}T12:00:00Z`);
 if(!Number.isFinite(value)||new Date(value).toISOString().slice(0,10)!==key)throw new Error('Invalid date');
 return value/1000;
}
export function inquiryPayload(input:InquiryInput){
 const guest_arrive=epochNoon(input.arrival),guest_depart=epochNoon(input.departure);
 if(guest_depart<=guest_arrive||!Number.isInteger(input.guests)||input.guests<1||input.guests>3)throw new Error('Invalid stay');
 if(!input.name.trim()||!input.email.trim()||!input.phone.trim())throw new Error('Missing guest details');
 return {
  guest_arrive,guest_depart,name:input.name.trim(),email:input.email.trim(),
  num_adults:input.guests,num_child:0,source:symplTestRental.source,
  channel_id:'00000000-0000-0000-0000-000000000000-tokeetwebsite',
  message_txt:input.message.trim()||'I am interested in staying at your rental. Please provide more information.',
  phone:input.phone.trim(),
 };
}
export type InquiryResult = {kind:'accepted'|'rejected'|'uncertain';status:number|null;body:string};
export async function sendInquiry(payload:ReturnType<typeof inquiryPayload>,transport:typeof fetch=fetch,timeout=20000):Promise<InquiryResult>{
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),timeout);
 try{
  const response=await transport(`https://api.tokeet.com/web/inquiry/${symplTestRental.account}/${symplTestRental.rental}`,{
   method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),signal:controller.signal,credentials:'omit',
  });
  const body=await response.text();
  // Match the official widget's HTTP success semantics; don't invent a response schema.
  return {kind:response.ok?'accepted':'rejected',status:response.status,body};
 }catch{return {kind:'uncertain',status:null,body:''};}
 finally{clearTimeout(timer);}
}
