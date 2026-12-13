'use strict';
const Pages=(()=>{
 const el=id=>document.getElementById(id);
 const state={shots:{prefix:'shot'},knowledge:{prefix:'know'},history:{prefix:'sb'}};
 const active=k=>el('page-'+(k==='history'?'storyboard':k)).classList.contains('active');
 function filters(k,page){
   const prefix=state[k].prefix;
   return new URLSearchParams({page,q:el(prefix+'Search')?.value||'',em:el(prefix+'FilterEmotion')?.value||'',cat:k==='knowledge'?el('category').value:''});
 }
 function summary(k,r,i){
   const preview=k==='knowledge'?String(r.preview||'').split(/\n(?:提示词|来源) · /)[0]:r.preview;
   const meta=[r.shot_size,r.category,r.emotion].filter(Boolean).map(x=>'<span class="chip">'+esc(x)+'</span>').join('');
   return `<article class="shot compact"><button type="button" class="openRecord" aria-expanded="false" data-record="${esc(r.id)}">
     <span class="num">${String(i).padStart(2,'0')}</span>
     <span><span class="line"><b>${esc(r.title)}</b>${k==='shots'?'<time>'+esc(r.start)+' · '+esc(r.duration)+' 秒</time>':''}${meta}</span>
     <em>${esc(preview||'展开查看完整记录')}</em></span>
     <span class="more">查看详情 ↓</span></button><div hidden></div></article>`;
 }
 function controls(k,page,total){
   const p=state[k],count=Math.max(1,Math.ceil(total/(k==='history'?10:12)));
   const pager=el(p.prefix+'Pager');
   const refresh=async n=>{await load(k,n);if(active(k))pager.scrollIntoView({block:'start'})};
   pager.innerHTML='<button '+(page<=1?'disabled':'')+'>上一页</button><span>第 '+page+' / '+count+' 页 · '+total+' 条</span><button '+(page>=count?'disabled':'')+'>下一页</button>';
   pager.firstChild.onclick=()=>refresh(page-1);pager.lastChild.onclick=()=>refresh(page+1);
   if(count>2){
     const pick=document.createElement('select');pick.setAttribute('aria-label','跳到指定页');
     for(let i=1;i<=count;i++)pick.add(new Option('第 '+i+' 页',i,false,i===page));
     pick.onchange=()=>refresh(Number(pick.value));pager.append(pick);
   }
 }
 async function load(k,page=1,id=''){
   if(!active(k))return;
   const p=state[k],key=p.key=Symbol(),prefix=p.prefix;
   const list=el(k==='history'?'sbHistory':prefix+'List');
   p.page=page;
   clearTimeout(p.timer);
   p.controller?.abort();p.controller=new AbortController();
   list.textContent='正在读取…';el(prefix+'Pager').replaceChildren();
   try{
     const r=id?{items:[await record(k,id)],total:1}:await api('/api/browse/'+k+'?'+filters(k,page),{signal:p.controller.signal});
     if(p.key!==key)return;
     if(page>1&&!r.items.length)return load(k,1);
     if(!id)controls(k,page,r.total);
     else{
       const b=document.createElement('button');b.textContent='返回列表';b.onclick=()=>load(k,1);
       el(prefix+'Pager').append(b);
     }
     if(k==='history'){db.history=r.items;renderHistory();return}
     if(k==='knowledge'&&r.categories)Works.categories(r.categories);
     db[k]=id?r.items:[];
     el(prefix+'Count').textContent=id?'关联详情':'共 '+r.total+' 条';
     list.innerHTML=id?full(k,r.items[0],0):r.items.map((x,i)=>summary(k,x,(page-1)*12+i+1)).join('')||'<p>没有匹配记录，试试重置筛选或更换关键词。</p>';
     if(id){
       const d=list.querySelector('.depth');if(d)d.open=true;
       list.scrollIntoView();
     }
   }catch(e){if(key===p.key){list.textContent='读取失败，'+e.message+' ';const retry=document.createElement('button');retry.textContent='重新加载';retry.onclick=()=>load(k,page,id);list.append(retry)}}
 }
 const record=(k,id)=>api('/api/record/'+k+'/'+encodeURIComponent(id));
 const full=(k,r,i)=>k==='shots'?shotCard(r,i):knowledgeCard(r);
 for(const [k,p] of Object.entries(state)){
   const list=el(k==='history'?'sbHistory':p.prefix+'List');
   list.setAttribute('aria-live','polite');const pager=document.createElement('div');pager.id=p.prefix+'Pager';pager.className='row pager';list.before(pager);
   if(k==='history')continue;
   el(p.prefix+'Clear').onclick=()=>{
     el(p.prefix+'Search').value=el(p.prefix+'FilterEmotion').value='';
     if(k==='knowledge')el('category').value='';
     load(k);el(p.prefix+'Search').focus();
   };
   el(p.prefix+'Search').oninput=()=>{clearTimeout(p.timer);p.timer=setTimeout(()=>load(k),300)};
   el(p.prefix+'FilterEmotion').onchange=()=>load(k);
   list.addEventListener('click',async e=>{
     const btn=e.target.closest('[data-record]');if(!btn)return;
     const box=btn.parentElement.lastElementChild;
     if(box.hidden&&!box.childNodes.length){
       btn.disabled=true;
       try{
         const item=await record(k,btn.dataset.record);
         if(!btn.isConnected)return;
         db[k].push(item);
         const i=(p.page-1)*12+[...list.children].indexOf(btn.parentElement);
         box.innerHTML=full(k,item,i);
       }catch(err){alert(err.message);return}finally{btn.disabled=false}
     }
     box.hidden=!box.hidden;btn.setAttribute('aria-expanded',String(!box.hidden));
     btn.querySelector('.more').textContent=box.hidden?'查看详情 ↓':'收起详情 ↑';
   });
 }
 let draftReady=false,jumping=false;
 document.querySelector('nav').addEventListener('click',async e=>{
   const t=e.target.closest('[data-page]')?.dataset.page;
   if(jumping)return;
   if(t==='import'){
     refreshDbSize();
     if(!draftReady){
       const container=el('page-import');
       draftReady=true;container.inert=true;
       try{await restoreDraft()}finally{container.inert=false}
     }
   }else if(t==='storyboard')load('history');
   else if(t==='shots'||t==='knowledge')load(t,state[t].page||1);
 });
 async function jump(k,id){
   jumping=true;document.querySelector('nav [data-page="'+k+'"]').click();jumping=false;
   await load(k,1,id);
 }
 async function matching(){
   const query=filters('shots',1),ids=[];
   for(let n=1;;n++){
     query.set('page',n);
     const r=await api('/api/browse/shots?'+query);
     ids.push(...r.items.map(x=>x.id));if(ids.length>=r.total||!r.items.length)break;
   }
   return [...new Set(ids)];
 }
 return {jump,load,matching,record,refresh(){for(const k in state)if(active(k))return load(k,state[k].page||1)}};
})();
