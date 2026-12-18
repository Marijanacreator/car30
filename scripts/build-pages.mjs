import {spawnSync} from 'node:child_process';
import {readdir,readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';

// GitHub project Pages lives under /repository/, while normal hosting uses /.
const base=process.env.PAGES_BASE_PATH || '/';
if(!/^\/(?:[A-Za-z0-9_.-]+\/)?$/.test(base))throw new Error('PAGES_BASE_PATH must be / or /repository-name/.');
const result=spawnSync(process.execPath,['scripts/astro.mjs','build'],{stdio:'inherit'});
if(result.status!==0)process.exit(result.status || 1);
const prefixes=['_astro','images','fonts','sr','en','favicon.svg'];
const rootPath=new RegExp(`(^|[\\s"'\x60(=])\\/(?=(${prefixes.map(x=>x.replace('.','\\.')).join('|')})(?:[\\/"'\x60\\s),?#]|$))`,'gm');
async function prepare(directory){
 for(const entry of await readdir(directory,{withFileTypes:true})){
  const filename=path.join(directory,entry.name);
  if(entry.isDirectory())await prepare(filename);
  else if(/\.(html|css|js)$/.test(entry.name)&&base!=='/'){
   const original=await readFile(filename,'utf8');
   await writeFile(filename,original.replace(rootPath,(_,boundary)=>boundary+base));
  }
 }
}
await prepare('dist');
// Test tools resolve public URLs relative to this mount path, not a nested disk folder.
await writeFile('dist/.pages-base',base);
await writeFile('dist/.nojekyll','');
console.log(`GitHub Pages artifact ready at ${base}`);
