'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const read=file=>fs.readFileSync(require.resolve('../public/'+file),'utf8');
const html=read('index.html');
test('all workspace destinations have a section, heading and contextual help',()=>{
 const guide=read('guide.js');
 const tabs=[...html.matchAll(/data-page="(\w+)"/g)].map(x=>x[1]);
 assert.equal(tabs.length,6);
 for(const tab of tabs){
   const body=html.split('id="page-'+tab+'"')[1]?.split('</section>')[0];
   assert.ok(body?.includes('<h2>'));
   assert.ok(guide.includes(tab+':['));
 }
 const ids=[...html.matchAll(/ id="([^"]+)"/g)].map(x=>x[1]);
 assert.equal(ids.length,new Set(ids).size);
 for(const id of ['shot','know'])for(const key of ['Search','FilterEmotion','Clear','List','Form'])assert.ok(ids.includes(id+key));
});
test('workspace container tags are balanced',()=>{
 const stack=[];
 for(const [,end,name] of html.matchAll(/<(\/?)(section|div|form|details|main|aside|dialog|nav)\b/g)){
   if(end)assert.equal(stack.pop(),name);else stack.push(name);
 }
 assert.equal(stack.length,0);
});
