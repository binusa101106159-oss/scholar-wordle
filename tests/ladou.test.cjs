const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const index=JSON.parse(fs.readFileSync(path.join(root,'ladou/index.json'),'utf8'));
const chapter=JSON.parse(fs.readFileSync(path.join(root,index.chapters.find(c=>c.id==='appendix-a').file),'utf8'));
const {findMatches,outlineTree}=require('../ladou/ladou.js');
test('LaDou keeps all 30 source pages, numbered tables, figures and its final references',()=>{
 assert.deepEqual(chapter.pages.map(p=>p.number),Array.from({length:30},(_,i)=>i+1));
 for(const id of [1,2,3,4,5,6])assert.ok(chapter.objects.some(o=>o.label===`Table A–${id}`));
 assert.equal(chapter.objects.filter(o=>o.kind==='figure').length,4);
 assert.equal(chapter.objects.filter(o=>o.kind==='table').length,17);
 assert.equal(chapter.outline.length,49);
 assert.match(chapter.pages.at(-1).html,/Lash/);assert.match(chapter.pages.at(-1).html,/R Project/);
 const html=chapter.pages.map(p=>p.html).join('');assert.doesNotMatch(html,/Downloaded|140\.112\.|Access Provided/);
 const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);assert.equal(new Set(ids).size,ids.length);
 for(const match of html.matchAll(/src="([^"]+)"/g))assert.ok(fs.existsSync(path.join(root,match[1])),match[1]);
});
test('the eight missing source assets are explicitly reconstructed and the unit conflict is disclosed',()=>{
 assert.equal(chapter.repairs.count,8);assert.equal(chapter.repairs.edition,4);
 const table=chapter.objects.find(o=>o.label==='Table A–2');assert.match(table.html,/Crude death rate/);assert.match(table.html,/Infant mortality rate/);assert.match(table.html,/100,000 live births/);assert.match(table.html,/單位矛盾/);
 const exposure=chapter.objects.find(o=>o.label==='Table A–5');assert.match(exposure.html,/>Yes</);assert.match(exposure.html,/>No</);
 assert.match(chapter.pages[3].html,/62\.0/);assert.match(chapter.pages[3].html,/6\.25/);
 const mean=chapter.objects.find(o=>o.label==='Table A–1');assert.match(mean.html,/6\.25/);assert.equal((mean.html.match(/\[n\/2\] observation/g)||[]).length,1);assert.match(mean.html,/ld-repaired">\+</);
});
test('chapter word search handles literal special characters, repeated terms and empty queries',()=>{
 assert.deepEqual(findMatches('Risk risk RISK','risk'),[[0,4],[5,9],[10,14]]);
 assert.deepEqual(findMatches('p < 0.05; [n/2]','[n/2]'),[[10,15]]);
 assert.deepEqual(findMatches('anything','  '),[]);
});
test('the collapsible outline preserves source order and attaches each section to its nearest parent',()=>{
 const tree=outlineTree(chapter.outline),flat=nodes=>nodes.flatMap(n=>[n.id,...flat(n.children)]);
 assert.deepEqual(flat(tree),chapter.outline.map(h=>h.id));
 const bio=tree.find(h=>h.title==='I. BIOSTATISTICS');assert.ok(bio.children.some(h=>h.title==='DESCRIPTIVE STATISTICS'));
 const epi=tree.find(h=>h.title==='II. EPIDEMIOLOGY');assert.ok(epi.children.some(h=>h.title==='SOURCES OF BIAS'));
});
test('the first five chapters retain their source pages, complete figures, tables and references',()=>{
 assert.deepEqual(index.chapters.map(c=>c.id),['c01','c02','c03','c04','c05','c06','c07','c08','c09','c10','c11','c12','c13','c14','c15','c16','c17','c18','c19','c20','c21','c22','c23','c24','c25','c26','c27','c28','c29','c30','c31','c32','c33','c34','c35','c36','c37','c38','c39','c40','c41','c42','c43','c44','c45','c46','c47','c48','c49','c50','c51','c52','c53','c54','c55','appendix-a']);
 const pages=[6,8,10,6,11],objects=[0,2,2,0,1];
 for(let i=0;i<5;i++){
  const data=JSON.parse(fs.readFileSync(path.join(root,index.chapters[i].file),'utf8'));
  assert.equal(data.pages.length,pages[i]);assert.equal(data.objects.length,objects[i]);
  assert.deepEqual(data.pages.map(p=>p.number),Array.from({length:pages[i]},(_,n)=>n+1));
  const html=data.pages.map(p=>p.html).join('');assert.doesNotMatch(html,/140\.112\.|Downloaded|<!--figure/);
  assert.match(html,i===1?/Other References/:/REFERENCES/);
  for(const img of html.matchAll(/src="([^"]+)"/g))assert.ok(fs.existsSync(path.join(root,img[1])));
 }
 const c2=JSON.parse(fs.readFileSync(path.join(root,index.chapters[1].file),'utf8'));
 assert.match(c2.pages[0].html,/c02-figure-2-1/);assert.match(c2.pages[0].html,/520/);
 assert.deepEqual(c2.objects.find(o=>o.kind==='figure').sourcePages,[1,2]);
 const c1=JSON.parse(fs.readFileSync(path.join(root,index.chapters[0].file),'utf8'));assert.equal(c1.pages[5].blank,true);
});

test('chapters 6–10 preserve all 133 pages, all 52 complete objects and original image assets',()=>{
 const sizes=[41,3,35,37,17],tables=[7,0,1,10,2],figures=[21,0,8,0,3];
 for(let i=0;i<5;i++){
  const entry=index.chapters.find(c=>c.id===`c${String(i+6).padStart(2,'0')}`);
  const data=JSON.parse(fs.readFileSync(path.join(root,entry.file),'utf8'));
  assert.equal(data.pages.length,sizes[i]);
  assert.equal(data.objects.filter(o=>o.kind==='table').length,tables[i]);
  assert.equal(data.objects.filter(o=>o.kind==='figure').length,figures[i]);
  const html=data.pages.map(p=>p.html).join('');assert.doesNotMatch(html,/140\.112\.|Downloaded|Access Provided|<!--figure/);
  assert.deepEqual(data.pages.map(p=>p.number),Array.from({length:sizes[i]},(_,j)=>j+1));
  const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);assert.equal(new Set(ids).size,ids.length);
  for(const img of html.matchAll(/src="([^"]+)"/g))assert.ok(fs.existsSync(path.join(root,img[1])),img[1]);
  for(const object of data.objects){assert.ok(object.title);assert.ok(html.includes(`id="${object.id}"`));assert.ok(object.sourcePages.every(p=>p>=1&&p<=sizes[i]));}
 }
});

