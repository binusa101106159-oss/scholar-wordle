#!/usr/bin/env python3
"""Build search/index.json for the site-wide search (Cmd+K).

Reads only the published reader data already in the repository (laws, guides,
health guides, AMA, LaDou, Fitness for Work).  Nothing private is read.

Each item is [tab, title, context, text, go]:
  tab      switchGame name (laws, guides, health, ama, ladou, fitness)
  title    what the result shows
  context  where it is (law name, guide name, chapter)
  text     extra searchable text (article body, caption), may be ''
  go       navigation payload understood by the reader's go()
"""
import glob, html, json, os, re, sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
TAG = re.compile(r'<[^>]+>')
SPACE = re.compile(r'\s+')
ART_CHARS = 140


def load(rel):
    with open(os.path.join(ROOT, rel), encoding='utf-8') as f:
        return json.load(f)


def plain(markup):
    return SPACE.sub(' ', html.unescape(TAG.sub(' ', markup or ''))).strip()


def laws(items):
    index = load('laws/index.json')
    for law in index['laws']:
        name = law['name']
        items.append(['laws', name, '法規', '', {'law': law['id']}])
        for annex in law.get('annexes') or []:
            items.append(['laws', annex['label'] + ' ' + annex['title'], name, '', {'law': law['id']}])
        path = os.path.join(ROOT, 'laws', 'text', law['id'] + '.json')
        if not os.path.exists(path):
            continue
        for it in load('laws/text/' + law['id'] + '.json')['items']:
            if it.get('t') != 'art':
                continue
            body = ''.join(line.get('text', '') for p in it['paras'] for line in p['lines'])
            items.append(['laws', '第 ' + str(it['no']) + ' 條', name, body[:ART_CHARS],
                          {'law': law['id'], 'art': str(it['no'])}])


def guide_set(items, tab, folder, label):
    index = load(folder + '/index.json')
    cats = {c['id']: c.get('name') or '' for c in index['cats']}
    for g in index['guides']:
        name = g['name']
        ctx = label + ('・' + cats.get(g['cat']) if cats.get(g['cat']) else '')
        items.append([tab, name, ctx, g.get('official', '') if g.get('official') != name else '', {'id': g['id']}])
        for a in g.get('attach') or []:
            items.append([tab, a['label'] + ' ' + a['title'], name, '', {'id': g['id']}])
        path = os.path.join(ROOT, folder, 'text', g['id'] + '.json')
        if not os.path.exists(path):
            continue
        for k, b in enumerate(load(folder + '/text/' + g['id'] + '.json')['blocks']):
            if b.get('t') == 'h' and b.get('text', '').strip():
                items.append([tab, b['text'].strip(), name, '', {'id': g['id'], 'block': k}])


def ama(items):
    index = load('ama/index.json')
    for ch in index['chapters']:
        if not ch.get('ready'):
            continue
        cname = ('Ch. ' + str(ch['no']) + ' ' if str(ch['no']).isdigit() else '') + ch['title']
        items.append(['ama', cname, 'AMA Guides', ch.get('description', ''), {'chapter': ch['id']}])
        path = os.path.join(ROOT, 'ama', ch['id'] + '.json')
        if not os.path.exists(path):
            continue
        data = load('ama/' + ch['id'] + '.json')
        for s in data.get('sections') or []:
            title = SPACE.sub(' ', s['title']).strip()
            if len(title) < 3 or re.fullmatch(r'(?:[A-Z] ){3,}[A-Z]?\s*\d*', title):
                continue
            items.append(['ama', title, cname, '', {'chapter': ch['id'], 'anchor': s['id']}])
        for a in data.get('attachments') or []:
            if a.get('kind') not in ('table', 'figure'):
                continue
            caption = plain(a.get('html', ''))
            caption = re.sub(r'\b(?:\w ){2,}\w\b', lambda m: m.group(0).replace(' ', ''), caption)[:140]
            items.append(['ama', a['label'], cname, caption, {'chapter': ch['id'], 'object': a['id']}])


def book(items, tab, folder, label):
    index = load(folder + '/index.json')
    for ch in index['chapters']:
        cname = ch['label'] + ' ' + ch['title']
        items.append([tab, cname, label, '', {'chapter': ch['id']}])
        rel = ch['file']
        if not os.path.exists(os.path.join(ROOT, rel)):
            continue
        data = load(rel)
        for s in data.get('outline') or []:
            items.append([tab, SPACE.sub(' ', s['title']).strip(), cname, '', {'chapter': ch['id'], 'anchor': s['id']}])
        for o in data.get('objects') or []:
            items.append([tab, o['label'], cname, SPACE.sub(' ', o.get('title', ''))[:140],
                          {'chapter': ch['id'], 'object': o['id']}])


def main():
    items = []
    laws(items)
    guide_set(items, 'guides', 'guides', '指引')
    guide_set(items, 'health', 'health', '健檢指引')
    ama(items)
    book(items, 'ladou', 'ladou', 'LaDou')
    book(items, 'fitness', 'fitness', 'Fitness for Work')
    out = os.path.join(ROOT, 'search', 'index.json')
    os.makedirs(os.path.dirname(out), exist_ok=True)
    with open(out, 'w', encoding='utf-8') as f:
        json.dump({'version': 1, 'items': items}, f, ensure_ascii=False, separators=(',', ':'))
    counts = {}
    for it in items:
        counts[it[0]] = counts.get(it[0], 0) + 1
    print(len(items), 'items', counts, os.path.getsize(out), 'bytes', file=sys.stderr)


if __name__ == '__main__':
    main()
