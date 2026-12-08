/* 職專 › 畫線總覽：把法規、指引、健檢指引、AMA、LaDou、Fitness 的畫線集中在一頁，可搜尋、跳回原處、匯出。
   只讀各閱讀器既有的畫線資料（ScholarStorage），不改動任何畫線或其位置。 */
((root)=>{
 'use strict';
 const SOURCES=[
  {id:'laws',name:'法規',key:'scholar-laws-hl-v1',index:'laws/index.json'},
  {id:'guides',name:'指引',key:'scholar-guides-hl-v1',index:'guides/index.json'},
  {id:'health',name:'健檢指引',key:'scholar-health-hl-v1',index:'health/index.json'},
  {id:'ama',name:'AMA',key:'scholar-ama-marks-v1',index:'ama/index.json'},
  {id:'ladou',name:'LaDou',key:'scholar-ladou-marks-v1',index:'ladou/index.json'},
  {id:'fitness',name:'Fitness',key:'scholar-fitness-native-marks-v2',index:'fitness/index.json'}
 ];
 const COLOR_NAMES={yellow:'黃',green:'綠',blue:'藍',pink:'粉紅',orange:'橘'};

 /* 法規／指引／健檢指引: marks keep their own text {b,s,e,t,c,g,id}. Pieces of one highlight share g. */
 function textMarks(source,store){
  const out=[];
  for(const [doc,list] of Object.entries(store||{})){
   if(!Array.isArray(list))continue;
   const groups=new Map();
   for(const m of list){if(!m||typeof m.t!=='string')continue;const g=m.g||m.id;if(!groups.has(g))groups.set(g,[]);groups.get(g).push(m);}
   for(const [g,pieces] of groups){
    pieces.sort((a,b)=>order(source,a.b)-order(source,b.b)||a.s-b.s);
    const first=pieces[0],text=pieces.map(p=>p.t).join(' ').replace(/\s+/g,' ').trim();if(!text)continue;
    let go,where='';
    if(source==='laws'){const m=String(first.b).match(/^lx-a-.+?-(\d+(?:-\d+)?)$/);go=m?{law:doc,art:m[1]}:{law:doc};where=m?'第 '+m[1]+' 條':'';}
    else{go={id:doc,block:Number(first.b)};}
    out.push({source,doc,where,text,color:first.c||'',go,order:order(source,first.b)*1e4+(first.s||0),at:first.at||0,id:source+':'+doc+':'+g});
   }
  }
  return out;
 }
 function order(source,b){
  if(source==='laws'){const m=String(b).match(/-(\d+)(?:-(\d+))?$/);return m?Number(m[1])*100+Number(m[2]||0):0;}
  return Number(b)||0;
 }
 /* AMA: {chapter:{page:{length,textVersion,ranges:[{start,end}]}}}; text comes from the page when its length still matches. */
 function amaMarks(store,pageText){
  const out=[];
  for(const [chapter,pages] of Object.entries(store||{})){
   for(const [page,entry] of Object.entries(pages||{})){
    const ranges=Array.isArray(entry?.ranges)?entry.ranges:[];
    const text=pageText?.(chapter,page);const exact=typeof text==='string'&&text.length===entry.length;
    for(const r of ranges){if(!(r.end>r.start))continue;
     out.push({source:'ama',doc:chapter,where:'原書第 '+page+' 頁',text:exact?text.slice(r.start,r.end).replace(/\s+/g,' ').trim():'',color:'',go:{chapter,anchor:'ax-page-'+page},order:Number(page)*1e5+r.start,id:'ama:'+chapter+':'+(r.id||page+'-'+r.start)});}
   }
  }
  return out;
 }
 /* LaDou／Fitness: {chapter:[{page:'<pageId>-content',start,end}]}. */
 function bookMarks(source,store,pageText){
  const out=[];
  for(const [chapter,list] of Object.entries(store||{})){
   if(!Array.isArray(list))continue;
   for(const m of list){if(!m||!(m.end>m.start))continue;
    const pageId=String(m.page||'').replace(/-content$/,''),text=pageText?.(chapter,m.page);
    const n=(pageId.match(/(\d+)$/)||[])[1];
    out.push({source,doc:chapter,where:n?(source==='fitness'?'PDF p.'+n:'p.'+n):'',text:typeof text==='string'?text.slice(m.start,m.end).replace(/\s+/g,' ').trim():'',color:'',go:{chapter,anchor:pageId},order:(Number(n)||0)*1e5+m.start,id:source+':'+chapter+':'+m.page+':'+m.start+'-'+m.end});
   }
  }
  return out;
 }
 function filter(items,query){
  const terms=String(query||'').toLocaleLowerCase().split(/\s+/).filter(Boolean);
  if(!terms.length)return items;
  return items.filter(it=>{const hay=(it.text+' '+it.docName+' '+it.where).toLocaleLowerCase();return terms.every(t=>hay.includes(t));});
 }
 function markdown(items){
  const out=['# 畫線總覽',''];let last='';
  for(const it of items){const head=(SOURCES.find(s=>s.id===it.source)?.name||it.source)+' · '+(it.docName||it.doc);if(head!==last){out.push('','## '+head,'');last=head;}out.push('- '+(it.where?'〔'+it.where+'〕':'')+(it.text||'（請開啟原處查看）'));}
  return out.join('\n').replace(/\n{3,}/g,'\n\n')+'\n';
 }
 if(typeof module!=='undefined'&&module.exports)module.exports={textMarks,amaMarks,bookMarks,filter,markdown,SOURCES};
 if(typeof document==='undefined')return;

 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
 const READER={laws:'ScholarLaws',guides:'ScholarGuides',health:'ScholarHealth',ama:'ScholarAMA',ladou:'ScholarLadou',fitness:'ScholarFitness'};
 const indexes=new Map(),chapters=new Map();
 let panel,booted=false,items=[],query='',source='all',loading=0,busy=false;
 const read=key=>{try{return JSON.parse(root.ScholarStorage.getItem(key)||'{}')||{};}catch(_){return {};}};
 const json=url=>fetch(url).then(r=>{if(!r.ok)throw Error(url);return r.json();});
 function index(src){if(!indexes.has(src.id))indexes.set(src.id,json(src.index).catch(()=>null));return indexes.get(src.id);}
 function docName(id,doc,idx){
  if(!idx)return doc;
  if(id==='laws')return idx.laws?.find(l=>l.id===doc)?.name||doc;
  if(id==='guides'||id==='health')return idx.guides?.find(g=>g.id===doc)?.name||doc;
  const ch=idx.chapters?.find(c=>c.id===doc);if(!ch)return doc;
  if(id==='ama')return (String(ch.no).match(/^\d+$/)?'Ch. '+ch.no+' ':'')+ch.title;
  return ch.label+' '+ch.title;
 }
 /* page text exactly as each reader counts it */
 function htmlText(html,skip){const box=document.createElement('div');box.innerHTML=html;if(skip)box.querySelectorAll(skip).forEach(n=>n.remove());return box.textContent;}
 async function chapterTexts(id,chapter,idx){
  const k=id+':'+chapter;if(chapters.has(k))return chapters.get(k);
  const job=(async()=>{const map=new Map();
   if(id==='ama'){const d=await json('ama/'+chapter+'.json');for(const p of d.pages||[])map.set(String(p.page),htmlText(p.html,'button,svg'));}
   else{const ch=idx?.chapters?.find(c=>c.id===chapter);if(!ch)return map;const d=await json(ch.file+(id==='fitness'?'?format=native-html-v2':''));for(const p of d.pages||[])map.set(p.id+'-content',htmlText(p.html));}
   return map;})().catch(()=>new Map());
  chapters.set(k,job);return job;
 }
 async function collect(){
  const ticket=++loading;const all=[];busy=true;
  for(const src of SOURCES){
   const store=read(src.key);if(!Object.keys(store).length)continue;
   const idx=await index(src);let list;
   if(src.id==='laws'||src.id==='guides'||src.id==='health')list=textMarks(src.id,store);
   else{
    const texts=new Map();for(const ch of Object.keys(store))texts.set(ch,await chapterTexts(src.id,ch,idx));
    list=src.id==='ama'?amaMarks(store,(c,p)=>texts.get(c)?.get(String(p))):bookMarks(src.id,store,(c,p)=>texts.get(c)?.get(p));
   }
   for(const it of list){it.docName=docName(src.id,it.doc,idx);all.push(it);}
  }
  if(ticket!==loading)return;
  busy=false;
  const rank=Object.fromEntries(SOURCES.map((s,i)=>[s.id,i]));
  items=all.sort((a,b)=>rank[a.source]-rank[b.source]||a.docName.localeCompare(b.docName,'zh-Hant')||a.order-b.order);
  render();
 }
 function visible(){return filter(source==='all'?items:items.filter(it=>it.source===source),query);}
 function render(){
  const list=visible(),counts=Object.fromEntries(SOURCES.map(s=>[s.id,items.filter(it=>it.source===s.id).length]));
  let html='',last='';
  for(const [i,it] of list.entries()){
   const head=it.source+':'+it.doc;
   if(head!==last){if(last)html+='</ul></section>';html+='<section class="hl-group"><h2><span class="hl-kind hl-kind-'+it.source+'">'+esc(SOURCES.find(s=>s.id===it.source).name)+'</span>'+esc(it.docName)+'</h2><ul>';last=head;}
   html+='<li class="hl-item"><button type="button" data-go="'+i+'"><span class="hl-bar'+(it.color?' hl-c-'+esc(it.color):'')+'"'+(it.color?' title="'+esc(COLOR_NAMES[it.color]||it.color)+'"':'')+'></span><span class="hl-body">'+(it.where?'<small>'+esc(it.where)+'</small>':'')+(it.text?esc(it.text):'<em>（文字版本已更新，請開啟原處查看）</em>')+'</span></button></li>';
  }
  if(last)html+='</ul></section>';
  const tabs=[['all','全部',items.length]].concat(SOURCES.map(s=>[s.id,s.name,counts[s.id]])).filter(t=>t[0]==='all'||t[2]);
  panel.innerHTML='<div class="hl-wrap"><header class="hl-head"><div><p>HIGHLIGHTS</p><h1>畫線總覽</h1></div><div class="hl-actions"><button type="button" data-copy'+(list.length?'':' disabled')+'>複製</button><button type="button" data-download'+(list.length?'':' disabled')+'>下載 .md</button></div></header>'
   +'<div class="hl-tools"><input id="hl-query" type="search" placeholder="搜尋畫線內容、文件名稱" value="'+esc(query)+'" aria-label="搜尋畫線"><div class="hl-filter" role="group" aria-label="來源">'+tabs.map(([id,name,n])=>'<button type="button" data-source="'+id+'" aria-pressed="'+(source===id)+'">'+name+' <span>'+n+'</span></button>').join('')+'</div></div>'
   +'<p class="hl-status" aria-live="polite">'+(busy&&!items.length?'整理中…':items.length?(list.length===items.length?'共 '+items.length+' 處畫線':'符合 '+list.length+' / '+items.length+' 處'):'還沒有畫線。在法規、指引、AMA、LaDou 或 Fitness 選取文字後畫線，就會出現在這裡。')+'</p>'+html+'</div>';
 }
 async function go(it){
  const tab=it.source;if(location.hash!=='#'+tab)location.hash='#'+tab;
  const end=Date.now()+15000;while(!root[READER[tab]]?.go){if(Date.now()>end)return;await new Promise(r=>setTimeout(r,60));}
  try{await root[READER[tab]].go(it.go);}catch(_){}
 }
 function bind(){
  panel.addEventListener('input',e=>{if(e.target.id!=='hl-query')return;query=e.target.value;const pos=e.target.selectionStart;render();const q=panel.querySelector('#hl-query');q.focus();q.setSelectionRange(pos,pos);});
  panel.addEventListener('click',async e=>{
   const b=e.target.closest('button');if(!b)return;
   if(b.dataset.source){source=b.dataset.source;render();panel.querySelector('[data-source="'+source+'"]')?.focus();return;}
   if(b.dataset.go){const it=visible()[Number(b.dataset.go)];if(it)go(it);return;}
   const text=markdown(visible());
   if(b.hasAttribute('data-copy')){try{await navigator.clipboard.writeText(text);b.textContent='已複製';setTimeout(()=>{b.textContent='複製';},1500);}catch(_){b.textContent='無法複製';}}
   if(b.hasAttribute('data-download')){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type:'text/markdown;charset=utf-8'}));a.download='畫線總覽.md';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),1000);}
  });
 }
 function show(){
  panel=document.getElementById('highlights-panel');if(!panel)return;
  if(!booted){booted=true;bind();}
  render();return collect();
 }
 root.ScholarSync?.subscribe?.(key=>{if(booted&&!panel.hidden&&SOURCES.some(s=>s.key===key))collect();});
 root.ScholarHighlights={show};
})(typeof window==='undefined'?globalThis:window);