test('the long knee table and split pain tables join continuations in their corresponding cells',()=>{
 const data=n=>JSON.parse(fs.readFileSync(path.join(root,index.chapters.find(c=>c.id===n).file),'utf8'));
 const knee=data('c09').objects.find(o=>o.label==='Table 9–8');
 assert.equal((knee.html.match(/<tr>/g)||[]).length,19);assert.equal((knee.html.match(/<img /g)||[]).length,8);
 assert.deepEqual(knee.sourcePages,[16,17,18,19,20]);assert.match(knee.html,/Thessaly test/);assert.match(knee.html,/Apprehension sign/);
 const herbs=data('c10').objects.find(o=>o.label==='Table 10–2');
 assert.match(herbs.html,/<td>Fish oil<\/td>[\s\S]*?Ulcerative colitis<\/td><td>3 g or less per day is considered safe\./);
 assert.equal((herbs.html.match(/<tr>/g)||[]).length,8);
 const c6=data('c06');assert.equal((c6.objects.find(o=>o.label==='Figure 6–10').html.match(/<img /g)||[]).length,2);
 assert.equal((data('c08').objects.find(o=>o.label==='Figure 8–2').html.match(/<img /g)||[]).length,4);
 assert.doesNotMatch(data('c09').pages[29].html,/i i i|i k f l/);
});


test('chapters 11–15 retain all 138 pages, original figures, full captions and complete table continuations',()=>{
 const sizes=[18,20,39,15,46],tables=[2,1,8,5,7],figures=[2,6,7,4,8];
 const get=n=>JSON.parse(fs.readFileSync(path.join(root,index.chapters.find(c=>c.id===`c${n}`).file),'utf8'));
 for(let i=0;i<5;i++){
  const d=get(i+11),html=d.pages.map(p=>p.html).join('');
  assert.deepEqual(d.pages.map(p=>p.number),Array.from({length:sizes[i]},(_,j)=>j+1));
  assert.equal(d.objects.filter(o=>o.kind==='table').length,tables[i]);
  assert.equal(d.objects.filter(o=>o.kind==='figure').length,figures[i]);
  assert.doesNotMatch(html,/Downloaded|140\.112\.|Access Provided/);
  for(const o of d.objects){assert.ok(o.title,o.label);assert.ok(html.includes(`id="${o.id}"`));}
  for(const im of html.matchAll(/src="([^"]+)"/g))assert.ok(fs.existsSync(path.join(root,im[1])));
  const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);assert.equal(new Set(ids).size,ids.length);
 }
 const object=(n,label)=>get(n).objects.find(o=>o.label===label);
 assert.deepEqual(object(14,'Table 14–1').sourcePages,[1,2,3]);
 assert.equal((object(14,'Table 14–1').html.match(/<tr>/g)||[]).length,48);
 for(const num of [3,5,6])assert.equal(object(15,`Table 15–${num}`).sourcePages.length,3);
 assert.match(object(15,'Table 15–5').html,/Trichosporon cutaneum<\/td>/);
 assert.doesNotMatch(object(15,'Table 15–5').html,/<br>p<|<br>yp</);
 assert.equal((object(15,'Figure 15–8').html.match(/<img /g)||[]).length,2);
 assert.deepEqual(object(15,'Figure 15–8').sourcePages,[25,26,27]);
 assert.match(object(15,'Figure 15–8').title,/antibody-dependent cell-mediated cytotoxicity/);
 assert.match(object(14,'Table 14–4').html,/rowspan="2">Nicotinic/);
 assert.match(object(12,'Table 12–1').html,/Normal conversation<\/td><td>50–60/);
 assert.match(object(13,'Table 13–8').html,/Adults&gt; 18 y<\/td><td>50 mSv/);
 assert.equal(get(14).pages[14].blank,true);assert.match(get(14).pages[13].html,/RESOURCES/);
 assert.match(get(11).pages.at(-1).html,/Zakrzewski/);assert.match(get(15).pages.at(-1).html,/Raulf/);
});


