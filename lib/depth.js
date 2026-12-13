'use strict';
function depth(doc,plan,text,check){
  if(doc.profile!=='deep/1')return [];
  check(doc.schema==='lapian/1'&&doc.status==='complete'&&doc.knowledge.length,'深度导入要求完整时间轴和知识卡');
  const labels=new Set();
  check(Array.isArray(doc.report)&&doc.report.length>0,'缺少作品报告');
  for(const part of doc.report){
    text(part?.title,true,160);text(part.body,true,500000);
    check(!labels.has(part.title),'报告章节重复');labels.add(part.title);
  }
  for(const name of '作品概况 传播与观众 黄金三秒 角色设计 叙事结构 情绪曲线 镜头语言 剪辑节奏 声音设计 色彩光影 材质风格 道具叙事 创作公式 视频提示词 原创迁移'.split(' '))check(labels.has(name),'缺少报告章节 '+name);
  check(doc.scenes?.length&&new Set(doc.scenes.flatMap(c=>c.shots)).size===doc.shots.length,'场景未覆盖全部镜头');
  function fields(o,names){
    return Object.fromEntries(names.split(' ').map(k=>[k,text(o?.[k],true)]));
  }
  const links=new Map(doc.shots.map((s,i)=>[s.id,plan.rows[i].id]));
  const result=doc.shots.map((s,i)=>{
    const data=fields(s,'composition lighting action emotion transition montage');
    data.analysis=fields(s.detail,'psychology alternative reuse prompt');
    data.ref=s.id;
    if(s.keyframe){
      check(/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(text(s.keyframe,true,100000)),'关键帧须为 JPEG');
      data.frame=s.keyframe;
    }
    if(Number.isFinite(s.detail.mono_rms_dbfs))data.rms=s.detail.mono_rms_dbfs;
    return {id:plan.rows[i].id,data};
  });
  for(const [i,c] of doc.knowledge.entries()){
    const data=fields(c.detail,'category principle example psychology condition mistake formula transfer camera sound prompt');
    data.refs=c.sources.map(k=>links.get(k));
    result.push({id:plan.knowledge[i].id,data});
  }
  return result;
}
module.exports=depth;
