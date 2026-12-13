'use strict';
const {createHash} = require('node:crypto');
const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
function check(ok, message) {
  if (!ok) throw Object.assign(new Error(message), {status:400});
}
function text(value, required=false, max=60000) {
  if (value === undefined && !required) return '';
  check(typeof value==='string' && value.length<=max && (!required || value.trim()), '文本字段缺失、过长或类型错误');
  return value;
}
function clock(ms) {
  return new Date(ms).toISOString().slice(11,23);
}
function plan(d) {
  check(d && typeof d==='object', '请提供 JSON 文件');
  const master=d.schema==='lapian/1';
  check(master || (!('schema' in d) && (Array.isArray(d) || Array.isArray(d.shots) && !d.knowledge)), '请选择 master.json、shots.json 或 knowledge.json');
  const shots=Array.isArray(d)?[]:d.shots, cards=Array.isArray(d)?d:master?d.knowledge:[];
  check(Array.isArray(shots) && Array.isArray(cards) && shots.length+cards.length>0 && shots.length+cards.length<=20000,'需要 1 至 20000 条记录');
  const ids=new Map(), seen=new Set(), gaps=[];
  let prev, end;
  if(master){
    for(const k of ['title','source','summary','precision','audio']) text(d[k],true,k==='summary'?500000:500);
    check(['complete','partial'].includes(d.status) && Array.isArray(d.range) && d.range.length===2,'缺少范围或完成状态');
    [prev,end]=d.range;
    check(Number.isInteger(prev)&&Number.isInteger(end)&&prev>=0&&prev<end&&end<86400000&&shots.length,'时间范围无效');
    check(['已听','部分','无音轨','信号分析','未核'].includes(d.audio),'音轨状态无效');
  }
  const rows=shots.map((s,i)=>{
    check(s && typeof s==='object','镜头格式错误');
    const r={};
    for(const key of 'shotSize camera composition movement lighting content action emotion dialogue music sfx transition montage why'.split(' ')) r[key]=text(s[key],key==='content'||key==='why');
    if(master){
      const {in_ms:x,out_ms:y}=s;
      text(s.id,true,150);
      check(!ids.has(s.id)&&Number.isInteger(x)&&Number.isInteger(y)&&x>=prev&&x<y&&y<=end,'镜号重复、时间重叠或越界，第 '+(i+1)+' 镜');
      if(x>prev) gaps.push([prev,x]);
      prev=y;
      if(['未核','无音轨'].includes(d.audio)) check(!r.music&&!r.sfx&&(!r.dialogue||/字幕|SRT|OCR/.test(r.dialogue)),'音频依据不足');
      r.title=d.title; r.start=clock(x); r.duration=(y-x)/1000;
      r.why+=' 【'+s.id+' · '+text(s.evidence,true)+' · '+d.precision+'】';
      ids.set(s.id,r.start);
    }else{
      r.title=text(s.title,true,500); r.start=text(s.start,true,20); r.duration=s.duration;
      check(/^\d\d:[0-5]\d:[0-5]\d\.\d{3}$/.test(r.start)&&Number.isFinite(r.duration)&&r.duration>0&&r.duration<86400,'镜头时间格式无效，请使用技能导出的 shots.json');
    }
    r.id='lp_'+digest([r.title,r.start,r.duration,r.content]);
    check(!seen.has(r.id),'文件内镜头重复'); seen.add(r.id);
    return r;
  });
  if(master && prev<end) gaps.push([prev,end]);
  check(!gaps.length||d.status==='partial','完整拉片存在时间缺口');
  function refs(obj){
    check(Array.isArray(obj)&&obj.length>0&&obj.length<=ids.size&&obj.every(id=>ids.has(id)),'引用的镜号不存在');
    return obj;
  }
  if(master){
    check(Array.isArray(d.scenes??[]),'场景格式错误');
    for(const sc of d.scenes??[]) refs(sc?.shots);
  }
  let total=0;
  const knowledge=cards.map(c=>{
    check(c && typeof c==='object','知识卡格式错误');
    const r={tags:c.tags??[]};
    check(Array.isArray(r.tags)&&r.tags.length<=200,'标签格式错误');
    r.tags.forEach(t=>text(t,true,200));
    for(const k of ['title','emotion','scene','rhythm','desc']) r[k]=text(c[k],['title','desc'].includes(k),k==='desc'?500000:500);
    if(master){
      if(c.prompt) r.desc+='\n提示词 · '+text(c.prompt);
      const source=refs(c.sources).map(id=>id+'@'+ids.get(id)).join(', ');
      r.desc+='\n来源 · '+d.title+' '+d.source+' '+source;
    }
    total+=r.desc.length;
    check(total<12000000,'知识卡引用过多，请分段');
    r.id='lp_'+digest([r.title,r.desc]);
    check(!seen.has(r.id),'文件内知识卡重复'); seen.add(r.id);
    return r;
  });
  const result={id:digest([rows,knowledge,master?d:null]),title:master?d.title:rows[0]?.title||'知识卡',status:master?d.status:'独立文件',gaps,rows,knowledge};
  if(d.profile!==undefined)check(d.profile==='deep/1','不支持的分析版本');
  result.details=require('./depth')(d,result,text,check);
  return result;
}
module.exports={plan};
