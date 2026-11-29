"""Reviewed LaDou 6e chapters 41–45: native text/tables, original complete artwork.

No source PDFs are published. No source wording or values are supplemented.
The source cache is private and SHA-checked.
"""
from pathlib import Path
from html.parser import HTMLParser
import argparse, hashlib, json, re
import pymupdf as pdf
from import_appendix import clean, esc, span_html
from import_chapters import object_html

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'ladou'
QA = ROOT / '.local/ladou-batch-09'
EXPECTED = {41:14,42:10,43:23,44:26,45:18}
FIGURES = {41:{1:[(3,0)],2:[(9,0)],3:[(12,0)]},43:{1:[(3,0)],2:[(4,0)]},45:{i:[(p,0)]for i,p in enumerate([2,4,5,9,14,17],1)}}
TABLES = {
41:{1:[(5,155.77,497.07)]},
42:{1:[(2,74.21,677.50)],2:[(4,227.27,731),(5,65,712.06)],3:[(6,223.79,567.32)],4:[(7,245.15,373.06)]},
43:{1:[(4,389.75,731),(5,65,478.25)],2:[(6,103.25,286.25)],3:[(6,410.25,731),*((p,65,731)for p in range(7,13)),(13,65,508.25)],4:[(16,337.25,731),(17,65,731),(18,65,731),(19,65,404.75)],5:[(20,437.25,543.75)]},
44:{1:[(3,107.72,367.47)],2:[(4,74.22,690.90)],3:[(7,107.73,447.91)],4:[(8,107.73,488.13)],5:[(17,107.73,248.50)],6:[(25,107.73,247.94)],
0:[(15,318.25,372.99)],-1:[(15,422.71,477.45)],-2:[(17,538.41,588.68)],-3:[(19,361.89,412.16)],-4:[(21,280.34,380.88)]},
45:{1:[(3,74.21,711.01)],2:[(5,690.77,715.90),(6,65,685.31)]}}
NOTES={(41,1):[(5,510,535)],(42,2):[(6,65,85)],(43,3):[(13,520,731),(14,65,125)],(43,4):[(19,415,440)],(45,1):[(4,65,140)]}
HEADERLESS={(41,1),(42,3),(43,5),(44,2),(44,6),*((44,n)for n in range(-4,1)),(45,2)}
UNTITLED={0:('p.15-a','Burkholderia pseudomallei'),-1:('p.15-b','Burkholderia mallei'),-2:('p.17','Plague — infectivity'),-3:('p.19','Tularemia — infectivity'),-4:('p.21','Botulinum toxin — toxicity')}
BODY_FONTS={41:'f9g08z8-4hb-cu0-2k0fo3zd',42:'fo3vvzy-4f0-fkw-1emqpgf3',43:'f4xdmr2-b7c-d7s-pqs44aap',44:'fq4hnyv-19ck-cnb-29ry4d3',45:'fjp5x2y-jp7-f2y-2sdwffta'}
BLANK={(43,22),(43,23)}

class Text(HTMLParser):
    def __init__(self, value):
        super().__init__(); self.value = ''; self.feed(value)
    def handle_data(self, value): self.value += value


def norm(s): return re.sub(r'\s+', '', clean(s))


def joined(lines, breaks=False):
    result = ''
    for l in sorted(lines, key=lambda l: (l['pn'], round(l['bbox'][1], 1), l['bbox'][0])):
        t = span_html(l['spans']).strip()
        result += ((' <br>' if breaks else '' if result.endswith('-') else ' ') if result else '') + t
    return result


