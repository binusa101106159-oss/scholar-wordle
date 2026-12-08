/* 自訂：桌布、強調色、主題色調、文字（字型、大小、顏色、粗體）、減少動態效果。Settings follow the account (ScholarStorage); an uploaded wallpaper
 * picture stays on this device only. A local mirror applies the look before the page paints. */
(() => {
 'use strict';
 const KEY='scholar-customize-v1',MIRROR='scholar-customize-local',IMAGE='scholar-wallpaper-image',IMAGE_SYNC='scholar-wallpaper-image-v1',TAB_ORDER='scholar-tab-order-v1',READ='scholar-reading-v1';
 // Solid colours; 預設 keeps the site's original background.
 const WALLPAPERS=[
  {id:'default',name:'預設',css:'radial-gradient(40vmax 30vmax at 15% 20%, rgba(197,160,89,0.10), transparent 70%), radial-gradient(35vmax 30vmax at 85% 75%, rgba(56,120,255,0.09), transparent 70%), radial-gradient(30vmax 25vmax at 60% 40%, rgba(29,78,216,0.06), transparent 70%)'},
  {id:'black',name:'純黑',color:'#000000'},
  {id:'graphite',name:'石墨',color:'#1c1c1e'},
  {id:'navy',name:'深藍',color:'#0b1a33'},
  {id:'ocean',name:'海藍',color:'#0e2a47'},
  {id:'forest',name:'墨綠',color:'#0f2a1d'},
  {id:'wine',name:'酒紅',color:'#3a0f1a'},
  {id:'plum',name:'深紫',color:'#2a1840'},
  {id:'brown',name:'咖啡',color:'#2b1d12'},
  {id:'gradient',name:'漸層',css:''},
  {id:'custom',name:'自選顏色',color:''},
  {id:'image',name:'自己的圖片',css:''}
 ];
 const ACCENTS=[['預設藍','#a9c8ff'],['青','#7fe3e3'],['綠','#8fe3a3'],['金','#f2c96b'],['橘','#ffb86b'],['粉','#ff9dc4'],['紫','#c3a7ff'],['白','#f1f5f9']];
 // One-tap original themes: each sets a solid wallpaper, accent, tone and text colour; everything stays adjustable after.
 const THEMES=[
  {id:'gale',name:'疾風',hint:'寶藍 × 亮黃',set:{wallpaper:'custom',color:'#0b2a6b',accent:'#ffd23f',tone:'blue',text:'#ffffff'}},
  {id:'wild',name:'林野',hint:'墨綠 × 古銅金',set:{wallpaper:'custom',color:'#13301f',accent:'#d4a93a',tone:'green',text:'#efe0c0'}},
  {id:'brick',name:'紅磚',hint:'磚紅 × 天空藍',set:{wallpaper:'custom',color:'#5a1712',accent:'#7cc4ff',tone:'warm',text:'#fff4e0'}}
 ];
 const TONES=[['neutral','中性',[255,255,255]],['blue','藍',[120,170,255]],['teal','青綠',[90,210,200]],['green','綠',[110,210,140]],['purple','紫',[180,140,255]],['warm','暖',[255,190,130]],['rose','玫瑰',[255,140,170]]];
 // Fonts: system fonts first where every device has them; 黑體／明體／楷體 also load a web font so they look the same everywhere.
 const FONTS=[
  {id:'default',name:'預設',stack:''},
  {id:'system',name:'系統',stack:'system-ui,-apple-system,"Segoe UI","PingFang TC","Microsoft JhengHei",sans-serif'},
  {id:'sans',name:'黑體',stack:'"Noto Sans TC","PingFang TC","Microsoft JhengHei","Heiti TC",sans-serif',web:'Noto+Sans+TC:wght@400;500;700'},
  {id:'serif',name:'明體',stack:'"Noto Serif TC","Songti TC","PMingLiU","MingLiU",serif',web:'Noto+Serif+TC:wght@400;600;700'},
  {id:'kai',name:'楷體',stack:'"LXGW WenKai TC","Kaiti TC","BiauKai","DFKai-SB",serif',web:'LXGW+WenKai+TC:wght@400;700'}
 ];
 const TEXTS=[['預設',''],['純白','#ffffff'],['暖白','#fff4e0'],['米色','#efe0c0'],['淺灰','#d4d4d8'],['淺藍','#cfe2ff'],['淺綠','#d3f5dc'],['淺粉','#ffd9e6']];
 const HL=[['yellow','黃','#facc15'],['green','綠','#4ade80'],['blue','藍','#60a5fa'],['pink','粉紅','#f472b6'],['orange','橘','#fb923c']];
 // Reading fonts are the readers' own (法規、指引、健檢指引 share scholar-reading-v1).
 const READ_FONTS=[['sans','黑體',"'Noto Sans TC','PingFang TC','Heiti TC','Microsoft JhengHei',system-ui,sans-serif"],['serif','明體',"'Noto Serif TC','Songti TC','PMingLiU','MingLiU','Source Han Serif TC',serif"],['kai','楷體',"'Kaiti TC','BiauKai','DFKai-SB','STKaiti','KaiTi',serif"],['round','圓體',"'Yuanti TC','jf open 粉圓','Hiragino Maru Gothic ProN','PingFang TC',system-ui,sans-serif"]];
 const READ_DEFAULT={size:15.5,lead:1.95,font:'sans'};
 // What a saved theme keeps (the look, not behaviour such as tabs or reading).
 const LOOK=['wallpaper','color','g1','g2','g3','gangle','accent','tone','text','font','glass','radius','line'];
 const DEFAULTS={wallpaper:'default',accent:'',tone:'neutral',dim:35,blur:0,color:'#000000',font:'default',size:100,text:'',bold:false,motion:false,
  g1:'#0b1a33',g2:'#3a0f1a',g3:'',gangle:135,glass:100,radius:100,line:100,compact:false,mode:'dark',lightFrom:7,lightTo:19,readAll:false,
  hl:{},hlNames:{},hiddenTabs:[],start:'',themes:[],schedule:{on:false,kind:'time',a:'',b:'',from:7,to:19}};
 const HEX=/^#[0-9a-f]{6}$/i;
 // '#abc', 'abc', '#AABBCC' → '#aabbcc'; anything else → ''
 function hexOf(v){v=String(v||'').trim().replace(/^#?/,'#').toLowerCase();if(/^#[0-9a-f]{3}$/.test(v))v='#'+[...v.slice(1)].map(c=>c+c).join('');return HEX.test(v)?v:'';}
 const clamp=(v,lo,hi,d)=>Number.isFinite(Number(v))?Math.min(hi,Math.max(lo,Number(v))):d;
 function clean(s){
  s=s&&typeof s==='object'?s:{};
  return {wallpaper:WALLPAPERS.some(w=>w.id===s.wallpaper)?s.wallpaper:'default',accent:HEX.test(s.accent||'')?s.accent.toLowerCase():'',tone:TONES.some(t=>t[0]===s.tone)?s.tone:'neutral',color:HEX.test(s.color||'')?s.color.toLowerCase():'#000000',dim:clamp(s.dim,0,80,35),blur:clamp(s.blur,0,20,0),
   font:FONTS.some(f=>f.id===s.font)?s.font:'default',size:Math.round(clamp(s.size,85,130,100)/5)*5,text:HEX.test(s.text||'')?s.text.toLowerCase():'',bold:s.bold===true,motion:s.motion===true,
   g1:hexOf(s.g1)||DEFAULTS.g1,g2:hexOf(s.g2)||DEFAULTS.g2,g3:hexOf(s.g3),gangle:Math.round(clamp(s.gangle,0,360,135)),
   glass:Math.round(clamp(s.glass,30,250,100)),radius:Math.round(clamp(s.radius,0,200,100)),line:Math.round(clamp(s.line,50,300,100)),compact:s.compact===true,
   mode:['dark','light','auto'].includes(s.mode)?s.mode:'dark',lightFrom:Math.round(clamp(s.lightFrom,0,23,7)),lightTo:Math.round(clamp(s.lightTo,0,24,19)),readAll:s.readAll===true,
   hl:Object.fromEntries(HL.map(([id])=>[id,hexOf(s.hl?.[id])]).filter(([,v])=>v)),
   hlNames:Object.fromEntries(HL.map(([id])=>[id,String(s.hlNames?.[id]||'').trim().slice(0,8)]).filter(([,v])=>v)),
   hiddenTabs:Array.isArray(s.hiddenTabs)?[...new Set(s.hiddenTabs.filter(id=>typeof id==='string'&&/^[\w-]+$/.test(id)&&id!=='game-tab-customize'))]:[],
   start:typeof s.start==='string'&&/^[a-z]+$/.test(s.start)?s.start:'',
   themes:Array.isArray(s.themes)?s.themes.filter(t=>t&&typeof t.id==='string'&&typeof t.name==='string').slice(0,12).map(t=>({id:t.id.slice(0,24),name:t.name.trim().slice(0,16)||'我的主題',look:lookOf(t.look)})):[],
   schedule:(sc=>({on:sc.on===true,kind:sc.kind==='week'?'week':'time',a:typeof sc.a==='string'?sc.a:'',b:typeof sc.b==='string'?sc.b:'',from:Math.round(clamp(sc.from,0,23,7)),to:Math.round(clamp(sc.to,0,24,19))}))(s.schedule&&typeof s.schedule==='object'?s.schedule:{})};
 }
 // A theme's look, cleaned on its own (an image wallpaper only makes sense on the account that has the picture).
 function lookOf(l){l=l&&typeof l==='object'?l:{};const c=clean({...l,themes:[],schedule:{}});return Object.fromEntries(LOOK.map(k=>[k,c[k]]));}
 function shareCode(look){const l={...lookOf(look)};if(l.wallpaper==='image')l.wallpaper='default';return 'SCHOLAR-THEME:'+btoa(unescape(encodeURIComponent(JSON.stringify(l))));}
 function readCode(code){try{const m=String(code).trim().match(/^SCHOLAR-THEME:([A-Za-z0-9+/=]+)$/);if(!m)return null;const l=JSON.parse(decodeURIComponent(escape(atob(m[1]))));return l&&typeof l==='object'?lookOf(l):null;}catch(_){return null;}}
 const parse=t=>{try{return clean(JSON.parse(t||'{}'));}catch(_){return {...DEFAULTS};}};
 const local={get:k=>{try{return localStorage.getItem(k);}catch(_){return null;}},set:(k,v)=>{try{v===null?localStorage.removeItem(k):localStorage.setItem(k,v);return true;}catch(_){return false;}}};
 let settings=parse(local.get(MIRROR)),panel=null,status=null;
 const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
 /* 自動切換 and 淺色模式 by time are worked out on the fly and never written back, so devices do not fight over them. */
 const now=()=>new Date();
 const inHours=(h,from,to)=>from===to?false:from<to?h>=from&&h<to:h>=from||h<to;
 function themeLook(ref,s){if(!ref)return null;const [k,id]=[ref.slice(0,2),ref.slice(2)];if(k==='b:'){const t=THEMES.find(x=>x.id===id);return t?t.set:null;}if(k==='s:'){const t=s.themes.find(x=>x.id===id);return t?t.look:null;}return null;}
 function scheduled(s,d=now()){const sc=s.schedule;if(!sc.on)return '';const day=d.getDay();return sc.kind==='week'?(day===0||day===6?sc.b:sc.a):(inHours(d.getHours(),sc.from,sc.to)?sc.a:sc.b);}
 function effective(s=settings,d=now()){const look=themeLook(scheduled(s,d),s);return look?{...s,...look}:s;}
 function isLight(s,d=now()){return s.mode==='light'||(s.mode==='auto'&&inHours(d.getHours(),s.lightFrom,s.lightTo));}
 function themeName(ref,s=settings){if(!ref)return '目前設定';const k=ref.slice(0,2),id=ref.slice(2);return (k==='b:'?THEMES.find(t=>t.id===id):s.themes.find(t=>t.id===id))?.name||'（已刪除）';}
 function hlName(id){return settings.hlNames[id]||'';}

 /* ---------- text: size, colour and weight ----------
  * The site sizes text in px, so 文字大小 scales the px font-size of every same-origin style rule (and the root
  * font-size for rem/em). 文字顏色 replaces light, unsaturated text colours (the white and grey body text) with the
  * chosen colour, keeping each one's relative brightness and transparency; coloured text (correct/wrong, links,
  * the accent) is left alone. 粗體文字 raises every font-weight a step. Original values are kept, so 預設 restores
  * them exactly. Layout, popups and the page zoom are not touched. */
 const ORIG=new WeakMap();let engineOn=false,queued=0;
 const RAD=new Set(['border-top-left-radius','border-top-right-radius','border-bottom-left-radius','border-bottom-right-radius']);
 const BW=new Set(['border-top-width','border-right-width','border-bottom-width','border-left-width','outline-width']);
 const SP=new Set(['padding-top','padding-right','padding-bottom','padding-left','margin-top','margin-right','margin-bottom','margin-left','row-gap','column-gap']);
 const BG=new Set(['background-color','background-image','background']);
 // Shorthands written with var() leave their longhands empty in the CSSOM, so those are handled as written.
 const SHORT={border:'bw','border-top':'bw','border-right':'bw','border-bottom':'bw','border-left':'bw',outline:'bw',padding:'sp',margin:'sp',gap:'sp','border-radius':'rad',background:'bg'};
 const COLOR=/#[0-9a-f]{3,8}\b|rgba?\([^()]*\)|\b(?:white|black)\b/gi;
 function parseColor(v){
  v=String(v).trim().toLowerCase();if(v==='white')return [255,255,255,1];if(v==='black')return [0,0,0,1];
  let m=v.match(/^#([0-9a-f]{3,8})$/);
  if(m){let h=m[1];if(h.length<5)h=[...h].map(c=>c+c).join('');if(h.length!==6&&h.length!==8)return null;return [0,2,4].map(i=>parseInt(h.slice(i,i+2),16)).concat(h.length===8?parseInt(h.slice(6),16)/255:1);}
  m=v.match(/^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:\s*[,/]\s*([\d.]+)(%?))?\s*\)$/);
  if(m)return [+m[1],+m[2],+m[3],m[4]===undefined?1:m[5]?m[4]/100:+m[4]];
  return null;
 }
 const fmtColor=([r,g,b,a])=>{const o=[r,g,b].map(x=>Math.round(Math.min(255,Math.max(0,x)))).join(', ');return a>=1?'rgb('+o+')':'rgba('+o+', '+Math.round(a*1000)/1000+')';};
 function mapColors(v,fn){return String(v).replace(COLOR,m=>{const c=parseColor(m);return c?fmtColor(fn(c)):m;});}
 function recolor(v,t){
  const c=parseColor(v);if(!c)return v;const [r,g,b,a]=c,mx=Math.max(r,g,b),mn=Math.min(r,g,b);
  if(mx<140||mx-mn>48)return v;
  const o=t.map(x=>Math.round(x*mx/255)).join(', ');return a>=1?'rgb('+o+')':'rgba('+o+', '+a+')';
 }
 /* 淺色模式: flip each colour's lightness and keep its hue, saturation and transparency, so dark glass becomes
    light glass, white text becomes dark and coloured marks keep their meaning. */
 function lighten([r,g,b,a]){
  r/=255;g/=255;b/=255;const mx=Math.max(r,g,b),mn=Math.min(r,g,b),l=(mx+mn)/2;let h=0,s=0;
  if(mx!==mn){const d=mx-mn;s=l>.5?d/(2-mx-mn):d/(mx+mn);h=(mx===r?(g-b)/d+(g<b?6:0):mx===g?(b-r)/d+2:(r-g)/d+4)/6;}
  const L=Math.min(.97,Math.max(.08,1-l)),q=L<.5?L*(1+s):L+s-L*s,p=2*L-q;
  const hue=t=>{t=(t+1)%1;return t<1/6?p+(q-p)*6*t:t<1/2?q:t<2/3?p+(q-p)*(2/3-t)*6:p;};
  return [hue(h+1/3)*255,hue(h)*255,hue(h-1/3)*255,a];
 }
 const scaleSize=(v,f)=>v.replace(/(-?\d*\.?\d+)px/g,(m,n)=>Math.round(n*f*100)/100+'px');
 function heavier(v){const n={normal:400,bold:700,bolder:700,lighter:300}[v]??Number(v);return Number.isFinite(n)&&n>0?String(Math.min(900,n<=400?n+200:n+100)):v;}
 function transform(p,v,E){
  if(p==='font-size'){if(E.f!==1)v=scaleSize(v,E.f);}
  else if(p==='font-weight'){if(E.bold)v=heavier(v);}
  else if(RAD.has(p)||SHORT[p]==='rad'){if(E.rad!==1)v=scaleSize(v,E.rad);}
  else if(BW.has(p)||SHORT[p]==='bw'){if(E.line!==1)v=scaleSize(v,E.line);}
  else if(SP.has(p)||SHORT[p]==='sp'){if(E.sp!==1)v=scaleSize(v,E.sp);}
  COLOR.lastIndex=0;
  if(COLOR.test(v)){
   if(p==='color'&&E.t)v=recolor(v,E.t);
   if(BG.has(p)&&E.glass!==1)v=mapColors(v,c=>c[3]>0&&c[3]<1?[c[0],c[1],c[2],Math.min(1,c[3]*E.glass)]:c);
   if(E.light)v=mapColors(v,lighten);
  }
  return v;
 }
 const tracked=(p,v)=>p==='font-size'||p==='font-weight'||RAD.has(p)||BW.has(p)||SP.has(p)||(COLOR.lastIndex=0,COLOR.test(v));
 function fixStyle(st,E){
  let o=ORIG.get(st);
  if(o===undefined){o=null;for(let i=0;i<st.length;i++){const p=st[i],v=st.getPropertyValue(p);if(v&&tracked(p,v)){o||=new Map();o.set(p,{v,pr:st.getPropertyPriority(p),now:v});}}
   for(const p in SHORT){const v=st.getPropertyValue(p);if(v&&v.includes('var(')&&(SHORT[p]!=='bg'||(COLOR.lastIndex=0,COLOR.test(v)))){o||=new Map();o.set(p,{v,pr:st.getPropertyPriority(p),now:v});}}
   ORIG.set(st,o);}
  if(!o)return;
  for(const [p,x] of o){const val=transform(p,x.v,E);if(x.now!==val){st.setProperty(p,val,x.pr);x.now=val;}}
 }
 function walk(rules,E){for(const r of rules){if(r.type===5)continue;if(r.style)fixStyle(r.style,E);if(r.cssRules&&r.cssRules.length)walk(r.cssRules,E);}}
 function engineState(s){return {f:s.size/100,t:s.text?rgb(s.text):null,bold:s.bold,rad:s.radius/100,line:s.line/100,sp:s.compact?.75:1,glass:s.glass/100,light:isLight(s)};}
 const active=E=>E.f!==1||!!E.t||E.bold||E.rad!==1||E.line!==1||E.sp!==1||E.glass!==1||E.light;
 function runText(){
  queued=0;const E=engineState(effective()),on=active(E);if(!on&&!engineOn)return;engineOn=on;
  for(const sh of document.styleSheets){if(sh.ownerNode&&/^cz-(base|extra)$/.test(sh.ownerNode.id))continue;let rules=null;try{rules=sh.cssRules;}catch(_){continue;}if(rules)walk(rules,E);}
  document.documentElement.style.fontSize=E.f===1?'':E.f*100+'%';
 }
 const queueText=()=>{if(!queued)queued=requestAnimationFrame(runText);};
 // Style sheets that arrive later (lazy tabs) get the same treatment.
 document.addEventListener('load',e=>{if(e.target&&e.target.tagName==='LINK')queueText();},true);
 function watchStyles(){const mo=new MutationObserver(ms=>{if(ms.some(m=>[...m.addedNodes].some(n=>n.nodeName==='STYLE'||n.nodeName==='LINK')))queueText();});mo.observe(document.head,{childList:true});if(document.body)mo.observe(document.body,{childList:true});addEventListener('hashchange',queueText);queueText();}
 // Font family, the bold base weight and 減少動態效果 live in one small sheet the text pass skips.
 function baseSheet(){
  let st=document.getElementById('cz-base');if(st)return;st=document.createElement('style');st.id='cz-base';
  st.textContent='html[data-font] body,html[data-font] body *:not(svg,svg *,.cz-font-chip,#lx-doc *,#gx-doc *,#hx-doc *){font-family:var(--cz-font)!important}'+
   'html[data-font] :is(code,pre,kbd,samp),html[data-font] :is(code,pre,kbd,samp) *{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace!important}'+
   'html[data-bold] body{font-weight:600}'+
   'html[data-motion=reduce] *,html[data-motion=reduce] *::before,html[data-motion=reduce] *::after{animation-duration:.01ms!important;animation-delay:0s!important;animation-iteration-count:1!important;transition-duration:.01ms!important;transition-delay:0s!important;scroll-behavior:auto!important}';
  document.head.append(st);
 }
 function webFont(f){
  let link=document.getElementById('cz-webfont');
  if(!f||!f.web){link?.remove();return;}
  const href='https://fonts.googleapis.com/css2?family='+f.web+'&display=swap';
  if(link&&link.getAttribute('href')===href)return;
  if(!link){link=document.createElement('link');link.id='cz-webfont';link.rel='stylesheet';document.head.append(link);}
  link.href=href;
 }

 function apply(rebuild=true){
  const root=document.documentElement,s=effective(),light=isLight(s),wp=WALLPAPERS.find(w=>w.id===s.wallpaper),img=s.wallpaper==='image'?wallImage():null;
  root.dataset.wallpaper=img||s.wallpaper!=='image'?s.wallpaper:'default';
  const base=img||s.wallpaper!=='image'?wp:WALLPAPERS[0];
  let bg=base.id==='custom'?s.color:base.id==='gradient'?gradientCSS(s):base.color||base.css;
  if(img)bg='linear-gradient(rgba(0,0,0,'+(s.dim/100)+'),rgba(0,0,0,'+(s.dim/100)+')), url("'+img+'") center / cover no-repeat';
  if(light)bg=img?bg.replace(/rgba\(0,0,0,/g,'rgba(255,255,255,'):base.id==='default'?'#f4f6fa':mapColors(bg,lighten);
  if(light){root.dataset.light='';root.style.colorScheme='light';}else{delete root.dataset.light;root.style.colorScheme='';}
  root.style.setProperty('--wallpaper',bg);root.style.setProperty('--wallpaper-blur',img&&s.blur?s.blur+'px':'0px');
  if(s.accent){const [r,g,b]=rgb(s.accent);root.dataset.accent='custom';root.style.setProperty('--accent',s.accent);root.style.setProperty('--accent-rgb',r+','+g+','+b);}
  else{delete root.dataset.accent;root.style.removeProperty('--accent');root.style.removeProperty('--accent-rgb');}
  const tone=TONES.find(t=>t[0]===s.tone);
  if(s.tone!=='neutral'){root.dataset.tone=s.tone;root.style.setProperty('--tone-rgb',tone[2].join(','));}else{delete root.dataset.tone;root.style.removeProperty('--tone-rgb');}
  baseSheet();const font=FONTS.find(f=>f.id===s.font);
  if(font.stack){root.dataset.font=s.font;root.style.setProperty('--cz-font',font.stack);}else{delete root.dataset.font;root.style.removeProperty('--cz-font');}
  webFont(font);
  if(s.bold)root.dataset.bold='';else delete root.dataset.bold;
  if(s.motion)root.dataset.motion='reduce';else delete root.dataset.motion;
  extraSheet(s,light);
  runText();
  if(rebuild)render();
 }
 function wallImage(){return local.get(IMAGE)||(()=>{try{return window.ScholarStorage?.getItem(IMAGE_SYNC)||null;}catch(_){return null;}})();}
 function gradientCSS(s){return 'linear-gradient('+s.gangle+'deg, '+[s.g1,s.g2,s.g3].filter(Boolean).join(', ')+')';}
 /* Generated rules: highlight colours, hidden tabs, reading font for AMA／LaDou／Fitness, and the readers' own ink in light mode. */
 function readStyle(){try{return {...READ_DEFAULT,...(JSON.parse(window.ScholarStorage?.getItem(READ)||'{}')||{}).style};}catch(_){return {...READ_DEFAULT};}}
 function extraSheet(s,light){
  let st=document.getElementById('cz-extra');if(!st){st=document.createElement('style');st.id='cz-extra';document.head.append(st);}
  let css='';
  for(const [id,,def] of HL){const hex=s.hl[id];if(!hex)continue;const [r,g,b]=rgb(hex);
   css+=':is(.lx-hl-'+id+',.gx-hl-'+id+',.hx-hl-'+id+'){background:rgba('+r+','+g+','+b+',.38)!important}:is(.lx-swatch,.gx-swatch,.hx-swatch,.lx-dot,.gx-dot,.hx-dot).'+['lx','gx','hx'].map(x=>x+'-hl-'+id).join(',:is(.lx-swatch,.gx-swatch,.hx-swatch,.lx-dot,.gx-dot,.hx-dot).')+'{background:'+hex+'!important}.hl-c-'+id+'{background:'+hex+'!important}';}
  if(s.hiddenTabs.length)css+=s.hiddenTabs.map(id=>'#scholar-game-tabs>#'+id).join(',')+'{display:none!important}';
  if(s.readAll){const r=readStyle(),f=(READ_FONTS.find(x=>x[0]===r.font)||READ_FONTS[0])[2];css+=':is(.ax-page-content,.ld-page-content,.fw-page-content),:is(.ax-page-content,.ld-page-content,.fw-page-content) *:not(svg,svg *,code,pre,kbd){font-family:'+f+'!important}:is(.ax-page-content,.ld-page-content,.fw-page-content) :is(p,li,td,th){line-height:'+Number(r.lead)+'!important}';}
  if(light)css+=':is(#laws-panel,#lx-annex){--lx-ink:#1f2937!important}#guides-panel,#guides-panel *{--gx-ink:#1f2937!important}#health-panel,#health-panel *{--hx-ink:#1f2937!important}';
  if(st.textContent!==css)st.textContent=css;
 }
 function save(next){
  settings=clean({...settings,...next});const text=JSON.stringify(settings);local.set(MIRROR,text);
  try{window.ScholarStorage?.setItem(KEY,text);}catch(_){/* the look still applies on this device */}
  apply();
 }
 if(!location.hash&&settings.start&&settings.start!=='wordle'){try{history.replaceState(null,'','#'+settings.start);}catch(_){}}
 apply();
 // When the account's settings arrive or change on another device, follow them.
 function fromAccount(){const text=window.ScholarStorage?.getItem(KEY);if(!text)return;const next=parse(text);if(JSON.stringify(next)!==JSON.stringify(settings)){settings=next;local.set(MIRROR,JSON.stringify(settings));apply();}}
 function hook(){watchStyles();runText();if(!window.ScholarSync)return;fromAccount();window.ScholarSync.subscribe(key=>{if(key===KEY)fromAccount();else if(key===IMAGE_SYNC&&settings.wallpaper==='image')apply();else if(key===READ&&settings.readAll)apply(false);});}
 // Time-based switching (自動切換, 淺色模式 自動) is checked every minute.
 let lastLook=JSON.stringify([effective(),isLight(settings)]);setInterval(()=>{const k=JSON.stringify([effective(),isLight(settings)]);if(k!==lastLook){lastLook=k;apply();}},60000);
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',hook,{once:true});else hook();

 /* ---------- panel ---------- */
 const el=(tag,text='',cls='')=>{const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n;};
 function swatch(group,label,selected,paint,onPick){
  const b=el('button','','cz-swatch');b.type='button';b.setAttribute('role','radio');b.setAttribute('aria-checked',String(selected));b.setAttribute('aria-label',label);b.dataset.group=group;
  const chip=el('span','','cz-chip');paint(chip);b.append(chip,el('span',label,'cz-name'));b.onclick=onPick;return b;
 }
 // 色碼 field next to a colour choice: typing a valid code previews it at once, Enter or leaving the field keeps it.
 function hexField(label,value,live,commit){
  const l=el('label','','cz-hex'),i=el('input');i.type='text';i.value=value;i.maxLength=7;i.spellcheck=false;i.autocomplete='off';i.placeholder='#RRGGBB';i.setAttribute('aria-label',label);i.setAttribute('inputmode','text');
  i.oninput=()=>{const h=hexOf(i.value);if(h||!i.value.trim())i.removeAttribute('aria-invalid');else i.setAttribute('aria-invalid','true');if(h)live(h);};
  i.onchange=()=>{const h=hexOf(i.value);if(h)commit(h);else{i.value=value;i.removeAttribute('aria-invalid');}};
  i.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();i.blur();}};
  l.append(el('span','色碼','cz-hex-label'),i);return l;
 }
 function toggle(label,hint,key){
  const b=el('button','','cz-toggle');b.type='button';b.setAttribute('role','switch');b.setAttribute('aria-checked',String(settings[key]));
  const t=el('span','','cz-toggle-text');t.append(el('span',label,'cz-toggle-label'));if(hint)t.append(el('span',hint,'cz-hint'));
  b.append(t,el('span','','cz-knob'));b.onclick=()=>save({[key]:!settings[key]});return b;
 }
 function rangeField(label,key,min,max,step,unit,map=v=>v){
  const l=el('label','','cz-slider'),i=el('input'),v=el('span',map(settings[key])+unit,'cz-value');i.type='range';i.min=String(min);i.max=String(max);i.step=String(step);i.value=String(settings[key]);i.setAttribute('aria-label',label);
  i.oninput=()=>{v.textContent=map(Number(i.value))+unit;settings[key]=Number(i.value);apply(false);};i.onchange=()=>save({[key]:Number(i.value)});l.append(el('span',label),i,v);return l;
 }
 function radios(label,options,value,pick){const g=el('div','','cz-seg');g.setAttribute('role','radiogroup');g.setAttribute('aria-label',label);
  for(const [id,name] of options){const b=el('button',name,'cz-seg-btn');b.type='button';b.setAttribute('role','radio');b.setAttribute('aria-checked',String(value===id));b.onclick=()=>pick(id);g.append(b);}return g;}
 function select(label,options,value,pick){const l=el('label','','cz-select'),x=el('select');x.setAttribute('aria-label',label);for(const [id,name] of options){const o=el('option',name);o.value=String(id);if(String(value)===String(id))o.selected=true;x.append(o);}x.onchange=()=>pick(x.value);l.append(el('span',label),x);return l;}
 const HOURS=[...Array(25).keys()].map(h=>[h,String(h).padStart(2,'0')+':00']);
 function appearanceSection(s){
  const a=section('外觀','模式、面板、圓角、線條與間距；套用到整個網站。');
  a.append(el('h3','模式','cz-sub'),radios('模式',[['dark','深色'],['light','淺色'],['auto','依時間']],s.mode,id=>save({mode:id})));
  if(s.mode==='auto'){const r=el('div','','cz-row');r.append(select('淺色開始',HOURS.slice(0,24),s.lightFrom,v=>save({lightFrom:Number(v)})),select('淺色結束',HOURS,s.lightTo,v=>save({lightTo:Number(v)})));a.append(r,el('p','現在是'+(isLight(s)?'淺色':'深色')+'。','cz-hint'));}
  if(s.mode!=='dark')a.append(el('p','淺色模式會把網站的顏色明暗反轉；少數由程式直接上色的地方可能仍是深色。','cz-hint'));
  a.append(rangeField('面板濃度','glass',30,250,10,'%'),el('p','越低越透明、越能看到桌布；越高越不透明。','cz-hint'));
  a.append(rangeField('圓角','radius',0,200,10,'%'),rangeField('線條粗細','line',50,300,10,'%'));
  a.append(toggle('緊湊模式','縮小留白與間距，一個畫面放更多內容。','compact'));
 }
 function readingSection(){
  const r=readStyle(),a=section('閱讀','法規、指引、健檢指引的內文；與閱讀器內的「閱讀設定」同一組，會同步到帳號。');
  const set=patch=>{try{const p=JSON.parse(window.ScholarStorage.getItem(READ)||'{}')||{};p.style={...(p.style||{}),...patch};window.ScholarStorage.setItem(READ,JSON.stringify(p));}catch(_){}apply();};
  a.append(el('h3','字型','cz-sub'));const g=el('div','','cz-grid cz-grid-font');g.setAttribute('role','radiogroup');g.setAttribute('aria-label','閱讀字型');
  READ_FONTS.forEach(([id,name,stack])=>{const b=swatch('readfont',name,r.font===id,chip=>{chip.classList.add('cz-font-chip');chip.textContent='永 Aa';chip.style.fontFamily=stack;},()=>set({font:id}));b.setAttribute('aria-label','閱讀字型 '+name);g.append(b);});a.append(g);
  const mk=(label,key,min,max,step,unit)=>{const l=el('label','','cz-slider'),i=el('input'),v=el('span',r[key]+unit,'cz-value');i.type='range';i.min=String(min);i.max=String(max);i.step=String(step);i.value=String(r[key]);i.setAttribute('aria-label',label);i.oninput=()=>{v.textContent=i.value+unit;};i.onchange=()=>set({[key]:Number(i.value)});l.append(el('span',label),i,v);return l;};
  a.append(mk('字級','size',13,22,.5,' px'),mk('行距','lead',1.5,2.6,.05,''));
  const pv=el('p','第 6 條　雇主對下列事項，應妥為規劃及採取必要之安全衛生措施。','cz-read-preview');pv.style.fontFamily=(READ_FONTS.find(x=>x[0]===r.font)||READ_FONTS[0])[2];pv.style.fontSize=r.size+'px';pv.style.lineHeight=String(r.lead);a.append(pv);
  a.append(toggle('也套用到 AMA、LaDou、Fitness','用同一個字型與行距閱讀原文書；不影響畫線位置。','readAll'));
 }
 function highlightSection(s){
  const a=section('畫線顏色','法規、指引、健檢指引的五種畫線顏色；可改顏色，也可取名（例如「重點」「考題」）。');
  for(const [id,name,def] of HL){
   const row=el('div','','cz-row cz-hl-row'),c=el('input'),hex=s.hl[id]||def;c.type='color';c.value=hex;c.setAttribute('aria-label',name+'色畫線顏色');
   c.oninput=()=>{settings.hl={...settings.hl,[id]:c.value};apply(false);};c.onchange=()=>save({hl:{...settings.hl,[id]:c.value}});
   const n=el('input');n.type='text';n.maxLength=8;n.value=s.hlNames[id]||'';n.placeholder=name;n.className='cz-hl-name';n.setAttribute('aria-label',name+'色畫線名稱');n.onchange=()=>save({hlNames:{...settings.hlNames,[id]:n.value}});
   const sample=el('span',s.hlNames[id]||name,'cz-hl-sample');const [r,g,b]=rgb(hex);sample.style.background='rgba('+r+','+g+','+b+',.38)';
   row.append(c,hexField(name+'色畫線色碼',hex,h=>{settings.hl={...settings.hl,[id]:h};apply(false);},h=>save({hl:{...settings.hl,[id]:h}})),n,sample);a.append(row);
  }
  const reset=el('button','畫線顏色恢復預設','cz-btn');reset.type='button';reset.onclick=()=>save({hl:{},hlNames:{}});const r=el('div','','cz-row');r.append(reset);a.append(r);
 }
 const navTabs=()=>[...(document.getElementById('scholar-game-tabs')?.querySelectorAll(':scope>.sg-tab')||[])].filter(t=>!t.hidden);
 const tabName=t=>t.textContent.replace('▾','').trim();
 function moveTab(id,dir){
  const nav=document.getElementById('scholar-game-tabs'),list=navTabs(),i=list.findIndex(t=>t.id===id),j=i+dir;if(i<0||j<0||j>=list.length)return;
  if(dir<0)list[j].before(list[i]);else list[j].after(list[i]);
  try{localStorage.setItem(TAB_ORDER,JSON.stringify(navTabs().map(t=>t.id)));}catch(_){}
  nav.dispatchEvent(new Event('scholar:taborder'));render();panel.querySelector('[data-move="'+id+'"][data-dir="'+dir+'"]')?.focus();
 }
 function tabsSection(s){
  const a=section('分頁','調整上方分頁的順序、隱藏用不到的分頁，以及開啟網站時先看到哪一頁。順序只存在這台裝置；隱藏與起始分頁跟著帳號。');
  const list=el('ul','','cz-tabs');
  navTabs().forEach((t,i,all)=>{const li=el('li','','cz-tab-row'),name=el('span',tabName(t),'cz-tab-name');
   const up=el('button','↑','cz-btn cz-btn-small');up.type='button';up.dataset.move=t.id;up.dataset.dir='-1';up.disabled=i===0;up.setAttribute('aria-label',tabName(t)+' 上移');up.onclick=()=>moveTab(t.id,-1);
   const down=el('button','↓','cz-btn cz-btn-small');down.type='button';down.dataset.move=t.id;down.dataset.dir='1';down.disabled=i===all.length-1;down.setAttribute('aria-label',tabName(t)+' 下移');down.onclick=()=>moveTab(t.id,1);
   const show=el('label','','cz-tab-show'),c=el('input');c.type='checkbox';c.checked=!s.hiddenTabs.includes(t.id);c.disabled=t.id==='game-tab-customize';c.setAttribute('aria-label','顯示 '+tabName(t));
   c.onchange=()=>save({hiddenTabs:c.checked?settings.hiddenTabs.filter(x=>x!==t.id):[...settings.hiddenTabs,t.id]});show.append(c,el('span','顯示'));
   li.append(name,up,down,show);list.append(li);});
  a.append(list);
  const opts=[['','Wordle（預設）']].concat([...document.querySelectorAll('#scholar-game-tabs [data-game-tab]')].filter(b=>b.dataset.gameTab!=='wordle').map(b=>[b.dataset.gameTab,tabName(b)]));
  const r=el('div','','cz-row');r.append(select('起始分頁',opts,s.start,v=>save({start:v})));a.append(r);
 }
 function themesSection(s){
  const a=section('我的主題','把目前的桌布、顏色、字型與外觀存成主題，一鍵切換；分享碼可貼給別人匯入。');
  const r=el('div','','cz-row'),name=el('input');name.type='text';name.maxLength=16;name.placeholder='主題名稱';name.className='cz-text';name.setAttribute('aria-label','主題名稱');
  const add=el('button','儲存目前外觀','cz-btn');add.type='button';add.onclick=()=>{if(settings.themes.length>=12){status.textContent='最多 12 個主題。';return;}const look=Object.fromEntries(LOOK.map(k=>[k,settings[k]]));save({themes:[...settings.themes,{id:Date.now().toString(36),name:name.value.trim()||'我的主題 '+(settings.themes.length+1),look}]});status.textContent='已儲存主題。';};
  r.append(name,add);a.append(r);
  if(s.themes.length){const g=el('div','','cz-grid cz-grid-theme');g.setAttribute('role','radiogroup');g.setAttribute('aria-label','我的主題');
   s.themes.forEach(t=>{const on=LOOK.every(k=>JSON.stringify(s[k])===JSON.stringify(t.look[k]));const box=el('div','','cz-my-theme');
    box.append(swatch('mytheme',t.name,on,chip=>{chip.classList.add('cz-theme-chip');chip.style.background=t.look.wallpaper==='gradient'?gradientCSS(t.look):t.look.wallpaper==='custom'?t.look.color:(WALLPAPERS.find(w=>w.id===t.look.wallpaper)?.color||'#0b1220');chip.style.color=t.look.text||'#edf3fb';chip.style.boxShadow='inset 0 -6px 0 '+(t.look.accent||'#a9c8ff');chip.textContent='Aa';},()=>save({...t.look})));
    const tools=el('div','','cz-my-tools');const share=el('button','分享碼','cz-btn cz-btn-small');share.type='button';share.setAttribute('aria-label','複製「'+t.name+'」分享碼');
    share.onclick=async()=>{const code=shareCode(t.look);try{await navigator.clipboard.writeText(code);status.textContent='已複製「'+t.name+'」的分享碼。';}catch(_){window.prompt('分享碼',code);}};
    const del=el('button','刪除','cz-btn cz-btn-small');del.type='button';del.setAttribute('aria-label','刪除「'+t.name+'」');del.onclick=()=>{save({themes:settings.themes.filter(x=>x.id!==t.id)});status.textContent='已刪除主題。';};
    tools.append(share,del);box.append(tools);g.append(box);});a.append(g);}
  const im=el('div','','cz-row'),code=el('input');code.type='text';code.placeholder='貼上 SCHOLAR-THEME: 開頭的分享碼';code.className='cz-text cz-code';code.setAttribute('aria-label','分享碼');
  const go=el('button','匯入','cz-btn');go.type='button';go.onclick=()=>{const look=readCode(code.value);if(!look){status.textContent='分享碼無法辨識。';return;}if(settings.themes.length>=12){status.textContent='最多 12 個主題。';return;}save({themes:[...settings.themes,{id:Date.now().toString(36),name:'匯入的主題 '+(settings.themes.length+1),look}]});status.textContent='已匯入主題。';};
  im.append(code,go);a.append(im);
 }
 function scheduleSection(s){
  const a=section('自動切換','依時間或平日／週末自動換主題；只改變顯示，不會改掉你存的設定。'),sc=s.schedule,set=patch=>save({schedule:{...settings.schedule,...patch}});
  const b=el('button','','cz-toggle');b.type='button';b.setAttribute('role','switch');b.setAttribute('aria-checked',String(sc.on));const tt=el('span','','cz-toggle-text');tt.append(el('span','自動切換主題','cz-toggle-label'));b.append(tt,el('span','','cz-knob'));b.onclick=()=>set({on:!sc.on});a.append(b);
  if(!sc.on)return;
  a.append(radios('切換方式',[['time','依時間'],['week','平日／週末']],sc.kind,id=>set({kind:id})));
  const opts=[['','目前設定']].concat(THEMES.map(t=>['b:'+t.id,t.name]),s.themes.map(t=>['s:'+t.id,t.name]));
  const r=el('div','','cz-row');
  if(sc.kind==='time')r.append(select('白天',opts,sc.a,v=>set({a:v})),select('從',HOURS.slice(0,24),sc.from,v=>set({from:Number(v)})),select('到',HOURS,sc.to,v=>set({to:Number(v)})),select('其他時間',opts,sc.b,v=>set({b:v})));
  else r.append(select('平日',opts,sc.a,v=>set({a:v})),select('週末',opts,sc.b,v=>set({b:v})));
  a.append(r,el('p','現在套用：'+themeName(scheduled(s)),'cz-hint'));
 }
 function section(title,hint){const s=el('section','','cz-card');s.append(el('h2',title));if(hint)s.append(el('p',hint,'cz-hint'));panel.querySelector('.cz-wrap').append(s);return s;}
 async function upload(file){
  if(!file||!/^image\//.test(file.type)){status.textContent='請選擇圖片檔。';return;}
  try{
   const bitmap=await createImageBitmap(file),max=2560,scale=Math.min(1,max/Math.max(bitmap.width,bitmap.height));
   const canvas=document.createElement('canvas');canvas.width=Math.round(bitmap.width*scale);canvas.height=Math.round(bitmap.height*scale);
   canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);
   let data='';for(const q of [0.85,0.7,0.55]){data=canvas.toDataURL('image/jpeg',q);if(data.length<3_000_000)break;}
   if(!local.set(IMAGE,data)){status.textContent='圖片太大，這台裝置存不下；請換一張較小的圖片。';return;}
   // A smaller copy follows the account so other devices show the same picture.
   const small=document.createElement('canvas'),k=Math.min(1,1600/Math.max(canvas.width,canvas.height));small.width=Math.round(canvas.width*k);small.height=Math.round(canvas.height*k);small.getContext('2d').drawImage(canvas,0,0,small.width,small.height);
   let shared='';for(const q of [0.8,0.65,0.5,0.4]){shared=small.toDataURL('image/jpeg',q);if(shared.length<650_000)break;}
   let synced=false;try{if(window.ScholarSync?.status?.().user&&shared.length<900_000){window.ScholarStorage.setItem(IMAGE_SYNC,shared);synced=true;}}catch(_){}
   save({wallpaper:'image'});status.textContent=synced?'已套用圖片桌布，並同步到帳號。':'已套用圖片桌布（未登入，只存在這台裝置）。';
  }catch(_){status.textContent='無法讀取這張圖片。';}
 }
 function render(){
  if(!panel||panel.hidden&&!panel.firstChild)return;
  const s=settings,hasImage=!!wallImage(),scroll=panel.scrollTop;
  panel.replaceChildren();const wrap=el('div','','cz-wrap');panel.append(wrap);
  const head=el('header','','cz-head');head.append(el('h1','自訂'),el('p','所有設定會跟著帳號同步到其他裝置；上傳的圖片只存在這台裝置。','cz-hint'));wrap.append(head);
  const th=section('一鍵主題','一次換好桌布、強調色、色調和文字顏色；之後每一項仍可單獨調整。');
  const thg=el('div','','cz-grid cz-grid-theme');thg.setAttribute('role','radiogroup');thg.setAttribute('aria-label','一鍵主題');
  THEMES.forEach(t=>{const on=Object.entries(t.set).every(([k,v])=>s[k]===v);
   thg.append(swatch('theme',t.name,on,chip=>{chip.classList.add('cz-theme-chip');chip.style.background=t.set.color;chip.style.color=t.set.text;chip.style.boxShadow='inset 0 -6px 0 '+t.set.accent;chip.textContent='Aa';chip.title=t.hint;},()=>save({...t.set})));});
  th.append(thg);
  const wp=section('桌布');const grid=el('div','','cz-grid');grid.setAttribute('role','radiogroup');grid.setAttribute('aria-label','桌布');
  for(const w of WALLPAPERS){
   if(w.id==='image'&&!hasImage)continue;
   if(w.id==='custom'){
    const label=el('label','','cz-swatch cz-wall-custom'),chip=el('span','','cz-chip cz-wall'),pick=el('input');pick.type='color';pick.value=s.color;pick.setAttribute('aria-label','自選桌布顏色');
    chip.style.background=s.color;label.setAttribute('aria-checked',String(s.wallpaper==='custom'));label.append(chip,pick,el('span',w.name,'cz-name'));
    pick.oninput=()=>{chip.style.background=pick.value;settings.color=pick.value;settings.wallpaper='custom';apply(false);};pick.onchange=()=>save({wallpaper:'custom',color:pick.value});
    grid.append(label);continue;
   }
   grid.append(swatch('wallpaper',w.name,s.wallpaper===w.id,chip=>{chip.classList.add('cz-wall');chip.style.background=w.id==='image'?'url("'+wallImage()+'") center/cover':w.id==='gradient'?gradientCSS(s):w.color||w.css+', #000';},()=>save({wallpaper:w.id})));
  }
  wp.append(grid);
  const wallNow=WALLPAPERS.find(w=>w.id===s.wallpaper);
  const wallHex=el('div','','cz-row');wallHex.append(hexField('桌布色碼',s.wallpaper==='custom'?s.color:wallNow&&wallNow.color||s.color,
   h=>{settings.color=h;settings.wallpaper='custom';const c=panel.querySelector('.cz-wall-custom .cz-chip');if(c)c.style.background=h;apply(false);},h=>save({wallpaper:'custom',color:h})));
  wp.append(wallHex);
  if(s.wallpaper==='gradient'){
   const gr=el('div','','cz-row cz-gradient');
   [['g1','第一色'],['g2','第二色'],['g3','第三色（可空白）']].forEach(([k,label])=>{const box=el('div','','cz-gcolor'),c=el('input');c.type='color';c.value=s[k]||'#000000';c.setAttribute('aria-label',label);
    c.oninput=()=>{settings[k]=c.value;apply(false);};c.onchange=()=>save({[k]:c.value});box.append(el('span',label,'cz-hex-label'),c,hexField(label+'色碼',s[k]||'',h=>{settings[k]=h;apply(false);},h=>save({[k]:h})));
    if(k==='g3'&&s.g3){const x=el('button','移除','cz-btn cz-btn-small');x.type='button';x.onclick=()=>save({g3:''});box.append(x);}gr.append(box);});
   wp.append(gr,rangeField('角度','gangle',0,360,5,'°'));
  }
  const row=el('div','','cz-row'),pick=el('input');pick.type='file';pick.accept='image/*';pick.id='cz-upload';pick.className='cz-file';pick.onchange=()=>upload(pick.files[0]);
  const up=el('label',hasImage?'更換圖片':'上傳圖片','cz-btn');up.htmlFor='cz-upload';row.append(pick,up);
  if(hasImage){const rm=el('button','移除圖片','cz-btn');rm.type='button';rm.onclick=()=>{local.set(IMAGE,null);try{if(window.ScholarStorage?.getItem(IMAGE_SYNC))window.ScholarStorage.removeItem?window.ScholarStorage.removeItem(IMAGE_SYNC):window.ScholarStorage.setItem(IMAGE_SYNC,'');}catch(_){}save({wallpaper:s.wallpaper==='image'?'default':s.wallpaper});status.textContent='已移除圖片。';};row.append(rm);}
  wp.append(row);
  if(s.wallpaper==='image'&&hasImage){
   const slider=(label,key,max,unit)=>{const l=el('label','','cz-slider'),i=el('input'),v=el('span',s[key]+unit,'cz-value');i.type='range';i.min='0';i.max=String(max);i.value=String(s[key]);i.setAttribute('aria-label',label);i.oninput=()=>{v.textContent=i.value+unit;settings[key]=Number(i.value);apply(false);};i.onchange=()=>save({[key]:Number(i.value)});l.append(el('span',label),i,v);return l;};
   wp.append(slider('變暗','dim',80,'%'),slider('模糊','blur',20,' px'));
  }
  if(s.wallpaper==='image'&&!hasImage)wp.append(el('p','另一台裝置選了圖片桌布；這台沒有那張圖片，暫時顯示預設光暈。','cz-hint'));
  const ac=section('強調色','用在目前分頁、主要按鈕、核取方塊與焦點外框。');const ag=el('div','','cz-grid cz-grid-color');ag.setAttribute('role','radiogroup');ag.setAttribute('aria-label','強調色');
  ACCENTS.forEach(([name,hex],i)=>ag.append(swatch('accent',name,(s.accent||'')===(i===0?'':hex),chip=>{chip.style.background=hex;},()=>save({accent:i===0?'':hex}))));
  const custom=el('label','','cz-swatch cz-custom'),ci=el('input');ci.type='color';ci.value=s.accent||'#a9c8ff';ci.setAttribute('aria-label','自訂強調色');ci.oninput=()=>save({accent:ci.value});
  const isCustom=!!s.accent&&!ACCENTS.some(([,h])=>h===s.accent);custom.setAttribute('aria-checked',String(isCustom));custom.append(ci,el('span','自訂','cz-name'));ag.append(custom);ac.append(ag);
  const acHex=el('div','','cz-row');acHex.append(hexField('強調色色碼',s.accent||'#a9c8ff',h=>{settings.accent=h;apply(false);},h=>save({accent:h})));ac.append(acHex);
  const tn=section('主題色調','為玻璃面板與導覽列加上淡淡的顏色。');const tg=el('div','','cz-grid cz-grid-color');tg.setAttribute('role','radiogroup');tg.setAttribute('aria-label','主題色調');
  TONES.forEach(([id,name,c])=>tg.append(swatch('tone',name,s.tone===id,chip=>{chip.style.background='rgb('+c.map(v=>Math.round(v*.35+11*.65)).join(',')+')';},()=>save({tone:id}))));tn.append(tg);
  const tx=section('文字','字型、大小、顏色與粗細會套用到整個網站。');
  tx.append(el('h3','字型','cz-sub'));
  const fg=el('div','','cz-grid cz-grid-font');fg.setAttribute('role','radiogroup');fg.setAttribute('aria-label','字型');
  FONTS.forEach(f=>fg.append(swatch('font',f.name,s.font===f.id,chip=>{chip.classList.add('cz-font-chip');chip.textContent='永 Aa';chip.style.fontFamily=f.stack||"'Roboto','Noto Sans TC','PingFang TC','Microsoft JhengHei',system-ui,sans-serif";},()=>save({font:f.id}))));
  tx.append(fg);
  if(s.font!=='default'&&FONTS.find(f=>f.id===s.font).web)tx.append(el('p','黑體、明體、楷體需要網路下載字型；離線時會改用裝置內建的相近字型。','cz-hint'));
  const sl=el('label','','cz-slider'),si=el('input'),sv=el('span',s.size+'%','cz-value');si.type='range';si.min='85';si.max='130';si.step='5';si.value=String(s.size);si.setAttribute('aria-label','文字大小');
  si.oninput=()=>{sv.textContent=si.value+'%';settings.size=Number(si.value);apply(false);};si.onchange=()=>save({size:Number(si.value)});sl.append(el('span','文字大小'),si,sv);tx.append(sl);
  tx.append(el('p','預覽：勞工健康保護規則 第 6 條 · Aa Bb 123','cz-preview'));
  tx.append(el('h3','文字顏色','cz-sub'),el('p','換掉白色與灰色的內文；紅綠等有意義的顏色維持原樣。','cz-hint'));
  const tg2=el('div','','cz-grid cz-grid-color');tg2.setAttribute('role','radiogroup');tg2.setAttribute('aria-label','文字顏色');
  TEXTS.forEach(([name,hex])=>tg2.append(swatch('text',name,s.text===hex,chip=>{chip.style.background=hex||'#edf3fb';if(!hex)chip.classList.add('cz-chip-default');},()=>save({text:hex}))));
  const tc=el('label','','cz-swatch cz-custom'),tci=el('input');tci.type='color';tci.value=s.text||'#ffffff';tci.setAttribute('aria-label','自訂文字顏色');tci.oninput=()=>{settings.text=tci.value;apply(false);};tci.onchange=()=>save({text:tci.value});
  tc.setAttribute('aria-checked',String(!!s.text&&!TEXTS.some(([,h])=>h===s.text)));tc.append(tci,el('span','自訂','cz-name'));tg2.append(tc);tx.append(tg2);
  const txHex=el('div','','cz-row');txHex.append(hexField('文字顏色色碼',s.text||'#ffffff',h=>{settings.text=h;apply(false);},h=>save({text:h})));tx.append(txHex);
  tx.append(toggle('粗體文字','所有文字加粗一級，較好閱讀。','bold'));
  appearanceSection(s);readingSection();highlightSection(s);tabsSection(s);themesSection(s);scheduleSection(s);
  const ot=section('其他');ot.append(toggle('減少動態效果','關閉翻牌、滑動與淡入淡出等動畫。','motion'));
  const foot=el('div','','cz-row cz-foot'),reset=el('button','全部恢復預設','cz-btn');reset.type='button';reset.onclick=()=>{save({...DEFAULTS});status.textContent='已恢復預設。';};
  status=status||el('p','','cz-status');status.setAttribute('role','status');foot.append(reset);wrap.append(foot,status);panel.scrollTop=scroll;
 }
 function show(){
  panel=document.getElementById('customize-panel');
  // Small font slices for the 字型 previews only (the text= parameter keeps them to a few glyphs).
  if(!document.getElementById('cz-webfont-preview')){const l=document.createElement('link');l.id='cz-webfont-preview';l.rel='stylesheet';l.href='https://fonts.googleapis.com/css2?family=Noto+Sans+TC&family=Noto+Serif+TC&family=LXGW+WenKai+TC&text='+encodeURIComponent('永Aa')+'&display=swap';document.head.append(l);}
  render();
 }
 window.ScholarCustomize={show,hlName,effective:()=>({...effective()}),isLight:()=>isLight(settings),shareCode,readCode,lighten,mapColors,THEMES,get settings(){return {...settings};},WALLPAPERS,ACCENTS,TONES,FONTS,TEXTS,clean,hexOf,recolor};
})();
