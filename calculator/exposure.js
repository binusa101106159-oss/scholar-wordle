/* 暴露評估計算：噪音、化學物質、WBGT、腰椎累積負荷 (MDD).
   Sources (all in the site's own readers):
   噪音  職業安全衛生設施規則 第 300 條（5 dB 交換率、80 dBA 以上納入、85 dBA／50% 防音防護具、115 dBA 連續性上限）；
         NIOSH REL 85 dBA、3 dB 交換率僅列參考。
   化學  勞工作業場所容許暴露標準 第 3、8、9 條（變量係數、相加效應）、第 6 條（25 °C、1 atm → 24.45）。
   WBGT  高溫作業勞工作息時間標準 第 3–5 條。
   腰椎  職業性腰椎椎間盤突出認定參考指引（MDD 公式、閾值與 1/2 參考值）。 */
((root)=>{
 'use strict';
 const KEY='scholar-exposure-v1';
 const num=v=>{if(v===''||v==null)return null;const n=Number(String(v).trim());return Number.isFinite(n)?n:null;};
 const round=(n,d=1)=>Number.isFinite(n)?Math.round(n*10**d)/10**d:null;

 /* ---------- 噪音 ---------- */
 const noiseAllowed=(L,criterion=90,exchange=5)=>8/2**((L-criterion)/exchange);
 function noise(rows,opts={}){
  const criterion=opts.criterion??90,exchange=opts.exchange??5,floor=opts.floor??80;
  let dose=0,minutes=0,max=null;const items=[];
  for(const r of rows){
   const L=num(r.level),m=num(r.minutes);if(L==null||m==null||m<=0)continue;
   minutes+=m;max=max==null?L:Math.max(max,L);
   const counted=L>=floor,T=noiseAllowed(L,criterion,exchange),part=counted?(m/60)/T:0;dose+=part;
   items.push({level:L,minutes:m,allowed:T,part,counted});
  }
  const twa=dose>0?(exchange===5?16.61:10)*Math.log10(dose)+criterion:null;
  return {dose,percent:dose*100,twa,minutes,hours:minutes/60,max,items};
 }

 /* ---------- 化學物質 ---------- */
 function excursion(pel){if(!(pel>0))return null;return pel<1?3:pel<10?2:pel<100?1.5:pel<1000?1.25:1;}
 function chemical(s){
  const pel=num(s.pel),given=num(s.stel),peak=num(s.peak);
  let cm=0,minutes=0,max=null;
  for(const r of s.rows||[]){const c=num(r.c),m=num(r.minutes);if(c==null||m==null||m<=0||c<0)continue;cm+=c*m;minutes+=m;max=max==null?c:Math.max(max,c);}
  const e8=minutes?cm/480:null,shiftTWA=minutes?cm/minutes:null;
  const ceiling=Boolean(s.ceiling);
  const factor=ceiling?null:excursion(pel);
  const stel=ceiling?null:(given!=null&&given>0?given:(pel>0?pel*factor:null));
  const highest=[max,peak].filter(v=>v!=null);const top=highest.length?Math.max(...highest):null;
  return {pel,ceiling,e8,shiftTWA,minutes,hours:minutes/60,ratio:!ceiling&&pel>0&&e8!=null?e8/pel:null,
   equivalent:pel>0&&minutes>480?pel*480/minutes:null,
   factor,stel,stelFromFactor:!ceiling&&!(given>0)&&pel>0,peak,peakRatio:stel&&peak!=null?peak/stel:null,
   top,ceilingRatio:ceiling&&pel>0&&top!=null?top/pel:null};
 }
 function mixture(results){const parts=results.filter(r=>r.ratio!=null);return parts.length>=2?parts.reduce((s,r)=>s+r.ratio,0):null;}
 const toMg=(ppm,mw)=>ppm*mw/24.45, toPpm=(mg,mw)=>mg*24.45/mw;

 /* ---------- WBGT ---------- */
 const HEAT={light:[30.6,31.4,32.2,33.0],moderate:[28.0,29.4,31.1,32.6],heavy:[25.9,27.9,30.0,32.1]};
 const HEAT_NAMES={light:'輕工作',moderate:'中度工作',heavy:'重工作'};
 const HEAT_COLS=['連續作業','每小時 25% 休息、75% 作業','每小時 50% 休息、50% 作業','每小時 75% 休息、25% 作業'];
 function wbgt(nwb,globe,dry,sun){const w=num(nwb),g=num(globe),d=num(dry);if(w==null||g==null)return null;if(sun){if(d==null)return null;return 0.7*w+0.2*g+0.1*d;}return 0.7*w+0.3*g;}
 function heat(rows,load){
  let sum=0,minutes=0;const items=[];
  for(const r of rows){const v=wbgt(r.nwb,r.globe,r.dry,r.sun),m=num(r.minutes);items.push(v);if(v==null||m==null||m<=0)continue;sum+=v*m;minutes+=m;}
  const avg=minutes?sum/minutes:null,limits=HEAT[load]||HEAT.moderate;
  const col=avg==null?null:limits.findIndex(x=>avg<=x);
  return {avg,minutes,items,limits,col:col===-1?4:col};
 }

 /* ---------- 腰椎 MDD ---------- */
 const MDD_TYPES={
  lift:{name:'雙手搬抬',base:1800,per:75},
  front:{name:'身前或身側搬運',base:1000,per:85},
  back:{name:'雙側、肩上或背負搬運',base:1000,per:60},
  bend:{name:'極度彎腰（>90°）',base:1700,per:0},
  custom:{name:'自訂受力（N）',base:0,per:0}
 };
 const MDD_LIMITS={male:{force:3200,daily:5500,ref:25e6,half:12.5e6,item:20,tons:2},female:{force:2500,daily:3500,ref:17e6,half:8.5e6,item:15,tons:1.5}};
 function mddForce(r){const t=MDD_TYPES[r.type]||MDD_TYPES.lift;if(r.type==='custom')return num(r.force);if(r.type==='bend')return t.base;const kg=num(r.kg);return kg==null?null:t.base+t.per*kg;}
 function mdd(rows,sex,days,years){
  const lim=MDD_LIMITS[sex]||MDD_LIMITS.male;let sum=0,tons=0;const items=[];
  for(const r of rows){
   const F=mddForce(r),n=num(r.count),s=num(r.seconds);
   const t=r.type==='bend'?(num(r.hours)??0):(n!=null&&s!=null?n*s/3600:null);
   const counted=F!=null&&t!=null&&t>0&&(r.type==='bend'||F>=lim.force);
   if(counted)sum+=F*F*t;
   const kg=num(r.kg);if(r.type!=='bend'&&r.type!=='custom'&&kg!=null&&kg>=lim.item&&n!=null)tons+=kg*n/1000;
   items.push({F,t,counted});
  }
  const daily=Math.sqrt(8*sum),d=num(days),y=num(years);
  const annual=d!=null?d*daily:null,total=annual!=null&&y!=null?annual*y:null;
  return {daily,annual,total,tons,items,limits:lim};
 }

 if(typeof module!=='undefined'&&module.exports)module.exports={noise,noiseAllowed,excursion,chemical,mixture,toMg,toPpm,wbgt,heat,HEAT,mddForce,mdd,MDD_LIMITS};
 if(typeof document==='undefined')return;

 /* ---------- UI ---------- */
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
 const fmt=(n,d=1)=>n==null||!Number.isFinite(n)?'—':round(n,d).toLocaleString('zh-TW',{maximumFractionDigits:d});
 const DEFAULT={tab:'noise',
  noise:[{level:'',minutes:''}],
  chem:[{name:'',unit:'ppm',pel:'',stel:'',ceiling:false,peak:'',rows:[{c:'',minutes:''}]}],conv:{ppm:'',mg:'',mw:''},
  heat:{load:'moderate',rows:[{nwb:'',globe:'',dry:'',sun:false,minutes:''}]},
  mdd:{sex:'male',days:'220',years:'',rows:[{type:'lift',kg:'',force:'',count:'',seconds:'',hours:''}]}};
 let state,host;
 function read(){try{const s=JSON.parse(root.ScholarStorage?.getItem(KEY)||'null');return s&&typeof s==='object'?Object.assign(structuredClone(DEFAULT),s):structuredClone(DEFAULT);}catch(_){return structuredClone(DEFAULT);}}
 function save(){try{root.ScholarStorage?.setItem(KEY,JSON.stringify(state));}catch(_){}}
 const field=(path,value,label,attrs='')=>'<label class="ex-field"><span>'+label+'</span><input inputmode="decimal" data-path="'+path+'" value="'+esc(value)+'" '+attrs+'></label>';
 const remove=path=>'<button type="button" class="ex-remove" data-remove="'+path+'" aria-label="刪除這一列">×</button>';
 const verdict=(ok,text)=>'<li class="ex-v '+(ok===null?'ex-info':ok?'ex-ok':'ex-bad')+'">'+text+'</li>';

 function noiseHTML(){
  const rows=state.noise.map((r,i)=>'<div class="ex-row">'+field('noise.'+i+'.level',r.level,'音壓級 dBA')+field('noise.'+i+'.minutes',r.minutes,'時間（分鐘）')+remove('noise.'+i)+'</div>').join('');
  return '<p class="ex-lead">每一列一段暴露。依職業安全衛生設施規則第 300 條：容許時間 T＝8／2<sup>(L−90)/5</sup>，80 dBA 以上納入劑量。</p>'+rows+'<button type="button" class="ex-add" data-add="noise">＋ 新增一段</button><div class="ex-out" id="ex-noise-out"></div>';
 }
 function noiseOut(){
  const r=noise(state.noise),n=noise(state.noise,{criterion:85,exchange:3,floor:80});
  if(!r.items.length)return '<p class="ex-empty">輸入音壓級與時間後顯示結果。</p>';
  const v=[];
  v.push(verdict(r.dose<=1,'暴露劑量 '+fmt(r.percent,1)+'%，八小時日時量平均 '+fmt(r.twa,1)+' dBA：'+(r.dose>1?'超出容許暴露劑量（和大於 1）':'未超出容許暴露劑量')));
  v.push(verdict(!(r.twa>85||r.dose>0.5),r.twa>85||r.dose>0.5?'八小時日時量平均超過 85 dBA 或劑量超過 50%：應使勞工戴用有效之耳塞、耳罩等防音防護具':'未達 85 dBA／50%（防音防護具門檻）'));
  if(r.max>115)v.push(verdict(false,'有一段 '+fmt(r.max,1)+' dBA：任何時間不得暴露於超過 115 dBA 之連續性噪音'));
  if(r.hours>0&&Math.abs(r.hours-8)>0.01)v.push(verdict(null,'輸入時間共 '+fmt(r.hours,2)+' 小時；劑量已依實際時間累加，TWA 換算為八小時日時量平均。'));
  v.push(verdict(null,'參考：NIOSH REL（85 dBA、3 dB 交換率）劑量 '+fmt(n.percent,1)+'%，TWA '+fmt(n.twa,1)+' dBA'));
  const t='<table class="ex-table"><thead><tr><th>dBA</th><th>分鐘</th><th>容許時間</th><th>劑量</th></tr></thead><tbody>'+r.items.map(x=>'<tr><td>'+fmt(x.level,1)+'</td><td>'+fmt(x.minutes,0)+'</td><td>'+(x.counted?fmt(x.allowed,2)+' 小時':'未達 80 dBA，不計')+'</td><td>'+fmt(x.part*100,1)+'%</td></tr>').join('')+'</tbody></table>';
  return '<ul class="ex-verdicts">'+v.join('')+'</ul>'+t;
 }

 function chemHTML(){
  const subs=state.chem.map((s,i)=>{
   const p='chem.'+i;
   const rows=s.rows.map((r,j)=>'<div class="ex-row">'+field(p+'.rows.'+j+'.c',r.c,'濃度')+field(p+'.rows.'+j+'.minutes',r.minutes,'時間（分鐘）')+remove(p+'.rows.'+j)+'</div>').join('');
   return '<fieldset class="ex-sub"><legend>有害物 '+(i+1)+(state.chem.length>1?' '+remove(p):'')+'</legend><div class="ex-row ex-row-wide">'
    +'<label class="ex-field ex-name"><span>名稱</span><input data-path="'+p+'.name" value="'+esc(s.name)+'" placeholder="例如 甲苯"></label>'
    +'<label class="ex-field"><span>單位</span><select data-path="'+p+'.unit">'+['ppm','mg/m³','f/cc'].map(u=>'<option'+(u===s.unit?' selected':'')+'>'+u+'</option>').join('')+'</select></label>'
    +field(p+'.pel',s.pel,s.ceiling?'最高容許濃度':'八小時容許濃度')
    +(s.ceiling?'':field(p+'.stel',s.stel,'短時間容許濃度','placeholder="空白＝變量係數"'))
    +'<label class="ex-check"><input type="checkbox" data-path="'+p+'.ceiling"'+(s.ceiling?' checked':'')+'><span>附表註「高」</span></label></div>'
    +rows+'<button type="button" class="ex-add" data-add="'+p+'.rows">＋ 新增採樣</button>'
    +'<div class="ex-row">'+field(p+'.peak',s.peak,'最高 15 分鐘濃度')+'</div><div class="ex-out" data-chem-out="'+i+'"></div></fieldset>';
  }).join('');
  const c=state.conv;
  return '<p class="ex-lead">依勞工作業場所容許暴露標準：八小時日時量平均濃度＝Σ（濃度×時間）／8 小時（未採樣時段視為零）；未列短時間容許濃度者，以容許濃度乘變量係數。</p>'+subs
   +'<button type="button" class="ex-add" data-add="chem">＋ 新增有害物（相加效應）</button><div class="ex-out" id="ex-mix-out"></div>'
   +'<fieldset class="ex-sub"><legend>ppm ↔ mg/m³（25 °C、1 atm）</legend><div class="ex-row">'+field('conv.mw',c.mw,'分子量')+field('conv.ppm',c.ppm,'ppm')+field('conv.mg',c.mg,'mg/m³')+'</div><p class="ex-hint">mg/m³＝ppm×分子量／24.45。輸入其中一個濃度即換算另一個。</p></fieldset>';
 }
 function chemOut(i){
  const s=state.chem[i],r=chemical(s),u=esc(s.unit);
  if(r.e8==null&&r.peak==null)return '<p class="ex-empty">輸入容許濃度與採樣結果後顯示判讀。</p>';
  const v=[];
  if(r.ceiling){
   if(r.top!=null)v.push(verdict(r.pel>0?r.top<=r.pel:null,'最高測值 '+fmt(r.top,3)+' '+u+(r.pel>0?'（最高容許濃度 '+fmt(r.pel,3)+'，比值 '+fmt(r.ceilingRatio,2)+'）：'+(r.top>r.pel?'超出最高容許濃度':'未超出'):'')));
  }else{
   if(r.e8!=null)v.push(verdict(r.pel>0?r.e8<=r.pel:null,'八小時日時量平均 '+fmt(r.e8,3)+' '+u+(r.pel>0?'（容許濃度 '+fmt(r.pel,3)+'，比值 '+fmt(r.ratio,2)+'）：'+(r.e8>r.pel?'超出':'未超出'):'')));
   if(r.minutes>480)v.push(verdict(null,'工作 '+fmt(r.hours,2)+' 小時：全程時量平均 '+fmt(r.shiftTWA,3)+' '+u+'，相當八小時容許濃度 '+fmt(r.equivalent,3)+' '+u+'（判定相同）'));
   if(r.stel!=null&&r.peak!=null)v.push(verdict(r.peak<=r.stel,'最高 15 分鐘 '+fmt(r.peak,3)+' '+u+'（短時間容許濃度 '+fmt(r.stel,3)+(r.stelFromFactor?'＝容許濃度×變量係數 '+r.factor:'')+'）：'+(r.peak>r.stel?'超出':'未超出')));
   else if(r.stel!=null)v.push(verdict(null,'短時間容許濃度 '+fmt(r.stel,3)+' '+u+(r.stelFromFactor?'（容許濃度×變量係數 '+r.factor+'）':'')+'；輸入最高 15 分鐘濃度以判讀'));
  }
  return '<ul class="ex-verdicts">'+v.join('')+'</ul>';
 }
 function mixOut(){
  const results=state.chem.map(chemical),m=mixture(results);
  if(m==null)return '';
  return '<ul class="ex-verdicts">'+verdict(m<=1,'相加效應總和 Σ（濃度／容許濃度）＝'+results.filter(r=>r.ratio!=null).map(r=>fmt(r.ratio,2)).join('＋')+'＝'+fmt(m,2)+'：'+(m>1?'大於 1，超出容許濃度':'未超出'))+'</ul><p class="ex-hint">相互間效應屬相乘或獨立效應者不適用相加計算（第 9 條）。</p>';
 }

 function heatHTML(){
  const h=state.heat;
  const rows=h.rows.map((r,i)=>{const p='heat.rows.'+i;return '<div class="ex-row">'+field(p+'.nwb',r.nwb,'自然濕球 °C')+field(p+'.globe',r.globe,'黑球 °C')+field(p+'.dry',r.dry,'乾球 °C',r.sun?'':'placeholder="有日曬才需要"')+field(p+'.minutes',r.minutes,'時間（分鐘）')+'<label class="ex-check"><input type="checkbox" data-path="'+p+'.sun"'+(r.sun?' checked':'')+'><span>戶外有日曬</span></label><output class="ex-wbgt" data-wbgt="'+i+'"></output>'+remove(p)+'</div>';}).join('');
  return '<p class="ex-lead">依高溫作業勞工作息時間標準第 3–5 條。連續暴露達一小時以上者以每小時、間歇暴露者以二小時計算時量平均。</p>'
   +'<div class="ex-row"><label class="ex-field"><span>工作負荷</span><select data-path="heat.load">'+Object.entries(HEAT_NAMES).map(([k,n])=>'<option value="'+k+'"'+(k===h.load?' selected':'')+'>'+n+'</option>').join('')+'</select></label></div>'
   +'<p class="ex-hint">輕工作：坐姿或立姿以手臂操縱機器；中度工作：走動中提舉或推動一般重量物體；重工作：鏟、掘、推等全身運動。</p>'
   +rows+'<button type="button" class="ex-add" data-add="heat.rows">＋ 新增一段</button><div class="ex-out" id="ex-heat-out"></div>';
 }
 function heatOut(){
  const h=state.heat,r=heat(h.rows,h.load);
  if(r.avg==null)return '<p class="ex-empty">輸入溫度與時間後顯示結果。</p>';
  const name=HEAT_NAMES[h.load]||'中度工作';
  const v=[verdict(r.col<4,'時量平均綜合溫度熱指數 '+fmt(r.avg,1)+' °C（'+name+'）：'+(r.col<4?'作息分配至少為「'+HEAT_COLS[r.col]+'」':'超過 75% 休息之上限 '+r.limits[3]+' °C，表列作息分配均不足'))];
  const t='<table class="ex-table"><thead><tr><th>'+name+'</th>'+HEAT_COLS.map(c=>'<th>'+c+'</th>').join('')+'</tr></thead><tbody><tr><td>WBGT 上限 °C</td>'+r.limits.map((x,i)=>'<td class="'+(i===r.col?'ex-hit':'')+'">'+x.toFixed(1)+'</td>').join('')+'</tr></tbody></table>';
  return '<ul class="ex-verdicts">'+v.join('')+'</ul>'+t;
 }

 function mddHTML(){
  const m=state.mdd;
  const rows=m.rows.map((r,i)=>{const p='mdd.rows.'+i,bend=r.type==='bend',custom=r.type==='custom';
   return '<div class="ex-row"><label class="ex-field ex-type"><span>動作</span><select data-path="'+p+'.type">'+Object.entries(MDD_TYPES).map(([k,t])=>'<option value="'+k+'"'+(k===r.type?' selected':'')+'>'+t.name+'</option>').join('')+'</select></label>'
    +(bend?'':custom?field(p+'.force',r.force,'腰部受力 N'):field(p+'.kg',r.kg,'物重 kg'))
    +(bend?field(p+'.hours',r.hours,'每日時數'):field(p+'.count',r.count,'每日次數')+field(p+'.seconds',r.seconds,'每次秒數'))
    +'<output class="ex-wbgt" data-force="'+i+'"></output>'+remove(p)+'</div>';}).join('');
  return '<p class="ex-lead">依職業性腰椎椎間盤突出認定參考指引之 MDD 公式：雙手搬抬 F＝1,800 N＋75 N/kg；身前或身側搬運 1,000＋85 N/kg；雙側、肩上或背負 1,000＋60 N/kg；極度彎腰 1,700 N。年總劑量＝工作天數×（8 h×ΣF²×t）<sup>1/2</sup>。</p>'
   +'<div class="ex-row"><label class="ex-field"><span>性別</span><select data-path="mdd.sex"><option value="male"'+(m.sex==='male'?' selected':'')+'>男性</option><option value="female"'+(m.sex==='female'?' selected':'')+'>女性</option></select></label>'+field('mdd.days',m.days,'每年工作天數')+field('mdd.years',m.years,'工作年資')+'</div>'
   +rows+'<button type="button" class="ex-add" data-add="mdd.rows">＋ 新增動作</button><div class="ex-out" id="ex-mdd-out"></div>';
 }
 function mddOut(){
  const m=state.mdd,r=mdd(m.rows,m.sex,m.days,m.years),L=r.limits,sex=m.sex==='female'?'女性':'男性';
  if(!r.items.some(x=>x.counted))return '<p class="ex-empty">輸入動作、物重、次數與時間後顯示結果；單次受力'+sex+'需達 '+L.force.toLocaleString()+' N 才納入（極度彎腰一律納入）。</p>';
  const v=[verdict(r.daily>=L.daily?false:true,'每日累積負荷 '+fmt(r.daily,0)+' Nh（'+sex+'閾值 '+L.daily.toLocaleString()+' Nh）：'+(r.daily>=L.daily?'超過':'未達'))];
  if(r.annual!=null)v.push(verdict(null,'年總劑量 '+fmt(r.annual/1e6,2)+' MNh'));
  if(r.total!=null)v.push(verdict(r.total<L.half?true:r.total>=L.ref?false:null,'一生累積劑量 '+fmt(r.total/1e6,2)+' MNh：'+(r.total>=L.ref?'達'+sex+'參考值 '+L.ref/1e6+' MNh':r.total>=L.half?'介於 '+L.half/1e6+'–'+L.ref/1e6+' MNh，須綜合其他工業衛生與職業醫學證據個案考量':'低於參考值之 1/2（'+L.half/1e6+' MNh），可不考慮為職業病')));
  v.push(verdict(r.tons>=L.tons?false:null,'單件 '+L.item+' kg 以上之每日搬抬總重 '+fmt(r.tons,2)+' 噸（'+sex+'認定基準至少 '+L.tons+' 噸）'));
  return '<ul class="ex-verdicts">'+v.join('')+'</ul><p class="ex-hint">MDD 值並非法定容許強度，為個案診斷認定之參考值（orientation value）。</p>';
 }

 const TABS=[['noise','噪音'],['chem','化學物質'],['heat','WBGT'],['mdd','腰椎 MDD']];
 function render(){
  const body={noise:noiseHTML,chem:chemHTML,heat:heatHTML,mdd:mddHTML}[state.tab]||noiseHTML;
  host.innerHTML='<section class="ex-app" aria-labelledby="ex-title"><header class="ex-header"><div><p>EXPOSURE</p><h2 id="ex-title">暴露評估</h2></div><button type="button" class="ex-reset" data-reset>清除此項</button></header>'
   +'<div class="ex-tabs" role="tablist" aria-label="暴露評估項目">'+TABS.map(([k,n])=>'<button type="button" role="tab" id="ex-tab-'+k+'" data-tab="'+k+'" aria-selected="'+(k===state.tab)+'"'+(k===state.tab?'':' tabindex="-1"')+'>'+n+'</button>').join('')+'</div>'
   +'<div class="ex-body" role="tabpanel" aria-labelledby="ex-tab-'+state.tab+'">'+body()+'</div></section>';
  update();
 }
 function update(){
  const q=s=>host.querySelector(s);
  if(state.tab==='noise')q('#ex-noise-out').innerHTML=noiseOut();
  if(state.tab==='chem'){state.chem.forEach((_,i)=>{const o=q('[data-chem-out="'+i+'"]');if(o)o.innerHTML=chemOut(i);});q('#ex-mix-out').innerHTML=mixOut();}
  if(state.tab==='heat'){q('#ex-heat-out').innerHTML=heatOut();state.heat.rows.forEach((r,i)=>{const o=q('[data-wbgt="'+i+'"]');const w=wbgt(r.nwb,r.globe,r.dry,r.sun);if(o)o.textContent=w==null?'':'WBGT '+fmt(w,1)+' °C';});}
  if(state.tab==='mdd'){q('#ex-mdd-out').innerHTML=mddOut();const L=MDD_LIMITS[state.mdd.sex]||MDD_LIMITS.male;state.mdd.rows.forEach((r,i)=>{const o=q('[data-force="'+i+'"]');const F=mddForce(r);if(o){o.textContent=F==null?'':'F '+fmt(F,0)+' N'+(r.type!=='bend'&&F<L.force?'（未達，不計）':'');}});}
 }
 function at(path){const parts=path.split('.');let o=state;for(let i=0;i<parts.length-1;i++)o=o[parts[i]];return [o,parts[parts.length-1]];}
 const blank={noise:()=>({level:'',minutes:''}),chem:()=>structuredClone(DEFAULT.chem[0]),rows:p=>p.startsWith('heat')?{nwb:'',globe:'',dry:'',sun:false,minutes:''}:p.startsWith('mdd')?{type:'lift',kg:'',force:'',count:'',seconds:'',hours:''}:{c:'',minutes:''}};
 function bind(){
  host.addEventListener('input',e=>{
   const el=e.target.closest('[data-path]');if(!el)return;const [o,k]=at(el.dataset.path);
   o[k]=el.type==='checkbox'?el.checked:el.value;
   if(el.dataset.path.startsWith('conv.')){const c=state.conv,mw=num(c.mw);if(mw>0){if(k==='ppm'||k==='mw'&&num(c.ppm)!=null){const v=num(c.ppm);if(v!=null){c.mg=String(round(toMg(v,mw),4));const t=host.querySelector('[data-path="conv.mg"]');if(t)t.value=c.mg;}}else if(k==='mg'){const v=num(c.mg);if(v!=null){c.ppm=String(round(toPpm(v,mw),4));const t=host.querySelector('[data-path="conv.ppm"]');if(t)t.value=c.ppm;}}}}
   if(el.tagName==='SELECT'||el.type==='checkbox')render();else update();save();
  });
  host.addEventListener('click',e=>{
   const b=e.target.closest('button');if(!b)return;
   if(b.dataset.tab){state.tab=b.dataset.tab;render();save();host.querySelector('#ex-tab-'+state.tab)?.focus();return;}
   if(b.dataset.add){const p=b.dataset.add;const [o,k]=p.includes('.')?at(p):[state,p];const list=o[k];list.push(p==='noise'?blank.noise():p==='chem'?blank.chem():blank.rows(p));render();save();const inputs=host.querySelectorAll('[data-path^="'+p+'.'+(list.length-1)+'."]');inputs[0]?.focus();return;}
   if(b.dataset.remove){const parts=b.dataset.remove.split('.');const i=Number(parts.pop());const [o,k]=parts.length>1?at(parts.join('.')):[state,parts[0]];const list=o[k];list.splice(i,1);if(!list.length)list.push(parts[0]==='noise'?blank.noise():parts[0]==='chem'&&parts.length===1?blank.chem():blank.rows(parts.join('.')));render();save();return;}
   if(b.hasAttribute('data-reset')){state[state.tab]=structuredClone(DEFAULT[state.tab]);if(state.tab==='chem')state.conv=structuredClone(DEFAULT.conv);render();save();}
  });
  host.addEventListener('keydown',e=>{const tab=e.target.closest('[data-tab]');if(!tab||!/^Arrow(Left|Right)$/.test(e.key))return;e.preventDefault();const i=TABS.findIndex(t=>t[0]===state.tab),n=(i+(e.key==='ArrowRight'?1:-1)+TABS.length)%TABS.length;state.tab=TABS[n][0];render();save();host.querySelector('#ex-tab-'+state.tab)?.focus();});
 }
 function mount(){
  const target=document.getElementById('cl-exposure');if(!target)return;
  if(host!==target){host=target;state=read();bind();render();}
 }
 root.ScholarSync?.subscribe?.(key=>{if(key===KEY&&host&&!host.contains(document.activeElement)){state=read();render();}});
 root.ScholarExposure={mount,noise,chemical,mixture,heat,mdd};
})(typeof window==='undefined'?globalThis:window);
