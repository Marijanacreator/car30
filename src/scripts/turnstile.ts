// Public site key only. The private key belongs exclusively to the Worker secret.
export const TURNSTILE_SITE_KEY='0x4AAAAAAG8yldav91BGnHMQ';
export const TURNSTILE_ACTION='car30_inquiry';
type Api={render:(node:HTMLElement,options:Record<string,unknown>)=>string;reset:(id:string)=>void;remove:(id:string)=>void};
const globals=globalThis as typeof globalThis & {turnstile?:Api};
let scriptReady:Promise<Api>|null=null;
function loadApi():Promise<Api>{
 if(globals.turnstile)return Promise.resolve(globals.turnstile);
 if(scriptReady)return scriptReady;
 scriptReady=new Promise<Api>((resolve,reject)=>{
  const script=document.createElement('script');let timer:ReturnType<typeof setTimeout>;
  const done=(error=false)=>{clearTimeout(timer);if(!error&&globals.turnstile)resolve(globals.turnstile);else{script.remove();scriptReady=null;reject(new Error('TURNSTILE_UNAVAILABLE'));}};
  script.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';script.async=true;script.defer=true;
  script.addEventListener('load',()=>done(),{once:true});script.addEventListener('error',()=>done(true),{once:true});
  timer=setTimeout(()=>done(true),12000);document.head.append(script);
 });
 return scriptReady;
}
export function mountTurnstile(root:HTMLElement){
 const sr=root.dataset.locale==='sr',container=root.querySelector<HTMLElement>('[data-turnstile-widget]')!,status=root.querySelector<HTMLElement>('[data-turnstile-status]')!,retry=root.querySelector<HTMLButtonElement>('[data-turnstile-retry]')!;
 let token='',created=0,api:Api|null=null,id:string|null=null,loading=false,size='';
 const clear=()=>{token='';created=0;};
 const waiting=()=>{status.textContent=sr?'Sačekajte bezbednosnu proveru.':'Please wait for the security check.';retry.hidden=true;};
 const failed=()=>{clear();status.textContent=sr?'Bezbednosna provera nije dostupna. Pokušajte ponovo.':'The security check is unavailable. Please try again.';retry.hidden=false;};
 function render(){
  if(!api)return;clear();waiting();size=container.clientWidth>=300?'flexible':'compact';
  try{id=api.render(container,{sitekey:TURNSTILE_SITE_KEY,action:TURNSTILE_ACTION,theme:'light',language:sr?'sr':'en',size,'response-field':false,retry:'never','refresh-expired':'auto','refresh-timeout':'manual',
   callback:(value:string)=>{if(typeof value!=='string'||!value||value.length>2048){failed();return;}token=value;created=Date.now();retry.hidden=true;status.textContent=sr?'Bezbednosna provera je završena.':'Security check completed.';},
   'expired-callback':()=>{clear();waiting();},'timeout-callback':failed,'error-callback':()=>{failed();return true;},
  });}catch{failed();}
 }
 async function start(){if(loading)return;loading=true;waiting();try{api=await loadApi();render();}catch{failed();}finally{loading=false;}}
 function reset(){clear();waiting();if(api&&id!==null){try{api.reset(id);}catch{failed();}}else void start();}
 retry.addEventListener('click',reset);
 const observer=typeof ResizeObserver==='undefined'?null:new ResizeObserver(()=>{
  const next=container.clientWidth>=300?'flexible':'compact';if(api&&id!==null&&next!==size){try{api.remove(id);id=null;render();}catch{failed();}}
 });observer?.observe(container);
 if(typeof window!=='undefined'){
  window.addEventListener('pagehide',()=>{clear();observer?.disconnect();});
  window.addEventListener('pageshow',event=>{if(event.persisted){observer?.observe(container);reset();}});
 }
 void start();
 return {getToken(){if(!created||Date.now()-created>=295000){if(token)reset();return '';}return token;},consume(){clear();},reset};
}
