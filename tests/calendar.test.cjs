'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const {validate, combine, covers, dayParts} = require('../calendar/calendar.js');
const event = (id, extra={}) => ({id, title:'事件', date:'2026-11-12', endDate:'2026-11-12', startTime:'', endTime:'', period:'PM', notes:'', source:'manual', ...extra});
test('calendar rejects impossible dates and reversed time ranges but allows overnight events', () => {
  for (const extra of [{date:'2026-11-31'}, {endDate:'2026-11-11'}, {title:'  '}, {startTime:'24:00'}, {endTime:'10:00'}, {startTime:'14:00',endTime:'13:00'}]) assert.throws(()=>validate(event('one',extra)));
  assert.equal(validate(event('one',{startTime:'23:00',endTime:'01:00',endDate:'2026-11-13'})).endDate,'2026-11-13');
  assert.equal(validate(event('past',{date:'2025-10-31',endDate:'2025-10-31'})).date,'2025-10-31');
  assert.equal(validate(event('two',{startTime:'09:30'})).startTime,'09:30');
});
test('roster updates preserve manual events, edits and deletions without stale removed assignments', () => {
  const imported = event('roster-a',{source:'roster'}), removed=event('roster-removed',{source:'roster'});
  const edited={...imported,title:'自己的修改'}, personal=event('manual-one');
  assert.deepEqual(combine([imported],{[imported.id]:edited,[removed.id]:removed,[personal.id]:personal}).map(e=>e.id).sort(),['manual-one','roster-a']);
  assert.equal(combine([imported],{[imported.id]:edited})[0].title,'自己的修改');
  assert.deepEqual(combine([imported],{[imported.id]:{id:imported.id,deleted:true}}),[]);
});
test('monthly roles include both endpoint days, outside dates excluded', () => {
  const role=event('role',{date:'2026-12-01',endDate:'2026-12-31'});
  assert.ok(covers(role,'2026-12-01')); assert.ok(covers(role,'2026-12-31')); assert.ok(!covers(role,'2027-01-01'));
});
test('roster contains only this owner from November onward; December is the final 202612 sheet', () => {
  const feed=require('../calendar/roster.json');
  assert.equal(feed.owner,'其家'); assert.equal(feed.months['2026-11'].count,16); assert.equal(feed.months['2026-12'].count,22); assert.equal(feed.months['2026-12'].sheet,'202612');
  assert.ok(feed.events.every(e=>e.date>='2026-11-01' && (!e.title.includes('門診') || e.title === '門診支援')));
  assert.equal(feed.events.filter(e=>e.title==='照會').length,5);
  assert.ok(feed.events.filter(e=>e.date.startsWith('2026-12')).every(e=>!e.provisional));
  feed.events.forEach(validate);
});

test('day halves handle source periods, noon crossings and overnight events', () => {
  const date='2026-11-12';
  assert.deepEqual(dayParts(event('pm'),date),['PM']);
  assert.deepEqual(dayParts(event('all',{period:''}),date),[]);
  assert.deepEqual(dayParts(event('morning',{startTime:'09:00',endTime:'12:00'}),date),['AM']);
  assert.deepEqual(dayParts(event('noon',{startTime:'11:00',endTime:'13:00'}),date),['AM','PM']);
  assert.deepEqual(dayParts(event('afternoon',{startTime:'12:00',endTime:'13:00'}),date),['PM']);
  const night=event('night',{startTime:'23:00',endTime:'01:00',endDate:'2026-11-13'});
  assert.deepEqual(dayParts(night,date),['PM']);
  assert.deepEqual(dayParts(night,'2026-11-13'),['AM']);
});

