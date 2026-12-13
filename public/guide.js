'use strict';
const Guide=(()=>{
 const entries={
 shots:['拉片库','从画面、声音和剪辑中找到可以复用的拍法。',[
 ['查找镜头','输入片名、时间码、对白、构图或分析中的词，例如“鼻尖”。可以叠加情绪筛选。每页 12 镜，搜索覆盖所有页。点击重置筛选恢复列表。'],
 ['回看与编辑','点摘要展开完整镜头，悬停或轻触关键帧查看大图。深度分析中可跳到关联知识卡和作品报告。编辑会自动打开表单，保存后更新基础记录，原始导入档案不变。'],
 ['手动记录','展开新增镜头，填写片名或场次。时间码建议使用 00:00:03.000，时长用秒。把看见的动作写进画面内容，把为什么切镜写进拍摄用意。添加的关键帧会随镜头公开。'],
 ['提炼规律','展开镜头后可单条提炼。批量提炼覆盖全部筛选结果，确认前请看清总数。已有引用或相同标题会跳过。AI 不可用时采用字段模板，建议在知识库复核。'],
 ['删除范围','删除只针对所选镜头，关联卡片可能失去链接。清空示例同时清理镜头和知识卡中带示例标记的记录。']]],
 knowledge:['视听语言知识库','按创作问题查找拍法，回到原片验证效果。',[
 ['组合检索','分类、情绪和关键词可以同时使用。搜索覆盖全库的标题、标签、使用说明和深度字段，例如“第三次抓电线”。每页 12 条。手动创建的普通卡片可在全部分类下找到。'],
 ['查看方法和来源','展开详情，再打开深度分析。查看原理、使用条件、常见误区、迁移示例、声音建议和提示词。点击时间码进入对应镜头，返回列表可继续浏览。普通卡片可能没有这些关联。'],
 ['新增或修改','标题写清何时用什么拍法，标签用逗号分隔。说明里写出效果和失效条件，例如“人物在等人时拍空椅，若观众不知道谁曾坐过，就先补同框镜头”。基础字段公开可编辑。'],
 ['导出与复用','TXT 适合复制，Markdown 适合分级阅读。两者都导出全库，包含深度文本，不受当前筛选和分页限制。要备份原始 JSON，请进入 AI 拉片导入。']]],
 works:['作品分析库','阅读完整报告，从章节跳到场景、镜头和创作方法。',[
 ['先确认授权','在 AI 拉片导入中完成授权，再回来查看。这里列出深度版完整报告。同一来源、同一时间范围只展示最新版本。'],
 ['查找报告','按片名、摘要或章节正文搜索，例如“黄包”。清空搜索词再点搜索报告可恢复全部。单独导入的镜头或知识卡没有作品报告。'],
 ['阅读与回查','打开作品，用章节目录定位黄金三秒、情绪曲线、剪辑节奏等内容。原声标为信号分析时，只能确认测量结果，音效建议不能当作实听结论。'],
 ['跳到案例','展开按场景回看，点击时间码进入镜头；点击关联创作方法进入知识卡。公开记录被修改或删除后，当前关联可能与初始数量不同。可在导入历史下载原档核对。']]],
 json:['AI 拉片导入','校验分析文件，核对公开范围后再写入知识库。',[
 ['授权与隐私','首次使用需要在 Render 对应服务的 Environment 中取得 LAPIAN_ACCESS_KEY。只在本站授权框输入，浏览器授权 30 天。共用设备请在使用后退出授权。镜头、知识卡、扩展分析和附带关键帧公开可读，基础记录公开可编辑。完整报告与下载原档需要授权。'],
 ['选择正确文件','解压后优先选 master.json，或粘贴完整 JSON。单次上限 3 MiB、镜头与知识卡合计最多 20000 条。shots.json 或 knowledge.json 可独立导入，不会生成完整报告。不要再重复上传拆分文件。'],
 ['检查预览','选文件自动预览，粘贴后点校验并预览。核实片名、状态、镜头、卡片、报告章节和时间缺口。若引用无效，核对 sources 中的镜号；若时间重叠，检查毫秒起止点。修改内容后需再次预览。'],
 ['确认和去重','确认写入 Neon 后查看新增、跳过及扩展更新数。相同基础记录会跳过，更新的档案可补充扩展分析。改变标题、正文或时间等识别字段可能形成新记录。验证入库只做回滚测试，不会导入当前文件。'],
 ['原档和容量','超时先查最近 50 次导入。下载原始 JSON 可回查版本。统计容量合并同源、同区间的档案与关联记录，属于行大小估算，不含索引和空闲页。清空输入不会删除已入库内容。']]],
 storyboard:['剧本转分镜','把剧本拆成动作节拍，让每个镜头都有可回查的创作依据。',[
 ['拆分剧本','每个非空行是一镜，写清主体、动作和变化。示例可以分三行写“门外响起脚步”“她握紧杯子”“脚步从门前走过”。'],
 ['匹配全库','选择情绪、场景和节奏。系统按情绪、场景、节奏与拍摄用意加权，从全库为每行筛选最多 4 条候选，不受列表筛选限制。'],
 ['阅读结果','生成时剧本和候选内容会交给配置的 AI 服务。检查景别、关联规律、匹配原因和中英文提示词，尤其注意上下镜方向是否连贯。手机可横向滑动结果表。'],
 ['失败与恢复','AI 未配置时页面会提示。调用失败时可能改为本地规则生成，结果会明确标注。生成历史每页 10 条，点击记录会替换当前输入和结果，请先复制需要保留的版本。'],
 ['带走分镜','复制全部或导出 TXT 可保留当前整张分镜表。历史记录在网站上可读取，请勿提交保密剧本。']]],
 import:['视频导入','本地切分视频，复核关键帧和字幕，再保存所选镜头。',[
 ['选择素材','输入片名，选择本地文件或允许跨域读取的 MP4、WebM 直链。平台分享页不能直接切分。原视频留在浏览器，草稿、关键帧和文字会保存到服务器。请勿上传敏感素材。'],
 ['调节切分','默认灵敏度 15，漏切可调高，误切可调低。每 0.5 秒采样，极短镜头可能被合并。超过 10 分钟建议按 5、10 或 15 分钟分段，每段最多 300 镜，沿用原片时间码。'],
 ['字幕和 AI','切分后导入 SRT 按时间对齐。无字幕文件时，OCR 可识别关键帧底部中文字幕，需联网加载。识图预填会发送关键帧，顺序预填参考相邻镜头文字，批量从滑轨当前位置处理最多 10 镜。对白和推测都请复核。'],
 ['定位与修正','草稿每页 12 镜。拖动滑轨可跨页定位并联动视频。重截关键帧只替换截图。刷新后重新选择同一视频再继续。网站共用一份服务器草稿，切换素材前请先处理已有进度。'],
 ['核对再保存','勾选跨页保留。按段存入仅移除本段已保存镜头。批量存入处理所有页的勾选项，成功后清除整份草稿，包括未选镜头。清除草稿会删除本机与服务端草稿，不影响正式镜头。'],
 ['空间和恢复','导入草稿区显示数据库总量。草稿请求上限 50 MiB，超出时按段保存。若提示服务器保存失败，请勿立即关闭页面。本地缓存也有容量限制。']]]
 };
 const get=id=>document.getElementById(id);
 const modal=get('helpModal');
 for(const [key,[title,lead]] of Object.entries(entries)){
   const h=get('page-'+key).querySelector('h2');
   h.querySelector('.help-btn')?.remove();
   const btn=document.createElement('button');
   btn.className='guideButton';btn.type='button';btn.textContent='使用帮助';btn.setAttribute('aria-label',title+'使用帮助');
   btn.onclick=()=>open(key);h.append(btn);
   const intro=document.createElement('p');intro.className='lead';intro.textContent=lead;h.after(intro);
 }
 function open(key){
   const [name,,steps]=entries[key];
   get('helpTitle').textContent=name+' · 使用帮助';
   get('helpBody').innerHTML=steps.map(([title,desc],i)=>'<section><h4><span>'+String(i+1).padStart(2,'0')+'</span>'+title+'</h4><p>'+desc+'</p></section>').join('');
   modal.showModal();modal.scrollTop=0;document.body.style.overflow='hidden';
 }
 get('helpClose').onclick=()=>modal.close();
 modal.onclose=()=>document.body.style.overflow='';
 modal.onclick=e=>{if(e.target===modal&&e.clientX!==0){const b=modal.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)modal.close()}};
 for(const label of document.querySelectorAll('label')){
   const f=label.nextElementSibling;if(f?.id&&f.matches('input,textarea,select'))label.htmlFor=f.id;
 }
 for(const [id,name] of Object.entries({shotSearch:'搜索镜头',knowSearch:'搜索知识卡',knowFilterEmotion:'知识情绪',shotFilterEmotion:'镜头情绪',videoFile:'本地视频',videoUrl:'视频文件直链',srtFile:'字幕文件',lpKey:'访问码',importTitle:'片名'}))get(id).setAttribute('aria-label',name);
 const note=get('feedback');
 let timer;
 function toast(msg){clearTimeout(timer);note.textContent=msg;note.hidden=false;timer=setTimeout(()=>note.hidden=true,3300)}
 function edit(id){
   const form=get(id);form.closest('details').open=true;
   form.closest('details').scrollIntoView({block:'start'});form.querySelector('input:not([type=hidden])').focus({preventScroll:true});
 }
 return {edit,toast};
})();
