"""Reviewed LaDou 6e chapters 51–55: native text/tables, original complete artwork.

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
QA = ROOT / '.local/ladou-batch-11'
EXPECTED = {51:16,52:25,53:14,54:9,55:18}
FIGURES = {51:{1:[(2,0)],2:[(9,0)]},52:{1:[(6,0)],2:[(9,0)],3:[(14,0)]},53:{1:[(5,0)]},55:{1:[(9,0)],2:[(9,1),(10,0)]}}
TABLES = {
51:{1:[(4,107.73,649.01)],2:[(14,109.41,594.27)]},
52:{1:[(2,108.22,314.90)],2:[(3,476.96,627.78)],3:[(4,320.49,630.50)],4:[(6,386.47,503.77)],5:[(6,585.88,664.65)],6:[(7,107.73,173.08)],7:[(11,390.24,698.59)],8:[(12,182.58,480.87)],9:[(15,107.73,194.31)],10:[(16,107.73,469.70)],11:[(17,107.73,635.60)],12:[(21,107.73,610.47)]},
53:{1:[(2,128.96,341.78)],2:[(4,107.73,459.08)],3:[(10,107.73,489.81)]},54:{},
55:{1:[(2,222.24,594.26)],2:[(3,451.26,657.38)],3:[(5,74.21,704.87)],4:[(13,107.73,434.51)]}}
NOTES={(51,2):[(14,615,702)],(52,1):[(2,336,346)],(52,3):[(4,652,680)],(52,4):[(6,525,535)],(52,5):[(6,686,696)],(52,6):[(7,194,204)],(52,11):[(17,657,667)],(55,3):[(6,65,248)]}
HEADERLESS={(52,5),(52,6),(52,7),(52,9),(53,1)}
BODY_FONTS={51:'f1aqxywj-ggs-f47-ue2ie06',52:'fgehtr3-1bfu-dsb-3cvwxuq',53:'ff7modm-8zm-f9e-2r7chsjg',54:'f247k9t-3i2-dqt-1du2cpku',55:'f1liqyau-mpx-d9g-2jdaq25'}
BLANK=set()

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
    frontmatter = [l for l in lines if l['pn'] == 1 and l['bbox'][1] < 175]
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
        panels=[];seen=set()
        for p,i in positions:
            file=source[p-1]['images'][i]['file']
            if file in seen:used_images.add((p,i));continue
            seen.add(file);panels.append(img(p,i,cap))
        body='<div class="ld-figure-panels">'+''.join(panels)+'</div>'
        add('figure', lab['text'].rstrip('.'), cap, body, lab, [lab, *caption],
            [lab['pn'], *(l['pn'] for l in caption), *(p for p, i in positions)])

    if number==55:
        for pn in (14,15):
            b=source[pn-1]['images'][0]
            events.setdefault(pn,[]).append({'y':b['bbox'][1],'end':b['bbox'][3],
                'html':img(pn,0,'DBCP '+('noncancer' if pn==14 else 'cancer')+' reference exposure level equation').replace('<img ', '<img class="ld-equation" style="--ld-equation-width:'+str(b['width'])+'px" ',1)})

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
        if (number,pn)==(53,2):
            # Source indentation encodes the classification's nested items.
            value=''.join('<p style="margin:.35em 0 .35em '+str(round(max(0,l['bbox'][0]-48.5)/8,2))+'em">'+span_html(l['spans'])+'</p>'for l in sorted(ls,key=lambda l:l['bbox'][1]))
            return [[cell(value)]],selected,1
        if number==52 and ((pn==6 and low>550) or (pn==7 and high<200)):
            return [[cell('<p>'+span_html(l['spans'])+'</p>')]for l in sorted(ls,key=lambda l:l['bbox'][1])],selected,1
        if (number,pn)==(52,15):
            # Two independent source bullet columns; read each column top to bottom.
            cols=[[l for l in ls if (l['bbox'][0]<200)==left]for left in (True,False)]
            value='<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1.5em">'+''.join('<ul style="list-style:disc;padding-left:1.35em">'+''.join('<li>'+span_html(l['spans'])+'</li>'for l in sorted(col,key=lambda l:l['bbox'][1]))+'</ul>'for col in cols)+'</div>'
            return [[cell(value)]],selected,1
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
            if not(header and r0==0):
                bullets=[r for r in rects if 1<r.width<4 and 1<r.height<4 and low<r.y0<high]
                chunks=[]
                for l in sorted(inside,key=lambda l:l['bbox'][1]):
                    marked=any(0<l['bbox'][0]-r.x1<12 and l['bbox'][1]<r.y0<l['bbox'][3] for r in bullets)
                    if marked or not chunks:chunks.append([])
                    chunks[-1].append(l)
                if any(any(0<l['bbox'][0]-r.x1<12 and l['bbox'][1]<r.y0<l['bbox'][3] for r in bullets)for l in inside):
                    value='<ul style="list-style:disc;padding-left:1.35em;margin:.5em 0">'+''.join('<li>'+joined(g)+'</li>'for g in chunks)+'</ul>'
            if not(header and r0==0):
                if (number,pn) in {(52,2),(52,4),(52,6),(53,10)}:
                    value=''.join('<p>'+span_html(l['spans'])+'</p>'for l in sorted(inside,key=lambda l:l['bbox'][1]))
                if (number,pn)==(53,4) and c0 in (1,2):
                    chunks=[]
                    starts=('See text','72°F','17 cfm','Up to ','≥ ','≤ ','0.1 ppm','0.05 ppm','65 mcg','150 mcg','ASHRAE','Reduced prevalence','Sundell','Perception','Improved','Residential')
                    for l in sorted(inside,key=lambda l:l['bbox'][1]):
                        if not chunks or l['text'].startswith(starts):chunks.append([])
                        chunks[-1].append(l)
                    value=''.join('<p>'+joined(g)+'</p>'for g in chunks)
                if (number,pn)==(55,5) and c0==0:
                    chunks=[]
                    for l in sorted(inside,key=lambda l:l['bbox'][1]):
                        if not chunks or re.match(r'^\([abc]\)',l['text'].strip()):chunks.append([])
                        chunks[-1].append(l)
                    value=''.join('<p>'+joined(g)+'</p>'for g in chunks)
            rows[r0].append((c0,cell(value, 'th' if header and (r0==0 or (number,pn)==(55,5) and r0==1) else 'td',c1-c0,r1-r0)))
        assert assigned=={l['uid']for l in ls},(number,pn,'unassigned table lines',[l['text']for l in ls if l['uid']not in assigned])
        rows=[[v for _,v in sorted(r)]for r in rows]
        return [r for r in rows if any(c['html']for c in r)],selected,nc

    for num,regions in TABLES[number].items():
        first,low,high=regions[0]
        lab=label('Table',num); rows=[];selected=[];count=0
        first,low,high=regions[0]
        caps=[l for l in lines if lab['pn']*1000+lab['bbox'][3] <= l['pn']*1000+l['bbox'][1] < first*1000+low and l['uid'] not in consumed]
        for i,(pn,low,high) in enumerate(regions):
            more,ls,cols=vector_rows(pn,low,high,i==0 and (number,num) not in HEADERLESS)
            rows.extend(more);selected.extend(ls);count=max(count,cols)
        notes=[l for pn,a,b in NOTES.get((number,num),[])for l in at(pn,a,b)]
        body=grid(rows,count)+('<div class="ld-table-notes" style="overflow-wrap:anywhere">'+joined(notes,breaks=True)+'</div>' if notes else '')
        add('table',lab['text'].rstrip('.'),Text(joined(caps)).value,body,lab,[lab,*caps,*selected,*notes],[lab['pn'],*(pn for pn,_,_ in regions),*(l['pn']for l in notes)])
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
            ss=l['spans'];t=l['text'].strip();size=max(s['size'] for s in ss)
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
            if number==53 and t in ('VENTILATION','TEMPERATURE AND HUMIDITY'):level=6
            if number==52 and size>10.3 and size<12:level=3
            if number==52 and l['bbox'][0]<30 and 8.7<size<9 and all(x['font']=='f1ahqju8-afz-d94-2tirqyg'for x in ss):level=4
            if number==54 and t=='CLINICAL MANAGEMENT':level=2
            if number==54 and level==4:level=3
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
            'imagePanelsAndEquations':len(used_images),'equations':2 if number==55 else 0,'matchedBodyLines':len(audited),'unmatchedBodyLines':len(missing),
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
