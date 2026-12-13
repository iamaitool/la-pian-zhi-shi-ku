'use strict';
const tables={shots:'shots',knowledge:'knowledge_items',history:'storyboards'};
function params(kind,query){
  if(!Object.hasOwn(tables,kind))throw Object.assign(Error('记录类型错误'),{status:400});
  const val=k=>String(query[k]||'').trim().slice(0,500);
  const page=Math.min(1000000,Math.max(1,parseInt(query.page,10)||1));
  return {table:tables[kind],page,size:kind==='history'?10:12,q:val('q'),em:val('em'),cat:val('cat')};
}
function queryFor(p){
  const shot=p.table==='shots',history=p.table==='storyboards';
  const base=history?'t.id,t.created_at,t.lines,t.emotion,t.scene':
    shot?"t.id,t.title,t.start,t.duration,t.shot_size,t.created_at,left(t.content,160) AS preview,coalesce(nullif(t.emotion,''),d.data->>'emotion','') AS emotion":
    "t.id,t.title,t.created_at,t.emotion,t.scene,t.rhythm,d.data->>'category' AS category,left(t.description,150) AS preview";
  const from=' FROM '+p.table+' t'+(history?'':' LEFT JOIN lapian_details d ON d.id=t.id');
  const args=[],where=[];
  function bind(x){args.push(x);return '$'+args.length}
  if(!history){
    if(p.q){
      const fields=shot?'t.title,t.start,t.shot_size,t.camera,t.composition,t.movement,t.lighting,t.content,t.action,t.emotion,t.dialogue,t.music,t.sfx,t.transition,t.montage,t.why':'t.title,t.description,t.scene,t.rhythm,t.emotion,t.tags';
      where.push("strpos(lower(concat_ws(' ',"+fields+",(d.data-'frame'-'refs')::text)),lower("+bind(p.q)+"::text))>0");
    }
    if(p.em)where.push(bind(p.em)+"::text=ANY(regexp_split_to_array(coalesce(nullif(t.emotion,''),d.data->>'emotion',''),'[、，,／/|[:space:]]+'))");
    if(!shot&&p.cat)where.push("d.data->>'category'="+bind(p.cat));
  }
  const filter=where.length?' WHERE '+where.join(' AND '):'';
  const order=' ORDER BY t.created_at DESC,'+(shot?'t.start,':'')+'t.id';
  return {args,sql:'SELECT '+base+',count(*) OVER() AS total'+from+filter+order+' LIMIT '+p.size+' OFFSET '+(p.page-1)*p.size};
}
function setup(app,run,store){
  app.get('/api/browse/:kind',run(async(req,res)=>{
    const p=params(req.params.kind,req.query);
    res.set('Cache-Control','no-store').json(await store.browse(p,queryFor(p)));
  }));
  app.get('/api/record/:kind/:id',run(async(req,res)=>{
    const {table}=params(req.params.kind,{});
    const row=await store.one(table,req.params.id);
    if(!row)return res.status(404).json({error:'记录不存在，请刷新列表'});
    res.set('Cache-Control','no-store').json(row);
  }));
  app.get('/api/has-rule',run(async(req,res)=>res.json(await store.hasRule(String(req.query.title||'')))));
}
module.exports={setup,params,queryFor};
