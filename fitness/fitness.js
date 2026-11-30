/* Fitness for Work reader: separate content, progress and highlight namespaces. */
(() => {
  'use strict';
  const escape = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const findMatches = (text,query) => {
    const q=query.trim().toLocaleLowerCase();if(!q)return [];
    const source=text.toLocaleLowerCase(),matches=[];let from=0,index;
    while((index=source.indexOf(q,from))!==-1){matches.push([index,index+q.length]);from=index+q.length;}
    return matches;
  };
  function outlineTree(outline){const roots=[],stack=[];for(const heading of outline){const node={...heading,children:[]};while(stack.length&&stack.at(-1).level>=node.level)stack.pop();(stack.length?stack.at(-1).children:roots).push(node);stack.push(node);}return roots;}
  if(typeof module!=='undefined'&&module.exports)module.exports={findMatches,outlineTree};
  if(typeof document==='undefined')return;
  const by=id=>document.getElementById(id),KEY='scholar-fitness-v1',MARKS='scholar-fitness-marks-v1';
  const compact=matchMedia('(max-width:1199px)');
  let saved={},marks={};try{saved=JSON.parse(window.ScholarStorage.getItem(KEY)||'{}')||{};marks=JSON.parse(window.ScholarStorage.getItem(MARKS)||'{}')||{};}catch(_){}
  if(typeof saved!=='object'||Array.isArray(saved))saved={};if(typeof marks!=='object'||Array.isArray(marks))marks={};
  let boot,manifest,current,data,request=0,searchRanges=[],active=-1,kind='table',view='original',selection=null,scrollTimer,observer,pageEditing=false;
  function persist(){try{window.ScholarStorage.setItem(KEY,JSON.stringify(saved));}catch(_){} }
  function saveMarks(){try{window.ScholarStorage.setItem(MARKS,JSON.stringify(marks));}catch(_){} }
  function measure(){const panel=by('fitness-panel');if(panel&&!panel.hidden)panel.style.setProperty('--fw-top',Math.max(0,panel.getBoundingClientRect().top)+'px');}
  function side(which,open){by('fw-layout').dataset[which]=String(open);by(which==='left'?'fw-side':'fw-rail').hidden=!open;by(which==='left'?'fw-menu':'fw-quick').setAttribute('aria-expanded',String(open));}
  function status(text){by('fw-status').textContent=text;}
  function nodes(root){const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);const result=[];let node;while((node=walker.nextNode()))result.push(node);return result;}
  function rangeAt(root,start,end){let offset=0,range=document.createRange(),begun=false;for(const node of nodes(root)){const next=offset+node.length;if(!begun&&start<next){range.setStart(node,start-offset);begun=true;}if(begun&&end<=next){range.setEnd(node,end-offset);return range;}offset=next;}return null;}
  function customHighlight(name,ranges){
    if(window.CSS?.highlights&&window.Highlight){CSS.highlights.set(name,new Highlight(...ranges));return true;}return false;
  }
  function paintSaved(){
    const ranges=[];for(const m of marks[current]||[]){const root=by(m.page);if(root){const r=rangeAt(root,m.start,m.end);if(r)ranges.push(r);}}
    if(customHighlight('fw-marks',ranges))return;
    by('fw-document').querySelectorAll('.fw-saved-mark').forEach(el=>el.replaceWith(...el.childNodes));
    for(const m of [...(marks[current]||[])].reverse()){
      const root=by(m.page);if(!root)continue;let offset=0;
      for(const node of nodes(root)){const start=Math.max(0,m.start-offset),end=Math.min(node.length,m.end-offset);offset+=node.length;if(end>start){const r=document.createRange();r.setStart(node,start);r.setEnd(node,end);const span=document.createElement('mark');span.className='fw-saved-mark';r.surroundContents(span);}}
    }
  }
  function visiblePage(){const box=by('fw-scroll').getBoundingClientRect();return [...by('fw-document').querySelectorAll('.fw-page')].find(el=>el.getBoundingClientRect().bottom>box.top+30);}
  function remember(){if(!data||by('fitness-panel').hidden)return;const box=by('fw-scroll').getBoundingClientRect();const page=[...by('fw-document').querySelectorAll('.fw-page')].find(el=>el.getBoundingClientRect().bottom>box.top+30);if(page){saved.chapter=current;saved.page=Number(page.dataset.page);saved.positions||={};saved.positions[current]=saved.page;persist();}}
  function pageId(number){return data.pages.find(p=>p.number===number)?.id;}
  function jump(id){const el=by(id);if(!el)return;el.scrollIntoView({block:'start',behavior:'instant'});if(compact.matches){side('left',false);side('right',false);}remember();}
  function renderToc(){
    const q=by('fw-toc-search').value.trim().toLocaleLowerCase();
    const expanded=new Set(saved.expanded||[]);
    const matches=node=>node.title.toLocaleLowerCase().includes(q)||node.children.some(matches);
    const link=h=>`<button type="button" class="fw-toc-link" data-fw-jump="${escape(h.id)}"><span>${escape(h.title)}</span><small>${h.page}</small></button>`;
    const render=nodes=>nodes.filter(n=>!q||matches(n)).map(h=>h.children.length?`<details class="fw-toc-group" data-fw-group="${escape(h.key||h.id)}"${q||expanded.has(h.key||h.id)?' open':''}><summary><span class="fw-toc-chevron" aria-hidden="true">›</span>${link(h)}</summary><div class="fw-toc-children">${render(h.children)}</div></details>`:link(h)).join('');
    by('fw-contents').innerHTML=render(outlineTree(data.outline))||'<p>找不到章節標題。</p>';
    by('fw-contents').querySelectorAll('details').forEach(group=>group.addEventListener('toggle',()=>{if(!group.isConnected||by('fw-toc-search').value.trim())return;const state=new Set(saved.expanded||[]);group.open?state.add(group.dataset.fwGroup):state.delete(group.dataset.fwGroup);saved.expanded=[...state];persist();}));
  }
  function renderObjects(){
    for(const k of ['table','figure','box'])by('fw-kind-'+k).setAttribute('aria-selected',String(k===kind));
    by('fw-object-list').innerHTML=data.objects.filter(o=>o.kind===kind).map(o=>`<button type="button" class="fw-object-link" data-fw-object="${escape(o.id)}"><strong>${escape(o.label)}</strong>${escape(o.title)}<small>p.${o.page}</small></button>`).join('')||'<p>本章沒有此類圖表。</p>';
  }
  async function loadChapter(id,restore=true){
    if(data&&current!==id)remember();
    const ticket=++request;status('正在載入…');const chapter=manifest.chapters.find(c=>c.id===id)||manifest.chapters[0];
    try{
      const response=await fetch(chapter.file);if(!response.ok)throw Error('content unavailable');const next=await response.json();if(ticket!==request)return;
      current=chapter.id;data=next;if(!data.objects.some(o=>o.kind===kind))kind=data.objects.some(o=>o.kind==='table')?'table':data.objects.some(o=>o.kind==='figure')?'figure':'table';searchRanges=[];active=-1;customHighlight('fw-search',[]);customHighlight('fw-active',[]);
      by('fw-document').innerHTML=`<header><h1>${escape(next.label)}: ${escape(next.title)}</h1><p>${escape(next.author)} · Fitness for Work 6e</p></header>`+next.pages.map(p=>`<section class="fw-page" id="${escape(p.id)}" data-page="${p.number}"><span class="fw-page-number">PDF p.${p.number} / ${manifest.totalPages}</span><div class="fw-page-content" id="${escape(p.id)}-content">${p.html}</div></section>`).join('');
      by('fw-document').querySelectorAll('.fw-page').forEach(p=>{p.querySelector('.fw-reflow').id=p.id+'-text';p.querySelector('.fw-text-layer').id=p.id+'-original';});
      by('fw-chapters').innerHTML=`<select id="fw-chapter-select" aria-label="選擇 Fitness for Work 章節">${manifest.chapters.map(c=>`<option value="${escape(c.id)}"${c.id===current?' selected':''}>${escape(c.label)} · ${escape(c.title)}</option>`).join('')}</select><p class="fw-chapter-title">${escape(chapter.title)}<small>${chapter.pages} 頁</small></p>`;
      by('fw-chapter-select').onchange=e=>{const id=e.target.value;if(compact.matches)side('left',false);loadChapter(id,false);};
      const previous=Math.max(next.sourceStart,Math.min(next.sourceEnd,(restore?(saved.positions?.[current]||(saved.chapter===current?saved.page:next.sourceStart)):next.sourceStart)||next.sourceStart));
      by('fw-page-number').max=manifest.totalPages;by('fw-page-number').value=previous;by('fw-find-count').textContent='';
      renderToc();renderObjects();applySettings();setView(saved.view||'original',false);paintSaved();
      by('fw-scroll').scrollTop=0;saved.chapter=current;persist();
      await new Promise(resolve=>requestAnimationFrame(()=>{if(ticket===request)jump(pageId(previous));resolve();}));if(ticket!==request)return;
      observer?.disconnect();observer=new IntersectionObserver(entries=>{if(pageEditing||document.activeElement===by('fw-page-number'))return;for(const e of entries)if(e.isIntersecting)by('fw-page-number').value=e.target.dataset.page;},{root:by('fw-scroll'),rootMargin:'0px 0px -75% 0px'});
      by('fw-document').querySelectorAll('.fw-page').forEach(el=>observer.observe(el));status('');
    }catch(_){if(ticket===request){status('內容載入失敗，請重試。');const b=document.createElement('button');b.type='button';b.textContent='重試';b.onclick=()=>loadChapter(id,restore);by('fw-status').append(b);}}
  }
  function linkReferences(){
    for(const node of nodes(by('fw-document'))){if(node.parentElement.closest('button,a,figcaption,h1,h2,h3,h4,h5,h6'))continue;
      const re=/(Table|Figure|Box) \d+\.\d+/g;let match,from=0,fragment=null;
      while((match=re.exec(node.data))){const object=data.objects.find(o=>o.label.replace(/–/g,'-')===match[0].replace(/–/g,'-'));if(!object)continue;
        fragment||=document.createDocumentFragment();fragment.append(node.data.slice(from,match.index));const a=document.createElement('a');a.href='#'+object.id;a.dataset.fwObject=object.id;a.textContent=match[0];fragment.append(a);from=match.index+match[0].length;
      }if(fragment){fragment.append(node.data.slice(from));node.replaceWith(fragment);}
    }
  }
  function setView(next,preserve=true){const number=Number(by('fw-page-number').value);view=next==='text'?'text':'original';by('fw-document').dataset.view=view;by('fw-view').textContent=view==='original'?'文字閱讀':'原頁閱讀';by('fw-view').setAttribute('aria-pressed',String(view==='text'));saved.view=view;persist();if(preserve)jump(pageId(number));}
  function applySettings(){const panel=by('fitness-panel');panel.style.setProperty('--fw-font',(saved.font||18)+'px');panel.style.setProperty('--fw-line',saved.line||1.85);panel.style.setProperty('--fw-measure',saved.width==='full'?'none':'900px');panel.style.setProperty('--fw-face',saved.face==='serif'?"Georgia,'Times New Roman',serif":"Arial,'Noto Sans TC',sans-serif");}
  function search(){
    const query=by('fw-find').value.trim();if(query&&view!=='text')setView('text');searchRanges=[];active=-1;
    by('fw-document').querySelectorAll('.fw-search-mark').forEach(el=>el.replaceWith(...el.childNodes));
    if(query)for(const page of by('fw-document').querySelectorAll('.fw-reflow'))for(const [start,end]of findMatches(page.textContent,query)){const range=rangeAt(page,start,end);if(range)searchRanges.push(range);}
    if(!customHighlight('fw-search',searchRanges)&&query){const re=new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'gi');for(const page of by('fw-document').querySelectorAll('.fw-reflow'))for(const node of nodes(page)){if(!re.test(node.data))continue;re.lastIndex=0;const fragment=document.createDocumentFragment();let start=0;for(const match of node.data.matchAll(re)){fragment.append(node.data.slice(start,match.index));const mark=document.createElement('mark');mark.className='fw-search-mark';mark.textContent=match[0];fragment.append(mark);start=match.index+match[0].length;}fragment.append(node.data.slice(start));node.replaceWith(fragment);}searchRanges=[...by('fw-document').querySelectorAll('.fw-search-mark')].map(el=>{const r=document.createRange();r.selectNodeContents(el);return r;});}by('fw-find-count').textContent=query?`0 / ${searchRanges.length}`:'';
    if(searchRanges.length)moveFind(1);else customHighlight('fw-active',[]);
  }
  function moveFind(direction){if(!searchRanges.length)return;if(view!=='text')setView('text');active=(active+direction+searchRanges.length)%searchRanges.length;const r=searchRanges[active];customHighlight('fw-active',[r]);r.startContainer.parentElement.scrollIntoView({block:'center',behavior:'instant'});by('fw-find-count').textContent=`${active+1} / ${searchRanges.length}`;if(compact.matches){side('left',false);side('right',false);}}
  async function copy(text,statusNode=by('fw-status')){try{await navigator.clipboard.writeText(text);statusNode.textContent='已複製';}catch(_){const area=document.createElement('textarea');area.className='fw-copy-fallback';area.value=text;area.setAttribute('aria-label','選取並複製內容');statusNode.replaceChildren(document.createTextNode('請按 Ctrl／⌘＋C 複製：'),area);area.focus();area.select();}}
  function alignObject(){
    const body=by('fw-dialog-body'),part=body.querySelector('.fw-original-object'),img=part?.querySelector('img');
    if(!img||!by('fw-dialog').open)return;
    const object=data.objects.find(o=>o.id===by('fw-dialog').dataset.object);
    const position=Number(part.dataset.captionY)*img.getBoundingClientRect().height;
    const offset=img.getBoundingClientRect().top-body.getBoundingClientRect().top+body.scrollTop;
    body.scrollTop=Math.max(0,offset+position-(object?.kind==='figure'?body.clientHeight*.8:32));
    body.scrollLeft=0;
  }
  function openObject(id){
    const object=data.objects.find(o=>o.id===id);if(!object)return;
    by('fw-dialog-body').style.setProperty('--fw-zoom','1');by('fw-dialog-zoom').value='1';
    const longCaption=object.title.length>240;
    by('fw-dialog-title').textContent=object.label+(longCaption?'':' · '+object.title);
    by('fw-dialog-body').innerHTML=object.html+(longCaption?'<p class="fw-full-caption">'+escape(object.title)+'</p>':'');
    by('fw-dialog-status').textContent='';const dialog=by('fw-dialog');dialog.dataset.object=id;
    if(!dialog.open){if(window.ScholarPeek)window.ScholarPeek.open(dialog);else dialog.showModal();}
    by('fw-dialog-body').scrollTop=0;
    Promise.all([...by('fw-dialog-body').querySelectorAll('img')].map(img=>img.decode().catch(()=>{}))).then(()=>{
      if(dialog.dataset.object===id)requestAnimationFrame(alignObject);
    });
  }
  function closeDialog(){const d=by('fw-dialog');if(window.ScholarPeek)window.ScholarPeek.close(d);else d.close();}
  function captureSelection(){const s=getSelection();selection=null;if(!s||s.isCollapsed||!s.rangeCount)return;const range=s.getRangeAt(0);const root=range.startContainer.parentElement.closest('.fw-reflow,.fw-text-layer');if(!root||!root.contains(range.endContainer))return;const before=document.createRange();before.selectNodeContents(root);before.setEnd(range.startContainer,range.startOffset);selection={page:root.id,start:before.toString().length,end:before.toString().length+range.toString().length};}
  function bootReader(){
    by('fitness-panel').innerHTML=`<div class="fw-layout" id="fw-layout"><aside class="fw-side" id="fw-side"><div class="fw-side-head"><h2>Fitness for Work <small>6e</small></h2><button type="button" id="fw-close-left" aria-label="收合目錄">‹</button></div><div class="fw-chapters" id="fw-chapters"></div><input id="fw-toc-search" type="search" placeholder="搜尋章節標題" aria-label="搜尋章節標題"><nav class="fw-contents" id="fw-contents" aria-label="章節目錄"></nav></aside><section class="fw-reader" aria-label="Fitness for Work 閱讀器"><div class="fw-bar"><button id="fw-menu" type="button" aria-controls="fw-side">目錄</button><form class="fw-page-jump" id="fw-page-form"><input id="fw-page-number" type="number" min="1" value="1" aria-label="PDF 頁碼"><button type="submit">前往</button></form><form class="fw-word-search" id="fw-search-form"><input id="fw-find" type="search" placeholder="章內搜尋" aria-label="章內搜尋"><button type="submit">搜尋</button><button id="fw-find-prev" type="button" aria-label="上一筆搜尋結果">↑</button><button id="fw-find-next" type="button" aria-label="下一筆搜尋結果">↓</button><output id="fw-find-count" aria-live="polite"></output></form><button type="button" id="fw-view" aria-label="切換原頁或文字閱讀">文字閱讀</button><button type="button" id="fw-copy-page">複製本頁文字</button><button type="button" id="fw-mark">畫線</button><button type="button" id="fw-unmark">移除畫線</button><details id="fw-reading-settings"><summary>閱讀設定</summary><div class="fw-settings"><label>字級<select id="fw-font"><option>16</option><option>18</option><option>20</option><option>22</option><option>24</option></select></label><label>行距<select id="fw-line"><option value="1.6">緊湊</option><option value="1.85">標準</option><option value="2.1">寬鬆</option></select></label><label>寬度<select id="fw-width"><option value="reading">閱讀寬度</option><option value="full">填滿</option></select></label><label>字體<select id="fw-face"><option value="sans">無襯線</option><option value="serif">襯線</option></select></label></div></details><button id="fw-quick" type="button" aria-controls="fw-rail">表格快覽</button></div><div class="fw-status" id="fw-status" role="status"></div><div class="fw-scroll" id="fw-scroll" tabindex="0" aria-label="Fitness for Work 內文"><article class="fw-document" id="fw-document"></article></div></section><aside class="fw-rail" id="fw-rail"><div class="fw-rail-head"><h2>表格快覽</h2><div class="fw-kind-tabs" role="tablist" aria-label="圖表類型"><button type="button" role="tab" id="fw-kind-table" aria-controls="fw-object-list">Table</button><button type="button" role="tab" id="fw-kind-figure" aria-controls="fw-object-list">Figure</button><button type="button" role="tab" id="fw-kind-box" aria-controls="fw-object-list">Box</button></div><button type="button" id="fw-close-right" aria-label="收合表格快覽">›</button></div><div class="fw-object-list" id="fw-object-list" role="tabpanel"></div></aside></div><dialog class="fw-dialog" id="fw-dialog"><div class="fw-dialog-head"><h2 id="fw-dialog-title"></h2><label class="fw-zoom-label">縮放<select id="fw-dialog-zoom" aria-label="原頁縮放"><option value="1">100%</option><option value="1.5">150%</option><option value="2">200%</option><option value="3">300%</option></select></label><button type="button" id="fw-dialog-copy">複製原頁文字</button><button type="button" id="fw-dialog-close" aria-label="關閉圖表">關閉</button></div><div class="fw-dialog-status" id="fw-dialog-status" role="status"></div><div class="fw-dialog-body" id="fw-dialog-body"></div></dialog>`;
    by('fw-menu').onclick=()=>side('left',by('fw-side').hidden);by('fw-close-left').onclick=()=>side('left',false);by('fw-quick').onclick=()=>side('right',by('fw-rail').hidden);by('fw-close-right').onclick=()=>side('right',false);
    side('left',!compact.matches);side('right',!compact.matches);
    by('fitness-panel').addEventListener('click',e=>{const object=e.target.closest('[data-fw-object]');if(object){e.preventDefault();openObject(object.dataset.fwObject);}const heading=e.target.closest('[data-fw-jump]');if(heading)jump(heading.dataset.fwJump);const chapter=e.target.closest('[data-fw-chapter]');if(chapter&&chapter.dataset.fwChapter!==current)loadChapter(chapter.dataset.fwChapter,false);});
    by('fw-toc-search').oninput=renderToc;by('fw-kind-table').onclick=()=>{kind='table';renderObjects();};by('fw-kind-figure').onclick=()=>{kind='figure';renderObjects();};by('fw-kind-box').onclick=()=>{kind='box';renderObjects();};by('fw-view').onclick=()=>setView(view==='original'?'text':'original');by('fw-copy-page').onclick=()=>copy(data.pages.find(p=>p.number===Number(visiblePage()?.dataset.page))?.text||'');by('fw-dialog-zoom').onchange=()=>{by('fw-dialog-body').style.setProperty('--fw-zoom',by('fw-dialog-zoom').value);requestAnimationFrame(alignObject);};
    const tocTools=document.createElement('div');tocTools.className='fw-toc-tools';tocTools.innerHTML='<button type="button" data-fw-expand="true">全部展開</button><button type="button" data-fw-expand="false">全部收合</button>';by('fw-contents').before(tocTools);
    tocTools.addEventListener('click',e=>{const button=e.target.closest('[data-fw-expand]');if(!button)return;by('fw-toc-search').value='';saved.expanded=button.dataset.fwExpand==='true'?data.outline.map(h=>h.key||h.id):[];persist();renderToc();});
    for(const k of ['font','line','width','face']){const el=by('fw-'+k);el.value=saved[k]||({font:18,line:1.85,width:'reading',face:'sans'})[k];el.onchange=()=>{saved[k]=el.value;applySettings();persist();};}
    by('fw-page-number').onfocus=()=>{pageEditing=true;};
    by('fw-page-number').onblur=()=>{pageEditing=false;};
    by('fw-page-number').oninput=()=>{pageEditing=true;};
    by('fw-page-form').onsubmit=async e=>{e.preventDefault();const number=Math.max(1,Math.min(manifest.totalPages,Number(by('fw-page-number').value)||1));pageEditing=false;const chapter=manifest.chapters.find(c=>number>=c.sourceStart&&number<=c.sourceEnd);if(chapter.id!==current)await loadChapter(chapter.id,false);by('fw-page-number').value=number;jump(pageId(number));};
    by('fw-search-form').onsubmit=e=>{e.preventDefault();search();};by('fw-find').addEventListener('input',()=>{if(!by('fw-find').value)search();});by('fw-find-prev').onclick=()=>moveFind(-1);by('fw-find-next').onclick=()=>moveFind(1);
    by('fw-document').addEventListener('pointerup',captureSelection);document.addEventListener('selectionchange',()=>{if(!by('fitness-panel').hidden)captureSelection();});
    by('fw-mark').addEventListener('pointerdown',e=>{captureSelection();e.preventDefault();});by('fw-mark').onclick=()=>{if(!selection){status('請先選取同一頁內要畫線的文字。');return;}marks[current]||=[];marks[current].push({...selection});saveMarks();paintSaved();status('已畫線');};
    by('fw-unmark').addEventListener('pointerdown',e=>{captureSelection();e.preventDefault();});by('fw-unmark').onclick=()=>{if(!selection){status('請先選取要移除畫線的文字。');return;}marks[current]=(marks[current]||[]).filter(m=>m.page!==selection.page||m.end<=selection.start||m.start>=selection.end);saveMarks();paintSaved();status('已移除選取範圍的畫線');};
    by('fw-dialog-close').onclick=closeDialog;by('fw-dialog').addEventListener('cancel',e=>{e.preventDefault();closeDialog();});by('fw-dialog').setAttribute('aria-labelledby','fw-dialog-title');by('fw-dialog-copy').onclick=()=>copy(data.objects.find(o=>o.id===by('fw-dialog').dataset.object)?.text||'',by('fw-dialog-status'));
    by('fw-scroll').addEventListener('scroll',()=>{clearTimeout(scrollTimer);scrollTimer=setTimeout(remember,300);},{passive:true});window.addEventListener('pagehide',remember);
    new ResizeObserver(measure).observe(by('study-nav'));window.addEventListener('resize',measure,{passive:true});
  }
  window.ScholarFitness={async show(){if(!boot)boot=(async()=>{bootReader();const r=await fetch('fitness/index.json');if(!r.ok)throw Error('manifest unavailable');manifest=await r.json();await loadChapter(saved.chapter||'c01');})().catch(()=>{boot=null;by('fitness-panel').textContent='載入失敗，請切換分頁後重試。';});await boot;measure();}};
})();
