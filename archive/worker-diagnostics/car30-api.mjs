// Paste this complete JavaScript file into the Cloudflare Worker editor.
// Secrets: SYMPL_API_KEY (existing), DIAGNOSTIC_PASSWORD (temporary).
const VERSION = 'rates-diagnostic-manual-v3';
const ENDPOINT = 'https://capi.tokeet.com/v1/rate/32877924-310f-4016-87eb-b26824c93a0d-tk2?account=1796336077.8256';
const ORIGINS = new Set(['https://marijanacreator.github.io','http://127.0.0.1:4321','http://localhost:4321']);
const FIELDS = ['nightly','minimum','maximum','maxguests','start','end'];
const NUMERIC = new Set(['nightly','minimum','maximum','maxguests','weekly','monthly','weekend','additionalFeeThreshold','additionalFeeAmount','price','threshold','thresholdfee','low_rate','high_rate','low_threshold','high_threshold']);
const KNOWN = new Set([...NUMERIC,...FIELDS,'data','rates','base','base_rate','baseRate','standard','promotion','dynamic','standard_rates','promotional_rates','dynamic_rates','settings','currency','category','categories','type','dayspecifics','days','threshold_type','total','count','limit','skip','sort','pagination','meta','error','code','message','name','id','pkey','rental_id','account','created','updated','created_on','updated_on']);
class Failure extends Error {
  constructor(code,stage,status=502){super(code);this.code=code;this.stage=stage;this.status=status;}
}
function log(requestId,stage,details={}){
  console.log(JSON.stringify({version:VERSION,requestId,stage,...details}));
}
function kind(value){return value===null?'null':Array.isArray(value)?'array':typeof value;}
async function authorized(request,password){
  const header=request.headers.get('Authorization')||'';
  if(!header.startsWith('Basic ')||header.length>4096)return false;
  let supplied;
  try{supplied=atob(header.slice(6));}catch{return false;}
  const digest=async value=>new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)));
  const [a,b]=await Promise.all([digest(supplied),digest('diagnostics:'+password)]);
  let difference=0;for(let i=0;i<a.length;i++)difference|=a[i]^b[i];
  return difference===0;
}
async function readBody(response){
  if(!response.body)throw new Failure('EMPTY_RESPONSE','read_body');
  const reader=response.body.getReader(),decoder=new TextDecoder();let size=0,text='';
  try{
    while(true){
      const {done,value}=await reader.read();if(done)break;
      size+=value.byteLength;
      if(size>2000000){await reader.cancel();throw new Failure('RESPONSE_TOO_LARGE','read_body');}
      text+=decoder.decode(value,{stream:true});
    }
    return text+decoder.decode();
  }finally{reader.releaseLock();}
}
// Preserve the existing /rates diagnostic extraction; this is not the final parser.
function extractRates(payload){
  const rates=[];let visited=0;
  function visit(node,depth=0){
    if(++visited>10000||depth>16)throw new Failure('RESPONSE_STRUCTURE_LIMIT','extract');
    if(node===null||typeof node!=='object')return;
    if(Array.isArray(node)){for(const item of node)visit(item,depth+1);return;}
    if(['nightly','weekly','monthly','weekend'].some(field=>Object.hasOwn(node,field))){
      const rate={};
      for(const field of FIELDS){
        if(!Object.hasOwn(node,field)){rate[field]=null;continue;}
        const value=node[field];
        if(value!==null&&typeof value!=='string'&&!(typeof value==='number'&&Number.isFinite(value)))throw new Failure('UNEXPECTED_RATE_FIELD_TYPE','extract');
        rate[field]=value;
      }
      rate.missingFields=FIELDS.filter(field=>!Object.hasOwn(node,field));rates.push(rate);
    }
    for(const value of Object.values(node))if(value!==null&&typeof value==='object')visit(value,depth+1);
  }
  visit(payload);return rates;
}
// Describe the hierarchy. Never return the raw payload, arbitrary scalar values,
// map identifiers, credentials, names, descriptions, or contact details.
function describe(payload,secrets){
  const rows=[];let visited=0,truncated=false;
  const containsSecret=value=>secrets.some(secret=>secret&&String(value).includes(secret));
  function visit(node,path,field='',depth=0,allowValue=true){
    if(++visited>2000||depth>12){truncated=true;return;}
    const type=kind(node),row={path,type};
    if(type==='object')row.propertyCount=Object.keys(node).length;
    if(type==='array')row.length=node.length;
    if(type==='null')row.value=null;
    else if(allowValue&&NUMERIC.has(field)){
      if(type==='number'&&Number.isFinite(node))row.value=node;
      else if(type==='string'&&/^-?\d{1,12}(?:\.\d{1,8})?$/.test(node)&&!containsSecret(node))row.value=node;
    }else if(allowValue&&['start','end'].includes(field)&&type==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(node)&&!containsSecret(node))row.value=node;
    else if(allowValue&&field==='currency'&&type==='string'&&/^[A-Z]{3}$/.test(node)&&!containsSecret(node))row.value=node;
    else if(allowValue&&['category','categories','type','threshold_type'].includes(field)&&type==='string'&&/^[\p{L}\p{N}_ .-]{1,60}$/u.test(node)&&!containsSecret(node))row.value=node;
    else if(allowValue&&field==='days'&&type==='number'&&Number.isInteger(node)&&node>=0&&node<=6)row.value=node;
    if(type!=='object'&&type!=='array'&&!Object.hasOwn(row,'value'))row.valueOmitted=true;
    rows.push(row);
    if(type==='array'){
      const count=Math.min(node.length,20);if(count<node.length)truncated=true;
      for(let i=0;i<count;i++)visit(node[i],`${path}[${i}]`,field,depth+1,allowValue);
    }else if(type==='object'){
      let index=0;
      for(const [key,value] of Object.entries(node)){
        index++;
        // Unknown ordinary field names are shown; map-like keys are masked.
        const safeName=!containsSecret(key)&&(/^[a-z][a-zA-Z_]{0,39}$/.test(key)||KNOWN.has(key));
        const name=safeName?key:`[map-entry-${index}]`;
        const sensitive=/(?:secret|token|password|authorization|api.?key|email|phone|address|description|message|guest|contact)/i.test(key)&&!['maxguests','additionalFeeThreshold','additionalFeeAmount'].includes(key);
        visit(value,`${path}.${name}`,key,depth+1,allowValue&&!sensitive);
        if(visited>2000)break;
      }
    }
  }
  visit(payload,'$');
  return {structure:rows,truncated,limits:{maxNodes:2000,maxDepth:12,maxItemsPerArray:20},
    interpretation:'Only present properties are listed. Explicit null is preserved. Missing fields are not assigned defaults. Map-entry labels hide original map keys.'};
}
export default {
  async fetch(request,env){
    const requestId=crypto.randomUUID(),started=Date.now(),url=new URL(request.url),origin=request.headers.get('Origin');
    const diagnostic=url.pathname==='/diagnostics/rates';
    const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Request-ID':requestId,'Referrer-Policy':'no-referrer','Vary':'Origin'};
    if(!diagnostic&&origin&&ORIGINS.has(origin))Object.assign(headers,{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'GET, OPTIONS','Access-Control-Allow-Headers':'Accept','Access-Control-Expose-Headers':'X-Request-ID'});
    const reply=(body,status=200)=>new Response(JSON.stringify({version:VERSION,requestId,...body},null,2),{status,headers});
    if(!['/','/rates','/diagnostics/rates'].includes(url.pathname))return reply({ok:false,code:'NOT_FOUND'},404);
    if(origin&&!ORIGINS.has(origin))return reply({ok:false,code:'ORIGIN_NOT_ALLOWED'},403);
    if(!diagnostic&&request.method==='OPTIONS')return new Response(null,{status:204,headers});
    if(request.method!=='GET'){headers.Allow=diagnostic?'GET':'GET, OPTIONS';return reply({ok:false,code:'METHOD_NOT_ALLOWED'},405);}
    if(diagnostic){
      if(typeof env.DIAGNOSTIC_PASSWORD!=='string'||env.DIAGNOSTIC_PASSWORD.length<16)return reply({ok:false,code:'DIAGNOSTICS_NOT_CONFIGURED'},503);
      if(!await authorized(request,env.DIAGNOSTIC_PASSWORD)){
        headers['WWW-Authenticate']='Basic realm="CAR30 temporary diagnostics", charset="UTF-8"';
        return reply({ok:false,code:'DIAGNOSTIC_LOGIN_REQUIRED'},401);
      }
    }
    const view=diagnostic?(url.searchParams.get('view')||'default'):'default';
    if(!['default','page1','page2'].includes(view))return reply({ok:false,code:'INVALID_VIEW'},400);
    const controller=new AbortController();let timer,stage='configuration',upstreamStatus=null;
    try{
      const key=env.SYMPL_API_KEY;
      if(typeof key!=='string'||!key.trim())throw new Failure('MISSING_API_KEY',stage,500);
      if(/[\r\n]/.test(key))throw new Failure('INVALID_API_KEY_FORMAT',stage,500);
      const target=new URL(ENDPOINT);
      if(view!=='default'){target.searchParams.set('limit','1');target.searchParams.set('skip',view==='page1'?'0':'1');target.searchParams.set('sort','1');}
      timer=setTimeout(()=>controller.abort(),15000);stage='upstream_fetch';
      // Do not copy incoming headers, especially diagnostic Basic credentials.
      const response=await fetch(target.href,{method:'GET',headers:{Authorization:key.trim(),Accept:'application/json'},redirect:'manual',signal:controller.signal});
      upstreamStatus=response.status;log(requestId,'upstream_response',{upstreamStatus});stage='upstream_status';
      if([301,302,303,307,308].includes(response.status)){
        log(requestId,'redirect_detected',{upstreamStatus,locationPresent:Boolean(response.headers.get('Location')),followed:false});
        if(response.body)await response.body.cancel();throw new Failure('UPSTREAM_REDIRECT_DETECTED','redirect');
      }
      if(!response.ok){
        if(response.body)await response.body.cancel();
        throw new Failure(({401:'UPSTREAM_UNAUTHORIZED',403:'UPSTREAM_FORBIDDEN',404:'UPSTREAM_NOT_FOUND',429:'UPSTREAM_RATE_LIMITED'})[response.status]||'UPSTREAM_HTTP_ERROR',stage);
      }
      stage='read_body';const text=await readBody(response);clearTimeout(timer);
      if(!text.trim())throw new Failure('EMPTY_RESPONSE',stage);
      stage='parse_json';let payload;try{payload=JSON.parse(text);}catch{throw new Failure('INVALID_JSON',stage);}
      stage='api_response';
      if(payload&&typeof payload==='object'&&!Array.isArray(payload)&&payload.error!=null&&payload.error!==false)throw new Failure('UPSTREAM_API_ERROR',stage);
      if(diagnostic){
        stage='describe';const report=describe(payload,[key,key.trim(),env.DIAGNOSTIC_PASSWORD]);
        log(requestId,'diagnostic_complete',{nodes:report.structure.length,truncated:report.truncated,elapsedMs:Date.now()-started});
        return reply({ok:true,upstreamStatus,view,...report});
      }
      stage='extract';const rates=extractRates(payload);if(!rates.length)throw new Failure('NO_RATE_OBJECTS_RECOGNIZED',stage);
      log(requestId,'complete',{rateCount:rates.length,elapsedMs:Date.now()-started});
      return reply({ok:true,upstreamStatus,rateCount:rates.length,rates});
    }catch(error){
      const failure=error instanceof Failure?error:new Failure(controller.signal.aborted?'UPSTREAM_TIMEOUT':stage==='upstream_fetch'?'UPSTREAM_FETCH_FAILED':'UNEXPECTED_PROCESSING_ERROR',stage,controller.signal.aborted?504:502);
      log(requestId,'failed',{code:failure.code,failedStage:failure.stage,upstreamStatus,elapsedMs:Date.now()-started});
      return reply({ok:false,code:failure.code,stage:failure.stage,upstreamStatus},failure.status);
    }finally{clearTimeout(timer);}
  }
};
