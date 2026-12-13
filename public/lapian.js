'use strict';
(()=>{
  const el=id=>document.getElementById('lp'+id);
  const msg=t=>el('Msg').textContent=t;
  let preview, busy=false;
  async function request(path,opts={}){
    const res=await fetch('/api/'+path,{cache:'no-store',...opts});
    const data=await res.json();
    if(!res.ok){
      if(res.status===401){ el('Panel').hidden=true; el('Login').hidden=false; }
      throw Error(data.error||'请求失败');
    }
    return data;
  }
  const post=(body,id)=>({method:'POST',headers:{'Content-Type':'application/json','X-Import-Id':id||''},body:JSON.stringify(body)});
  function reset(){
    preview=null; el('Stats').textContent=''; el('Save').disabled=true; msg('');
  }
  function action(name,fn){
    el(name).addEventListener(name==='Login'?'submit':name==='File'?'change':'click',async e=>{
      e.preventDefault();
      if(busy)return;
      busy=true;
      try{await fn()}catch(err){msg(err.message)}finally{busy=false}
    });
  }
  async function history(){
    const data=await request('imports');
    el('History').replaceChildren();
    if(!data.length)el('History').textContent='还没有导入记录';
    for(const item of data){
      const line=document.createElement('p'), button=document.createElement('button');
      line.textContent=[new Date(item.created_at).toLocaleString(),item.title,item.state==='complete'?'完整':item.state==='partial'?'部分':'独立文件',item.shots_count+' 镜',item.cards_count+' 条知识'].join(' · ')+' ';
      button.textContent='下载原始 JSON';
      button.onclick=async()=>{
        try{
          const data=await request('imports/'+item.id);
          const link=document.createElement('a');
          link.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
          link.download=(data.schema?'master':Array.isArray(data)?'knowledge':'shots')+'.json';
          link.click(); setTimeout(()=>URL.revokeObjectURL(link.href),5000);
        }catch(err){msg(err.message)}
      };
      const usage=document.createElement('button');
      usage.textContent='统计容量';
      usage.onclick=async()=>{
        try{
          const u=await request('imports/'+item.id+'/usage');
          const size=n=>((Number(n)||0)/1024).toFixed(1)+' KiB';
          const sum=['archives','shots','cards','details'].reduce((n,k)=>n+Number(u[k]),0);
          usage.replaceWith(document.createTextNode(' 同源同区间 '+u.versions+' 版 · 档案 '+size(u.archives)+' · 关联镜头 '+size(u.shots)+' · 知识 '+size(u.cards)+' · 扩展 '+size(u.details)+' · 合计 '+size(sum)+'（行大小估算，不含索引、未关联记录和空闲页）'));
        }catch(e){msg(e.message)}
      };
      line.append(button,usage);el('History').append(line);
    }
  }
  async function open(){
    const state=await request('access');
    el('Login').hidden=state.authorized||!state.enabled;
    el('Panel').hidden=!state.authorized;
    if(!state.enabled)msg('请先在 Render 设置导入访问码');
    if(state.authorized)await history();
  }
  action('Login',async()=>{
    const key=el('Key').value.trim();el('Key').value='';
    await request('access',post({key}));msg('已授权');await open();
  });
  action('Check',async()=>{
    msg('正在验证写入、去重与回滚…');
    const r=await request('imports/check',post({}));
    msg('验证通过 · 写入 '+r.first.shots+' 镜、'+r.first.cards+' 条知识，重复导入新增 '+(r.again.shots+r.again.cards)+' 条，回读一致，已回滚，未保留测试数据。');
  });
  action('Logout',async()=>{
    await request('access',{method:'DELETE'});
    el('History').replaceChildren();el('Text').value='';el('File').value='';reset();await open();
  });
  el('Text').oninput=reset;
  action('Clear',()=>{el('Text').value='';el('File').value='';reset()});
  action('File',async()=>{
    const f=el('File').files[0];reset();el('Text').value='';
    if(!f)return;
    if(f.size>3145728)throw Error('超过 3 MB，请分段导入');
    el('Text').value=await f.text();await inspect();
  });
  async function inspect(){
    reset();
    const raw=el('Text').value;
    let doc;
    try{doc=JSON.parse(raw.trim())}catch{throw Error('JSON 无法解析，请检查完整文件')}
    msg('正在校验…');
    const p=await request('imports?preview=1',post(doc));
    if(raw!==el('Text').value)return;
    preview={doc,...p};
    msg('校验通过');
    el('Stats').textContent=[p.title,p.status==='complete'?'完整':p.status==='partial'?'部分分析':'独立文件',p.shots+' 镜',p.cards+' 条知识',(doc.report?.length||0)+' 节报告',p.gaps+' 处时间缺口'].join(' · ')+'\n'+String(doc.summary||doc.shots?.[0]?.content||doc[0]?.title||'').slice(0,320);
    el('Save').disabled=false;
  }
  action('Preview',inspect);
  action('Save',async()=>{
    if(!preview)return;
    const p=preview;
    el('Save').disabled=true;msg('正在写入…');
    try{
      const r=await request('imports',post(p.doc,p.id));
      const a=r.added;
      const receipt='已入库 · 新增 '+a.shots+' 镜、'+a.cards+' 条知识 · 跳过 '+(r.shots+r.cards-a.shots-a.cards)+' 条基础记录 · 更新扩展分析 '+(a.enriched||0)+' 条 · '+r.id.slice(0,12);
      preview=null;msg(receipt);
      try{await history();await refreshData();refreshDbSize()}
      catch{msg(receipt+' · 页面刷新失败，请刷新查看')}
    }finally{el('Save').disabled=!preview}
  });
  document.querySelector('nav [data-page=json]').addEventListener('click',()=>open().catch(e=>msg(e.message)));
})();
