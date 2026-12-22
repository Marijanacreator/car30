import assert from 'node:assert/strict';
import {mountTurnstile} from '../src/scripts/turnstile.ts';
const saved={document:globalThis.document,turnstile:globalThis.turnstile,ResizeObserver:globalThis.ResizeObserver};
let options,resize,removed=0,resets=0,script;
const tick=()=>new Promise(resolve=>setTimeout(resolve,0));
function root(locale,width){
 const events={};const container={clientWidth:width},status={textContent:''},retry={hidden:true,addEventListener(name,fn){events[name]=fn;}};
 return {dataset:{locale},container,status,retry,events,querySelector(selector){return selector.includes('widget')?container:selector.includes('status')?status:retry;}};
}
globalThis.ResizeObserver=class{constructor(fn){resize=fn;}observe(){}disconnect(){}};
try{
 // No real script, browser or external requests are used.
 globalThis.document={createElement(){const listeners={};return {addEventListener(name,fn){listeners[name]=fn;},remove(){},listeners};},head:{append(value){script=value;queueMicrotask(()=>value.listeners.error());}}};
 delete globalThis.turnstile;
 const loadFailure=root('sr',280),failed=mountTurnstile(loadFailure);await tick();
 assert.equal(failed.getToken(),'');assert.equal(loadFailure.retry.hidden,false);assert.match(loadFailure.status.textContent,/nije dostupna/);
 assert.equal(script.src,'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit');
 globalThis.turnstile={render(node,value){options=value;return 'widget';},reset(){resets++;},remove(){removed++;}};
 loadFailure.events.click();await tick();assert.equal(options.size,'compact');assert.equal(options.language,'sr');
 assert.equal(options.action,'car30_inquiry');assert.equal(options['response-field'],false);
 options.callback('fresh-token');assert.equal(failed.getToken(),'fresh-token');failed.consume();assert.equal(failed.getToken(),'');
 options.callback('another-token');options['expired-callback']();assert.equal(failed.getToken(),'');
 options['error-callback']();assert.equal(loadFailure.retry.hidden,false);assert.equal(failed.getToken(),'');
 failed.reset();assert.equal(resets,1);
 loadFailure.container.clientWidth=310;resize();assert.equal(removed,1);assert.equal(options.size,'flexible');
 options.callback('token-before-resize');loadFailure.container.clientWidth=250;resize();assert.equal(failed.getToken(),'');assert.equal(options.size,'compact');
 const english=root('en',350);mountTurnstile(english);await tick();assert.equal(options.language,'en');
 options['timeout-callback']();assert.match(english.status.textContent,/unavailable/);assert.equal(english.retry.hidden,false);
 options.callback('x'.repeat(2049));assert.equal(english.retry.hidden,false);
 console.log('PASS: Turnstile loader failure/retry, SR/EN, compact/flexible resizing, token consumption/expiry/error/timeout; zero network calls.');
}finally{for(const [key,value] of Object.entries(saved)){if(value===undefined)delete globalThis[key];else globalThis[key]=value;}}
