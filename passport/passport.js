/* 職專 › 學習護照：各訓練項目的完成數與目標，可從行事曆依關鍵字自動計數。
   資料只存在 ScholarStorage（登入後同步到自己的雲端帳號，未登入時只在記憶體），程式庫不含任何個案。 */
((root)=>{
 'use strict';
 const KEY='scholar-passport-v1';
 const DEFAULT_CATS=[
  {id:'opd',name:'門診訓練',target:100,unit:'診次',keyword:'',paused:false,flagLabel:'',flagTarget:null},
  {id:'odreport',name:'職業病診療（報告書）',target:10,unit:'份',keyword:'',paused:false,flagLabel:'含現場訪視',flagTarget:3},
  {id:'notify',name:'職業病案例通報（審查通過）',target:10,unit:'例',keyword:'',paused:false,flagLabel:'',flagTarget:null},
  {id:'checkup',name:'勞工健檢（特作）',target:null,unit:'次',keyword:'',paused:true,flagLabel:'',flagTarget:null},
  {id:'sampling',name:'環境偵測採樣',target:null,unit:'次',keyword:'',paused:false,flagLabel:'',flagTarget:null}
 ];
 const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');};
 const uid=()=>Math.random().toString(36).slice(2,10)+Date.now().toString(36).slice(-4);
 const num=v=>{if(v===''||v==null)return null;const n=Number(v);return Number.isFinite(n)&&n>=0?Math.floor(n):null;};

 function normalize(raw){
  const data=raw&&typeof raw==='object'?raw:{};
  const cats=Array.isArray(data.cats)&&data.cats.length?data.cats:DEFAULT_CATS.map(c=>({...c}));
  const entries=Array.isArray(data.entries)?data.entries.filter(e=>e&&cats.some(c=>c.id===e.cat)):[];
  return {cats:cats.map(c=>({id:String(c.id),name:String(c.name||'未命名'),target:num(c.target),unit:String(c.unit||''),keyword:String(c.keyword||''),paused:Boolean(c.paused),flagLabel:String(c.flagLabel||''),flagTarget:num(c.flagTarget)})),entries};
 }
 /* Calendar matches: roster + personal events (deleted ones removed), up to and including `until`. */
 function calendarEvents(roster,saved){
  const map=new Map((roster||[]).map(e=>[e.id,e]));
  for(const [id,e] of Object.entries(saved||{})){if(!e)continue;if(e.deleted)map.delete(id);else if(e.source==='manual'||map.has(id))map.set(id,e);}
  return [...map.values()];
 }
 function matches(events,keyword,until){
  const words=String(keyword||'').split(/[,，、\s]+/).map(w=>w.trim()).filter(Boolean);
  if(!words.length)return [];
  return events.filter(e=>e&&e.date&&e.date<=until&&words.some(w=>String(e.title||'').includes(w)));
 }
 function progress(data,events,until){
  return data.cats.map(c=>{
   const list=data.entries.filter(e=>e.cat===c.id);
   const cal=matches(events,c.keyword,until);
   const count=list.length+cal.length,flags=list.filter(e=>e.flag).length;
   return {cat:c,entries:list,calendar:cal,count,flags,percent:c.target?Math.min(100,Math.round(count/c.target*100)):null,done:c.target!=null&&count>=c.target&&(c.flagTarget==null||flags>=c.flagTarget)};
  });
 }
 function csv(data){
  const q=v=>'"'+String(v??'').replace(/"/g,'""')+'"';
  const name=id=>data.cats.find(c=>c.id===id)?.name||id;
  return '﻿'+[['項目','日期','代號／摘要','備註','標記'].map(q).join(',')].concat(data.entries.slice().sort((a,b)=>(a.cat+a.date).localeCompare(b.cat+b.date)).map(e=>[name(e.cat),e.date,e.label,e.note,e.flag?'是':''].map(q).join(','))).join('\r\n');
 }
 if(typeof module!=='undefined'&&module.exports)module.exports={normalize,calendarEvents,matches,progress,csv,DEFAULT_CATS};
 if(typeof document==='undefined')return;

 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
 let data,roster=[],open=null,editing=false,panel,booted=false;
 const read=()=>{try{return normalize(JSON.parse(root.ScholarStorage.getItem(KEY)||'null'));}catch(_){return normalize(null);}};
 function save(){root.ScholarStorage.setItem(KEY,JSON.stringify(data));}
 function savedCalendar(){try{return JSON.parse(root.ScholarStorage.getItem('scholar-calendar-events-v1')||'{}')||{};}catch(_){return {};}}
 const fmtDate=d=>d?d.replace(/^(\d{4})-(\d{2})-(\d{2})$/,(m,y,mo,da)=>y+'/'+Number(mo)+'/'+Number(da)):'';

 function render(){
  const until=today(),rows=progress(data,calendarEvents(roster,savedCalendar()),until);
  const card=r=>{const c=r.cat;const bar=r.percent==null?'':'<div class="pp-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+r.percent+'" aria-label="'+esc(c.name)+' 完成度"><span style="width:'+r.percent+'%"></span></div>';
   return '<button type="button" class="pp-card'+(open===c.id?' pp-open':'')+(c.paused?' pp-paused':'')+(r.done?' pp-done':'')+'" data-open="'+esc(c.id)+'" aria-expanded="'+(open===c.id)+'">'
    +'<span class="pp-name">'+esc(c.name)+(c.paused?'<em>暫停</em>':'')+(r.done?'<em class="pp-ok">達成</em>':'')+'</span>'
    +'<span class="pp-count"><strong>'+r.count+'</strong>'+(c.target!=null?' / '+c.target:'')+' '+esc(c.unit)+'</span>'+bar
    +'<span class="pp-meta">'+(c.flagLabel?esc(c.flagLabel)+' '+r.flags+(c.flagTarget!=null?' / '+c.flagTarget:''):'')+(r.calendar.length?(c.flagLabel?'・':'')+'行事曆 '+r.calendar.length:'')+'</span></button>';};
  const detail=open&&rows.find(r=>r.cat.id===open);
  panel.innerHTML='<div class="pp-wrap"><header class="pp-head"><div><p>TRAINING PASSPORT</p><h1>學習護照</h1></div><div class="pp-actions"><button type="button" data-add-cat>＋ 新增項目</button><button type="button" data-export'+(data.entries.length?'':' disabled')+'>匯出 CSV</button></div></header>'
   +'<p class="pp-privacy">只存在你的帳號（未登入時不保存）。個案請用代號或病歷號末碼，不要寫全名。</p>'
   +'<div class="pp-grid">'+rows.map(card).join('')+'</div>'+(detail?detailHTML(detail):'')+'</div>';
  if(detail)panel.querySelector('#pp-new-date').value||(panel.querySelector('#pp-new-date').value=until);
 }
 function detailHTML(r){
  const c=r.cat;
  const settings=editing?'<form class="pp-settings" data-settings><label>名稱<input name="name" value="'+esc(c.name)+'" required></label><label>目標<input name="target" inputmode="numeric" value="'+(c.target??'')+'" placeholder="未定"></label><label>單位<input name="unit" value="'+esc(c.unit)+'"></label>'
   +'<label class="pp-wide">行事曆關鍵字<input name="keyword" value="'+esc(c.keyword)+'" placeholder="例如 門診、臨場（逗號分隔）"></label><label>標記名稱<input name="flagLabel" value="'+esc(c.flagLabel)+'" placeholder="例如 含現場訪視"></label><label>標記目標<input name="flagTarget" inputmode="numeric" value="'+(c.flagTarget??'')+'"></label>'
   +'<label class="pp-check"><input type="checkbox" name="paused"'+(c.paused?' checked':'')+'>暫停</label><div class="pp-row"><button type="submit">儲存設定</button><button type="button" data-cancel>取消</button><button type="button" class="pp-danger" data-delete-cat>刪除此項目</button></div></form>':'';
  const list=r.entries.slice().sort((a,b)=>b.date.localeCompare(a.date)).map(e=>'<li class="pp-entry"><span class="pp-date">'+esc(fmtDate(e.date))+'</span><span class="pp-label">'+esc(e.label)+(e.note?'<small>'+esc(e.note)+'</small>':'')+'</span>'
   +(c.flagLabel?'<label class="pp-flag"><input type="checkbox" data-flag="'+esc(e.id)+'"'+(e.flag?' checked':'')+'>'+esc(c.flagLabel)+'</label>':'')+'<button type="button" class="pp-remove" data-remove="'+esc(e.id)+'" aria-label="刪除 '+esc(e.label)+'">×</button></li>').join('');
  const cal=r.calendar.length?'<details class="pp-cal"><summary>行事曆符合「'+esc(c.keyword)+'」共 '+r.calendar.length+' 筆（至今天）</summary><ul>'+r.calendar.slice().sort((a,b)=>b.date.localeCompare(a.date)).map(e=>'<li>'+esc(fmtDate(e.date))+' '+esc(String(e.title).replace(/\n/g,' '))+'</li>').join('')+'</ul></details>':'';
  return '<section class="pp-detail" aria-labelledby="pp-detail-title"><div class="pp-detail-head"><h2 id="pp-detail-title">'+esc(c.name)+'</h2><button type="button" data-edit aria-expanded="'+editing+'">設定</button></div>'+settings
   +'<form class="pp-add" data-add-entry><label>日期<input id="pp-new-date" name="date" type="date" required></label><label class="pp-wide">代號／摘要<input name="label" required placeholder="例如 A12 腕隧道、11/26 門診"></label><label class="pp-wide">備註<input name="note"></label>'
   +(c.flagLabel?'<label class="pp-check"><input type="checkbox" name="flag">'+esc(c.flagLabel)+'</label>':'')+'<button type="submit">新增</button></form>'
   +cal+(list?'<ul class="pp-list">'+list+'</ul>':'<p class="pp-empty">尚無紀錄。</p>')+'</section>';
 }
 function bind(){
  panel.addEventListener('click',e=>{
   const b=e.target.closest('button');if(!b||b.type==='submit')return;
   if(b.dataset.open){open=open===b.dataset.open?null:b.dataset.open;editing=false;render();panel.querySelector('[data-open="'+CSS.escape(b.dataset.open)+'"]')?.focus();return;}
   if(b.hasAttribute('data-edit')){editing=!editing;render();return;}
   if(b.hasAttribute('data-cancel')){editing=false;render();return;}
   if(b.hasAttribute('data-add-cat')){const c={id:uid(),name:'新項目',target:null,unit:'次',keyword:'',paused:false,flagLabel:'',flagTarget:null};data.cats.push(c);open=c.id;editing=true;save();render();panel.querySelector('[data-settings] [name=name]')?.select();return;}
   if(b.hasAttribute('data-delete-cat')){const c=data.cats.find(x=>x.id===open);const n=data.entries.filter(x=>x.cat===open).length;if(!c||!confirm('刪除「'+c.name+'」'+(n?'及其 '+n+' 筆紀錄':'')+'？'))return;data.cats=data.cats.filter(x=>x.id!==open);data.entries=data.entries.filter(x=>x.cat!==open);open=null;editing=false;save();render();return;}
   if(b.dataset.remove){data.entries=data.entries.filter(x=>x.id!==b.dataset.remove);save();render();return;}
   if(b.hasAttribute('data-export')){const blob=new Blob([csv(data)],{type:'text/csv;charset=utf-8'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='學習護照.csv';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),1000);}
  });
  panel.addEventListener('change',e=>{const f=e.target.closest('[data-flag]');if(!f)return;const x=data.entries.find(y=>y.id===f.dataset.flag);if(x){x.flag=f.checked;save();render();}});
  panel.addEventListener('submit',e=>{
   e.preventDefault();const form=e.target,fd=new FormData(form);
   if(form.hasAttribute('data-add-entry')){const label=String(fd.get('label')||'').trim(),date=String(fd.get('date')||'');if(!label||!/^\d{4}-\d{2}-\d{2}$/.test(date))return;data.entries.push({id:uid(),cat:open,date,label,note:String(fd.get('note')||'').trim(),flag:fd.get('flag')==='on'});save();render();const next=panel.querySelector('[data-add-entry] [name=label]');next?.focus();if(next)panel.querySelector('#pp-new-date').value=date;return;}
   if(form.hasAttribute('data-settings')){const c=data.cats.find(x=>x.id===open);if(!c)return;c.name=String(fd.get('name')||'').trim()||c.name;c.target=num(fd.get('target'));c.unit=String(fd.get('unit')||'').trim();c.keyword=String(fd.get('keyword')||'').trim();c.flagLabel=String(fd.get('flagLabel')||'').trim();c.flagTarget=c.flagLabel?num(fd.get('flagTarget')):null;c.paused=fd.get('paused')==='on';editing=false;save();render();}
  });
 }
 async function show(){
  panel=document.getElementById('passport-panel');if(!panel)return;
  if(!booted){booted=true;data=read();bind();render();
   try{const r=await fetch('calendar/roster.json');if(r.ok){roster=(await r.json()).events||[];render();}}catch(_){}
  }else{data=read();render();}
 }
 root.ScholarSync?.subscribe?.(key=>{if(!booted)return;if(key===KEY||key==='scholar-calendar-events-v1'){if(panel.contains(document.activeElement)&&document.activeElement.matches('input'))return;data=read();render();}});
 root.ScholarPassport={show};
})(typeof window==='undefined'?globalThis:window);
