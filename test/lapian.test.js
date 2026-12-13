'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {plan}=require('../lib/lapian');
const match=require('../lib/match');
const data={schema:'lapian/1',title:'无声片',source:'原版',range:[0,2100],status:'complete',precision:'约0.1秒',audio:'未核',summary:'静止',
  shots:[{id:'S1',in_ms:0,out_ms:2100,content:'杯壁',shotSize:'特写',why:'表现等待',evidence:'画面'}],
  knowledge:[{title:'物件计时',emotion:'紧张、平静',desc:'等待',sources:['S1'],prompt:'观察变化'}]};
test('master and standalone files have identical record IDs',()=>{
  const p=plan(data);
  assert.equal(p.rows[0].duration,2.1);
  assert.equal(p.rows[0].id,plan({shots:p.rows}).rows[0].id);
  assert.equal(p.knowledge[0].id,plan(p.knowledge).knowledge[0].id);
  assert.match(p.knowledge[0].desc,/S1@00:00:00.000/);
  assert.ok(match.scoreKnowledge({knowledge:p.knowledge,emotion:'平静'})[0].matched.includes('情绪'));
});
test('invalid times, references, audio and unsupported files fail before insertion',()=>{
  for(const x of [{},[],{...data,schema:'other'},{...data,shots:[...data.shots,...data.shots]},
    {...data,knowledge:[{...data.knowledge[0],sources:['S2']}]},
    {...data,shots:[{...data.shots[0],music:'有音乐'}]},{...data,range:[0,2200]}])assert.throws(()=>plan(x));
  assert.deepEqual(plan({...data,range:[0,2200],status:'partial'}).gaps,[[2100,2200]]);
});
test('deep analysis keeps existing keys and excludes private report from public projection',()=>{
 const d=structuredClone(data);
 d.profile='deep/1';
 d.scenes=[{summary:'等待',shots:['S1']}];
 d.report='作品概况 传播与观众 黄金三秒 角色设计 叙事结构 情绪曲线 镜头语言 剪辑节奏 声音设计 色彩光影 材质风格 道具叙事 创作公式 视频提示词 原创迁移'.split(' ').map(title=>({title,body:'private'}));
 const fill=names=>Object.fromEntries(names.split(' ').map(k=>[k,k]));
 Object.assign(d.shots[0],fill('composition lighting action emotion transition montage'),{detail:fill('psychology alternative reuse prompt')});
 d.knowledge[0].detail=fill('category principle example psychology condition mistake formula transfer camera sound prompt');
 const p=plan(d);
 assert.deepEqual(p.details.map(x=>x.id),[plan(data).rows[0].id,plan(data).knowledge[0].id]);
 assert.deepEqual(p.details[1].data.refs,[p.rows[0].id]);
 assert.ok(!JSON.stringify(p.details).includes('private'));
 assert.equal(p.id,plan(structuredClone(d)).id);
 assert.throws(()=>plan({...d,report:d.report.slice(1)}),/作品概况/);
 assert.throws(()=>plan({...d,scenes:[]}),/场景/);
 delete d.knowledge[0].detail.prompt;assert.throws(()=>plan(d));
});
