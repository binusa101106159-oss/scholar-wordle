'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const H=require('../highlights/highlights.js');
test('畫線總覽：法規畫線依條號排序、跨段同組合併、跳回條文',()=>{
 const store={s02:[{id:'a',g:'a',b:'lx-a-s02-12',s:0,e:4,t:'雇主應',c:'green'},{id:'b-0',g:'b',b:'lx-a-s02-6',s:2,e:5,t:'下列事',c:'yellow'},{id:'b-1',g:'b',b:'lx-a-s02-6-1',s:0,e:3,t:'第二段'},{id:'c',b:'lx-ch-s02-1',s:0,e:2,t:'總則'}]};
 const out=H.textMarks('laws',store).sort((x,y)=>x.order-y.order);
 assert.deepEqual(out.map(x=>[x.where,x.text]),[['','總則'],['第 6 條','下列事 第二段'],['第 12 條','雇主應']]);
 assert.deepEqual(out[1].go,{law:'s02',art:'6'});assert.deepEqual(out[0].go,{law:'s02'});assert.equal(out[2].color,'green');
});
test('畫線總覽：指引以段落編號跳回',()=>{
 const [m]=H.textMarks('guides',{e01:[{id:'x',b:15,s:1,e:3,t:'醫學'}]});assert.deepEqual(m.go,{id:'e01',block:15});assert.equal(m.text,'醫學');
});
test('畫線總覽：AMA 只在頁面文字長度相符時取文字',()=>{
 const store={c05:{'80':{length:10,textVersion:2,ranges:[{id:'r',start:2,end:6}]},'81':{length:99,ranges:[{start:0,end:3}]}}};
 const text=(c,p)=>({'80':'0123456789','81':'abc'})[p];
 const out=H.amaMarks(store,text);
 assert.equal(out[0].text,'2345');assert.equal(out[0].where,'原書第 80 頁');assert.deepEqual(out[0].go,{chapter:'c05',anchor:'ax-page-80'});
 assert.equal(out[1].text,'');
});
test('畫線總覽：LaDou／Fitness 頁內位置、搜尋與 Markdown 匯出',()=>{
 const out=H.bookMarks('ladou',{c05:[{page:'c05-page-3-content',start:4,end:9}]},(c,p)=>p==='c05-page-3-content'?'The worker returned':'');
 assert.equal(out[0].text,'worke');assert.equal(out[0].where,'p.3');assert.deepEqual(out[0].go,{chapter:'c05',anchor:'c05-page-3'});
 out[0].docName='Chapter 5';
 assert.equal(H.filter(out,'WORKE chapter').length,1);assert.equal(H.filter(out,'nothing').length,0);
 assert.equal(H.markdown(out),'# 畫線總覽\n\n## LaDou · Chapter 5\n\n- 〔p.3〕worke\n');
});
