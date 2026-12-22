import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import path from 'node:path';
const base=process.env.PAGES_BASE_PATH||'/';
async function files(dir){const out=[];for(const entry of await readdir(dir,{withFileTypes:true})){const name=path.join(dir,entry.name);out.push(...entry.isDirectory()?await files(name):[name]);}return out;}
const list=await files('dist');
const textFiles=list.filter(f=>/\.(html|js|css|json|xml|txt)$/.test(f));
let bundle='';
for(const file of textFiles){
 const text=await readFile(file,'utf8');
 for(const term of ['/__pricing','SYMPL_API_KEY','TURNSTILE_SECRET_KEY','DIAGNOSTIC_PASSWORD','RESEND_API_KEY','EMAIL_TO','GUEST_EMAIL_TEST_TO','GUEST_EMAIL_VERIFIED_DOMAIN','capi.tokeet.com','car30-pricing-development','synthetic-private-api-key'])assert(!text.includes(term),`${file}: forbidden development/server marker ${term}`);
 assert(!/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/.test(text),`${file}: private key`);
 if(file.endsWith('.js'))bundle+=text;
}
assert(bundle.includes('https://car30-api.marijana-zdravkovic01.workers.dev'));
assert(bundle.includes('/calendar-rates?'));assert(bundle.includes('/quote?'));
for(const locale of ['sr','en']){
 const html=await readFile(`dist/${locale}/index.html`,'utf8');
 assert(!html.includes('data-sympl-local'));assert(html.includes('onsubmit="return false"'));
 assert(!html.includes('availability-disclaimer'));assert(!html.includes('inquiry-demo-note'));
 if(base!=='/')assert(html.includes(`src="${base}_astro/`));
}
if(base!=='/'){
 await readFile('dist/.nojekyll');
 const allowed=new Set(list.map(f=>path.resolve(f)));
 for(const file of textFiles.filter(f=>f.endsWith('.html'))){
  const html=await readFile(file,'utf8');
  for(const match of html.matchAll(/(?:src|href)="(\/[^"#?]*)"/g)){
   const url=match[1];assert(url.startsWith(base),`${file}: missing Pages prefix: ${url}`);
   let target=path.resolve('dist',url.slice(base.length));
   if(url.endsWith('/'))target=path.join(target,'index.html');
   assert(allowed.has(target),`${file}: missing artifact: ${url}`);
  }
 }
}
console.log(`PASS: production API URLs, no development middleware/server credentials, production form guards, Pages assets (${base}).`);
