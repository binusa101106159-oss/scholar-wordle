/* Roster is read-only; personal events and overrides use the existing account store. */
(() => {
  'use strict';
  const KEY = 'scholar-calendar-events-v1', DAYS = 'scholar-calendar-days-v1';
  // 顏色: one palette for a day's tile and for an event; stored by id, drawn from here.
  const COLORS = [['red','紅','#f87171'],['orange','橘','#fb923c'],['yellow','黃','#facc15'],['green','綠','#4ade80'],['teal','青','#2dd4bf'],['blue','藍','#60a5fa'],['purple','紫','#c084fc'],['pink','粉','#f472b6'],['gray','灰','#94a3b8']];
  const colorOf = id => (COLORS.find(c => c[0] === id) || [])[2] || '';
  const dateOK = value => /^\d{4}-\d{2}-\d{2}$/.test(value || '') &&
    !Number.isNaN(Date.parse(value + 'T00:00:00Z')) && new Date(value + 'T00:00:00Z').toISOString().slice(0, 10) === value;
  function validate(event) {
    if (!event.title?.trim()) throw Error('請填寫事件名稱。');
    if (!dateOK(event.date) || !dateOK(event.endDate) || event.endDate < event.date) throw Error('請確認日期與結束日期。');
    for (const field of ['startTime', 'endTime']) if (event[field] && !/^([01]\d|2[0-3]):[0-5]\d$/.test(event[field])) throw Error('請確認時間。');
    if (event.endTime && !event.startTime) throw Error('請先填寫開始時間。');
    if (event.date === event.endDate && event.endTime && event.endTime <= event.startTime) throw Error('結束時間須晚於開始時間。跨夜事件請調整結束日期。');
    if (event.color && !colorOf(event.color)) throw Error('顏色不在選項內。');
    return event;
  }
  function combine(imported, saved) {
    const result = new Map(imported.map(event => [event.id, event]));
    for (const [id, event] of Object.entries(saved)) {
      if (event.deleted) result.delete(id);
      else if (event.source === 'manual' || result.has(id)) result.set(id, event);
    }
    return [...result.values()].sort((a,b) => a.date.localeCompare(b.date) || (a.startTime || (a.period === 'PM' ? '13:00' : '')).localeCompare(b.startTime || (b.period === 'PM' ? '13:00' : '')) || a.title.localeCompare(b.title));
  }
  const covers = (event, date) => event.date <= date && event.endDate >= date;
  function dayParts(event, date) {
    if (!event.startTime) return ['AM', 'PM'].includes(event.period) ? [event.period] : [];
    const start = date === event.date ? event.startTime : '00:00';
    const end = date === event.endDate ? event.endTime || (event.date === event.endDate ? start : '23:59') : '23:59';
    return [start < '12:00' ? 'AM' : null, end > '12:00' || start >= '12:00' ? 'PM' : null].filter(Boolean);
  }
  const addDays = (value, days) => { const d = new Date(value + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10); };
  const daysBetween = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000);
  // 重複: copies of a new event every week, two weeks or month (same day; months without that day are skipped), up to
  // and including `until`, at most 100. Each copy is its own event sharing a seriesId, so one can be edited alone.
  function repeatDates(date, rule, until) {
    if (!rule || !dateOK(until) || until <= date) return [date];
    const out = [date], [y, m, d] = date.split('-').map(Number);
    for (let k = 1; out.length < 100; k++) {
      let next;
      if (rule === 'weekly' || rule === 'biweekly') next = addDays(date, k * (rule === 'weekly' ? 7 : 14));
      else if (rule === 'monthly') { const t = new Date(Date.UTC(y, m - 1 + k, d)); if (t.getUTCDate() !== d) continue; next = t.toISOString().slice(0, 10); }
      else break;
      if (next > until) break;
      out.push(next);
    }
    return out;
  }
  function expandRepeat(event, rule, until) {
    const dates = repeatDates(event.date, rule, until);
    if (dates.length < 2) return [event];
    const span = daysBetween(event.date, event.endDate);
    return dates.map((date, i) => ({ ...event, id: i ? event.id + '-r' + i : event.id, seriesId: event.id, date, endDate: addDays(date, span) }));
  }
  // 搜尋: every word must appear in the title, notes or date (case and full-/half-width insensitive)
  const fold = text => String(text || '').normalize('NFKC').toLowerCase();
  function searchEvents(list, query) {
    const words = fold(query).split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    return list.filter(event => { const hay = fold([event.title, event.notes, event.date, event.date.replace(/-/g, '/')].join(' ')); return words.every(w => hay.includes(w)); });
  }
  // 匯出: an .ics file (Asia/Taipei). Events without a clock time become all-day; 上午／下午 go in front of the title.
  function toICS(list, stamp = new Date()) {
    const esc = t => String(t || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
    const day = v => v.replace(/-/g, ''), utc = stamp.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
    const fold75 = line => { const out = []; let rest = line; while (rest.length > 70) { out.push(rest.slice(0, 70)); rest = ' ' + rest.slice(70); } out.push(rest); return out.join('\r\n'); };
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Scholar//Calendar//ZH-TW', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:Scholar 行事曆', 'X-WR-TIMEZONE:Asia/Taipei',
      'BEGIN:VTIMEZONE', 'TZID:Asia/Taipei', 'BEGIN:STANDARD', 'DTSTART:19700101T000000', 'TZOFFSETFROM:+0800', 'TZOFFSETTO:+0800', 'TZNAME:CST', 'END:STANDARD', 'END:VTIMEZONE'];
    for (const e of list) {
      const title = (e.startTime ? '' : e.period === 'AM' ? '上午 ' : e.period === 'PM' ? '下午 ' : '') + e.title.replace(/\s*\n\s*/g, ' ');
      lines.push('BEGIN:VEVENT', 'UID:' + e.id + '@scholar-calendar', 'DTSTAMP:' + utc, 'SUMMARY:' + esc(title));
      if (e.startTime) {
        const endDate = e.endTime ? e.endDate : e.date, endTime = e.endTime || e.startTime;
        lines.push('DTSTART;TZID=Asia/Taipei:' + day(e.date) + 'T' + e.startTime.replace(':', '') + '00', 'DTEND;TZID=Asia/Taipei:' + day(endDate) + 'T' + endTime.replace(':', '') + '00');
      } else lines.push('DTSTART;VALUE=DATE:' + day(e.date), 'DTEND;VALUE=DATE:' + day(addDays(e.endDate, 1)));
      if (e.notes) lines.push('DESCRIPTION:' + esc(e.notes));
      lines.push('END:VEVENT');
    }
    lines.push('END:VCALENDAR');
    return lines.map(fold75).join('\r\n') + '\r\n';
  }
  if (typeof module === 'object' && module.exports) module.exports = {validate, combine, covers, dayParts, repeatDates, expandRepeat, searchEvents, toICS, COLORS, colorOf};
  if (typeof document === 'undefined') return;
  const by = id => document.getElementById(id);
  const localDate = () => { const now = new Date(); return [now.getFullYear(), String(now.getMonth()+1).padStart(2,'0'), String(now.getDate()).padStart(2,'0')].join('-'); };
  let feed = null, loading = null, mounted = false, selected = localDate();
  let lastDayClick = null;
  let month = selected.slice(0,7), editing = null, saving = false, readable = true;
  const weekOfMonth = value => { const [year, month] = value.split('-').map(Number); return window.ScholarCalculator.monthWeek(year * 12 + month - 1); };
  const keyOfDate = value => value.year + '-' + String(value.month + 1).padStart(2, '0') + '-' + String(value.day).padStart(2, '0');
  let startWeek = weekOfMonth(month) - 28, weekCount = 24, pendingWeek = weekOfMonth(month), scrollFrame = 0;
  let holidays = null, holidayLoading = null, holidayError = false;
  function readAppointments() {
    const result = {dates: new Map(), missing: 0, error: false};
    if (!window.ScholarSync.status().user) return result;
    try {
      const data = JSON.parse(window.ScholarStorage.getItem('scholar-cases-v1') || '{"version":1,"records":[]}');
      if (data.version !== 1 || !Array.isArray(data.records)) throw Error('Invalid cases');
      for (const row of data.records) {
        if (row.archived === true || row.lostFollowup === true) continue;
        if (!row.followup?.trim()) continue;
        const date = window.ScholarCalculator.followupDate(row.followup);
        if (!date) { result.missing++; continue; }
        if (!result.dates.has(date)) result.dates.set(date, []);
        result.dates.get(date).push(row);
      }
    } catch (_) { result.dates.clear(); result.error = true; }
    return result;
  }
  function loadHolidays() {
    if (holidays || holidayLoading) return;
    holidayLoading = fetch('calculator/taiwan-calendar.json').then(response => {
      if (!response.ok) throw Error('Holiday data unavailable'); return response.json();
    }).then(data => { holidays = data; holidayError = false; render(); }).catch(() => {
      holidayError = true; render();
    }).finally(() => { holidayLoading = null; });
  }
  function read() {
    const raw = window.ScholarStorage.getItem(KEY), data = raw === null ? {} : JSON.parse(raw);
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw Error('無法讀取事件。原資料已保留，暫停儲存。');
    for (const [id, event] of Object.entries(data)) {
      if (!event || event.id !== id) throw Error('事件資料格式異常。原資料已保留，暫停儲存。');
      if (!event.deleted) validate(event);
    }
    return data;
  }
  function events() { return combine(feed?.events || [], read()); }
  function readDays() {
    try { const data = JSON.parse(window.ScholarStorage.getItem(DAYS) || '{}'); return data && typeof data === 'object' && !Array.isArray(data) ? data : {}; }
    catch (_) { return {}; }
  }
  async function setDayColor(date, color) {
    if (!window.ScholarSync.status().user) { say('請先登入，才能儲存日期顏色並跨裝置同步。'); return; }
    const data = readDays();
    if (color) data[date] = { color }; else delete data[date];
    try { await window.ScholarStorage.setConfirmed(DAYS, JSON.stringify(data)); say(color ? '已標記 ' + date + ' 的顏色。' : '已清除 ' + date + ' 的顏色。'); }
    catch (_) { say('無法儲存日期顏色，請稍後再試。'); }
    render();
  }
  function say(message) { by('cal-status').textContent = message; }
  function timing(event) {
    return event.startTime ? event.startTime + (event.endTime ? '–' + event.endTime : '') : event.period ? '時間未定' : '全天／時間未指定';
  }
  function element(tag, text, className) {
    const node = document.createElement(tag); node.textContent = text;
    if (className) node.className = className; return node;
  }
  function prepareDate(date) {
    selected = date; month = date.slice(0, 7);
    pendingWeek = weekOfMonth(month); startWeek = pendingWeek - 28; weekCount = 24;
  }
  function setMonth(value) {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(value) || value === month) return;
    prepareDate(value + '-01'); render();
  }
  function refreshMonth() {
    by('cal-month').value = month;
  }
  function scrollWeeks() {
    scrollFrame = 0;
    const viewport = by('cal-scroll'); if (!viewport.clientHeight) return;
    const rows = [...by('cal-days').children];
    const active = rows.find(row => row.offsetTop + row.offsetHeight > viewport.scrollTop + 20);
    if (active && active.dataset.month !== month) { month = active.dataset.month; refreshMonth(); }
    if (viewport.scrollTop < 300) {
      const added = 12; startWeek -= added * 7; weekCount += added;
      weekCount = Math.min(52, weekCount); render();
    } else if (viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight < 300) {
      weekCount += 12;
      if (weekCount > 52) { startWeek += (weekCount - 52) * 7; weekCount = 52; }
      render();
    }
  }
  function shift(step) {
    const [y,m] = month.split('-').map(Number), next = new Date(y, m-1+step, 1);
    setMonth(next.getFullYear() + '-' + String(next.getMonth()+1).padStart(2,'0'));
  }
  function render() {
    let all;
    try { all = events(); readable = true; }
    catch (error) { readable = false; say(error.message); all = feed?.events || []; }
    refreshMonth();
    by('cal-day-add').disabled=!readable;
    const appointments = readAppointments(), dayColors = readDays();
    const warning = by('cal-cases-warning'); warning.replaceChildren();
    if (appointments.error) warning.textContent = '無法讀取回診資料，原有個案資料仍保留。';
    else if (appointments.missing) {
      const link = element('a', appointments.missing + ' 筆回診時間需確認完整日期'); link.href = '#cases'; warning.append(link);
    }
    warning.hidden = !warning.textContent;
    const grid = by('cal-days'), viewport = by('cal-scroll');
    const previousTop = viewport.scrollTop;
    const anchor = [...grid.children].find(row => row.offsetTop + row.offsetHeight > previousTop);
    const anchorStart = anchor?.dataset.start, anchorOffset = anchor ? previousTop - anchor.offsetTop : 0;
    const fragment = document.createDocumentFragment();
    for (let week = 0; week < weekCount; week++) {
      const dates = window.ScholarCalculator.weekDates(startWeek + week * 7), context = dates.find(date => date.day === 1) || dates[0];
      const row = element('div', '', 'cal-week'); row.dataset.start = startWeek + week * 7; row.dataset.month = keyOfDate(context).slice(0, 7);
      for (const dateObject of dates) {
      const day = dateObject.day, date = keyOfDate(dateObject), list = all.filter(event => covers(event, date));
      const info = window.ScholarCalculator.dayInfo(date, holidays), patients = appointments.dates.get(date) || [];
      const button = element('button','', 'cal-day'); button.type = 'button'; button.dataset.date = date;
      button.setAttribute('aria-label', `${date}，${list.length} 件事件` + (info.label ? '，' + info.label : '') + (patients.length ? `，${patients.length} 筆回診` : '')); button.setAttribute('aria-pressed', String(date === selected));
      if (info.off) button.classList.add('cal-holiday');
      if (info.makeup) button.classList.add('cal-makeup');
      if (date === localDate()) button.classList.add('cal-today');
      if (day === 1) button.classList.add('cal-month-start');
      if (list.some(event => event.title.trim() === '照會')) button.classList.add('cal-consult');
      const tint = colorOf(dayColors[date]?.color);
      if (tint) { button.classList.add('cal-tinted'); button.style.setProperty('--cal-tint', tint); }
      const heading = element('span', '', 'cal-day-heading');
      heading.append(element('span', String(day), 'cal-number'));
      if (day === 1) heading.append(element('span', date.slice(0, 7).replace('-', '/'), 'cal-month-marker'));
      if (info.makeup || (info.label && info.label !== '週末')) heading.append(element('span', info.makeup ? '補班' : info.label, 'cal-holiday-label'));
      const allDay = list.filter(event => !dayParts(event, date).length);
      if (allDay.length) heading.append(element('span', allDay.map(event => event.title).join(' · '), 'cal-all-day'));
      button.append(heading);
      for (const part of ['AM', 'PM']) {
        const half = element('span', '', 'cal-half ' + (part === 'AM' ? 'cal-morning' : 'cal-afternoon'));
        half.setAttribute('aria-label', part === 'AM' ? '上午' : '下午');
        const entries = list.filter(event => dayParts(event, date).includes(part));
        entries.slice(0, 2).forEach(event => { const chip = element('span', (event.startTime ? event.startTime + ' ' : '') + event.title, 'cal-preview'); if (colorOf(event.color)) { chip.classList.add('cal-colored'); chip.style.setProperty('--cal-ev', colorOf(event.color)); } half.append(chip); });
        if (entries.length > 2) half.append(element('span', '+' + (entries.length - 2), 'cal-more'));
        const followups = patients.filter(row => row.followupPeriod === part);
        for (const patient of followups) {
          const followup = element('span', '', 'cal-followup');
          followup.append(element('strong', patient.name || '未填姓名', 'cal-followup-name'), element('span', patient.purpose || '', 'cal-followup-purpose'));
          half.append(followup);
        }
        button.append(half);
      }
      button.onclick = event => { if (event.detail === 0) { selected = date; render(); } }; row.append(button);
      }
      fragment.append(row);
    }
    grid.replaceChildren(fragment);
    const restored = pendingWeek !== null ? grid.querySelector(`[data-start="${pendingWeek}"]`) : anchorStart ? grid.querySelector(`[data-start="${anchorStart}"]`) : null;
    viewport.scrollTop = restored ? restored.offsetTop + (pendingWeek !== null ? 0 : anchorOffset) : previousTop;
    pendingWeek = null;
    by('cal-selected').textContent = selected;
    const current = dayColors[selected]?.color || '';
    for (const b of by('cal-day-colors').querySelectorAll('button')) b.setAttribute('aria-checked', String(b.dataset.color === current));
    const selectedInfo = window.ScholarCalculator.dayInfo(selected, holidays);
    by('cal-holiday').textContent = !holidays ? holidayError ? '假日資料暫無法載入' : '假日資料載入中…' : selectedInfo.known ? selectedInfo.label || '上班日' : (selectedInfo.label ? selectedInfo.label + ' · ' : '') + '此年份尚無官方假日資料';
    const patientList = by('cal-patients'); patientList.replaceChildren();
    const patients = appointments.dates.get(selected) || [];
    for (const row of patients) {
      const item = element('li', '', 'cal-patient');
      item.append(element('strong', row.name || '未填姓名'));
      if (row.mrn) {
        const copy = element('button', row.mrn, 'cal-patient-mrn'); copy.type = 'button'; copy.title = '複製病歷號';
        copy.onclick = async () => {
          try { await navigator.clipboard.writeText(row.mrn); by('cal-patient-status').textContent = '已複製病歷號。'; }
          catch (_) { by('cal-patient-status').textContent = '無法自動複製，請選取病歷號後複製。'; }
        }; item.append(copy);
      }
      item.append(element('span', (row.vs ? 'VS ' + row.vs + ' · ' : '') + (window.ScholarCases?.followupText?.(row) || row.followup))); patientList.append(item);
    }
    if (!patients.length) patientList.append(element('li', appointments.error ? '回診資料暫無法讀取。' : window.ScholarSync.status().user ? '當天沒有已標示的回診個案。' : '登入後可查看回診個案。', 'cal-muted'));
    by('cal-patient-status').textContent = '';
    const agenda = by('cal-agenda'); agenda.replaceChildren();
    const list = all.filter(event => covers(event,selected));
    if (!list.length) agenda.append(element('p', '當日尚無事件。', 'cal-muted'));
    for (const event of list) {
      const card = element('article','', 'cal-event');
      if (colorOf(event.color)) { card.classList.add('cal-colored'); card.style.setProperty('--cal-ev', colorOf(event.color)); }
      card.append(element('p', timing(event), 'cal-time'), element('h3', event.title));
      if (event.date !== event.endDate) card.append(element('p', `${event.date} 至 ${event.endDate}`, 'cal-muted'));
      if (event.notes) card.append(element('p', event.notes, 'cal-event-notes'));
      if (event.source === 'roster') {
        const source = element('a', `${event.provisional ? '暫定 · ' : ''}班表 ${event.sheet} · ${event.sourceCell}`, 'cal-source');
        source.href = feed.sourceUrl; source.target = '_blank'; source.rel = 'noopener noreferrer'; card.append(source);
      }
      const edit = element('button', '編輯事件', 'sg-btn'); edit.type = 'button'; edit.disabled = !readable;
      edit.onclick = () => openEditor(event); card.append(edit); agenda.append(card);
    }
    renderSideList(all);
  }
  // Sidebar: search results, or the next 14 days when the box is empty. A row opens its day.
  function renderSideList(all) {
    const box = by('cal-list'), query = by('cal-search').value.trim(), today = localDate();
    let rows, title;
    if (query) { rows = searchEvents(all, query); title = rows.length ? '找到 ' + rows.length + ' 筆' : '沒有符合的事件'; }
    else { const end = addDays(today, 13); rows = all.filter(e => e.endDate >= today && e.date <= end); title = '接下來 14 天'; }
    by('cal-list-title').textContent = title;
    box.replaceChildren(...rows.slice(0, 80).map(event => {
      const item = document.createElement('li'), go = element('button', '', 'cal-list-item'); go.type = 'button';
      go.append(element('span', event.date.slice(5).replace('-', '/') + (event.date !== event.endDate ? '–' + event.endDate.slice(5).replace('-', '/') : '') + ' · ' + (event.startTime || (event.period === 'AM' ? '上午' : event.period === 'PM' ? '下午' : '全天')), 'cal-list-when'), element('span', event.title.replace(/\s*\n\s*/g, ' '), 'cal-list-title'));
      go.onclick = () => jumpTo(query ? event.date : (event.date < today ? today : event.date));
      item.append(go); return item;
    }));
    if (!rows.length && !query) box.append(element('li', '沒有排定的事件。', 'cal-muted'));
  }
  function jumpTo(date) {
    prepareDate(date); render();
    const day = by('cal-days').querySelector(`[data-date="${date}"]`), viewport = by('cal-scroll');
    if (day) { const box = day.getBoundingClientRect(), view = viewport.getBoundingClientRect(); viewport.scrollTop += box.top - view.top - Math.max(0, (viewport.clientHeight - box.height) / 2); }
    if (mobileCalendar()) { by('cal-controls').classList.remove('cal-sidebar-open'); by('cal-controls-toggle').setAttribute('aria-expanded', 'false'); openDayDetails(); }
  }
  function exportICS() {
    let list; try { list = events(); } catch (_) { list = feed?.events || []; }
    const blob = new Blob([toICS(list)], { type: 'text/calendar;charset=utf-8' }), link = document.createElement('a');
    link.href = URL.createObjectURL(blob); link.download = 'scholar-calendar.ics'; document.body.append(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 4000);
    say('已匯出 ' + list.length + ' 筆事件（不含病人回診）。');
  }
  async function copyDay() {
    let list; try { list = events(); } catch (_) { list = feed?.events || []; }
    const day = list.filter(e => covers(e, selected));
    const text = selected + '\n' + (day.length ? day.map(e => '・' + (e.startTime ? e.startTime + (e.endTime ? '–' + e.endTime : '') : e.period === 'AM' ? '上午' : e.period === 'PM' ? '下午' : '全天') + ' ' + e.title.replace(/\s*\n\s*/g, ' ')).join('\n') : '（無事件）');
    try { await navigator.clipboard.writeText(text); say('已複製 ' + selected + ' 的行程。'); } catch (_) { say('無法自動複製。'); }
  }
  const mobileCalendar = () => matchMedia('(max-width:760px), (pointer:coarse)').matches;
  function closeDayDetails() { if (by('cal-day-dialog').open) by('cal-day-dialog').close(); }
  function restoreDayDetails() {
    const detail=by('cal-detail');
    if(by('cal-day-content').contains(detail)) by('cal-scroll').closest('.cal-layout').append(detail);
  }
  function openDayDetails() {
    const dialog=by('cal-day-dialog');
    by('cal-detail').classList.remove('cal-sidebar-open');
    by('cal-day-content').append(by('cal-detail'));
    by('cal-day-add').disabled=!readable;
    if(!dialog.open)dialog.showModal();
  }
  function goToday() {
    closeDayDetails();lastDayClick=null;prepareDate(localDate());render();
    by('cal-controls').classList.remove('cal-sidebar-open');by('cal-controls-toggle').setAttribute('aria-expanded','false');
    const day=by('cal-days').querySelector(`[data-date="${selected}"]`),viewport=by('cal-scroll');
    if(day){const box=day.getBoundingClientRect(),view=viewport.getBoundingClientRect();viewport.scrollTop+=box.top-view.top-Math.max(0,(viewport.clientHeight-box.height)/2);}
  }
  function openEditor(event = null) {
    closeDayDetails();
    editing = event; by('cal-form').reset(); by('cal-error').textContent = '';
    by('cal-editor-title').textContent = event ? '編輯事件' : '新增事件';
    for (const field of ['title','date','endDate','startTime','endTime','period','notes']) by('cal-' + field).value = event?.[field] || (field === 'date' || field === 'endDate' ? selected : '');
    by('cal-delete').hidden = !event;
    eventColor = event?.color || ''; paintEventColors();
    by('cal-repeat-field').hidden = by('cal-until-field').hidden = Boolean(event);by('cal-repeat').value = '';by('cal-until').value = '';
    by('cal-dialog').showModal(); by('cal-title').focus();
  }
  async function persist(event) {
    if (!window.ScholarSync.status().user) throw Error('請先登入，才能儲存個人事件並跨裝置同步。');
    const data = read(); for (const one of [].concat(event)) data[one.id] = one;
    await window.ScholarStorage.setConfirmed(KEY, JSON.stringify(data));
  }
  async function save(remove = false) {
    if (saving) return;
    if (remove && !confirm('刪除此事件？匯入事件刪除後會在你的帳號中隱藏。')) return;
    saving = true; by('cal-save').disabled = true; by('cal-delete').disabled = true;
    try {
      const event = { ...(editing || {}), id: editing?.id || crypto.randomUUID(), source: editing?.source || 'manual' };
      let batch = [event];
      if (remove) {
        event.deleted = true;
        // a repeated event: offer to remove the whole series
        if (event.seriesId) {
          const others = Object.values(read()).filter(e => !e.deleted && e.seriesId === event.seriesId && e.id !== event.id);
          if (others.length && confirm('同一系列還有 ' + others.length + ' 筆，要一起刪除嗎？（取消＝只刪這一筆）')) batch = batch.concat(others.map(e => ({ ...e, deleted: true })));
        }
      } else {
        for (const field of ['title','date','endDate','startTime','endTime','period','notes']) event[field] = by('cal-' + field).value.trim();
        if (eventColor) event.color = eventColor; else delete event.color;
        validate(event);
        if (!editing && by('cal-repeat').value) {
          if (!by('cal-until').value || by('cal-until').value <= event.date) throw Error('請填寫晚於開始日期的「重複到」日期。');
          batch = expandRepeat(event, by('cal-repeat').value, by('cal-until').value); batch.forEach(validate);
        }
      }
      await persist(batch);
      if (!remove) prepareDate(event.date);
      by('cal-dialog').close(); render(); say(remove ? (batch.length > 1 ? '已刪除 ' + batch.length + ' 筆事件。' : '已刪除事件。') : batch.length > 1 ? '已新增 ' + batch.length + ' 筆重複事件。' : '事件已儲存至帳號。');
    } catch (error) { by('cal-error').textContent = error.message || '無法儲存，填寫內容仍保留。'; }
    finally { saving = false; by('cal-save').disabled = false; by('cal-delete').disabled = false; }
  }
  let eventColor = '';
  function swatches(host, current, pick, label) {
    host.replaceChildren(...[['', '無', '']].concat(COLORS).map(([id, name, hex]) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'cal-swatch' + (id ? '' : ' cal-swatch-none'); b.dataset.color = id;
      b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(id === current)); b.setAttribute('aria-label', label + '：' + name); b.title = name;
      if (hex) b.style.setProperty('--cal-sw', hex);
      b.onclick = () => pick(id); return b;
    }));
  }
  function paintEventColors() { swatches(by('cal-event-colors'), eventColor, id => { eventColor = id; paintEventColors(); }, '事件顏色'); }
  function mount() {
    by('calendar-panel').innerHTML = `
      <section class="cal-shell"><button id="cal-controls-toggle" class="sg-btn cal-sidebar-toggle" type="button" aria-expanded="false" aria-controls="cal-controls">月份</button><button id="cal-detail-toggle" class="sg-btn cal-sidebar-toggle" type="button" aria-label="回到今日">今日</button><aside id="cal-controls" class="cal-controls" aria-label="月份導覽">
        <div class="cal-tools"><button id="cal-prev" class="sg-btn" type="button" aria-label="上個月">‹</button><label>月份 <input id="cal-month" type="month"></label><button id="cal-next" class="sg-btn" type="button" aria-label="下個月">›</button><button id="cal-today" class="sg-btn" type="button">今天</button></div>
        <p id="cal-cases-warning" hidden></p><p id="cal-status" role="status" aria-live="polite"></p>
        <label class="cal-search"><span>搜尋事件</span><input id="cal-search" type="search" autocomplete="off" spellcheck="false" placeholder="名稱、備註或日期"></label>
        <section class="cal-side-list" aria-labelledby="cal-list-title"><h3 id="cal-list-title">接下來 14 天</h3><ol id="cal-list"></ol></section>
        <button id="cal-export" class="sg-btn cal-side-btn" type="button">匯出 .ics（手機行事曆）</button>
        </aside><div class="cal-layout"><div class="cal-month-grid"><div class="cal-weekdays" aria-hidden="true"><span>日</span><span>一</span><span>二</span><span>三</span><span>四</span><span>五</span><span>六</span></div><div id="cal-scroll" tabindex="0" role="region" aria-label="行事曆，上下捲動瀏覽月份"><div id="cal-days" class="cal-days" aria-label="選擇日期"></div></div></div><section id="cal-detail" class="cal-detail" aria-labelledby="cal-selected"><h2 id="cal-selected"></h2><p id="cal-holiday" class="cal-muted"></p><div class="cal-color-row"><span>日期顏色</span><div id="cal-day-colors" class="cal-swatches" role="radiogroup" aria-label="日期顏色"></div></div><section class="cal-patient-section" aria-labelledby="cal-patients-title"><h3 id="cal-patients-title">病人回診</h3><ul id="cal-patients"></ul><p id="cal-patient-status" role="status"></p><a href="#cases">個案追蹤</a></section><div id="cal-agenda"></div><button id="cal-day-add" class="sg-btn" type="button">＋ 新增事件</button><button id="cal-day-copy" class="sg-btn" type="button">複製當日行程</button></section></div>
      </section>
      <dialog id="cal-day-dialog" class="cal-dialog cal-day-dialog" aria-labelledby="cal-selected"><header class="cal-day-dialog-head"><strong>當日詳情</strong><button id="cal-day-close" type="button" class="sg-btn" aria-label="關閉當日詳情">關閉</button></header><div id="cal-day-content"></div></dialog>
      <dialog id="cal-dialog" class="cal-dialog" aria-labelledby="cal-editor-title"><form id="cal-form"><h2 id="cal-editor-title">新增事件</h2><div class="cal-fields">
        <label class="cal-full">事件名稱<input id="cal-title" required maxlength="250"></label>
        <label>日期<input id="cal-date" type="date" required></label><label>結束日期<input id="cal-endDate" type="date" required></label>
        <label>開始時間<input id="cal-startTime" type="time"></label><label>結束時間<input id="cal-endTime" type="time"></label>
        <label class="cal-full">未指定時間的時段<select id="cal-period"><option value="">全天／未指定</option><option value="AM">上午</option><option value="PM">下午</option></select></label>
        <label class="cal-full">備註<textarea id="cal-notes" rows="3" maxlength="4000"></textarea></label>
        <fieldset class="cal-full cal-color-field"><legend>顏色</legend><div id="cal-event-colors" class="cal-swatches" role="radiogroup" aria-label="事件顏色"></div></fieldset>
        <label id="cal-repeat-field">重複<select id="cal-repeat"><option value="">不重複</option><option value="weekly">每週</option><option value="biweekly">每兩週</option><option value="monthly">每月（同一天）</option></select></label><label id="cal-until-field">重複到<input id="cal-until" type="date"></label>
      </div><p id="cal-error" role="alert"></p><div class="cal-actions"><button id="cal-delete" type="button" class="sg-btn" hidden>刪除</button><button id="cal-cancel" type="button" class="sg-btn">取消</button><button id="cal-save" type="submit" class="sg-btn sg-primary">儲存</button></div></form></dialog>`;
    for (const name of ['controls']) by('cal-' + name + '-toggle').onclick = () => {
      const toggle = by('cal-' + name + '-toggle'), open = toggle.getAttribute('aria-expanded') !== 'true';
      toggle.setAttribute('aria-expanded', String(open)); by('cal-' + name).classList.toggle('cal-sidebar-open', open);
    };
    by('cal-prev').onclick = () => shift(-1); by('cal-next').onclick = () => shift(1);
    by('cal-month').onchange = event => setMonth(event.target.value);
    by('cal-today').onclick = goToday;by('cal-detail-toggle').onclick = goToday;
    by('cal-day-close').onclick = closeDayDetails;by('cal-day-add').onclick = () => openEditor();
    by('cal-day-copy').onclick = copyDay; by('cal-export').onclick = exportICS;
    swatches(by('cal-day-colors'), '', id => setDayColor(selected, id), '日期顏色');
    let searchTimer = 0; by('cal-search').addEventListener('input', () => { clearTimeout(searchTimer); searchTimer = setTimeout(() => { try { renderSideList(events()); } catch (_) { renderSideList(feed?.events || []); } }, 120); });
    by('cal-day-dialog').addEventListener('close',restoreDayDetails);
    let dayPointer = null;
    by('cal-days').onpointerdown = event => {
      const day = event.target.closest('.cal-day');
      dayPointer = day && event.isPrimary && event.button === 0 ? {date: day.dataset.date, x: event.clientX, y: event.clientY} : null;
    };
    by('cal-days').onpointercancel = () => { dayPointer = null; };
    by('cal-days').onpointerup = event => {
      const day = dayPointer; dayPointer = null;
      if (!day || Math.hypot(event.clientX - day.x, event.clientY - day.y) > 10) return;
      const now = performance.now(), doubleClick = lastDayClick?.date === day.date && now - lastDayClick.time < 450;
      lastDayClick = doubleClick ? null : {date: day.date, time: now};
      selected = day.date; render();
      if (doubleClick) { if(mobileCalendar())openDayDetails();else if(readable)openEditor(); }
    };
    by('cal-scroll').addEventListener('scroll', () => { if (!scrollFrame) scrollFrame = requestAnimationFrame(scrollWeeks); }, {passive: true});
    by('cal-date').onchange = () => { if (by('cal-endDate').value < by('cal-date').value) by('cal-endDate').value = by('cal-date').value; };
    by('cal-form').onsubmit = event => { event.preventDefault(); save(); };
    by('cal-delete').onclick = () => save(true);
    by('cal-cancel').onclick = () => { if (!saving) by('cal-dialog').close(); };
    by('cal-dialog').addEventListener('cancel', event => { if (saving) event.preventDefault(); });
    window.ScholarSync.subscribe(key => { if (key === KEY || key === DAYS || key === 'scholar-cases-v1') render(); });
    let identity = window.ScholarSync.status().user?.uid;
    window.addEventListener('scholar-sync-status', () => {
      const next = window.ScholarSync.status().user?.uid;
      if (next !== identity) { identity = next; render(); }
    });
    mounted = true;
  }
  async function show() {
    if (!mounted) mount(); render(); loadHolidays();
    if (feed) return;
    try {
      say('讀取班表…');
      if (!loading) loading = fetch('calendar/roster.json', {cache:'no-cache'}).then(response => { if (!response.ok) throw Error('無法載入班表'); return response.json(); });
      feed = await loading;
      if (feed.version !== 1 || !Array.isArray(feed.events)) throw Error('班表格式異常');
      render(); say('');
    } catch (_) { feed = null; loading = null; say('無法載入班表。請重新開啟行事曆重試；你的個人事件仍保留。'); }
  }
  function hide() { if(!mounted)return;closeDayDetails();if(by('cal-dialog').open&&!saving)by('cal-dialog').close(); }
  window.ScholarCalendar = {show, hide};
})();

