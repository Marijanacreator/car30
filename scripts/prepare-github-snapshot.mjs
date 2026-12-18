// Prepares a local manifest only. Does not authenticate, upload, push or deploy.
import {readdir,readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
const excluded=new Set(['node_modules','dist','.astro','.git','test-results','contact-sheet.jpg']);
const files=[];
async function walk(directory=''){
 for(const entry of await readdir(directory||'.',{withFileTypes:true})){
  if(excluded.has(entry.name)||entry.name.startsWith('.env'))continue;
  const name=path.posix.join(directory,entry.name);
  if(entry.isDirectory())await walk(name);
  else if(entry.isFile()){
   const bytes=await readFile(name),sha=createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
   const binary=/\.(woff2?|ttf|webp|png|jpg|jpeg|ico)$/i.test(name);
   const content=bytes.toString(binary?'base64':'utf8');
   if(!binary&&/(?:gh[pousr]_[A-Za-z0-9]{25,}|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----)/.test(content))throw Error('Potential secret: '+name);
   files.push({path:name,sha,size:bytes.length,encoding:binary?'base64':'utf-8',content});
  }
 }
}
await walk();
const artifact=[];
async function dist(directory='dist'){
 for(const entry of await readdir(directory,{withFileTypes:true})){
  const name=path.posix.join(directory,entry.name);
  if(entry.isDirectory())await dist(name);
  else{const bytes=await readFile(name);artifact.push({path:name.slice(5),sha:createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex'),size:bytes.length,encoding:/\.(woff2?|ttf|webp|png|jpg|jpeg|ico)$/i.test(name)?'base64':'utf-8',content:bytes.toString(/\.(woff2?|ttf|webp|png|jpg|jpeg|ico)$/i.test(name)?'base64':'utf8')});}
 }
}
await dist();await mkdir('test-results',{recursive:true});
await writeFile('test-results/github-snapshot.json',JSON.stringify({files,artifact}));
console.log(`Prepared ${files.length} source files and ${artifact.length} build files; excluded environment files, local test results and dependencies.`);
