/* Site-wide search (⌘K / Ctrl+K): one box over 法規、指引、健檢指引、AMA、LaDou、Fitness and the tabs.
   The index (search/index.json) is built from published reader data and loads on first open only. */
(() => {
  'use strict';
  const LABEL = { laws: '法規', guides: '指引', health: '健檢指引', ama: 'AMA', ladou: 'LaDou', fitness: 'Fitness', tab: '分頁' };
  const READER = { laws: 'ScholarLaws', guides: 'ScholarGuides', health: 'ScholarHealth', ama: 'ScholarAMA', ladou: 'ScholarLadou', fitness: 'ScholarFitness' };
  const LIMIT = 60;
  let items = null, loading = null, results = [], active = 0, timer = 0, dialog, input, list, status;

  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const fold = s => String(s || '').toLocaleLowerCase().normalize('NFKC');
  const squeeze = s => s.replace(/\s+/g, '');

  function tabItems() {
    const out = [];
    document.querySelectorAll('#scholar-game-tabs [data-game-tab]').forEach(b => {
      const name = b.textContent.trim();
      if (name) out.push(['tab', name, '分頁', '', { tab: b.dataset.gameTab }]);
    });
    document.querySelectorAll('#study-nav [data-study-section]').forEach(b => {
      const name = b.textContent.trim();
      if (name) out.push(['tab', name, '職專', '', { tab: b.dataset.studySection }]);
    });
    return out;
  }

  function prepare(list) {
    return list.map(it => {
      const title = fold(it[1]), ctx = fold(it[2]), text = fold(it[3]);
      return { it, title, ctx, text, flat: squeeze(title + ' ' + ctx + ' ' + text) };
    });
  }

  function load() {
    if (!loading) loading = fetch('search/index.json').then(r => {
      if (!r.ok) throw Error('index unavailable');
      return r.json();
    }).then(data => { items = prepare(tabItems().concat(data.items)); }).catch(err => { loading = null; throw err; });
    return loading;
  }

  /* Every term must appear somewhere; titles count most, then context, then body text. */
  function search(query) {
    const terms = fold(query).split(/\s+/).filter(Boolean);
    if (!terms.length || !items) return [];
    const whole = squeeze(fold(query));
    const scored = [];
    for (const row of items) {
      let score = 0, ok = true;
      for (const t of terms) {
        const st = squeeze(t);
        if (row.title.includes(t) || squeeze(row.title).includes(st)) score += row.title.startsWith(t) ? 40 : 24;
        else if (row.ctx.includes(t)) score += 8;
        else if (row.text.includes(t) || row.flat.includes(st)) score += 2;
        else { ok = false; break; }
      }
      if (!ok) continue;
      if (terms.length > 1 && squeeze(row.title).includes(whole)) score += 30;
      if (row.it[0] === 'tab') score += 20;
      if (!row.it[4].art && !row.it[4].block && !row.it[4].anchor && !row.it[4].object) score += 6;
      score -= Math.min(row.title.length, 80) / 20;
      scored.push([score, row.it]);
    }
    scored.sort((a, b) => b[0] - a[0]);
    return scored.slice(0, LIMIT).map(s => s[1]);
  }

  function mark(text, query) {
    const terms = fold(query).split(/\s+/).filter(Boolean).sort((a, b) => b.length - a.length);
    let html = esc(text);
    if (!terms.length) return html;
    const pattern = new RegExp('(' + terms.map(t => esc(t).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')', 'gi');
    return html.replace(/(<[^>]*>)|([^<]+)/g, (m, tag, txt) => tag || txt.replace(pattern, '<mark>$1</mark>'));
  }

  function snippet(text, query) {
    if (!text) return '';
    const terms = fold(query).split(/\s+/).filter(Boolean);
    const low = fold(text);
    let at = -1;
    for (const t of terms) { at = low.indexOf(t); if (at >= 0) break; }
    const start = Math.max(0, at - 24);
    return (start ? '…' : '') + text.slice(start, start + 90) + (start + 90 < text.length ? '…' : '');
  }

  function render() {
    const q = input.value.trim();
    if (!q) { list.innerHTML = ''; status.textContent = '輸入關鍵字：法規條文、指引章節、AMA 表格、LaDou／Fitness 章節'; return; }
    if (!items) { status.textContent = '載入索引中…'; return; }
    results = search(q);
    active = Math.min(active, Math.max(0, results.length - 1));
    status.textContent = results.length ? (results.length >= LIMIT ? '前 ' + LIMIT + ' 筆' : results.length + ' 筆') : '找不到「' + q + '」';
    list.innerHTML = results.map((it, i) => {
      const sub = snippet(it[3], q);
      return '<li role="option" id="gs-opt-' + i + '" class="gs-item" data-i="' + i + '" aria-selected="' + (i === active) + '">'
        + '<span class="gs-kind gs-kind-' + it[0] + '">' + esc(LABEL[it[0]] || it[0]) + '</span>'
        + '<span class="gs-main"><span class="gs-title">' + mark(it[1], q) + '</span>'
        + '<span class="gs-ctx">' + mark(it[2], q) + '</span>'
        + (sub ? '<span class="gs-text">' + mark(sub, q) + '</span>' : '') + '</span></li>';
    }).join('');
    input.setAttribute('aria-activedescendant', results.length ? 'gs-opt-' + active : '');
  }

  function setActive(i) {
    if (!results.length) return;
    active = (i + results.length) % results.length;
    list.querySelectorAll('.gs-item').forEach(el => el.setAttribute('aria-selected', String(Number(el.dataset.i) === active)));
    const el = list.querySelector('[data-i="' + active + '"]');
    el?.scrollIntoView({ block: 'nearest' });
    input.setAttribute('aria-activedescendant', 'gs-opt-' + active);
  }

  async function waitFor(name, ms = 15000) {
    const end = Date.now() + ms;
    while (!window[name]?.go) {
      if (Date.now() > end) return null;
      await new Promise(r => setTimeout(r, 60));
    }
    return window[name];
  }

  async function go(it) {
    close();
    const [kind, , , , target] = it;
    const tab = kind === 'tab' ? target.tab : kind;
    if (location.hash !== '#' + tab) location.hash = '#' + tab;
    if (kind === 'tab') return true;
    const reader = await waitFor(READER[kind]);
    if (!reader) return false;
    try { return await reader.go(target); } catch (_) { return false; }
  }

  function build() {
    dialog = document.createElement('dialog');
    dialog.id = 'global-search';
    dialog.className = 'gs-dialog';
    dialog.setAttribute('aria-label', '全站搜尋');
    dialog.innerHTML = '<div class="gs-box"><div class="gs-bar"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg>'
      + '<input id="gs-input" type="search" autocomplete="off" spellcheck="false" placeholder="搜尋法規、指引、AMA、LaDou…" role="combobox" aria-expanded="true" aria-controls="gs-list">'
      + '<kbd>Esc</kbd></div><p id="gs-status" class="gs-status" aria-live="polite"></p><ul id="gs-list" class="gs-list" role="listbox"></ul>'
      + '<p class="gs-foot"><span><kbd>↑</kbd><kbd>↓</kbd> 選擇</span><span><kbd>Enter</kbd> 開啟</span><span><kbd>⌘K</kbd>／<kbd>Ctrl K</kbd> 開啟・<kbd>Esc</kbd> 關閉</span></p></div>';
    document.body.append(dialog);
    input = dialog.querySelector('#gs-input');
    list = dialog.querySelector('#gs-list');
    status = dialog.querySelector('#gs-status');
    input.addEventListener('input', () => { active = 0; clearTimeout(timer); timer = setTimeout(render, items ? 60 : 0); });
    input.addEventListener('keydown', e => {
      if (e.key === 'ArrowDown') { e.preventDefault(); setActive(active + 1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(active - 1); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
      else if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); if (results[active]) go(results[active]); }
    });
    list.addEventListener('click', e => { const li = e.target.closest('.gs-item'); if (li) go(results[Number(li.dataset.i)]); });
    list.addEventListener('mousemove', e => { const li = e.target.closest('.gs-item'); if (li && Number(li.dataset.i) !== active) setActive(Number(li.dataset.i)); });
    dialog.addEventListener('click', e => { if (e.target === dialog) close(); });
  }

  function open() {
    if (!dialog) build();
    if (!dialog.open) dialog.showModal();
    input.focus();
    input.select();
    render();
    if (!items) load().then(render, () => { status.textContent = '無法載入搜尋索引，請確認網路連線後再試。'; });
  }
  function close() { if (dialog?.open) dialog.close(); }

  document.addEventListener('keydown', e => {
    if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k') { e.preventDefault(); e.stopPropagation(); open(); }
  }, true);

  function addButton() {
    const host = document.querySelector('.sg-nav-inner');
    if (!host || document.getElementById('global-search-button')) return;
    const b = document.createElement('button');
    b.id = 'global-search-button';
    b.type = 'button';
    b.className = 'gs-button';
    b.title = '全站搜尋（⌘K／Ctrl+K）';
    b.setAttribute('aria-label', '全站搜尋');
    b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg>';
    b.addEventListener('click', open);
    host.append(b);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', addButton); else addButton();

  window.ScholarGlobalSearch = { open, close, search: q => search(q), load, go };
})();
