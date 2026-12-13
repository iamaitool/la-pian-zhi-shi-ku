'use strict';
const Works=(()=>{
 const el=id=>document.getElementById(id);
 const labels={category:'分类',principle:'原理',example:'原片案例',psychology:'观众心理',condition:'适用条件',mistake:'常见误区',formula:'创作公式',transfer:'迁移案例',camera:'镜头建议',sound:'声音建议',alternative:'替代拍法',reuse:'复用方法',prompt:'创作提示词'};
 const text=d=>Object.keys(labels).filter(k=>d?.[k]).map(k=>labels[k]+' · '+d[k]).join('\n');
 const lines=d=>Object.keys(labels).filter(k=>d?.[k]).map(k=>'<p><b>'+labels[k]+'</b>　'+esc(d[k])+'</p>').join('');
 const link=(k,v,name)=>'<button type="button" data-go="'+k+'" data-target="'+esc(v)+'">'+esc(name)+'</button>';
 function extra(item){
   const d=item.deep;if(!d)return '';
   const refs=d.refs?db.shots.filter(s=>d.refs.includes(s.id)):db.knowledge.filter(c=>c.deep?.refs.includes(item.id));
   return '<details class="depth"><summary>'+esc(d.category||d.ref)+' · 深度分析及关联案例（'+refs.length+'）</summary>'+
    lines(d.analysis||d)+(d.rms!=null?'<p>单声道 RMS '+esc(d.rms)+' dBFS</p>':'')+
    '<div class="row">'+link('work',item.work,'作品报告')+refs.map(r=>link(d.refs?'shots':'knowledge',r.id,d.refs?r.start+' '+r.content:r.title)).join('')+'</div></details>';
 }
 function categories(){
   const sel=el('category'),v=sel.value;
   sel.innerHTML='<option value="">全部分类</option>'+[...new Set(db.knowledge.map(k=>k.deep?.category).filter(Boolean))].sort().map(c=>'<option>'+esc(c)+'</option>').join('');
   sel.value=v;if(sel.selectedIndex<0)sel.value='';
 }
 const target=el('workResults');
 let seq=0;
 async function load(id){
   const n=++seq;
   target.textContent='读取中…';
   try{
     const data=await api('/api/imports/'+(id?encodeURIComponent(id):'works?q='+encodeURIComponent(el('workSearch').value)));
     if(n!==seq)return;
     if(!id){
       target.innerHTML=data.map(w=>'<article class="shot">'+link('work',w.id,w.title)+'　'+w.shots_count+' 镜 · '+w.cards_count+' 条知识</article>').join('')||'没有匹配的深度报告';
       return;
     }
     const shots=db.shots.filter(s=>s.work===id).sort((a,b)=>a.start.localeCompare(b.start));
     const cards=db.knowledge.filter(k=>k.work===id);
     target.innerHTML='<div class="card">'+link('list','','返回作品列表')+'<h2>'+esc(data.title)+'</h2><p>'+esc(data.summary)+'</p><p class="muted">原声 · '+esc(data.audio)+'　'+esc(data.precision)+'　'+data.shots.length+' 镜 · '+data.knowledge.length+' 条知识</p>'+
      '<div class="row">'+data.report.map((p,i)=>link('section',i,p.title)).join('')+'</div>'+
      data.report.map((p,i)=>'<article id="part'+i+'"><h3>'+esc(p.title)+'</h3><p>'+esc(p.body)+'</p></article>').join('')+
      '<h3>按场景回看</h3>'+data.scenes.map(c=>'<details><summary>'+esc(c.summary)+'</summary>'+shots.filter(s=>c.shots.includes(s.deep.ref)).map(s=>link('shots',s.id,s.start+' · '+s.content)).join('')+'</details>').join('')+
      '<h3>关联创作方法</h3>'+cards.map(c=>link('knowledge',c.id,c.title)).join('')+'</div>';
   }catch(e){if(n===seq)target.textContent='读取失败，请在 AI 拉片导入确认授权。'+e.message}
 }
 function tab(k){return document.querySelector('nav [data-page="'+k+'"]')}
 tab('works').onclick=()=>load();
 el('workQuery').onsubmit=e=>{e.preventDefault();load()};
 el('lpLogout').addEventListener('click',()=>{seq++;target.replaceChildren()});
 el('category').onchange=()=>renderKnowledge();
 document.addEventListener('click',e=>{
   const b=e.target.closest('button[data-go]');if(!b)return;
   const {go,target:id}=b.dataset;
   if(go==='list')return load();
   if(go==='section')return el('part'+id)?.scrollIntoView();
   if(go==='work'){
     if(!el('page-works').classList.contains('active'))tab('works').click();
     el('page-works').scrollIntoView();return load(id);
   }
   const s=go==='shots',prefix=s?'shot':'know';
   el(prefix+'Search').value=el(prefix+'FilterEmotion').value='';
   if(!s)el('category').value='';
   tab(go).click();s?renderShots():renderKnowledge();
   const row=el(prefix+'List').querySelector('[data-id="'+CSS.escape(id)+'"]');
   if(row){const d=row.querySelector('details');if(d)d.open=true;row.scrollIntoView({block:'start'})}
 });
 return {extra,categories,text};
})();
