"""Reviewed LaDou 6e chapters 31–35: native text/tables, original complete artwork.

No source PDFs are published. Table 33–4 has explicitly cited CFR repairs.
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
QA = ROOT / '.local/ladou-batch-07'
EXPECTED = {31:47,32:25,33:76,34:8,35:8}
FIGURES = {35:{1:[(3,0)]}}
TABLES = {
31:{1:[(1,642.3,731),*( (p,65,731) for p in range(2,8)),(8,65,545.11)],2:[(11,107.72,411.05)],3:[(14,107.73,355.2)],4:[(28,95.93,731),(29,65,226.72)]},
32:{1:[(1,343.45,651.8)],2:[(3,452.38,636.72)],3:[(13,128.95,398.2)]},
33:{1:[(1,658,731),(2,65,731),(3,65,175.75)],2:[(3,386.88,731),(4,65,731),(5,65,731),(6,65,614.24)],3:[(7,169.17,576.39)],4:[(8,107.73,591.48)],5:[(9,107.72,469.7)],6:[(10,107.72,560.19)],7:[(11,107.72,359.1)],8:[(12,93.2,731),(13,65,609.29)],9:[(17,107.73,675.83)],10:[(20,107.73,308.83)],11:[(21,410.42,731),(22,65,731),(23,65,715.98)],12:[(32,107.73,506.57)],13:[(40,158.56,731),(41,65,659.07)],14:[(45,107.73,350.73)],15:[(45,576.39,731),(46,65,731),(47,65,183.15)],16:[(53,107.73,689.8)],17:[(55,279.22,546.24)],18:[(62,107.73,659.63)],19:[(66,107.73,670.8)],20:[(70,169.67,731),(71,65,499.87)],21:[(73,107.73,575.28)],22:[(75,107.73,394.86)]},
34:{1:[(6,324.46,622.77)]},35:{1:[(3,275.3,731),(4,65,597.63)]}}
NOTES={(31,1):[(8,545.11,731),(9,65,130)],(31,3):[(14,355.2,400)],(31,4):[(29,226.72,410)],(32,3):[(13,398.2,450)],(33,2):[(6,614.24,695)],(33,3):[(7,576.39,731)],(33,4):[(8,591.48,645)],(33,5):[(9,469.7,530)],(33,7):[(11,359.1,510)],(33,15):[(47,183.15,220)],(35,1):[(4,597.63,635)]}
HEADERLESS={(31,3),(32,1),(32,2),(34,1)}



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
        return next(l for l in lines if l['text'].strip() == f'{kind} {number}–{num}.')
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

    if number==31:
        captions={22:'Alkanes',23:'Alkenes',25:'Alicyclic hydrocarbons',26:'Aromatic hydrocarbons',30:'Alcohols',31:'Glycols',32:'Phenols',34:'Ketones',35:'Esters',36:'Ethers',39:'Glycidyl ethers',40:'Aliphatic amines',41:'Chlorinated hydrocarbons'}
        for pn,caption in captions.items():
            b=source[pn-1]['images'][0]
            add('figure',f'Chemical structures (p. {pn})',caption,'<div class="ld-figure-panels">'+img(pn,0,caption)+'</div>',{'pn':pn,'bbox':b['bbox']},[],[pn])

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
        if (number,pn) in {(31,14),(32,3)}:
            # Preserve source list flow; the two columns of gases are one list,
            # not paired clinical attributes.
            if number==32:
                ls=sorted(ls,key=lambda l:(l['bbox'][1]>575,l['bbox'][0]>300,l['bbox'][1]))
            else:
                ls=sorted(ls,key=lambda l:l['bbox'][1])
                intro=[l for l in ls if l['bbox'][1]<140];questions=[l for l in ls if l['bbox'][1]>=140]
                return [[cell('<p>'+joined(intro)+'</p>')]]+[[cell('<p>'+span_html(l['spans'])+'</p>')]for l in questions],selected,1
            return [[cell('<p>'+span_html(l['spans'])+'</p>')]for l in ls],selected,1
        rects=[pdf.Rect(d['rect']) for d in doc[pn-1].get_drawings()]
        vs=[r for r in rects if r.width<1 and r.height>10 and 40<r.x0<571 and r.y0<high and r.y1>low]
        hs=[r for r in rects if r.height<1 and r.width>20 and 40<r.x0<571 and low-.02<(r.y0+r.y1)/2<high+.02]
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
            if number==35 and not(header and r0==0) and c0==1:
                value='<ul>'+''.join('<li>'+span_html(l['spans'])+'</li>'for l in sorted(inside,key=lambda l:l['bbox'][1]))+'</ul>'
            if number==34 and inside:
                ordered=sorted(inside,key=lambda l:l['bbox'][1]);value='<strong>'+span_html(ordered[0]['spans'])+'</strong>'+''.join('<p>'+span_html(l['spans'])+'</p>'for l in ordered[1:])
            if number==31 and pn in (28,29) and c0 in (8,9):value=joined(inside,breaks=True)
            rows[r0].append((c0,cell(value, 'th' if header and r0==0 else 'td',c1-c0,r1-r0)))
        assert assigned=={l['uid']for l in ls},(number,pn,'unassigned table lines',[l['text']for l in ls if l['uid']not in assigned])
        rows=[[v for _,v in sorted(r)]for r in rows]
        return [r for r in rows if any(c['html']for c in r)],selected,nc

    for num,regions in TABLES[number].items():
        lab=label('Table',num); rows=[];selected=[];count=0
        first,low,high=regions[0]
        caps=[l for l in lines if lab['pn']*1000+lab['bbox'][3] <= l['pn']*1000+l['bbox'][1] < first*1000+low and l['uid'] not in consumed]
        for i,(pn,low,high) in enumerate(regions):
            more,ls,cols=vector_rows(pn,low,high,i==0 and (number,num) not in HEADERLESS)
            rows.extend(more);selected.extend(ls);count=max(count,cols)
        # Join only source-confirmed continuation fragments in their own cells.
        if (number,num)==(31,1):
            for i,row in enumerate(rows):
                if Text(row[0]['html']).value.strip()=='Hydrocarbons':
                    assert Text(rows[i-1][0]['html']).value.strip()=='Aliphatic'
                    rows[i-1][0]['html']+=' '+row[0]['html'];del rows[i];break
            for i,row in enumerate(rows):
                if 'trifluoroethane (F-113)' in Text(row[0]['html']).value:
                    rows[i-1][0]['html']+=row[0]['html'];rows[i-1][1]['html']+=row[1]['html'];assert all(not c['html']for c in row[2:]);del rows[i];break
        if (number,num)==(31,4):
            for i,row in enumerate(rows):
                if len(row)==count and Text(row[2]['html']).value.strip()=='naphtha' and not row[0]['html']:
                    rows[i-1][2]['html']+=' '+row[2]['html'];del rows[i];break
        if (number,num) in {(33,1),(33,13),(35,1)}:
            # A blank key cell at the first continuation row resumes the
            # preceding record, rather than starting an unlabelled record.
            for i in range(len(rows)-1,0,-1):
                row=rows[i]
                if len(row)==count and not row[0]['html'] and row[1]['html'] and all(not c['html']for c in row[2:]):
                    rows[i-1][1]['html']+=' '+row[1]['html'];del rows[i]
        if (number,num)==(33,12):
            # The printed blanks continue the same system/receptor, rather
            # than naming new unlabelled systems on each row.
            for col in [0,1]:
                rows[1][col]['rs']=6
                for r in rows[2:7]:assert not r[col]['html']
            for r in rows[2:7]:del r[:2]
            for col in [0,2]:rows[8][col]['rs']=2
            assert not rows[9][0]['html'] and not rows[9][2]['html']
            del rows[9][2];del rows[9][0]
        notes=[l for pn,a,b in NOTES.get((number,num),[])for l in at(pn,a,b)]
        repair_note=''
        if (number,num)==(33,4):
            oral=next(r for r in rows if Text(r[0]['html']).value.startswith('Oral'))
            assert len(oral)==5 and all(not c['html']for c in oral[1:])
            for c,v in zip(oral[1:],['≤50 mg/kg','>50–500 mg/kg','>500–5000 mg/kg','>5000 mg/kg']):c['html']=esc(v)
            inhaled=next(r for r in rows if Text(r[0]['html']).value.startswith('Inhalation'))
            assert not inhaled[-1]['html'];inhaled[-1]['html']='&gt;20 mg/L'
            inhaled[0]['html']=inhaled[0]['html'].replace('LD','LC')
            repair_note='<details class="ld-source-note"><summary>校勘來源：原 PDF 缺值</summary><p>原 PDF p.8 的 Oral LD50 四格及吸入 Category IV 空白。口服補值（mg/kg）與吸入 IV &gt;20 mg/L 依 <a href="https://www.govinfo.gov/content/pkg/CFR-2020-title40-vol26/pdf/CFR-2020-title40-vol26-sec156-62.pdf" target="_blank" rel="noopener">40 CFR §156.62，2020，p.73</a>重建；原 Inhalation LD50 更正為 LC50。這些是註明來源的補值，並非原 PDF 已有內容。原表混用 CFR 與 <a href="https://www.epa.gov/sites/default/files/2015-03/documents/chap-07-jul-2014.pdf" target="_blank" rel="noopener">EPA Label Review Manual，July 2014，pp.7-1–7-2</a>分類：兩者吸入、皮膚及眼刺激門檻不同；其餘非空白原文保留，勿視為現行標示規範。</p></details>'
        body=grid(rows,count)+repair_note+('<div class="ld-table-notes">'+joined(notes)+'</div>' if notes else '')
        add('table',lab['text'].rstrip('.'),Text(joined(caps)).value,body,lab,[lab,*caps,*selected,*notes],[lab['pn'],*(pn for pn,_,_ in regions),*(l['pn']for l in notes)])
    assert len(used_images)==sum(len(p['images'])for p in source),(number,'unassigned artwork')

    # Render ordinary reading paragraphs and semantic headings after object extraction.
    outline=[]; pages=[]
    for pn,page in enumerate(source,1):
        ev=events.get(pn,[])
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
            bodyfont={31:'ffjh2qs-16td-enf-17bsc8k',32:'f1rj6skd-10k4-cpf-2y5ouj',33:'fo0omue-due-dq4-lwzbeb8b',34:'f1cgzk1t-r0u-esp-2wc8vhj',35:'f1br2evp-qa5-f3n-1gm582i'}
            if l['bbox'][0]<30 and 8.7<size<9 and len(t)<125 and all(s['font']!=bodyfont[number]for s in ss):level=4
            if l['bbox'][0]<30 and 7.2<size<7.3 and re.match(r'^(?:[A-Z]|[0-9]+)\. ',t):level=5
            if t=='ESSENTIALS OF DIAGNOSIS':level=5
            markup=span_html(ss)
            for link in page['links']:
                uri=link.get('uri','');r=pdf.Rect(link['from'])
                if uri.startswith(('http://','https://','mailto:')) and r.contains((pdf.Point(l['bbox'][:2])+pdf.Point(l['bbox'][2:]))/2):
                    markup=f'<a href="{esc(uri)}" target="_blank" rel="noopener">{markup}</a>';break
            ev.append({'y':l['bbox'][1],'end':l['bbox'][3],'x':l['bbox'][0],'html':markup,'text':t,'level':level,'inline':True,'list':l['bbox'][0]>35})
        ev.sort(key=lambda e:(round(e['y'],1),e.get('x',0)))
        merged=[]
        for e in ev:
            if merged and e.get('level') and e.get('level')==merged[-1].get('level') and 0<=e['y']-merged[-1]['end']<5:
                merged[-1]['html']+=' '+e['html'];merged[-1]['text']+=' '+e['text'];merged[-1]['end']=e['end']
            else:merged.append(e)
        ev=merged
        rendered=[];pending='';last=0;serial=0;is_list=False
        def flush():
            nonlocal pending
            if pending:rendered.append(('<p class="ld-list-block">' if is_list else '<p>')+pending+'</p>');pending=''
        for e in ev:
            if not e.get('inline'):flush();rendered.append(e['html']);last=e['end'];continue
            if e['level']:
                flush();serial+=1;hid=f'{ident}-p{pn}-h{serial}';outline.append({'id':hid,'title':e['text'],'page':pn,'level':e['level']});rendered.append(f'<h{e["level"]} id="{hid}">{e["html"]}</h{e["level"]}>')
            else:
                if pending and (e['y']-last>8 or e['list']!=is_list):flush()
                is_list=e['list'];pending+=('' if pending.endswith('-') else ' ' if pending else '')+e['html']
            last=e['end']
        flush()
        if not rendered:
            assert pn in moved or (number==31 and pn==47), (number,pn,'unexpected blank source page')
            if pn not in moved:moved[pn]=[]
            rendered=['<p class="ld-source-blank">'+ ' · '.join(f'<a href="#{o["id"]}" data-ld-object="{o["id"]}">{esc(o["label"])}</a>' for o in moved[pn])+('（圖表已與完整圖說合併）' if moved[pn] else '原 PDF 此頁無正文。')+'</p>']
        pages.append({'number':pn,'id':f'{ident}-page-{pn}','html':'\n'.join(rendered),**({'blank':True}if number==31 and pn==47 else {})})

    imported=norm(Text(''.join(p['html'] for p in pages)).value)
    # Normalize only whitespace. Moving complete figures/tables across printed page
    # boundaries is allowed, but each original source line must remain present.
    audited=[l for l in lines if l not in fragments and l not in frontmatter and l not in duplicates]
    missing=[{'page':l['pn'],'text':l['text']} for l in audited if
             (norm(l['text']).rstrip('.') if re.fullmatch(r'(?:Table|Figure) \d+–\d+\.',l['text'].strip()) else norm(l['text'].replace('Inhalation LD','Inhalation LC') if number==33 and l['pn']==8 else l['text'])) not in imported]
    assert not missing, missing
    assert len(used_images)==sum(len(p['images']) for p in source)
    objects.sort(key=lambda o:(o['page'],next(e['y'] for e in events[o['page']] if f'id="{o["id"]}"' in e['html'])))
    data={'id':ident,'title':title,'label':f'Chapter {number}','edition':6,'author':author,'pages':pages,'outline':outline,'objects':objects,
          'source':{'filename':path.name,'pages':len(doc),'sha256':sha},'repairs':{'count':6 if number==33 else 0,**({'table':'33–4','source':'https://www.govinfo.gov/content/pkg/CFR-2020-title40-vol26/pdf/CFR-2020-title40-vol26-sec156-62.pdf','page':73,'filledCells':5,'correctedLabels':1}if number==33 else {})}}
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