test('chapters 16–20 preserve all 114 pages, 28 native tables and 19 complete figures',()=>{
 const sizes=[19,28,22,31,14],tables=[3,10,6,6,3],figures=[0,3,6,7,3];
 const get=n=>JSON.parse(fs.readFileSync(path.join(root,index.chapters.find(c=>c.id===`c${n}`).file),'utf8'));
 for(let i=0;i<5;i++){
  const d=get(i+16),html=d.pages.map(p=>p.html).join('');
  assert.deepEqual(d.pages.map(p=>p.number),Array.from({length:sizes[i]},(_,j)=>j+1));
  assert.equal(d.objects.filter(o=>o.kind==='table').length,tables[i]);
  assert.equal(d.objects.filter(o=>o.kind==='figure').length,figures[i]);
  assert.doesNotMatch(html,/Downloaded|140\.112\.|Access Provided/);
  const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);assert.equal(new Set(ids).size,ids.length);
  for(const o of d.objects){assert.ok(o.title,o.label);assert.ok(html.includes(`id="${o.id}"`));}
  for(const im of html.matchAll(/src="([^"]+)"/g))assert.ok(fs.existsSync(path.join(root,im[1])));
 }
 const object=(n,label)=>get(n).objects.find(o=>o.label===label);
 assert.deepEqual(object(16,'Table 16–1').sourcePages,[1,2]);
 assert.equal((object(16,'Table 16–1').html.match(/<tr>/g)||[]).length,20);
 assert.match(object(16,'Table 16–1').html,/Waste/);
 assert.deepEqual(object(17,'Table 17–2').sourcePages,[4,5]);
 assert.equal((object(17,'Table 17–2').html.match(/<tr>/g)||[]).length,25);
 assert.deepEqual(object(18,'Figure 18–1').sourcePages,[1,2]);
 assert.deepEqual(object(19,'Figure 19–4').sourcePages,[11,12]);
 assert.match(object(19,'Table 19–4').html,/Moldy hay<\/td><td>Farmer’s lung/);
 assert.match(object(19,'Table 19–4').html,/rowspan="2">Moldy redwood dust/);
 assert.match(object(16,'Table 16–3').html,/rowspan="3">Susceptible/);
 assert.match(object(20,'Table 20–2').html,/224<\/td><td>50 ppm for 2 h<\/td><td>1% → 2.7%<\/td><td>188/);
 assert.match(object(20,'Table 20–3').html,/rowspan="2">Source of Carbon Monoxide/);
 assert.match(object(20,'Table 20–3').html,/colspan="2">Carboxyhemoglobin Concentration/);
 assert.match(object(20,'Table 20–3').html,/Endogenous levels may be higher/);
 assert.doesNotMatch(object(20,'Table 20–3').html,/Measurement of carboxyhemoglobin/);
 assert.doesNotMatch(get(19).pages[29].html,/>p g p</);
 for(const [n,last]of [[16,'30789129'],[17,'29894409'],[18,'28389389'],[19,'31150272'],[20,'25458643']])assert.ok(get(n).pages.at(-1).html.includes(last));
});


test('chapters 21–25 preserve all 119 pages, 17 native tables, five complete figures and references',()=>{
 const sizes=[29,12,17,20,41],tables=[6,1,3,5,2],figures=[0,0,0,4,1];
 const get=n=>JSON.parse(fs.readFileSync(path.join(root,index.chapters.find(c=>c.id===`c${n}`).file),'utf8'));
 for(let i=0;i<5;i++){
  const d=get(i+21),html=d.pages.map(p=>p.html).join('');
  assert.deepEqual(d.pages.map(p=>p.number),Array.from({length:sizes[i]},(_,j)=>j+1));
  assert.equal(d.objects.filter(o=>o.kind==='table').length,tables[i]);
  assert.equal(d.objects.filter(o=>o.kind==='figure').length,figures[i]);
  assert.doesNotMatch(html,/Downloaded|140\.112\.|Access Provided/);
  const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);assert.equal(new Set(ids).size,ids.length);
  for(const o of d.objects){assert.ok(o.title,o.label);assert.ok(html.includes(`id="${o.id}"`));}
  for(const im of html.matchAll(/src="([^"]+)"/g))assert.ok(fs.existsSync(path.join(root,im[1])));
 }
 const object=(n,label)=>get(n).objects.find(o=>o.label===label);
 assert.match(object(21,'Table 21–2').html,/<td>Direct<\/td><td>High<\/td><td>Yes<\/td><td>Yes<\/td><td>Carbon tetrachloride/);
 assert.match(object(21,'Table 21–3').html,/<td>Porphyria<\/td><td>Dioxin/);
 assert.match(object(22,'Table 22–1').html,/colspan="4">Hypothesized Causes/);
 assert.match(object(22,'Table 22–1').html,/colspan="4">Clinical Findings/);
 assert.match(object(22,'Table 22–1').html,/NSAIDs denotes/);
 assert.match(object(22,'Table 22–1').html,/1843-1852/);
 assert.doesNotMatch(object(22,'Table 22–1').html,/CKD CAUSED BY LEAD/);
 assert.equal(get(22).pages[11].blank,true);
 assert.match(object(24,'Table 24–2').html,/<th>% Methemoglobinemia<\/th><th>Symptoms/);
 assert.deepEqual(object(24,'Figure 24–3').sourcePages,[2,3]);
 assert.deepEqual(object(25,'Figure 25–1').sourcePages,[2,3]);
 assert.equal(get(24).outline.find(h=>h.title==='1. Aniline').level,4);
 assert.ok(get(25).outline.some(h=>h.title==='A. UV Radiation'));
 for(const [n,page,last]of [[21,29,'23262638'],[22,11,'31384436'],[23,17,'31603861'],[24,20,'31085196'],[25,41,'30288109']])assert.ok(get(n).pages[page-1].html.includes(last));
});


