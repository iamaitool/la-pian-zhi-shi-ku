'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {params,queryFor}=require('../lib/reads');
test('limited summaries skip binary and long payloads',()=>{
 for(const kind of ['shots','knowledge','history']){
   const q=queryFor(params(kind,{page:'2'}));
   assert.match(q.sql,kind==='history'?/LIMIT 10 OFFSET 10/:/LIMIT 12 OFFSET 12/);
   assert.doesNotMatch(q.sql,/t\.\*|t\.thumb|t\.script|t\.shots|d\.data AS extra/);
 }
 assert.throws(()=>params('constructor',{}));
});
test('bound search across deep fields before pagination',()=>{
 const q=queryFor(params('knowledge',{q:'黄包',em:'温馨',cat:'道具',page:-1}));
 assert.deepEqual(q.args,['黄包','温馨','道具']);
 assert.match(q.sql,/WHERE strpos.*category.*LIMIT 12 OFFSET 0/);
 assert.ok(!q.sql.includes('黄包'));
});
test('summary pages do not truncate full data or keyframes',async()=>{
 const Module=require('node:module'),old=Module._load;
 const env=process.env.DATABASE_URL;delete process.env.DATABASE_URL;
 let store;
 try{
   Module._load=(id,...args)=>id==='@neondatabase/serverless'?{}:old(id,...args);
   store=require('../lib/store');
 }finally{Module._load=old;if(env!==undefined)process.env.DATABASE_URL=env}
 for(let i=0;i<25;i++)await store.create('shots',{id:'s'+i,title:'A',content:'黄包'+i,thumb:'abc',why:'深度'+i});
 const read=page=>store.browse(params('shots',{page,q:'黄包'}));
 const pages=await Promise.all([1,2,3].map(read));
 assert.deepEqual(pages.map(r=>r.items.length),[12,12,1]);
 assert.equal(new Set(pages.flatMap(r=>r.items.map(x=>x.id))).size,25);
 assert.equal(pages[0].items[0].thumb,undefined);
 assert.equal((await store.one('shots','s20')).why,'深度20');
 await store.update('shots','s20',{title:'新名'});
 assert.equal((await store.one('shots','s20')).thumb,'abc');
});