test('repeat: weekly, every two weeks and monthly copies up to the end date, sharing a series', () => {
  const {repeatDates, expandRepeat} = require('../calendar/calendar.js');
  assert.deepEqual(repeatDates('2026-12-01','weekly','2026-12-22'),['2026-12-01','2026-12-08','2026-12-15','2026-12-22']);
  assert.deepEqual(repeatDates('2026-12-01','biweekly','2027-01-12'),['2026-12-01','2026-12-15','2026-12-29','2027-01-12']);
  // months without the 31st are skipped, not moved
  assert.deepEqual(repeatDates('2026-01-31','monthly','2026-06-30'),['2026-01-31','2026-03-31','2026-05-31']);
  assert.deepEqual(repeatDates('2026-12-01','',''),['2026-12-01']);assert.deepEqual(repeatDates('2026-12-01','weekly','2026-11-01'),['2026-12-01']);
  assert.equal(repeatDates('2026-01-01','weekly','2030-01-01').length,100);
  const copies=expandRepeat(event('s',{date:'2026-12-01',endDate:'2026-12-02'}),'weekly','2026-12-15');
  assert.deepEqual(copies.map(e=>[e.id,e.seriesId,e.date,e.endDate]),[['s','s','2026-12-01','2026-12-02'],['s-r1','s','2026-12-08','2026-12-09'],['s-r2','s','2026-12-15','2026-12-16']]);
  copies.forEach(validate);
});
test('search matches every word in title, notes or date', () => {
  const {searchEvents} = require('../calendar/calendar.js');
  const list=[event('a',{title:'流病、環職病',date:'2026-12-01',endDate:'2026-12-01'}),event('b',{title:'復工訪視（江）',notes:'台北廠',date:'2026-12-10',endDate:'2026-12-10'}),event('c',{title:'法鑑',date:'2026-12-01',endDate:'2026-12-31'})];
  assert.deepEqual(searchEvents(list,'流病').map(e=>e.id),['a']);
  assert.deepEqual(searchEvents(list,'訪視 台北').map(e=>e.id),['b']);
  assert.deepEqual(searchEvents(list,'12/01').map(e=>e.id).sort(),['a','c']);
  assert.deepEqual(searchEvents(list,'  '),[]);
});
test('.ics export: timed events in Asia/Taipei, others all-day with 上午／下午, text escaped, lines folded', () => {
  const {toICS} = require('../calendar/calendar.js');
  const ics=toICS([event('t',{title:'會議, A; B',startTime:'13:30',endTime:'15:00',period:'',notes:'第一行\n第二行'}),event('p',{title:'流病',period:'PM'}),event('m',{title:'法鑑',period:'',date:'2026-12-01',endDate:'2026-12-31'})],new Date('2026-11-30T00:00:00Z'));
  assert.ok(ics.startsWith('BEGIN:VCALENDAR\r\n') && ics.endsWith('END:VCALENDAR\r\n'));
  assert.match(ics,/SUMMARY:會議\\, A\\; B\r\nDTSTART;TZID=Asia\/Taipei:20261112T133000\r\nDTEND;TZID=Asia\/Taipei:20261112T150000\r\nDESCRIPTION:第一行\\n第二行/);
  assert.match(ics,/SUMMARY:下午 流病\r\nDTSTART;VALUE=DATE:20261112\r\nDTEND;VALUE=DATE:20261113/);
  assert.match(ics,/SUMMARY:法鑑\r\nDTSTART;VALUE=DATE:20261201\r\nDTEND;VALUE=DATE:20270101/);
  assert.equal((ics.match(/BEGIN:VEVENT/g)||[]).length,3);
  assert.ok(ics.split('\r\n').every(line=>line.length<=75));
});

test('colours: events take a palette colour only', () => {
  const {COLORS, colorOf} = require('../calendar/calendar.js');
  assert.equal(validate(event('c',{color:'blue'})).color,'blue');
  assert.throws(()=>validate(event('c',{color:'#123456'})),/顏色/);
  assert.equal(colorOf('red'),'#f87171');assert.equal(colorOf('nope'),'');assert.equal(COLORS.length,9);
});
