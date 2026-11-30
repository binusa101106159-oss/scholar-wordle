const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'fitness/index.json'), 'utf8'));
const {findMatches, outlineTree} = require('../fitness/fitness.js');

test('Fitness contains all 883 source pages, in order, with complete independent text views', () => {
  assert.equal(manifest.chapters.length, 38);
  assert.deepEqual(manifest.objects, {table:96, box:131, figure:26});
  const pages = [], ids = new Set(); let sourceLines = 0;
  const objects = {table:0, figure:0, box:0};
  for (const entry of manifest.chapters) {
    const chapter = JSON.parse(fs.readFileSync(path.join(root, entry.file), 'utf8'));
    assert.equal(chapter.pages.length, entry.pages);
    assert.equal(chapter.pages[0].number, entry.sourceStart);
    assert.equal(chapter.pages.at(-1).number, entry.sourceEnd);
    if (/^c\d+$/.test(entry.id)) assert(chapter.pages[0].text.startsWith(`Chapter ${Number(entry.id.slice(1))}\n`));
    for (const page of chapter.pages) {
      pages.push(page.number); sourceLines += page.sourceLineCount;
      assert(!ids.has(page.id)); ids.add(page.id);
      const image = fs.readFileSync(path.join(root, page.image));
      assert.equal(image.subarray(0,4).toString(), 'RIFF');
      assert.equal(image.subarray(8,12).toString(), 'WEBP');
      const lines = [...page.html.matchAll(/data-source-line="(\d+:\d+)"/g)].map(m => m[1]);
      assert.equal(lines.length, page.sourceLineCount*2, `Source coverage ${page.number}`);
      assert.equal(new Set(lines).size, page.sourceLineCount);
      for (const uid of new Set(lines)) assert.equal(lines.filter(s => s === uid).length, 2);
      assert(page.html.includes('class="fw-facsimile"'));
      assert(page.html.includes('class="fw-reflow"'));
      assert(!page.html.includes('<script'));
      assert(!/[\u0000-\u0008\u000b\u000c\u000e-\u001fﬀﬁﬂﬃﬄ]/.test(page.text));
    }
    for (const object of chapter.objects) {
      objects[object.kind]++;
      assert(object.title.trim()); assert(object.sourcePages.length);
      for (const page of object.sourcePages) {
        assert(page>=entry.sourceStart && page<=entry.sourceEnd);
        assert(object.html.includes(`p${String(page).padStart(3,'0')}.webp`));
      }
    }
    for (const heading of chapter.outline) assert(ids.has(heading.id), heading.id);
  }
  assert.deepEqual(pages, Array.from({length:883}, (_,i) => i+1));
  assert.equal(sourceLines, 38521);
  assert.deepEqual(objects, {table:96, figure:26, box:131});
  assert.equal(fs.readdirSync(path.join(root, 'fitness/pages')).length, 883);
  const last = JSON.parse(fs.readFileSync(path.join(root,'fitness/back.json'),'utf8')).pages.at(-1);
  assert(last.text.endsWith('zoonoses 652'));
});

test('Fitness repairs the bad Chapter 32 bookmark and keeps continued source tables together', () => {
  assert.equal(manifest.chapters.find(c => c.id==='c32').sourceStart, 745);
  const chapter = JSON.parse(fs.readFileSync(path.join(root, 'fitness/c11.json'), 'utf8'));
  assert.deepEqual(chapter.objects.find(o => o.label==='Table 11.6').sourcePages, [268,269,270]);
  const end = JSON.parse(fs.readFileSync(path.join(root, 'fitness/index.json'), 'utf8'));
  assert.equal(end.chapters.at(-1).sourceEnd, 883);
});

test('Fitness normalizes verified PDF wrap breaks in readable text while retaining the original page layer', () => {
  const chapter = JSON.parse(fs.readFileSync(path.join(root, 'fitness/c01.json'), 'utf8'));
  const page = chapter.pages[0];
  assert(page.text.replace(/\s+/g, ' ').includes('advice to managers and others'));
  assert(!page.text.includes('man-\nagers'));
  assert(page.text.includes('working-age'));
  assert(page.html.includes('man- ')); // Original selectable facsimile line remains unchanged.
  assert(!chapter.outline.some(h => h.title==='fitness for work'));
  assert.equal(new Set(chapter.outline.map(h => h.key)).size, chapter.outline.length);
  const second = JSON.parse(fs.readFileSync(path.join(root,'fitness/c02.json'),'utf8'));
  assert.equal(second.objects.find(o=>o.label==='Box 2.2').title,"Model letter to consultant or GP enquiring about an employee’s return to work");
  assert(!second.outline.some(o=>o.title==='an employee’s return to work'));
});

test('Fitness is available from the study dropdown, lazy loader and restored URL', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert(html.includes('data-study-section="fitness"'));
  assert(html.includes('id="fitness-panel"'));
  assert(html.includes("location.hash === '#fitness' ? 'fitness'"));
  assert(html.includes("game === 'ladou' || game === 'fitness'"));
  const loader = fs.readFileSync(path.join(root, 'app-loader.js'), 'utf8');
  assert(loader.includes("fitness:'ScholarFitness'"));
  assert.equal(findMatches('Work and work', 'work').length, 2);
  assert.equal(outlineTree([{level:2,id:'a'},{level:3,id:'b'}])[0].children.length, 1);
});
