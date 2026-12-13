'use strict';
const crypto=require('node:crypto');
const {plan}=require('./lapian');
const store=require('./store');
const TTL=30*86400;
const key=process.env.LAPIAN_ACCESS_KEY||'';
function same(a,b){
  const hash=v=>crypto.createHash('sha256').update(v).digest();
  return typeof a==='string'&&key.length>=32&&crypto.timingSafeEqual(hash(a),hash(b));
}
function sign(exp){
  return exp+'.'+crypto.createHmac('sha256',key).update('lapian:'+exp).digest('hex');
}
function authorized(req){
  const token=(req.headers.cookie||'').match(/(?:^|;\s*)__Host-lapian=(\d+)\.([a-f0-9]{64})(?:;|$)/);
  return same(req.get('Authorization'),'Bearer '+key) ||
    !!(token && Number(token[1])>Date.now() && same(token[1]+'.'+token[2],sign(token[1])));
}
module.exports=function setup(app,express){
  app.use(['/api/imports','/api/access'],(req,res,next)=>{
    res.set('Cache-Control','no-store');

    if(req.method!=='GET' && req.get('Origin') && req.get('Origin')!==(process.env.NODE_ENV==='production'?'https':req.protocol)+'://'+req.get('host'))
      return res.status(403).json({error:'请从本站操作'});
    next();
  });
  app.post('/api/access',express.json({limit:'2kb'}),(req,res)=>{
    if(!same(req.body?.key,key))return res.status(401).json({error:'访问码无效，请核对 Render 中的 LAPIAN_ACCESS_KEY'});
    res.cookie('__Host-lapian',sign(Date.now()+TTL*1000),{httpOnly:true,secure:true,sameSite:'strict',maxAge:TTL*1000,path:'/'});
    res.json({ok:true});
  });
  app.delete('/api/access',(req,res)=>{
    res.clearCookie('__Host-lapian',{httpOnly:true,secure:true,sameSite:'strict',path:'/'});
    res.json({ok:true});
  });
  app.get('/api/access',(req,res)=>res.json({authorized:authorized(req),enabled:key.length>=32}));
  app.use('/api/imports',(req,res,next)=>{
    if(authorized(req))return next();
    res.status(401).json({error:'请先登录拉片知识库'});
  });
  function run(fn){
    return async(req,res)=>{
      try{await fn(req,res)}catch(e){
        if(e.status) return res.status(e.status).json({error:e.message});
        console.error('[lapian] import failed',e.code||'unknown');
        res.status(503).json({error:'数据库响应异常，请查看导入记录后重试，重复项会跳过'});
      }
    };
  }
  require('./reads').setup(app,run,store);
  app.get('/api/imports/:id/report',run(async(req,res)=>{
    const report=await store.report(req.params.id);
    if(!report)return res.status(404).json({error:'未找到作品'});
    res.json(report);
  }));
  app.get('/api/imports/:id/usage',run(async(req,res)=>res.json(await store.usage(req.params.id))));
  app.post('/api/imports/check',run(async(req,res)=>res.json(await store.probeImport())));
  app.post('/api/imports',express.json({limit:'3mb'}),run(async(req,res)=>{
    const p=plan(req.body);
    const stats={id:p.id,title:p.title,status:p.status,gaps:p.gaps.length,shots:p.rows.length,cards:p.knowledge.length};
    if(req.query.preview==='1')return res.json(stats);
    if(req.get('X-Import-Id')!==p.id)return res.status(409).json({error:'请先预览当前内容'});
    const added=await store.writeImport(p,req.body);
    res.json({...stats,added});
  }));
  app.get('/api/imports',run(async(req,res)=>res.json(await store.archives())));
  app.get('/api/imports/works',run(async(req,res)=>res.json(await store.works(String(req.query.q||'').slice(0,200)))));
  app.get('/api/imports/:id',run(async(req,res)=>{
    const doc=await store.archives(req.params.id);
    if(!doc)return res.status(404).json({error:'未找到档案'});
    res.json(doc);
  }));
  app.use('/api/imports',(err,req,res,next)=>res.status(err.status===413?413:400).json({error:err.status===413?'超过 3 MB，请分段导入':'JSON 解析失败'}));
  if(store.configured)store.checkImports().then(()=>console.log('[lapian] Neon schema and query ready')).catch(e=>console.error('[lapian] schema check failed',e.code));
};
