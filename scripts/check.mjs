import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
const root=path.resolve('dist');
const base=process.env.PAGES_BASE_PATH || (fs.existsSync(path.join(root,'.pages-base'))?fs.readFileSync(path.join(root,'.pages-base'),'utf8').trim():'/');
assert(/^\/(?:[A-Za-z0-9_.-]+\/)?$/.test(base),'valid build mount path');
const pages=['sr/index.html','en/index.html','sr/privacy/index.html','en/privacy/index.html','sr/legal/index.html','en/legal/index.html'];
for(const page of pages){const html=fs.readFileSync(path.join(root,page),'utf8');assert.equal((html.match(/<h1\b/g)||[]).length,1,`${page}: one h1`);assert(html.includes('noindex,nofollow'),`${page}: prototype not indexed`);assert(!/<form[^>]+action=/i.test(html),`${page}: no submission endpoint`);for(const match of html.matchAll(/(?:src|href)="(\/[^"#?]*)"/g)){const url=match[1];const local=base!=='/'&&url.startsWith(base)?url.slice(base.length):url.slice(1);const file=path.join(root,local);assert(fs.existsSync(file),`${page}: missing local asset ${url}`);}if(page.endsWith('index.html')&&page.split('/').length===2){assert(html.includes('data-local-inquiry'));assert(html.includes('data-calendar-body'));assert(!html.includes('widget-placeholder'));assert(html.includes('onsubmit="return false"'));assert(!html.includes('<iframe'),`${page}: no embedded maps`);assert(!html.includes('Lokalni prototip · rezervacije nisu aktivne'));assert(!html.includes('booking.com'));assert(!html.includes('reviews section'));assert(!html.includes('id="location"')); assert(html.includes('application/ld+json'));assert(html.includes('<dialog'));for(const match of html.matchAll(/href="#([^"]+)"/g)){assert(html.includes(`id="${match[1]}"`),`${page}: missing anchor ${match[1]}`);}}}
assert(fs.readFileSync(path.join(root,'robots.txt'),'utf8').includes('Disallow: /'));
assert(fs.readFileSync(path.join(root,'sitemap.xml'),'utf8').includes('<urlset'));
console.log(`PASS: ${pages.length} localized pages, local references, anchors, prototype booking safeguards, metadata, robots and sitemap.`);
for(const locale of ['sr','en']){
 const html=fs.readFileSync(path.join(root,locale,'index.html'),'utf8');
 assert(!html.includes('availability-disclaimer'));assert(!html.includes('inquiry-demo-note'));
 assert(!html.includes('Lokalni test:'));assert(!html.includes('Local test:'));
 assert(html.includes('data-local-inquiry'));assert(html.includes('onsubmit="return false"'));
}
