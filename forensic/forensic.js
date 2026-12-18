/* User-provided forensic report phrases; copying preserves the exact text. */
(() => {
  'use strict';
  if(typeof document==='undefined')return;
  const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
  let pending=null,mounted=false;
  async function show(){
    if(mounted)return;if(pending)return pending;
    const panel=document.getElementById('forensic-panel');
    pending=(async()=>{
      const response=await fetch('forensic/snippets.json');if(!response.ok)throw Error('unavailable');
      const data=await response.json();mount(panel,data);mounted=true;
    })().catch(()=>{
      panel.replaceChildren(el('p','法鑑罐頭暫時無法載入。'));
      const retry=el('button','重試');retry.type='button';retry.onclick=show;panel.append(retry);
    }).finally(()=>{pending=null;});return pending;
  }
  function mount(panel,data){
    const rows=data.sections.flatMap(section=>section.snippets.map(row=>({...row,section:section.id,sectionTitle:section.title})));
    const norm=text=>text.normalize('NFKC').toLocaleLowerCase();
    const indexed=rows.map(row=>({...row,search:norm([row.id,row.title,row.text,row.sectionTitle].join(' '))}));
    let category='all';
    const shell=el('div',undefined,'fs-shell'),side=el('aside',undefined,'fs-side'),work=el('section',undefined,'fs-work');
    const categories=el('nav');categories.setAttribute('aria-label','法鑑罐頭分類');categories.id='fs-categories';
    const select=el('select');select.id='fs-category';select.setAttribute('aria-label','法鑑罐頭分類');
    const head=el('header',undefined,'fs-head'),title=el('h1','法鑑'),search=el('input');
    search.id='fs-search';search.type='search';search.placeholder='搜尋標題或內文';search.setAttribute('aria-label','搜尋法鑑罐頭');search.autocomplete='off';
    const count=el('span',undefined,'fs-count');count.id='fs-count';
    const status=el('p',undefined,'fs-status');status.id='fs-status';status.setAttribute('role','status');status.setAttribute('aria-live','polite');
    const library=el('div');library.id='fs-library';
    const options=[{id:'all',title:'全部',count:rows.length},...data.sections.map(section=>({id:section.id,title:section.title,count:section.snippets.length}))];
    for(const option of options){
      const button=el('button');button.type='button';button.dataset.fsCategory=option.id;button.append(el('span',option.title),el('span',String(option.count),'fs-category-count'));button.onclick=()=>choose(option.id);categories.append(button);
      const item=el('option',option.title+'（'+option.count+'）');item.value=option.id;select.append(item);
    }
    function choose(value){category=value;select.value=value;for(const button of categories.children)button.setAttribute('aria-pressed',String(button.dataset.fsCategory===value));render();window.scrollTo({top:0,behavior:'auto'});}
    async function copy(row,text,button){
      try{await navigator.clipboard.writeText(row.text);status.textContent='已複製：'+row.title;button.textContent='已複製';setTimeout(()=>{button.textContent='複製';},1600);}
      catch(_){const range=document.createRange();range.selectNodeContents(text);const selection=window.getSelection();selection.removeAllRanges();selection.addRange(range);status.textContent='請按 Ctrl+C 或長按複製。';}
    }
    function render(){
      const terms=norm(search.value).trim().split(/\s+/).filter(Boolean);
      const matches=indexed.filter(row=>(category==='all'||row.section===category)&&terms.every(term=>row.search.includes(term)));
      count.textContent=matches.length+' 則';status.textContent='';library.replaceChildren();
      for(const section of data.sections){
        const group=matches.filter(row=>row.section===section.id);if(!group.length)continue;
        const block=el('section',undefined,'fs-section');block.append(el('h2',section.title));
        const cards=el('div',undefined,section.id===data.sections.at(-1).id?'fs-cards fs-short-cards':'fs-cards');
        for(const row of group){
          const card=el('article',undefined,'fs-card');card.dataset.fsId=row.id;
          const cardHead=el('div',undefined,'fs-card-head');
          const heading=el('h3',/^\d+$/.test(row.id)?row.id+'｜'+row.title:row.title);
          const text=el('p',row.text,'fs-text'),button=el('button','複製');button.type='button';button.setAttribute('aria-label','複製 '+row.title);button.onclick=()=>copy(row,text,button);
          if(/^\d+$/.test(row.id)){cardHead.append(heading,button);card.append(cardHead,text);}
          else{cardHead.append(text,button);card.append(cardHead);}
          cards.append(card);
        }
        block.append(cards);library.append(block);
      }
      if(!matches.length)library.append(el('p','找不到符合的罐頭。','fs-empty'));
    }
    search.addEventListener('input',render);select.addEventListener('change',()=>choose(select.value));
    head.append(title,search,count);side.append(categories,select);work.append(head,status,library);shell.append(side,work);panel.replaceChildren(shell);choose('all');
  }
  window.ScholarForensic={show};
})();
