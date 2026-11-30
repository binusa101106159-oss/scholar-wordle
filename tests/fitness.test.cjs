const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'..');
const read=name=>JSON.parse(fs.readFileSync(path.join(root,name),'utf8'));
const manifest=read('fitness/index.json');
const {findMatches,outlineTree}=require('../fitness/fitness.js');

test('Fitness is a complete native HTML transplant, with no page-image or positioned-text fallback',()=>{
  assert(!fs.existsSync(path.join(root,'fitness/pages')));assert.equal(manifest.format,'native-html-v2');assert.equal(manifest.chapters.length,38);
  const sequence=[],sourceIds=new Set();let count=0;const objects={table:0,box:0,figure:0};
  for(const entry of manifest.chapters){
    const chapter=read(entry.file);assert.equal(chapter.format,'native-html-v2');assert.equal(chapter.pages.length,entry.pages);
    for(const page of chapter.pages){
      sequence.push(page.number);count+=page.sourceLineCount;
      assert(!/facsimile|text-layer|fitness\/pages\/|position\s*:\s*absolute|color\s*:\s*transparent/.test(page.html),page.id);
      const uids=[...page.html.matchAll(/data-source-line="([^"]+)"/g)].map(m=>m[1]);
      for(const group of page.html.matchAll(/data-source-lines="([^"]+)"/g))uids.push(...group[1].split(' '));
      assert.equal(uids.length,page.sourceLineCount,page.id);assert.equal(new Set(uids).size,uids.length,page.id);
      for(const uid of uids){assert(!sourceIds.has(uid));sourceIds.add(uid);}
      assert(!/[\u0000-\u0008\u000b\u000c\u000e-\u001fﬀﬁﬂﬃﬄ]/.test(page.text));
      for(const image of page.html.matchAll(/src="([^"]+)"/g))assert(fs.existsSync(path.join(root,image[1])),image[1]);
    }
    for(const object of chapter.objects){
      objects[object.kind]++;assert.equal(object.native,true);assert(object.title.trim());
      if(object.kind==='table'){assert(object.html.includes('<table'));assert(!object.html.includes('<img'));}
      if(object.kind==='box'){assert(object.html.includes('fw-native-box'));assert(!object.html.includes('<img'));}
      if(object.kind==='figure'){assert(object.html.includes('fw-artwork'));assert(object.html.includes('fitness/assets/figure-'));}
    }
  }
  assert.deepEqual(sequence,Array.from({length:883},(_,i)=>i+1));assert.equal(count,38521);
  assert.deepEqual(objects,{table:96,box:131,figure:26});
  assert(read('fitness/back.json').pages.at(-1).text.endsWith('zoonoses 652'));
});

test('native tables retain rotated columns, uncaptained continuation, nested tables and blank source cells',()=>{
  assert.equal(manifest.chapters.find(c=>c.id==='c32').sourceStart,745);
  const surgery=read('fitness/c11.json');assert.deepEqual(surgery.objects.find(o=>o.label==='Table 11.6').sourcePages,[268,269,270]);
  const cardiac=read('fitness/c26.json');assert.deepEqual(cardiac.objects.find(o=>o.label==='Table 26.6').sourcePages,[628,629]);
  const limb=read('fitness/c22.json');
  for(const label of ['Table 22.1','Table 22.3','Table 22.4']){
    const object=limb.objects.find(o=>o.label===label);const html=object.html;
    assert.equal((html.match(/<col style=/g)||[]).length,6*(label==='Table 22.1'?2:1));
    assert(object.text.includes('Workplace modifications'));
  }
  const box=read('fitness/c13.json').objects.find(o=>o.label==='Box 13.1');assert(box.html.includes('<table'));assert(box.html.includes('Northern Ireland'));
  assert(/Northern Ireland[\s\S]*?<td><\/td>/.test(box.html));
});

test('formulas use native fractions and radicals, with legible copy text',()=>{
  const absence=read('fitness/c09.json');const html=absence.pages.map(p=>p.html).join('');
  assert.equal((html.match(/<mfrac>/g)||[]).length,5);assert.equal((html.match(/<math /g)||[]).length,5);
  assert(absence.pages.find(p=>p.number===208).text.includes('No. of employess')); // Source spelling, PDF p.208.
  const vibration=read('fitness/c18.json');assert(vibration.pages.find(p=>p.number===401).html.includes('<msqrt>'));
});

test('source wrap repairs, full captions and separate reader namespaces survive the native migration',()=>{
  const first=read('fitness/c01.json');assert(first.pages[0].text.includes('advice to managers and others'));
  const second=read('fitness/c02.json');assert.equal(second.objects.find(o=>o.label==='Box 2.2').title,"Model letter to consultant or GP enquiring about an employee’s return to work");
  assert(!second.outline.some(o=>o.title==='an employee’s return to work'));
  const uk=read('fitness/c29.json').objects.find(o=>o.label==='Table 29.1');assert(uk.title.includes('have had a cancer diagnosis'));
  const js=fs.readFileSync(path.join(root,'fitness/fitness.js'),'utf8');assert(!/fw-view|setView|facsimile|text-layer/.test(js));assert(js.includes('scholar-fitness-native-v2'));
  assert.equal(findMatches('Work and work','work').length,2);assert.equal(outlineTree([{level:2,id:'a'},{level:3,id:'b'}])[0].children.length,1);
});