test('chapters 26–30 preserve all 136 pages, 19 native tables and 12 original diagrams',()=>{
 const sizes=[15,16,18,31,56],tables=[3,3,4,9,0],figures=[3,2,1,0,6];
 const get=n=>JSON.parse(fs.readFileSync(path.join(root,index.chapters.find(c=>c.id===`c${n}`).file),'utf8'));
 for(let i=0;i<5;i++){
  const d=get(i+26),html=d.pages.map(p=>p.html).join('');
  assert.deepEqual(d.pages.map(p=>p.number),Array.from({length:sizes[i]},(_,j)=>j+1));
  assert.equal(d.objects.filter(o=>o.kind==='table').length,tables[i]);
  assert.equal(d.objects.filter(o=>o.kind==='figure').length,figures[i]);
  assert.doesNotMatch(html,/Downloaded|140\.112\.|Access Provided/);
  const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);assert.equal(new Set(ids).size,ids.length);
  for(const o of d.objects){assert.ok(o.title,o.label);assert.ok(html.includes(`id="${o.id}"`));assert.ok(o.sourcePages.every(p=>p>=1&&p<=sizes[i]));}
  for(const im of html.matchAll(/src="([^"]+)"/g))assert.ok(fs.existsSync(path.join(root,im[1])));
 }
 const object=(n,label)=>get(n).objects.find(o=>o.label===label);
 assert.deepEqual(object(26,'Figure 26–1').sourcePages,[1,2]);
 assert.match(object(26,'Table 26–3').html,/tuberous sclerosis/);
 assert.deepEqual(object(27,'Figure 27–2').sourcePages,[3,4]);
 assert.deepEqual(object(27,'Table 27–2').sourcePages,[4,5,6]);
 assert.match(object(27,'Table 27–2').html,/Construction, transportation, repair and maintenance workers<\/td>/);
 assert.match(object(27,'Table 27–3').html,/colspan="4">A\. Developmental Outcomes/);
 assert.match(object(27,'Table 27–3').html,/socioeconomic status/);
 assert.equal((object(28,'Table 28–2').html.match(/<tr>/g)||[]).length,78);
 assert.deepEqual(object(28,'Table 28–2').sourcePages,[4,5,6,7,8]);
 assert.match(object(28,'Table 28–2').html,/https:\/\/oehha.ca.gov\/proposition-65\/proposition-65-list/);
 const sample=object(28,'Table 28–3').html;
 assert.match(sample,/<th rowspan="2">Outcome<\/th>/);
 assert.match(sample,/<th rowspan="2">Estimated Prevalence in/);
 assert.match(sample,/<th rowspan="2">Unit<\/th><th colspan="3">Sample Size Needed/);
 assert.match(sample,/<td>15.0%<\/td><td>Pregnancies<\/td><td>133<\/td><td>133<\/td><td>266/);
 assert.match(object(28,'Table 28–4').html,/<td>Welding<\/td><td><\/td><td>X<\/td><td>X<\/td><td><\/td><td><\/td>/);
 assert.match(object(29,'Table 29–1').html,/Be-associated/);
 assert.match(object(29,'Table 29–6').html,/handling or disturbing materials/);
 assert.match(object(29,'Table 29–8').html,/<td>.*?Iron oxide<\/td><td>Benign pneumoconiosis/);
 assert.match(object(29,'Table 29–8').html,/<td>.*?Noise<\/td><td>Hearing loss/);
 const chemicals=get(30),html=chemicals.pages.map(p=>p.html).join('');
 for(const heading of ['B. RESPIRATORY EFFECTS','D. NERVOUS SYSTEM','B. LIVER DISEASE','B. EYE, NOSE, AND THROAT'])assert.ok(chemicals.outline.some(h=>h.title===heading),heading);
 assert.equal((html.match(/synthetic rubber gloves accelerate absorption/g)||[]).length,1);
 assert.equal(chemicals.objects.filter(o=>o.page===30).length,3);
 assert.match(object(30,'Reaction (p. 30)').html,/width="193" height="21"/);
 for(const [n,last]of [[26,'31374565'],[27,'31181003'],[28,'30160090'],[29,'31335706'],[30,'28490663']])assert.ok(get(n).pages.at(-1).html.includes(last));
});


