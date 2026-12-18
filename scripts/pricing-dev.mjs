// Development-only bridge. Shares the exact Worker v6 calendar function;
// no Sympl key and no duplicate tariff algorithm. Never installed in production.
import {calendarInput,calendarRates} from '../worker/car30-api.mjs';
import {request} from 'node:https';
import {getCACertificates} from 'node:tls';
const BASE='https://car30-api.marijana-zdravkovic01.workers.dev';
// Respect Windows' trusted certificates as well as Node's bundled roots.
// Certificate verification remains enabled; redirects are never followed.
function publicJson(url){
 return new Promise((resolve,reject)=>{
  const req=request(url,{method:'GET',headers:{Accept:'application/json'},ca:[...getCACertificates('system'),...getCACertificates('bundled')]},response=>{
   const chunks=[];let size=0;
   response.on('data',chunk=>{size+=chunk.length;if(size>2000000){response.destroy();reject(Error('Response too large'));}else chunks.push(chunk);});
   response.on('error',reject);
   response.on('end',()=>{try{resolve({status:response.statusCode,data:JSON.parse(Buffer.concat(chunks).toString('utf8'))});}catch{reject(Error('Invalid JSON'));}});
  });
  req.setTimeout(15000,()=>req.destroy(Error('Timeout')));req.on('error',reject);req.end();
 });
}
export function pricingDevelopmentBridge(){
 return {name:'car30-pricing-development',apply:'serve',configureServer(server){
  server.middlewares.use(async(req,res,next)=>{
   const url=new URL(req.url||'/','http://localhost');
   if(!['/__pricing/calendar-rates','/__pricing/quote'].includes(url.pathname))return next();
   res.setHeader('Content-Type','application/json; charset=utf-8');res.setHeader('Cache-Control','no-store');
   if(req.method!=='GET'){res.statusCode=405;res.end(JSON.stringify({ok:false,code:'METHOD_NOT_ALLOWED'}));return;}
   try{
    const calendar=url.pathname.endsWith('/calendar-rates');
    const input=calendar?calendarInput(url):null;
    const upstream=await publicJson(BASE+(calendar?'/rates':'/quote'+url.search));
    const data=upstream.data;
    if(upstream.status<200||upstream.status>=300||data.ok!==true){res.statusCode=upstream.status>=400?upstream.status:502;res.end(JSON.stringify({ok:false,code:data.code||'PRICING_UNAVAILABLE'}));return;}
    if(calendar){
     if(!data.tariffs||!data.mapping)throw Error('Invalid rates');
     const result=calendarRates(input,data,{SEASON_END_MODE:data.capabilities?.dateBoundarySemantics});
     res.end(JSON.stringify({ok:true,calendar:result}));
    }else res.end(JSON.stringify(data));
   }catch(error){res.statusCode=error.status||502;res.end(JSON.stringify({ok:false,code:error.code||'PRICING_UNAVAILABLE'}));}
  });
 }};
}