def load_source(path, number):
    doc = pdf.open(path); assert len(doc) == EXPECTED[number]
    sha = hashlib.sha256(path.read_bytes()).hexdigest()
    cache = QA / f'c{number:02d}-cache.json'
    if cache.exists():
        data = json.loads(cache.read_text('utf8'))
        if data['sha256'] == sha: return doc, data['pages'], sha
    pages = []
    for pn, page in enumerate(doc, 1):
        lines, images = [], []
        for b in page.get_text('dict')['blocks']:
            if b['type'] == 1:
                r = pdf.Rect(b['bbox'])
                if r.is_valid and r.height > 4 and r.y0 >= 64.9 and r.y1 <= 731:
                    assert not b['width'] == b['height'] == 60, f'Spinner: c{number} p{pn}'
                    raw = b['image']
                    name = f'ladou/assets/{hashlib.sha256(raw).hexdigest()[:16]}.{b["ext"]}'
                    (ROOT / name).write_bytes(raw)
                    images.append({'bbox': list(r), 'width': b['width'], 'height': b['height'], 'file': name})
                continue
            for l in b.get('lines', []):
                r = pdf.Rect(l['bbox']); t = clean(''.join(s['text'] for s in l['spans']))
                if r.y0 >= 64.9 and r.y1 <= 731 and t.strip():
                    lines.append({**l, 'pn': pn, 'text': t, 'uid': f'{pn}:{len(lines)}'})
        tables = page.find_tables(clip=pdf.Rect(20, 65, 592, 731)).tables
        pages.append({'lines': lines, 'images': images, 'links': page.get_links(),
                      'tables': [{'bbox': list(t.bbox), 'rows': [r.cells for r in t.rows]} for t in tables]})
    # Links contain PyMuPDF Rects; JSON stores their four coordinates.
    cache.write_text(json.dumps({'sha256': sha, 'pages': pages}, ensure_ascii=False,
                               default=lambda o: list(o)), encoding='utf8')
    return doc, pages, sha