test('chapters 31–35 preserve 164 pages, 31 tables, 14 original images and source-verified continuations',()=>{
 const sizes=[47,25,76,8,8],tables=[4,3,22,1,1],figures=[13,0,0,0,1];
 const get=n=>JSON.parse(fs.readFileSync(path.join(root,index.chapters.find(c=>c.id===`c${n}`).file),'utf8'));
 for(let i=0;i<5;i++){
  const d=get(i+31),html=d.pages.map(p=>p.html).join('');
  assert.deepEqual(d.pages.map(p=>p.number),Array.from({length:sizes[i]},(_,j)=>j+1));
  assert.equal(d.objects.filter(o=>o.kind==='table').length,tables[i]);
  assert.equal(d.objects.filter(o=>o.kind==='figure').length,figures[i]);
  assert.doesNotMatch(html,/Downloaded|140\.112\.|Access Provided/);
  const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);assert.equal(new Set(ids).size,ids.length);
  for(const o of d.objects){assert.ok(o.title,o.label);assert.ok(html.includes(`id="${o.id}"`));assert.ok(o.sourcePages.every(p=>p>=1&&p<=sizes[i]));}
  for(const im of html.matchAll(/src="([^"]+)"/g))assert.ok(fs.existsSync(path.join(root,im[1])));
 }
 const object=(n,label)=>get(n).objects.find(o=>o.label===label);
 const solvents=object(31,'Table 31–1');assert.deepEqual(solvents.sourcePages,[1,2,3,4,5,6,7,8,9]);
 assert.equal((solvents.html.match(/<tr>/g)||[]).length,102);
 assert.match(solvents.html,/Aliphatic Hydrocarbons<\/td>/);
 assert.match(solvents.html,/trifluoroethane \(F-113\)<\/td><td>76-13-1<\/td>/);
 assert.match(solvents.html,/value for all isomers/);
 assert.equal((object(31,'Table 31–3').html.match(/<tr>/g)||[]).length,16);
 assert.match(object(31,'Table 31–3').html,/answer “yes” or “no”/);
 const petroleum=object(31,'Table 31–4');assert.deepEqual(petroleum.sourcePages,[27,28,29]);
 assert.equal((petroleum.html.match(/<tr>/g)||[]).length,9);assert.match(petroleum.html,/140-flash naphtha/);
 assert.match(petroleum.html,/Aliphatic <br>Alicyclic <br>Aromatic/);
 assert.match(object(32,'Table 32–3').html,/rowspan="2">Substance/);
 assert.match(object(32,'Table 32–3').html,/colspan="2">Exposure Limits/);
 assert.deepEqual(object(33,'Table 33–2').sourcePages,[3,4,5,6]);
 assert.equal((object(33,'Table 33–11').html.match(/<tr>/g)||[]).length,64);
 const receptors=object(33,'Table 33–12').html;assert.match(receptors,/rowspan="6">Para-sympathetic/);assert.match(receptors,/rowspan="6">Muscarinic/);
 assert.match(receptors,/rowspan="2">Central nervous/);assert.match(receptors,/rowspan="2">Brain/);
 assert.match(object(33,'Table 33–13').html,/proliferation by irritation/);
 assert.match(object(34,'Table 34–1').html,/<strong>Temporariness<\/strong><p>What is the duration/);
 const twh=object(35,'Table 35–1');assert.deepEqual(twh.sourcePages,[3,4]);assert.equal((twh.html.match(/<tr>/g)||[]).length,10);
 assert.match(twh.html,/<li>Work-life programs<\/li><\/ul> <ul><li>Paid time off/);
 assert.match(twh.html,/Adapted from/);assert.deepEqual(object(35,'Figure 35–1').sourcePages,[2,3]);
 assert.equal(get(31).pages[46].blank,true);
 for(const [n,p,last]of [[31,46,'30958561'],[32,25,'30523210'],[33,76,'31486846'],[34,8,'29420331'],[35,8,'30682773']])assert.ok(get(n).pages[p-1].html.includes(last));
});

test('Table 33–4 explicitly discloses five reconstructed cells, corrected LC50 and differing primary-source categories',()=>{
 const d=JSON.parse(fs.readFileSync(path.join(root,index.chapters.find(c=>c.id==='c33').file),'utf8'));
 const t=d.objects.find(o=>o.label==='Table 33–4').html;
 assert.equal(d.repairs.count,6);assert.equal(d.repairs.filledCells,5);assert.equal(d.repairs.correctedLabels,1);
 assert.match(t,/≤50 mg\/kg/);assert.match(t,/&gt;50–500 mg\/kg/);assert.match(t,/&gt;500–5000 mg\/kg/);assert.match(t,/&gt;5000 mg\/kg/);
 assert.match(t,/Inhalation LC<sub>50<\/sub>/);assert.match(t,/&gt;20 mg\/L/);
 assert.match(t,/CFR-2020-title40-vol26-sec156-62\.pdf/);assert.match(t,/chap-07-jul-2014\.pdf/);
 assert.match(t,/原表混用/);assert.match(t,/21 days/);assert.match(t,/2000–20,000 mg\/kg/);
});


test('chapters 36–40 retain every source page, original image, table and final reference',()=>{
 const sizes=[15,8,8,12,17],tables=[0,1,1,4,1],figures=[0,0,0,1,10];
 for(let i=0;i<5;i++){
  const entry=index.chapters.find(c=>c.id===`c${i+36}`),data=JSON.parse(fs.readFileSync(path.join(root,entry.file),'utf8'));
  assert.equal(entry.pages,sizes[i]);assert.deepEqual(data.pages.map(p=>p.number),Array.from({length:sizes[i]},(_,j)=>j+1));
  assert.equal(data.objects.filter(o=>o.kind==='table').length,tables[i]);assert.equal(data.objects.filter(o=>o.kind==='figure').length,figures[i]);assert.equal(data.repairs.count,0);
  const html=data.pages.map(p=>p.html).join('');assert.match(html,/REFERENCES/);assert.doesNotMatch(html,/Downloaded|140\.112\.|Access Provided|待查事項/);
  const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);assert.equal(new Set(ids).size,ids.length);
  for(const image of html.matchAll(/src="([^"]+)"/g))assert.ok(fs.existsSync(path.join(root,image[1])));
  for(const object of data.objects){assert.ok(object.title);assert.ok(html.includes(`id="${object.id}"`));assert.ok(object.sourcePages.every(p=>p>=1&&p<=sizes[i]));}
  assert.match(data.pages.at(-1).html,[/National Survey on Drug Use/,/28012806/,/27429201/,/osha\.gov/,/personalprotectiveequipment/][i]);
 }
});

