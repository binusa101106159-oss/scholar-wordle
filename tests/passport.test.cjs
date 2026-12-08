'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const P=require('../passport/passport.js');
test('學習護照：預設項目與目標、不含個案',()=>{
 const d=P.normalize(null);
 assert.deepEqual(d.cats.map(c=>[c.name,c.target]),[['門診訓練',100],['職業病診療（報告書）',10],['職業病案例通報（審查通過）',10],['勞工健檢（特作）',null],['環境偵測採樣',null]]);
 assert.equal(d.cats.find(c=>c.id==='odreport').flagTarget,3);assert.equal(d.cats.find(c=>c.id==='checkup').paused,true);
 assert.deepEqual(d.entries,[]);
 // entries of a removed category are dropped
 assert.equal(P.normalize({cats:[{id:'x',name:'X'}],entries:[{id:'1',cat:'y',date:'2026-12-01',label:'a'}]}).entries.length,0);
});
test('學習護照：行事曆關鍵字計數（至今天、刪除的班不算、個人事件算）',()=>{
 const roster=[{id:'r1',title:'門診支援',date:'2026-12-01'},{id:'r2',title:'門診支援',date:'2026-12-20'},{id:'r3',title:'中研院（陳）',date:'2026-11-05'},{id:'r4',title:'門診支援',date:'2026-11-02'}];
 const saved={r4:{deleted:true},m1:{id:'m1',source:'manual',title:'臨場 登翔',date:'2026-11-10'}};
 const ev=P.calendarEvents(roster,saved);
 assert.deepEqual(P.matches(ev,'門診','2026-12-08').map(e=>e.id),['r1']);
 assert.deepEqual(P.matches(ev,'中研院、臨場','2026-12-08').map(e=>e.id).sort(),['m1','r3']);
 assert.deepEqual(P.matches(ev,'','2026-12-08'),[]);
 const data=P.normalize({cats:[{id:'a',name:'A',target:2,keyword:'門診',flagLabel:'訪視',flagTarget:1}],entries:[{id:'e',cat:'a',date:'2026-12-02',label:'x',flag:true}]});
 const [r]=P.progress(data,ev,'2026-12-08');
 assert.equal(r.count,2);assert.equal(r.flags,1);assert.equal(r.percent,100);assert.equal(r.done,true);
 const csv=P.csv(data);assert.ok(csv.startsWith('﻿"項目"'));assert.ok(csv.includes('"A","2026-12-02","x","","是"'));
});
