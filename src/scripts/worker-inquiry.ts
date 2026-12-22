// All price decisions remain on the Worker. No retries and no direct Sympl POST.
export const INQUIRY_ENDPOINT='https://car30-api.marijana-zdravkovic01.workers.dev/inquiry';
export type WorkerInquiry={arrival:string;departure:string;guests:number;name:string;email:string;phone:string;message:string;quoteToken:string;confirmPrice?:boolean;locale?:'sr'|'en';turnstileToken?:string};
export type WorkerResult={kind:'accepted'|'confirmation'|'not_sent'|'uncertain';code:string;data:Record<string,any>};
export const INQUIRY_TIMEOUT_MS=90000;
export async function sendWorkerInquiry(payload:WorkerInquiry,transport:typeof fetch=fetch,timeout=INQUIRY_TIMEOUT_MS):Promise<WorkerResult>{
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),timeout);
 try{
  const response=await transport(INQUIRY_ENDPOINT,{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify(payload),credentials:'omit',redirect:'error',signal:controller.signal});
  const data=await response.json();
  if(response.status===201&&data.ok===true&&data.code==='INQUIRY_ACCEPTED'&&data.outcome==='accepted')return {kind:'accepted',code:data.code,data};
  if(response.status===409&&data.outcome==='not_sent'&&data.requiresConfirmation===true&&['PRICE_CHANGED','QUOTE_EXPIRED','PRICE_CONFIRMATION_REQUIRED'].includes(data.code))return {kind:'confirmation',code:data.code,data};
  if(!response.ok&&data.ok===false&&data.outcome==='not_sent'&&typeof data.code==='string')return {kind:'not_sent',code:data.code,data};
  // Any unknown/malformed response or rejected upstream submission needs human checking.
  return {kind:'uncertain',code:'INQUIRY_OUTCOME_UNKNOWN',data:{}};
 }catch{return {kind:'uncertain',code:'INQUIRY_OUTCOME_UNKNOWN',data:{}};}
 finally{clearTimeout(timer);}
}