test('safety table retains the original a note and unresolved b marker without adding an explanation',()=>{
 const entry=index.chapters.find(c=>c.id==='c39'),data=JSON.parse(fs.readFileSync(path.join(root,entry.file),'utf8'));
 const table=data.objects.find(o=>o.label==='Table 39–1');
 assert.match(table.html,/Ergonomic Hazard Control Programb/);assert.match(table.html,/<sup>a<\/sup>OSHA required program, procedure, or activity/);
 assert.equal((table.html.match(/<tr>/g)||[]).length,17);
 const rows=[...table.html.matchAll(/<tr>(.*?)<\/tr>/gs)].map(m=>m[1]);
 assert.match(rows.at(-1),/^<td><\/td><td>Accident\/Incident Investigation Procedurea<\/td>$/);
 assert.match(rows.at(-2),/^<td><\/td><td>Housekeeping Standards<\/td>$/);
 assert.doesNotMatch(table.html,/5110|Cal\/OSHA|原 PDF|未提供|缺失|推測/);
 const matrix=data.objects.find(o=>o.label==='Table 39–4');assert.match(matrix.html,/S1N_June15_ChangeTrafficSafety_3\.html/);
 assert.match(matrix.html,/<li>Crash avoidance maneuvers \(braking, turning, etc\)<\/li>/);
 assert.match(matrix.html,/<li>Functioning of safety equipment \(seat belts, air bags, child restraints\)<\/li>/);
 assert.equal((matrix.html.match(/<li>/g)||[]).length,33);
});

test('fatigue and violence tables preserve complete grouped items instead of PDF line fragments',()=>{
 const read=id=>JSON.parse(fs.readFileSync(path.join(root,index.chapters.find(c=>c.id===id).file),'utf8'));
 const fatigue=read('c37').objects[0].html;assert.equal((fatigue.match(/<li>/g)||[]).length,20);assert.equal((fatigue.match(/<tr>/g)||[]).length,7);
 assert.match(fatigue,/<li>Focus on a trivial problem, neglecting more important ones<\/li>/);
 const violence=read('c38').objects[0].html;assert.equal((violence.match(/<p>/g)||[]).length,5);
 for(const letter of ['A','B','C','D','E'])assert.match(violence,new RegExp('<p>'+letter+'\\. '));
 const essentials=read('c36').pages[0].html;assert.match(essentials,/<li>Feelings of worthlessness, hopelessness, and sometimes guilt\.<\/li>/);
});

test('cross-page hygiene figures retain captions and original artwork in one quick view',()=>{
 const read=id=>JSON.parse(fs.readFileSync(path.join(root,index.chapters.find(c=>c.id===id).file),'utf8'));
 const safety=read('c39').objects.find(o=>o.label==='Figure 39–1');assert.deepEqual(safety.sourcePages,[5,6]);
 const hygiene=read('c40');for(const [num,pages]of [[4,[5,6]],[7,[9,10]],[8,[10,11]],[9,[11,12]],[10,[15,16]]]){
  const o=hygiene.objects.find(o=>o.label===`Figure 40–${num}`);assert.deepEqual(o.sourcePages,pages);assert.equal((o.html.match(/<img /g)||[]).length,1);
 }
 assert.equal(hygiene.objects.filter(o=>o.kind==='figure').length,10);
 const media=hygiene.objects.find(o=>o.kind==='table');assert.equal((media.html.match(/<tr>/g)||[]).length,5);
 assert.match(media.html,/gas-phase infrared spectrometry/);assert.match(media.html,/Higher-molecular-weight species such as cyclohexanone, endrin, formic acid, and naphthalene/);
});


test('chapters 41–45 retain 91 source pages, complete original artwork, footnotes and references',()=>{
 const sizes=[14,10,23,26,18],tables=[1,4,5,11,2],figures=[3,0,2,0,6];
 for(let i=0;i<5;i++){
  const entry=index.chapters.find(c=>c.id===`c${i+41}`),data=JSON.parse(fs.readFileSync(path.join(root,entry.file),'utf8'));
  assert.equal(entry.pages,sizes[i]);assert.deepEqual(data.pages.map(p=>p.number),Array.from({length:sizes[i]},(_,j)=>j+1));
  assert.equal(data.objects.filter(o=>o.kind==='table').length,tables[i]);assert.equal(data.objects.filter(o=>o.kind==='figure').length,figures[i]);assert.equal(data.repairs.count,0);
  const html=data.pages.map(p=>p.html).join('');assert.match(html,/REFERENCES/);assert.doesNotMatch(html,/Downloaded|140\.112\.|Access Provided/);
  const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);assert.equal(new Set(ids).size,ids.length);
  for(const image of html.matchAll(/src="([^"]+)"/g))assert.ok(fs.existsSync(path.join(root,image[1])));
  for(const object of data.objects){assert.ok(object.title);assert.ok(html.includes(`id="${object.id}"`));assert.ok(object.sourcePages.every(p=>p>=1&&p<=sizes[i]));}
  assert.match((i===2?data.pages[20]:data.pages.at(-1)).html,[/27930476/,/2019/,/Human-biomonitoring-facts/,/Occupational%20Health%20Manual/,/wtc-health-registry/][i]);
 }
 const entry=index.chapters.find(c=>c.id==='c43'),data=JSON.parse(fs.readFileSync(path.join(root,entry.file),'utf8'));
 for(const p of data.pages.slice(-2)){assert.equal(p.blank,true);assert.match(p.html,/原 PDF 此頁無正文/);}
 assert.equal(data.outline[0].title,'INTRODUCTION');assert.equal(data.outline[0].page,1);
});

