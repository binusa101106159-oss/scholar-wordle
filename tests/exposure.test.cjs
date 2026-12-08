'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const E=require('../calculator/exposure.js');
const near=(a,b,eps=0.05)=>assert.ok(Math.abs(a-b)<=eps,a+' ≈ '+b);

test('噪音：第 300 條對照表、劑量相加、80 dBA 以下不計、TWA 換算',()=>{
 for(const [L,T] of [[90,8],[92,6.06],[95,4],[97,3.03],[100,2],[105,1],[110,0.5],[115,0.25]])near(E.noiseAllowed(L),T,0.01);
 // 95 dBA 4 h + 90 dBA 4 h = 1 + 0.5 = 150%
 let r=E.noise([{level:95,minutes:240},{level:90,minutes:240}]);near(r.dose,1.5,1e-9);near(r.twa,92.9,0.05);
 // 90 dBA 8 h = 100%, TWA 90
 r=E.noise([{level:90,minutes:480}]);near(r.dose,1,1e-9);near(r.twa,90,1e-6);
 // 85 dBA 8 h = 50%, TWA 85
 r=E.noise([{level:85,minutes:480}]);near(r.dose,0.5,1e-9);near(r.twa,85,0.01);
 // below 80 dBA is not counted
 r=E.noise([{level:79.9,minutes:480},{level:90,minutes:240}]);near(r.dose,0.5,1e-9);
 // NIOSH 3 dB: 88 dBA 4 h = 100%
 r=E.noise([{level:88,minutes:240}],{criterion:85,exchange:3});near(r.dose,1,1e-9);near(r.twa,85,1e-6);
 assert.equal(E.noise([{level:'',minutes:60}]).twa,null);
});

test('化學：八小時時量平均、變量係數、短時間與最高容許濃度、相加效應',()=>{
 assert.deepEqual([0.5,1,9.9,10,99,100,999,1000].map(E.excursion),[3,2,2,1.5,1.5,1.25,1.25,1]);
 // 甲苯 PEL 100 ppm: 120 ppm 2 h + 80 ppm 4 h + 0 for 2 h → (240+320)/8 = 70
 let r=E.chemical({pel:100,rows:[{c:120,minutes:120},{c:80,minutes:240}],peak:130});
 near(r.e8,70,1e-9);near(r.ratio,0.7,1e-9);assert.equal(r.factor,1.25);near(r.stel,125,1e-9);assert.ok(r.peak>r.stel);
 // a listed STEL wins over the factor
 r=E.chemical({pel:100,stel:150,rows:[{c:100,minutes:480}],peak:130});near(r.stel,150,1e-9);assert.equal(r.stelFromFactor,false);
 // 10 h shift: equivalent limit = PEL × 8/10, same verdict as Σ/8
 r=E.chemical({pel:50,rows:[{c:42,minutes:600}]});near(r.e8,52.5,1e-9);near(r.shiftTWA,42,1e-9);near(r.equivalent,40,1e-9);
 // ceiling substance ("高")
 r=E.chemical({pel:5,ceiling:true,rows:[{c:3,minutes:30}],peak:6});assert.equal(r.stel,null);near(r.ceilingRatio,1.2,1e-9);
 // additive
 const a=E.chemical({pel:100,rows:[{c:60,minutes:480}]}),b=E.chemical({pel:50,rows:[{c:30,minutes:480}]});near(E.mixture([a,b]),1.2,1e-9);
 assert.equal(E.mixture([a]),null);
 near(E.toMg(100,92.14),376.85,0.01);near(E.toPpm(376.85,92.14),100,0.01);
});

test('WBGT：日曬／無日曬公式、時量平均、第 5 條作息分配',()=>{
 near(E.wbgt(25,40,32,true),0.7*25+0.2*40+0.1*32,1e-9);near(E.wbgt(25,40,null,false),0.7*25+0.3*40,1e-9);
 assert.equal(E.wbgt(25,40,null,true),null);
 // 30 min at 29.5 + 30 min at 27.5 → 28.5; 中度工作: 28.0 < 28.5 ≤ 29.4 → 25% 休息
 const rows=[{nwb:25,globe:40,sun:false,minutes:30},{nwb:25,globe:100/3*1,sun:false,minutes:30}];
 rows[0].globe=(29.5-17.5)/0.3;rows[1].globe=(27.5-17.5)/0.3;
 let r=E.heat(rows,'moderate');near(r.avg,28.5,1e-9);assert.equal(r.col,1);
 r=E.heat(rows,'light');assert.equal(r.col,0);
 r=E.heat([{nwb:30,globe:40,minutes:60}],'heavy');near(r.avg,33,1e-9);assert.equal(r.col,4);
});

test('腰椎 MDD：指引公式、單次受力門檻、每日與一生累積劑量',()=>{
 assert.equal(E.mddForce({type:'lift',kg:20}),3300);assert.equal(E.mddForce({type:'front',kg:30}),3550);assert.equal(E.mddForce({type:'back',kg:50}),4000);assert.equal(E.mddForce({type:'bend'}),1700);
 // 男性：25 kg 雙手搬抬 (3,675 N) 每日 400 次 × 3 秒 = 1/3 h；18 kg (3,150 N) 未達 3,200 N 不計
 const rows=[{type:'lift',kg:25,count:400,seconds:3},{type:'lift',kg:18,count:400,seconds:3}];
 let r=E.mdd(rows,'male',220,10);
 const daily=Math.sqrt(8*3675**2*(400*3/3600));near(r.daily,daily,1e-6);assert.deepEqual(r.items.map(x=>x.counted),[true,false]);
 near(r.annual,220*daily,1e-3);near(r.total,2200*daily,1e-3);
 near(r.tons,10,1e-9);// 只算 ≥20 kg：25×400
 // 女性門檻 2,500 N：18 kg 也納入；≥15 kg 計入總重
 r=E.mdd(rows,'female',220,10);assert.deepEqual(r.items.map(x=>x.counted),[true,true]);near(r.tons,17.2,1e-9);
 // 極度彎腰一律納入
 r=E.mdd([{type:'bend',hours:2}],'male',220,1);near(r.daily,Math.sqrt(8*1700**2*2),1e-6);
});