def import_chapter(path, number):
    doc, source, sha = load_source(path, number)
    ident = f'c{number:02d}'; consumed = set(); used_images = set(); objects = []; events = {}; moved = {}
    lines = [l for p in source for l in p['lines']]
    # Report and omit clipped printer fragments, not their full valid sentences.
    fragments = [l for l in lines if l['bbox'][3] - l['bbox'][1] < 5 or
                 max(s['size'] for s in l['spans']) < 5]
    duplicates=[]
    consumed.update(l['uid'] for l in fragments+duplicates)
    front = doc[0].get_text().splitlines()
    title = clean(front[1]).split(': ', 1)[1]; author = clean(front[2])
    frontmatter = [l for l in lines if l['pn'] == 1 and l['bbox'][1] < (150 if number==43 else 175)]
    consumed.update(l['uid'] for l in frontmatter)

    def consume(ls): consumed.update(l['uid'] for l in ls)
    def at(pn, low=0, high=1000, xlow=0, xhigh=1000):
        return [l for l in source[pn-1]['lines'] if low <= l['bbox'][1] < high
                and xlow <= l['bbox'][0] < xhigh and l['uid'] not in consumed]
    def label(kind, num):
        return next(l for l in lines if l['text'].strip().lower() == f'{kind} {number}–{num}.'.lower())
    def img(pn, i, alt):
        b = source[pn-1]['images'][i]; used_images.add((pn, i))
        return (f'<img src="{b["file"]}" width="{b["width"]}" height="{b["height"]}"'
                f' alt="{esc(alt)}" loading="lazy" decoding="async">')
    def add(kind, lab, title, body, start, covered, pages):
        oid = f'{ident}-{kind}-' + re.sub(r'[^a-z0-9]+', '-', lab.lower()).strip('-')
        obj = {'id': oid, 'kind': kind, 'label': lab, 'title': title, 'html': body,
               'page': start['pn'], 'sourcePages': sorted(set(pages))}
        objects.append(obj); consume(covered)
        events.setdefault(start['pn'], []).append({'y': start['bbox'][1], 'end': start['bbox'][3], 'html': object_html(obj)})
        for pn in pages:
            if pn != start['pn']: moved.setdefault(pn, []).append(obj)
        return obj

    # Full figure captions may cross a page boundary before the first panel.
    for num, positions in FIGURES.get(number, {}).items():
        lab = label('Figure', num); pn, index = positions[0]
        start = lab['pn'] * 1000 + lab['bbox'][1]
        end = pn * 1000 + source[pn-1]['images'][index]['bbox'][1]
        caption = [l for l in lines if start < l['pn'] * 1000 + l['bbox'][1] < end
                   and l['uid'] not in consumed]
        cap = Text(joined(caption)).value; assert cap, (number, num)
        body = '<div class="ld-figure-panels">' + ''.join(img(p, i, cap) for p, i in positions) + '</div>'
        add('figure', lab['text'].rstrip('.'), cap, body, lab, [lab, *caption],
            [lab['pn'], *(l['pn'] for l in caption), *(p for p, i in positions)])

    def grid(rows, columns):
        widths = ' ld-wide-table' if columns > 3 else ''
        return '<table class="ld-table'+widths+'"><tbody>' + ''.join('<tr>'+''.join(
            f'<{c["tag"]}' + (f' colspan="{c["cs"]}"' if c['cs'] > 1 else '') +
            (f' rowspan="{c["rs"]}"' if c['rs'] > 1 else '')+'>'+c['html']+f'</{c["tag"]}>' for c in r)+'</tr>' for r in rows)+'</tbody></table>'

    # Source vector borders supply row and column geometry. This avoids the
    # PDF detector's spurious margin columns and truncated continuation grids.
    def vector_rows(pn, low, high, header):
        ls=at(pn,low,high);selected=list(ls)
        cell=lambda value,tag='td',cs=1,rs=1:{'tag':tag,'html':value,'cs':cs,'rs':rs}
        if (number,pn) in {(41,5),(42,6),(43,20),(44,25)}:
            groups=[]
            starts=[233,260,273,286,300,313,340,367,409,436,450,490,517,543]
            for l in sorted(ls,key=lambda l:l['bbox'][1]):
                new=(number==42 and any(abs(l['bbox'][1]-y)<1 for y in starts)) or (number in (41,44) and re.match(r'^\d+\. ',l['text'])) or number==43
                if new or not groups:groups.append([])
                groups[-1].append(l)
            return [[cell(''.join('<p>'+joined(g)+'</p>'for g in groups))]],selected,1
        rects=[pdf.Rect(d['rect']) for d in doc[pn-1].get_drawings()]
        vs=[r for r in rects if r.width<1 and r.height>10 and 35<r.x0<593 and r.y0<high and r.y1>low]
        hs=[r for r in rects if r.height<1 and r.width>20 and 35<r.x0<593 and low-.02<(r.y0+r.y1)/2<high+.02]
        xs=sorted(set(round((r.x0+r.x1)/2,2)for r in vs))
        ys=sorted(set([float(low),float(high)]+[round((r.y0+r.y1)/2,2)for r in hs if low+.05<(r.y0+r.y1)/2<high-.05]))
        assert len(xs)>1,(number,pn,xs)
        # Reconstruct merged source cells from actual border segments. Clipped
        # multipage vectors must be filtered to this printed table region.
        nr,nc=len(ys)-1,len(xs)-1;parent=list(range(nr*nc))
        def root(i):
            while parent[i]!=i:parent[i]=parent[parent[i]];i=parent[i]
            return i
        def union(a,b):parent[root(b)]=root(a)
        for ri,(a,b) in enumerate(zip(ys,ys[1:])):
            for ci,(x,y) in enumerate(zip(xs,xs[1:])):
                k=ri*nc+ci
                if ci+1<nc and not any(abs((r.x0+r.x1)/2-y)<.1 and r.y0-.1<=(a+b)/2<=r.y1+.1 for r in vs):union(k,k+1)
                if ri+1<nr and not any(abs((r.y0+r.y1)/2-b)<.1 and r.x0-.1<=(x+y)/2<=r.x1+.1 for r in hs):union(k,k+nc)
        groups={}
        for ri in range(nr):
            for ci in range(nc):groups.setdefault(root(ri*nc+ci),[]).append((ri,ci))
        rows=[[]for _ in range(nr)];assigned=set()
        for points in groups.values():
            r0=min(p[0]for p in points);r1=max(p[0]for p in points)+1;c0=min(p[1]for p in points);c1=max(p[1]for p in points)+1
            assert len(points)==(r1-r0)*(c1-c0),(number,pn,'nonrectangular source cell',points)
            inside=[l for l in ls if ys[r0]-.1<=(l['bbox'][1]+l['bbox'][3])/2<ys[r1]+.1 and xs[c0]-.1<=l['bbox'][0]<xs[c1]-.1]
            assigned.update(l['uid']for l in inside)
            value=joined(inside)
            if number==44 and pn in (7,8) and c0==0 and inside:
                assert all(re.fullmatch('[A-Z]',l['text'])for l in inside)
                value=''.join(l['text']for l in sorted(inside,key=lambda l:l['bbox'][1]))
            if not(header and r0==0):
                bullets=[r for r in rects if 1<r.width<4 and 1<r.height<4 and low<r.y0<high]
                chunks=[]
                for l in sorted(inside,key=lambda l:l['bbox'][1]):
                    marked=any(0<l['bbox'][0]-r.x1<12 and l['bbox'][1]<r.y0<l['bbox'][3] for r in bullets)
                    if marked or not chunks:chunks.append([])
                    chunks[-1].append(l)
                if any(any(0<l['bbox'][0]-r.x1<12 and l['bbox'][1]<r.y0<l['bbox'][3] for r in bullets)for l in inside):
                    value='<ul style="list-style:disc;padding-left:1.35em;margin:.5em 0">'+''.join('<li>'+joined(g)+'</li>'for g in chunks)+'</ul>'
                elif number==44 and pn==17 and low<200 and c0 in (0,1):
                    value=''.join('<p>'+span_html(l['spans'])+'</p>'for l in sorted(inside,key=lambda l:l['bbox'][1]))
            if number==44 and pn in (7,8) and c0>0 and inside:
                chunks=[]
                for l in sorted(inside,key=lambda l:l['bbox'][1]):
                    if not chunks or re.match(r'^[A-Z0-9]',l['text'].strip()):chunks.append([])
                    chunks[-1].append(l)
                value=''.join('<p>'+joined(g)+'</p>'for g in chunks)
            if number==44 and pn==4 and len(inside)>1:
                value=''.join('<p>'+span_html(l['spans'])+'</p>'for l in sorted(inside,key=lambda l:l['bbox'][1]))
            rows[r0].append((c0,cell(value, 'th' if header and r0==0 else 'td',c1-c0,r1-r0)))
        assert assigned=={l['uid']for l in ls},(number,pn,'unassigned table lines',[l['text']for l in ls if l['uid']not in assigned])
        rows=[[v for _,v in sorted(r)]for r in rows]
        return [r for r in rows if any(c['html']for c in r)],selected,nc

    for num,regions in TABLES[number].items():
        first,low,high=regions[0]
        lab=label('Table',num) if num>0 else {'text':'Table · '+UNTITLED[num][0],'pn':first,'bbox':[42.62,low,569.38,low],'uid':f'synthetic:{num}'}; rows=[];selected=[];count=0
        first,low,high=regions[0]
        caps=[l for l in lines if lab['pn']*1000+lab['bbox'][3] <= l['pn']*1000+l['bbox'][1] < first*1000+low and l['uid'] not in consumed]
        for i,(pn,low,high) in enumerate(regions):
            more,ls,cols=vector_rows(pn,low,high,i==0 and (number,num) not in HEADERLESS)
            rows.extend(more);selected.extend(ls);count=max(count,cols)
        if (number,num)==(42,2):
            assert len(rows[10])==7 and not rows[10][0]['html']
            assert Text(rows[10][2]['html']).value=='special history'
            for ci,c in enumerate(rows[10]):
                if c['html']:rows[9][ci]['html']+=' '+c['html']
            del rows[10]
        # Only clipped source continuations are joined. Blank guidance values
        # and independent media rows remain blank, as printed in the source.
        continuation={(43,1):{2:'neurodevelopmental effects'},(43,3):{1:'creatinine)',6:'presented'},(43,4):{1:'biomonitoring activities'}}
        for ci,text in continuation.get((number,num),{}).items():
            matches=[i for i,r in enumerate(rows)if len(r)==count and not r[0]['html'] and Text(r[ci]['html']).value==text]
            assert len(matches)==1,(number,num,ci,text,matches)
            i=matches[0]
            for k,c in enumerate(rows[i]):
                if c['html']:rows[i-1][k]['html']+=('' if rows[i-1][k]['html'].endswith('-') else ' ')+c['html']
            del rows[i]
        notes=[l for pn,a,b in NOTES.get((number,num),[])for l in at(pn,a,b)]
        body=grid(rows,count)+('<div class="ld-table-notes" style="overflow-wrap:anywhere">'+joined(notes,breaks=True)+'</div>' if notes else '')
        if (number,num)==(43,4):body=body.replace('<table class=', '<table style="table-layout:fixed;min-width:1000px;overflow-wrap:anywhere" class=',1)
        add('table',lab['text'].rstrip('.'),Text(joined(caps)).value if num>0 else UNTITLED[num][1],body,lab,[lab,*caps,*selected,*notes],[lab['pn'],*(pn for pn,_,_ in regions),*(l['pn']for l in notes)])
    assert len(used_images)==sum(len(p['images'])for p in source),(number,'unassigned artwork')

    # Render ordinary reading paragraphs and semantic headings after object extraction.
    outline=[]; pages=[]
    for pn,page in enumerate(source,1):
        ev=events.get(pn,[])
        boxes=[pdf.Rect(d['rect'])for d in doc[pn-1].get_drawings() if d.get('fill') and .89<d['fill'][0]<.92 and .93<d['fill'][1]<.96 and d['rect'].width>400 and d['rect'].height>20 and d['rect'].y0<727 and d['rect'].y1>65]
        boxes=[b for b in boxes if any(l['uid']not in consumed and b.y0<=l['bbox'][1]<b.y1 for l in page['lines'])]
        boxheads={min((l for l in page['lines']if l['uid']not in consumed and b.y0<=l['bbox'][1]<b.y1),key=lambda l:l['bbox'][1])['uid']for b in boxes}
        dots=[pdf.Rect(d['rect'])for d in doc[pn-1].get_drawings() if 1<d['rect'].width<4 and 1<d['rect'].height<4 and 65<d['rect'].y0<731]
        for l in page['lines']:
            if l['uid'] in consumed: continue
            ss=l['spans'];t=l['text'].strip();size=max(s['size'] for s in ss)*(1.1171875 if number==43 else 1)
            # Bold chapter subsections (diagnosis numbers) form a level between
            # anatomic areas and Clinical Findings/Prevention/Treatment.
            level = 2 if size>12 else (3 if re.match(r'^\d+\. ',t) and size>10.3 else 4 if size>10.3 else 5 if 8.8<size<9 and re.match(r'^[A-Z]\. ',t) and len(t)<120 else None)
            if level==4:level=3
            # Verify the source fonts for each chapter, including smaller subtitles.
            # Identify the verified source heading fonts, not body-line length.
            # Source-specific bold subtitle fonts; ordinary body text is never
            # promoted based on line length or indentation alone.
            if l['bbox'][0]<30 and 8.7<size<9 and len(t)<125 and all(s['font']!=BODY_FONTS[number]for s in ss):level=4
            if l['bbox'][0]<30 and 7.2<size<7.3 and re.match(r'^(?:[A-Z]|[0-9]+)\. ',t):level=5
            if t=='ESSENTIALS OF DIAGNOSIS' or l['uid']in boxheads:level=5
            markup=span_html(ss)
            for link in page['links']:
                uri=link.get('uri','');r=pdf.Rect(link['from'])
                if uri.startswith(('http://','https://','mailto:')) and r.contains((pdf.Point(l['bbox'][:2])+pdf.Point(l['bbox'][2:]))/2):
                    markup=f'<a href="{esc(uri)}" target="_blank" rel="noopener">{markup}</a>';break
            ev.append({'y':l['bbox'][1],'end':l['bbox'][3],'x':l['bbox'][0],'html':markup,'text':t,'level':level,'inline':True,'list':l['bbox'][0]>35,'bullet':any(0<l['bbox'][0]-r.x1<12 and l['bbox'][1]<r.y0<l['bbox'][3] for r in dots)})
        ev.sort(key=lambda e:(round(e['y'],1),e.get('x',0)))
        merged=[]
        for e in ev:
            if merged and e.get('level') and e.get('level')==merged[-1].get('level') and 0<=e['y']-merged[-1]['end']<5:
                merged[-1]['html']+=' '+e['html'];merged[-1]['text']+=' '+e['text'];merged[-1]['end']=e['end']
            else:merged.append(e)
        ev=merged
        rendered=[];pending='';last=0;serial=0;is_list=False;is_bullet=False;items=[];active_box=None
        def flush_items():
            if items:rendered.append('<ul style="list-style:disc;padding-left:1.35em;margin:.5em 0">'+''.join('<li>'+v+'</li>'for v in items)+'</ul>');items.clear()
        def flush():
            nonlocal pending
            if pending:
                if is_bullet:items.append(pending)
                else:flush_items();rendered.append(('<p class="ld-list-block">' if is_list else '<p>')+pending+'</p>')
                pending=''
        for e in ev:
            box=next((i for i,b in enumerate(boxes)if b.y0<=e['y']<b.y1),None)
            if box!=active_box:
                flush();flush_items()
                if active_box is not None:rendered.append('</aside>')
                if box is not None:rendered.append('<aside class="ld-native-box">')
                active_box=box
            if not e.get('inline'):flush();flush_items();rendered.append(e['html']);last=e['end'];continue
            if e['level']:
                flush();flush_items();serial+=1;hid=f'{ident}-p{pn}-h{serial}';outline.append({'id':hid,'title':e['text'],'page':pn,'level':e['level']});rendered.append(f'<h{e["level"]} id="{hid}">{e["html"]}</h{e["level"]}>')
            else:
                if pending and (e['bullet'] or e['y']-last>8 or e['list']!=is_list):flush()
                if not pending:
                    is_bullet=e['bullet']
                    if not is_bullet:flush_items()
                is_list=e['list'];pending+=('' if pending.endswith('-') else ' ' if pending else '')+e['html']
            last=e['end']
        flush();flush_items()
        if active_box is not None:rendered.append('</aside>')
        if not rendered:
            assert pn in moved or (number,pn)in BLANK, (number,pn,'unexpected blank source page')
            if pn not in moved:moved[pn]=[]
            rendered=['<p class="ld-source-blank">'+ ' · '.join(f'<a href="#{o["id"]}" data-ld-object="{o["id"]}">{esc(o["label"])}</a>' for o in moved[pn])+('（圖表已與完整圖說合併）' if moved[pn] else '原 PDF 此頁無正文。')+'</p>']
        pages.append({'number':pn,'id':f'{ident}-page-{pn}','html':'\n'.join(rendered),**({'blank':True}if(number,pn)in BLANK else {})})

    imported=norm(Text(''.join(p['html'] for p in pages)).value)
    # Normalize only whitespace. Moving complete figures/tables across printed page
    # boundaries is allowed, but each original source line must remain present.
    audited=[l for l in lines if l not in fragments and l not in frontmatter and l not in duplicates]
    missing=[{'page':l['pn'],'text':l['text']} for l in audited if
             (norm(l['text']).rstrip('.') if re.fullmatch(r'(?:Table|TABLE|Figure) \d+–\d+\.',l['text'].strip()) else norm(l['text'])) not in imported]
    assert not missing, missing
    assert len(used_images)==sum(len(p['images']) for p in source)
    objects.sort(key=lambda o:(o['page'],next(e['y'] for e in events[o['page']] if f'id="{o["id"]}"' in e['html'])))
    data={'id':ident,'title':title,'label':f'Chapter {number}','edition':6,'author':author,'pages':pages,'outline':outline,'objects':objects,
          'source':{'filename':path.name,'pages':len(doc),'sha256':sha},'repairs':{'count':0}}
    raw=json.dumps(data,ensure_ascii=False,separators=(',',':'))+'\n';filename=f'{ident}-{hashlib.sha256(raw.encode()).hexdigest()[:16]}.json';(OUT/filename).write_text(raw,encoding='utf8')
    report={'chapter':ident,'pages':len(pages),'headings':len(outline),'tables':sum(o['kind']=='table' for o in objects),'figures':sum(o['kind']=='figure' for o in objects),
            'imagePanelsAndEquations':len(used_images),'equations':0,'matchedBodyLines':len(audited),'unmatchedBodyLines':len(missing),
            'discardedDuplicateOverlays':[{'page':l['pn'],'text':l['text']}for l in duplicates],
            'discardedPrintFragments':[{'page':l['pn'],'text':l['text']} for l in fragments]}
    print(json.dumps(report,ensure_ascii=False),flush=True)
    return {'id':ident,'label':f'Chapter {number}','title':title,'pages':len(doc),'file':'ladou/'+filename},report


def main():
    ap=argparse.ArgumentParser();ap.add_argument('folder');args=ap.parse_args();QA.mkdir(parents=True,exist_ok=True)
    entries=[];reports=[]
    for n in EXPECTED:
        paths=list(Path(args.folder).glob(f'Chapter {n:02d} *.pdf'));assert len(paths)==1
        e,r=import_chapter(paths[0],n);entries.append(e);reports.append(r)
    index=json.loads((OUT/'index.json').read_text('utf8'));ids={e['id'] for e in entries}
    chapters=[c for c in index['chapters'] if c['id'] not in ids]+entries
    index['chapters']=sorted(chapters,key=lambda c: int(c['id'][1:]) if re.fullmatch(r'c\d+',c['id']) else 999)
    (OUT/'index.json').write_text(json.dumps(index,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
    (QA/'audit.json').write_text(json.dumps(reports,ensure_ascii=False,indent=2),encoding='utf8')


if __name__=='__main__':main()