test('long biomonitoring tables join clipped units and notes while retaining original blank values',()=>{
 const entry=index.chapters.find(c=>c.id==='c43'),data=JSON.parse(fs.readFileSync(path.join(root,entry.file),'utf8'));
 const effects=data.objects.find(o=>o.label==='Table 43–1');assert.match(effects.html,/hypertension, childhood neurodevelopmental effects/);assert.equal((effects.html.match(/<tr>/g)||[]).length,15);
 const values=data.objects.find(o=>o.label==='Table 43–3');assert.equal((values.html.match(/<tr>/g)||[]).length,126);
 assert.match(values.html,/Urine \(mcg\/g creatinine\)/);assert.match(values.html,/mercury-containing amalgams/);assert.match(values.html,/Multiple chemicals exist in this class; examples are presented/);
 for(const marker of ['a','b','c','d','e','f','g'])assert.ok(values.html.includes(`<sup>${marker}</sup>`));
 assert.match(values.html,/Blank cells indicate that no US occupational exposure guidance levels exist/);
 assert.match(values.html,/<td>Blood \(mg\/dL\)<\/td><td>—<\/td><td><\/td><td>DS\?<\/td>/);
 assert.deepEqual(values.sourcePages,[6,7,8,9,10,11,12,13,14]);
 const programs=data.objects.find(o=>o.label==='Table 43–4');assert.equal((programs.html.match(/<tr>/g)||[]).length,9);assert.match(programs.html,/Committee helps prioritize biomonitoring activities/);assert.match(programs.html,/Only selected established programs are described here/);
});

test('screening tables preserve source blanks and reconnect the benzene continuation in its own cells',()=>{
 const entry=index.chapters.find(c=>c.id==='c42'),data=JSON.parse(fs.readFileSync(path.join(root,entry.file),'utf8'));
 const table=data.objects.find(o=>o.label==='Table 42–2');assert.equal((table.html.match(/<tr>/g)||[]).length,21);
 assert.match(table.html,/Preplacement exam requires special history/);assert.match(table.html,/and every 3 years if respiratory protection used 30 days\/y/);
 assert.match(table.html,/Some standards specify emphasis on specific organ systems/);assert.deepEqual(table.sourcePages,[4,5,6]);
 const duties=data.objects.find(o=>o.label==='Table 42–3');assert.equal((duties.html.match(/<p>/g)||[]).length,14);assert.match(duties.html,/followed up, reviewed, and documented/);
});

test('responder matrix preserves disaster columns, every x and source footnotes',()=>{
 const entry=index.chapters.find(c=>c.id==='c45'),data=JSON.parse(fs.readFileSync(path.join(root,entry.file),'utf8'));
 const table=data.objects.find(o=>o.label==='Table 45–1'),rows=[...table.html.matchAll(/<tr>(.*?)<\/tr>/gs)].map(m=>[...m[1].matchAll(/<t[dh][^>]*>(.*?)<\/t[dh]>/gs)].map(c=>c[1].replace(/<[^>]*>/g,'')));
 assert.deepEqual(rows[1],['Potential Hazarda,b','Hurricane','Earthquake','Wildfire','Infectious Disease Outbreak','Chemical Spill','Dirty Bomb']);
 assert.deepEqual(rows.find(r=>r[0]==='Radiation exposures'),['Radiation exposures','','','','','','x']);
 assert.deepEqual(rows.find(r=>r[0]==='Bloodborne pathogens'),['Bloodborne pathogens','','','','x','','x']);
 assert.deepEqual(rows.find(r=>r[0]==='Long work hours'),['Long work hours','x','x','x','x','x','x']);
 assert.equal(rows.length,24);assert.match(table.html,/not exhaustive/);assert.match(table.html,/Cold and heat stress/);
 const phases=data.objects.find(o=>o.label==='Table 45–2');for(const phase of ['Predeployment Phase','Deployment Phase','Postdeployment Phase'])assert.match(phases.html,new RegExp(phase));assert.deepEqual(phases.sourcePages,[5,6]);
 assert.ok(data.pages[11].html.includes('ld-native-box'));assert.match(data.pages[11].html,/Scenario: Identifying a trend/);
 const triage=JSON.parse(fs.readFileSync(path.join(root,index.chapters.find(c=>c.id==='c44').file),'utf8')).objects.find(o=>o.label==='Table 44–3');assert.match(triage.html,/>MILD</);assert.match(triage.html,/>MODERATE</);assert.match(triage.html,/>SEVERE</);assert.doesNotMatch(triage.html,/>M I L D</);
});


test('chapters 46–50 preserve all 62 source pages, complete artwork and final references',()=>{
 const sizes=[11,13,8,20,10],tables=[0,0,1,1,1],figures=[0,0,0,10,0];
 for(let i=0;i<5;i++){
  const entry=index.chapters.find(c=>c.id===`c${46+i}`),d=JSON.parse(fs.readFileSync(path.join(root,entry.file),'utf8'));
  assert.deepEqual(d.pages.map(p=>p.number),Array.from({length:sizes[i]},(_,j)=>j+1));
  assert.equal(d.objects.filter(o=>o.kind==='table').length,tables[i]);assert.equal(d.objects.filter(o=>o.kind==='figure').length,figures[i]);
  const html=d.pages.map(p=>p.html).join('');assert.match(html,/REFERENCES/);assert.doesNotMatch(html,/Downloaded|140\.112\.|Access Provided/);
  for(const o of d.objects){assert.ok(o.title);assert.ok(html.includes(`id="${o.id}"`));}
  for(const im of html.matchAll(/src="([^"]+)"/g))assert.ok(fs.existsSync(path.join(root,im[1])));
  const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);assert.equal(new Set(ids).size,ids.length);
 }
});

test('environmental chapters retain source blank page, screening continuation and complete climate captions',()=>{
 const get=n=>JSON.parse(fs.readFileSync(path.join(root,index.chapters.find(c=>c.id===`c${n}`).file),'utf8'));
 assert.equal(get(46).pages[10].blank,true);assert.match(get(46).pages[9].html,/26735429/);
 const screening=get(48).objects[0];assert.deepEqual(screening.sourcePages,[2,3]);assert.equal((screening.html.match(/<tr>/g)||[]).length,19);
 assert.match(screening.html,/Household Members’ Occupations and Hobbies/);assert.match(screening.html,/pp. 42-43/);
 const climate=get(49);
 for(const n of [3,4,5])assert.deepEqual(climate.objects.find(o=>o.label===`Figure 49–${n}`).sourcePages,[n,n+1]);
 assert.match(climate.objects.find(o=>o.label==='Figure 49–10').title,/1981–2085/);
 assert.ok(climate.outline.some(h=>h.title==='Heat stroke'&&h.level===5));
 assert.match(get(47).pages[12].html,/2014–2019/);assert.match(get(48).pages[7].html,/Lead_Resources/);assert.match(climate.pages[19].html,/31520291/);
});

test('air pollution table retains seven pollutant rows and separate effects with wrapped text intact',()=>{
 const d=JSON.parse(fs.readFileSync(path.join(root,index.chapters.find(c=>c.id==='c50').file),'utf8')),t=d.objects[0];
 assert.equal((t.html.match(/<tr>/g)||[]).length,8);
 assert.match(t.html,/<p>Increased respiratory symptoms<\/p><p>Decreased lung function<\/p>/);
 assert.match(t.html,/<p>Increased respiratory symptoms and illnesses in children<\/p>/);
 assert.match(t.html,/<p>Shorter duration to onset and increased duration of angina in people with CAD<\/p>/);
 assert.match(t.html,/PM<sub>25<\/sub>/);assert.match(t.html,/parts per billion; ppm, parts per million/);
 assert.match(d.pages[9].html,/National air quality standards/);
});


test('chapters 51–55 preserve all 82 pages, complete source objects and final references',()=>{
 const sizes=[16,25,14,9,18],tables=[2,12,3,0,4],figures=[2,3,1,0,2];
 for(let i=0;i<5;i++){
  const e=index.chapters.find(c=>c.id===`c${51+i}`),d=JSON.parse(fs.readFileSync(path.join(root,e.file),'utf8'));
  assert.deepEqual(d.pages.map(p=>p.number),Array.from({length:sizes[i]},(_,j)=>j+1));
  assert.equal(d.objects.filter(o=>o.kind==='table').length,tables[i]);assert.equal(d.objects.filter(o=>o.kind==='figure').length,figures[i]);
  const html=d.pages.map(p=>p.html).join('');assert.match(html,/REFERENCES/);assert.doesNotMatch(html,/Downloaded|140\.112\.|Access Provided/);
  for(const o of d.objects){assert.ok(o.title);assert.ok(html.includes(`id="${o.id}"`));}
  for(const im of html.matchAll(/src="([^"]+)"/g))assert.ok(fs.existsSync(path.join(root,im[1])));
  const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);assert.equal(new Set(ids).size,ids.length);
 }
});

test('water and emergency-response tables keep all original entries, ordering and source notes',()=>{
 const get=n=>JSON.parse(fs.readFileSync(path.join(root,index.chapters.find(c=>c.id===`c${n}`).file),'utf8'));
 const object=(n,k)=>get(n).objects.find(o=>o.label===`Table ${n}–${k}`);
 assert.equal((object(51,1).html.match(/<tr>/g)||[]).length,21);
 assert.equal((object(51,2).html.match(/<tr>/g)||[]).length,8);assert.match(object(51,2).html,/severely compromised immune systems/);
 const guidance=object(52,1);assert.match(guidance.html,/<p>Annual mean<\/p><p>24 h<\/p>/);assert.match(guidance.html,/<p>10<\/p><p>25<\/p>/);
 assert.equal((object(52,5).html.match(/<tr>/g)||[]).length,5);assert.equal((object(52,6).html.match(/<tr>/g)||[]).length,4);
 const exclusions=object(52,9).html;assert.equal((exclusions.match(/<li>/g)||[]).length,9);
 assert.ok(exclusions.indexOf('Wood preservatives')<exclusions.indexOf('Agricultural waste'));
 assert.equal((object(52,11).html.match(/<tr>/g)||[]).length,21);assert.match(object(52,11).html,/Hexachlorobutadiene/);
 assert.equal((object(52,12).html.match(/<tr>/g)||[]).length,12);
 assert.match(get(51).pages[15].html,/dwq_guidelines/);assert.match(get(52).pages[24].html,/31974246/);assert.match(get(53).pages[13].html,/29398406/);assert.match(get(54).pages[8].html,/30088144/);
});

test('health risk chapter joins its full PBPK image once and retains equations and five endpoint footnotes',()=>{
 const e=index.chapters.find(c=>c.id==='c55'),d=JSON.parse(fs.readFileSync(path.join(root,e.file),'utf8'));
 const f=d.objects.find(o=>o.label==='Figure 55–2');assert.deepEqual(f.sourcePages,[9,10]);assert.equal((f.html.match(/<img /g)||[]).length,1);assert.match(f.title,/excrete the chemical of interest/);
 for(const n of [14,15])assert.match(d.pages[n-1].html,/<img class="ld-equation"/);
 const t=d.objects.find(o=>o.label==='Table 55–3');assert.deepEqual(t.sourcePages,[4,5,6]);assert.equal((t.html.match(/<tr>/g)||[]).length,19);
 assert.match(t.html,/colspan="3"/);assert.match(t.html,/rowspan="2"/);
 for(const phrase of ['Legend:','By definition','single in utero exposure','Genetic toxicity endpoints','Single-dose irradiation','diethylstilbestrol'])assert.ok(t.html.includes(phrase),phrase);
 assert.match(d.pages[17].html,/dwtable2018/);
});
