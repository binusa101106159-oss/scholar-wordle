"""Semantic Fitness for Work import: text, native tables/boxes and cropped figures."""
from pathlib import Path
from html import escape
from html.parser import HTMLParser
import argparse,collections,hashlib,json,math,re
import pymupdf as pdf
from PIL import Image
from source_text import clean,read_page,readable_lines,STARTS,SOURCE_SHA

ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'fitness'
PRIVATE=ROOT/'.local/fitness-native'
FIGURE_TOP={'6.1':345,'8.2':334,'9.2':380,'18.1':169,'21.1':342,'24.1':374,'29.1':390,'33.1':196}
ROTATED_PAGES={494,495,498,501}

class Plain(HTMLParser):
    def __init__(self,html):super().__init__();self.parts=[];self.cell=False;self.cells=0;self.math=0;self.skip=0;self.skip_page=False;self.feed(html)
    def handle_data(self,text):
        if not self.math and not self.skip and not self.skip_page:self.parts.append(text)
    def handle_starttag(self,tag,attrs):
        if tag in ('button','summary'):self.skip+=1;return
        if self.skip:return
        if tag=='p'and'fw-popup-page'in dict(attrs).get('class',''):self.skip_page=True;return
        if tag=='math':self.parts.append('\n'+dict(attrs).get('data-copy-text','')+'\n');self.math+=1;return
        if self.math:return
        if tag=='tr':self.parts.append('\n');self.cells=0
        if tag in ('p','li','h1','h2','h3','h4','br','section'):self.parts.append(' 'if self.cell else'\n')
        if tag in ('td','th'):
            if self.cells:self.parts.append('\t')
            self.cells+=1;self.cell=True
    def handle_endtag(self,tag):
        if tag in ('button','summary'):self.skip-=1;return
        if self.skip:return
        if tag=='p'and self.skip_page:self.skip_page=False;return
        if tag=='math':self.math-=1;return
        if self.math:return
        if tag in ('td','th'):self.cell=False
        if tag in ('p','li','h1','h2','h3','h4','tr','section'):self.parts.append(' 'if self.cell else'\n')
    @property
    def text(self):
        text=re.sub(r' +',' ',''.join(self.parts));text=re.sub(r' *\t *','\t',text);text=re.sub(r' *\n *','\n',text)
        return re.sub(r'\n{3,}','\n\n',text).strip()

def source_pages(doc):
    rotated=pdf.open();pages=[];indices={}
    for n,page in enumerate(doc,1):
        if n in ROTATED_PAGES:
            target=rotated.new_page(width=page.rect.height,height=page.rect.width)
            target.show_pdf_page(target.rect,doc,n-1,rotate=-90)
            lines,excluded=read_page(target,n)
            # The normal running header becomes vertical after making the
            # landscape table upright. Table text itself is now horizontal.
            lines=[l for l in lines if abs(l['dir'][0]-1)<.01]
            for i,line in enumerate(lines):line['uid']=f'{n}:{i}'
            indices[n-1]=len(rotated)-1;pages.append((None,lines,excluded))
        else:
            lines,excluded=read_page(page,n);pages.append((page,lines,excluded))
    for position,index in indices.items():pages[position]=(rotated[index],pages[position][1],pages[position][2])
    for n,(_,lines,_)in enumerate(pages,1):
        for link in doc[n-1].get_links():
            rect=pdf.Rect(link['from'])
            if n in ROTATED_PAGES:rect=rect*pdf.Matrix(0,1,-1,0,doc[n-1].rect.height,0)
            for line in lines:
                if not in_rect(line,rect):continue
                uri=link.get('uri','')
                if uri.startswith(('https://','http://','mailto:')):line['href']=uri
                elif link.get('page',-1)>=0:
                    line['targetPage']=745 if'Hidden impairments'in line['text']and n<=8 else link['page']+1
    return rotated,pages

def inline(line):
    text=line['text'];original=clean(''.join(s['text']for s in line['spans']));flags=[0]*len(text);cursor=0
    base=max(s['size']for s in line['spans']);origins=[s['origin'][1]for s in line['spans']if s['size']>=base*.9];baseline=max(origins)if origins else 0
    for span in line['spans']:
        token=clean(span['text'])
        if not token:continue
        pos=original.find(token,cursor)
        if pos<0:continue
        cursor=pos+len(token);style=0;f=span['font']
        if any(s in f for s in ['Bold','Black','Semibold']):style|=1
        if any(s in f for s in ['Italic','Oblique']):style|=2
        if span['size']<base*.8 and span['origin'][1]<baseline-1:style|=4
        if span['size']<base*.8 and span['origin'][1]>baseline+1:style|=8
        for i in range(pos,min(len(text),pos+len(token))):flags[i]|=style
    chunks=[];start=0
    while start<len(text):
        end=start+1
        while end<len(text)and flags[end]==flags[start]:end+=1
        piece=escape(text[start:end]);style=flags[start]
        for bit,tag in [(4,'sup'),(8,'sub'),(2,'em'),(1,'strong')]:
            if style&bit:piece=f'<{tag}>{piece}</{tag}>'
        chunks.append(piece);start=end
    text=''.join(chunks)
    if line.get('href'):text=f'<a href="{escape(line["href"],quote=True)}" target="_blank" rel="noopener">{text}</a>'
    elif line.get('targetPage'):text=f'<a href="#fitness" data-fw-page="{line["targetPage"]}">{text}</a>'
    return f'<span data-source-line="{line["uid"]}">'+text+(''if line.get('joinNext')else' ')+'</span>'

def text_html(lines,words,changes,heading_base=2,outline=None):
    if not lines:return ''
    lines=readable_lines(lines,words,changes);result=[];pending=[];previous=None;tag=None;in_list=False
    def flush():
        nonlocal pending
        if pending:result.append(f'<{tag}>'+''.join(pending)+f'</{tag}>');pending=[]
    for line in lines:
        size=max(s['size']for s in line['spans']);font=line['spans'][0]['font'];t=line['text'];bullet=t.startswith('◆')or t.startswith('•')
        is_heading=all(s['font'].startswith('Frutiger')for s in line['spans'])and size>=11 and any(('Black' in s['font']or'Bold'in s['font'])for s in line['spans'])
        level=1 if size>=17 else min(6,heading_base+(1 if size<12.4 else 0))
        next_tag=f'h{level}'if is_heading else'li'if bullet else'p'
        new=not previous or tag!=next_tag or bullet
        if previous:
            gap=line['bbox'][1]-previous['bbox'][3];dy=line['bbox'][1]-previous['bbox'][1];indent=line['bbox'][0]-previous['bbox'][0]
            new|=gap>5 or dy<-.5 or (indent>8 and dy>0 and not is_heading)
            if previous.get('joinNext')and tag==next_tag:new=False
            if tag=='li'and not bullet and dy>0 and gap<5 and line['bbox'][0]>=previous['bbox'][0]:next_tag='li';new=False
        if new:
            flush()
            if in_list and next_tag!='li':result.append('</ul>');in_list=False
            if next_tag=='li'and not in_list:result.append('<ul class="fw-native-list">');in_list=True
            tag=next_tag
        if is_heading and new and outline is not None:
            hid='fw-h-'+line['uid'].replace(':','-');pending.append(f'<a id="{hid}" class="fw-heading-anchor" aria-hidden="true"></a>')
            outline.append({'id':hid,'key':hid,'title':t,'page':int(line['uid'].split(':')[0]),'level':level})
        elif is_heading and outline is not None and outline:outline[-1]['title']+=' '+t
        # The bullet is retained as source text but not drawn twice by CSS.
        pending.append(inline(line));previous=line
    flush()
    if in_list:result.append('</ul>')
    return ''.join(result)

def caption_html(label,lines):
    return ''.join(inline(l)for l in lines if l['uid']in label['captionUids'])

def figure_rect(label):return pdf.Rect(54,FIGURE_TOP.get(label['number'],65),431,label['bbox'][1]-3)

def in_rect(line,rect):
    r=pdf.Rect(line['bbox']);return rect.contains((r.tl+r.br)/2)

def nearby_notes(lines,after,limit,excluded):
    result=[];last=after
    for l in sorted(lines,key=lambda l:(l['bbox'][1],l['bbox'][0])):
        if l['uid']in excluded or l['bbox'][1]<after-1 or l['bbox'][1]>=limit:continue
        if l['bbox'][1]-last>14 or max(s['size']for s in l['spans'])>8.6:break
        result.append(l);last=l['bbox'][3]
    return result

def coverage(intervals,a,b):
    segments=sorted((max(a,x),min(b,y))for x,y in intervals if y>a and x<b);end=a;total=0
    for x,y in segments:
        if y>max(end,x):total+=y-max(end,x)
        end=max(end,y)
    return total/max(.01,b-a)

def native_table(geometry,lines,words,changes):
    xs,ys,rs=geometry['xs'],geometry['ys'],geometry['rules'];cols=len(xs)-1;nr=len(ys)-1
    assert 1<=cols<=12,(cols,xs)
    # Build true rectangular cells from the printed per-column row rules.
    cells=[]
    for c in range(cols):
        top=0
        for y in range(1,len(ys)):
            edges=[(a,b)for a,b,v in rs if abs(v-ys[y])<.8]
            if coverage(edges,xs[c],xs[c+1])>.7 or y==len(ys)-1:
                cells.append({'r0':top,'r1':y,'c0':c,'c1':c+1,'lines':[]});top=y
    # A label spanning adjacent printed columns is a merged header/cell.
    for line in lines:
        x0,y0,x1,y1=line['bbox'];cy=(y0+y1)/2;cx=(x0+x1)/2
        hits=[c for c in cells if ys[c['r0']]-.5<=cy<=ys[c['r1']]+.5 and xs[c['c0']]-.5<=cx<=xs[c['c1']]+.5]
        assert hits,('unassigned cell',line['uid'],line['text'],geometry['bbox'])
        cell=min(hits,key=lambda c:(ys[c['r1']]-ys[c['r0']])*(xs[c['c1']]-xs[c['c0']]))
        # Merge horizontally only when the actual source line crosses a boundary.
        need=[c for c in cells if c is not cell and c['r0']==cell['r0'] and c['r1']==cell['r1'] and min(x1,xs[c['c1']])-max(x0,xs[c['c0']])>3]
        for other in need:
            cell['c0']=min(cell['c0'],other['c0']);cell['c1']=max(cell['c1'],other['c1']);cell['lines']+=other['lines'];cells.remove(other)
        cell['lines'].append(line)
    header_end=1
    for y in range(1,len(ys)):
        if coverage([(a,b)for a,b,v in rs if abs(v-ys[y])<.8],xs[0],xs[-1])>.95:header_end=y;break
    rendered=[]
    for r in range(nr):
        row=[]
        for cell in sorted((c for c in cells if c['r0']==r),key=lambda c:c['c0']):
            tag='th'if r<header_end else'td';rsn=cell['r1']-r;csn=cell['c1']-cell['c0'];attrs=(f' rowspan="{rsn}"'if rsn>1 else'')+(f' colspan="{csn}"'if csn>1 else'')
            ls=sorted(cell['lines'],key=lambda l:(round(l['bbox'][1],1),l['bbox'][0]))
            row.append(f'<{tag}{attrs}>'+text_html(ls,words,changes,heading_base=4)+f'</{tag}>')
        rendered.append('<tr>'+''.join(row)+'</tr>')
    width=max(360,round((xs[-1]-xs[0])*2));columns=''.join(f'<col style="width:{100*(b-a)/(xs[-1]-xs[0]):.3f}%">'for a,b in zip(xs,xs[1:]))
    html=f'<div class="fw-table-wrap"><table class="fw-table" style="min-width:{width}px"><colgroup>{columns}</colgroup><tbody>'+''.join(rendered)+'</tbody></table></div>'
    mapping={l['uid']:[c['r0'],c['c0'],c['r1']-c['r0'],c['c1']-c['c0']]for c in cells for l in c['lines']}
    return html,{'columns':cols,'rows':nr,'cells':len(cells),'sourceLines':len(lines),'cellMap':mapping}

def equation_specs(n):
    if n==208:return [(99,135,'Sickness absence rate(%)','Total absence (hours or days) in the period','Possible total (hours or days) in the period',True),(201,236,'Frequency rate','No. of spells of absence in the period','No. of employees',True),(514,549,'Inception rate','No. of spells of absence which start in the period','No. of employess',False)]
    if n==209:return [(95,144,'Frequency episodes rate','No. of employees absent on more than × occasions in the period','No. of employees',True),(231,280,'Full attendance rate','No. of employees who take no sickness absence at all in the period','No. of employees',True)]
    if n==401:return [(420,439,'radical','','',False)]
    return []

def equation_html(spec,lines):
    import unicodedata
    top,bottom,name,numerator,denominator,times=spec
    if name=='radical':
        copy='A(8) = a_hw √(t/T_0) (m s^-2)'
        math='<mi>A</mi><mo>(</mo><mn>8</mn><mo>)</mo><mo>=</mo><msub><mi>a</mi><mrow><mi>h</mi><mi>w</mi></mrow></msub><msqrt><mrow><mo>(</mo><mi>t</mi><mo>/</mo><msub><mi>T</mi><mn>0</mn></msub><mo>)</mo></mrow></msqrt><mo>(</mo><mi>m</mi><msup><mi>s</mi><mrow><mo>−</mo><mn>2</mn></mrow></msup><mo>)</mo>'
    else:
        copy=f'{name} = ({numerator}) / ({denominator})'+(' ×100'if times else'')
        math=f'<mtext>{escape(name)}</mtext><mo>=</mo><mfrac><mtext>{escape(numerator)}</mtext><mtext>{escape(denominator)}</mtext></mfrac>'+('<mo>×</mo><mn>100</mn>'if times else'')
    canonical=lambda t:collections.Counter(c for c in unicodedata.normalize('NFKC',t)if c.isalnum())
    assert canonical(''.join(l['text']for l in lines))==canonical(copy),('equation transcription mismatch',spec,[(l['uid'],l['text'])for l in lines])
    origins=' '.join(l['uid']for l in lines)
    return f'<div class="fw-equation"><math xmlns="http://www.w3.org/1998/Math/MathML" display="block" data-source-lines="{origins}" data-copy-text="{escape(copy,quote=True)}" aria-label="{escape(copy,quote=True)}"><mrow>{math}</mrow></math></div>'

def nested_prescriptions(page,lines,words,changes):
    rect=pdf.Rect(71,130,412,228);body=[l for l in lines if in_rect(l,rect)]
    xs=[72.01000213623047,157.0399932861328,323.7200012207031,411.5899963378906];ys=[130.32,159.74,178.15,194.35,210.55,227.79]
    g={'xs':xs,'ys':ys,'bbox':(xs[0],ys[0],xs[-1],ys[-1]),'rules':[(xs[0],xs[-1],y)for y in ys]}
    html,stats=native_table(g,body,words,changes)
    before=[l for l in lines if l['bbox'][1]<130 and l not in body];after=[l for l in lines if l not in body and l not in before]
    return text_html(before,words,changes,heading_base=3)+html+text_html(after,words,changes,heading_base=3),stats

def glossary_html(lines,words,changes):
    headings=[l for l in lines if max(s['size']for s in l['spans'])>=15]
    body=[l for l in lines if l not in headings];rows=[]
    for line in sorted(body,key=lambda l:(round(l['bbox'][1],1),l['bbox'][0])):
        if rows and abs(line['bbox'][1]-rows[-1][0]['bbox'][1])<2:rows[-1].append(line)
        else:rows.append([line])
    html=[text_html(headings,words,changes),'<dl class="fw-glossary">']
    for row in rows:
        row.sort(key=lambda l:l['bbox'][0]);term=[l for l in row if l['bbox'][0]<110];definition=[l for l in row if l not in term]
        if not term and definition:html.append('<dt></dt><dd>'+''.join(inline(l)for l in definition)+'</dd>')
        else:html.append('<dt>'+''.join(inline(l)for l in term)+'</dt><dd>'+''.join(inline(l)for l in definition)+'</dd>')
    return ''.join(html)+'</dl>'

def body_html(lines,n,words,changes,outline):
    if 10<=n<=14:return glossary_html(lines,words,changes)
    if 16<=n<=19 or n>=862:
        header=[l for l in lines if max(s['size']for s in l['spans'])>=17];body=[l for l in lines if l not in header]
        left=sorted([l for l in body if l['bbox'][0]<242],key=lambda l:(round(l['bbox'][1],1),l['bbox'][0]))
        right=sorted([l for l in body if l['bbox'][0]>=242],key=lambda l:(round(l['bbox'][1],1),l['bbox'][0]))
        return text_html(header,words,changes,outline=outline)+'<div class="fw-native-columns"><div>'+text_html(left,words,changes,outline=outline)+'</div><div>'+text_html(right,words,changes,outline=outline)+'</div></div>'
    return text_html(sorted(lines,key=lambda l:(round(l['bbox'][1],1),l['bbox'][0])),words,changes,outline=outline)

def build(source):
    path=Path(source);assert hashlib.sha256(path.read_bytes()).hexdigest()==SOURCE_SHA
    doc=pdf.open(path);assert len(doc)==883
    normalized,pages=source_pages(doc);PRIVATE.mkdir(parents=True,exist_ok=True);(OUT/'assets').mkdir(exist_ok=True)
    labels=[labels_for(lines,n)for n,(_,lines,_)in enumerate(pages,1)]
    words=collections.Counter(w.lower()for _,lines,_ in pages for l in lines for w in re.findall(r'[A-Za-z]+(?:-[A-Za-z]+)*',l['text']))
    changes=[];reports=[];page_data=[];parts=[];outline_all=[];errors=[]
    for n,(page,lines,excluded)in enumerate(pages,1):
        outline=[];descriptors=[];used=set();ls=labels[n-1]
        regions=[]
        for label in ls:
            if label['kind']=='box':regions.append((label,box_rect(page,label)))
            elif label['kind']=='figure':regions.append((label,figure_rect(label)))
        for label in ls:
            if label['kind']=='table':
                other=[r for _,r in regions]+[pdf.Rect(o['bbox'])for o in ls if o is not label]
                g=table_geometry(page,label,lines,other);regions.append((label,pdf.Rect(g['bbox'])));label['geometry']=g
        for label,rect in sorted(regions,key=lambda item:item[1].y0):
            capids=set(label['captionUids']);region_lines=[l for l in lines if in_rect(l,rect)and l['uid']not in capids]
            if label['kind']=='table':
                html,stats=native_table(label['geometry'],region_lines,words,changes)
                close=min([r.y0 for _,r in regions if r.y0>rect.y1+2]+[page.rect.height-45])
                notes=nearby_notes(lines,rect.y1,close,capids)
            elif label['kind']=='box':
                if n==295 and label['number']=='13.1':content,nested=nested_prescriptions(page,region_lines,words,changes);stats={'sourceLines':len(region_lines),'nestedTable':nested}
                else:content=text_html(region_lines,words,changes,heading_base=3);stats={'sourceLines':len(region_lines)}
                html='<div class="fw-native-box">'+content+'</div>';notes=[]
            else:
                # Export exactly the graphic, never the surrounding page/body.
                pix=page.get_pixmap(matrix=pdf.Matrix(3,3),clip=rect,alpha=False)
                image=Image.frombytes('RGB',[pix.width,pix.height],pix.samples)
                name=f'fitness/assets/figure-{label["number"].replace(".","-")}.webp';image.save(ROOT/name,'WEBP',lossless=True,method=4)
                html=f'<img class="fw-artwork" src="{name}" width="{pix.width}" height="{pix.height}" alt="{escape(label["label"]+": "+label["title"])}" loading="lazy" decoding="async">'
                if region_lines:html+='<details class="fw-figure-text"><summary>圖中文字</summary>'+text_html(region_lines,words,changes,heading_base=4)+'</details>'
                close=min([r.y0 for _,r in regions if r.y0>label['bbox'][3]+2]+[page.rect.height-45])
                notes=nearby_notes(lines,label['bbox'][3],close,capids)
                stats={'sourceLines':len(region_lines),'asset':name,'crop':[round(v,3)for v in rect]}
            notes_html='<div class="fw-object-notes">'+text_html(notes,words,changes,heading_base=4)+'</div>'if notes else''
            html+=notes_html
            ids=capids|{l['uid']for l in region_lines+notes}
            assert not used.intersection(ids),('overlapping object text',n,label['label'],used.intersection(ids))
            used|=ids
            chapter=next((i+1 for i,start in reversed(list(enumerate(STARTS)))if n>=start),0)
            oid=f'fw-c{chapter:02d}-{label["kind"]}-{label["number"].replace(".","-")}'
            cap=caption_html(label,lines)or escape(label['label']+' · Continued')
            markup=f'<figure class="fw-object fw-{label["kind"]}" id="{oid}-p{n}"><figcaption>{cap}</figcaption>'+html+f'<button type="button" data-fw-object="{oid}">放大檢視</button></figure>'
            descriptors.append({'y':rect.y0,'end':max(rect.y1,label['bbox'][3]),'html':markup,'ids':ids})
            part={k:label[k]for k in ['kind','number','label','title','page']};part.update({'id':oid,'html':html,'captionHtml':cap,'uids':sorted(ids),'stats':stats});parts.append(part)
        for spec in equation_specs(n):
            eq_lines=[l for l in lines if spec[0]<=l['bbox'][1]<spec[1]and l['uid']not in used]
            eq_ids={l['uid']for l in eq_lines};used|=eq_ids
            descriptors.append({'y':spec[0],'end':spec[1],'html':equation_html(spec,eq_lines),'ids':eq_ids})
        if n==1:
            # The cover is artwork, not a substitute for the book's text pages.
            pix=page.get_pixmap(matrix=pdf.Matrix(1.5,1.5),alpha=False);name='fitness/assets/cover.webp';pix.pil_save(str(ROOT/name),format='WEBP',lossless=True)
            descriptors.append({'y':0,'end':page.rect.height,'html':f'<img class="fw-cover" src="{name}" width="{pix.width}" height="{pix.height}" alt="Fitness for Work, sixth edition cover" loading="lazy">','ids':set()})
        if n in (4,5):
            for block in page.get_text('dict')['blocks']:
                for line in block.get('lines',[]):
                    if line['spans']and all(s['font'].startswith('OUP')for s in line['spans']):
                        r=pdf.Rect(line['bbox'])+(-3,-3,3,3);pix=page.get_pixmap(matrix=pdf.Matrix(3,3),clip=r,alpha=False);name=f'fitness/assets/publisher-{n}.webp';pix.pil_save(str(ROOT/name),format='WEBP',lossless=True)
                        descriptors.append({'y':r.y0,'end':r.y1,'html':f'<img class="fw-publisher-mark" src="{name}" width="{pix.width}" height="{pix.height}" alt="Oxford University Press">','ids':set()})
        remaining=[l for l in lines if l['uid']not in used];events=[(d['y'],'object',d)for d in descriptors]+[(l['bbox'][1],'line',l)for l in remaining]
        events.sort(key=lambda e:(round(e[0],1),0 if e[1]=='object'else 1));html=[];pending=[]
        for _,kind,item in events:
            if kind=='object':
                if pending:html.append(body_html(pending,n,words,changes,outline));pending=[]
                html.append(item['html'])
            else:pending.append(item)
        if pending:html.append(body_html(pending,n,words,changes,outline))
        markup=''.join(html)
        uids=re.findall(r'data-source-line="([^\"]+)"',markup)
        for group in re.findall(r'data-source-lines="([^\"]+)"',markup):uids+=group.split()
        expected={l['uid']for l in lines}
        assert len(uids)==len(expected)and set(uids)==expected,('source coverage',n,len(uids),len(expected),expected-set(uids))
        assert 'position:absolute'not in markup and 'fitness/pages/'not in markup
        page_data.append({'number':n,'id':f'page-{n}','html':markup,'text':Plain(markup).text,'sourceLineCount':len(lines),'blank':not lines and n!=1})
        outline_all+=outline;reports.append({'page':n,'sourceLines':len(lines),'matchedLines':len(uids),'objects':len(descriptors),'excluded':excluded})
        if n%25==0:print('Native import',n,'/883',flush=True)
    old=json.loads((OUT/'index.json').read_text('utf8'));entries=[];counts=collections.Counter()
    for entry in old['chapters']:
        start,end=entry['sourceStart'],entry['sourceEnd'];ident=entry['id'];selected=[p for p in page_data if start<=p['number']<=end]
        for page in selected:page['id']=f'{ident}-page-{page["number"]}'
        grouped={}
        for part in parts:
            if start<=part['page']<=end:grouped.setdefault(part['id'],[]).append(part)
        objects=[]
        for oid,ps in grouped.items():
            first=ps[0];body=''.join(f'<section class="fw-popup-part"><p class="fw-popup-page">PDF p.{p["page"]}</p>'+p['html']+'</section>'for p in ps)
            objects.append({'id':oid,'kind':first['kind'],'label':first['label'],'title':first['title'],'page':first['page'],'sourcePages':[p['page']for p in ps],'html':body,'text':Plain(body).text,'native':True});counts[first['kind']]+=1
        chapter_old=json.loads((ROOT/entry['file']).read_text('utf8'))
        chapter={k:chapter_old[k]for k in ['id','label','title','author','edition','sourceStart','sourceEnd']}
        outline=[h for h in outline_all if start<=h['page']<=end]
        if ident=='front':outline=[{'id':f'front-page-{n}','key':f'front-{n}','title':t,'page':n,'level':2}for n,t in [(1,'Cover'),(4,'Title and publication'),(6,'Contents'),(10,'Abbreviations'),(16,'Contributors')]]
        if ident=='back':outline=[{'id':'back-page-862','key':'back-index','title':'Index','page':862,'level':2}]
        chapter.update({'pages':selected,'outline':outline,'objects':objects,'format':'native-html-v2'})
        (ROOT/entry['file']).write_text(json.dumps(chapter,ensure_ascii=False,separators=(',',':')),encoding='utf8');entries.append(entry)
    old.update({'chapters':entries,'format':'native-html-v2','objects':dict(counts)})
    (OUT/'index.json').write_text(json.dumps(old,ensure_ascii=False,indent=2),encoding='utf8')
    report={'sourceSha256':SOURCE_SHA,'pages':reports,'objects':parts,'wordWrapRepairs':changes,'sourceLines':sum(p['sourceLines']for p in reports),'matchedSourceLines':sum(p['matchedLines']for p in reports),'counts':dict(counts)}
    (PRIVATE/'native-audit.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf8')
    print(json.dumps({'pages':len(page_data),'matchedSourceLines':report['matchedSourceLines'],'objects':dict(counts),'figures':26,'format':'native-html-v2'}),flush=True)

def cluster(values,tolerance=1.6):
    groups=[]
    for v in sorted(values):
        if not groups or v-groups[-1][-1]>tolerance:groups.append([v])
        else:groups[-1].append(v)
    return [sum(g)/len(g)for g in groups]

def rules(page):
    result=[]
    for drawing in page.get_drawings():
        for item in drawing['items']:
            if item[0]=='l':
                a,b=item[1:3]
                if abs(a.y-b.y)<.5 and abs(a.x-b.x)>8:result.append((min(a.x,b.x),max(a.x,b.x),(a.y+b.y)/2))
            elif item[0]=='re':
                r=item[1]
                if r.height<2 and r.width>8:result.append((r.x0,r.x1,(r.y0+r.y1)/2))
    return result

def labels_for(lines,n):
    labels=[]
    def caption_text(line):
        superscript=str.maketrans('0123456789+-','⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻')
        return clean(''.join(s['text'].translate(superscript)if s['flags']&1 else s['text']for s in line['spans']))
    for i,line in enumerate(lines):
        m=re.match(r'^(Table|Figure|Box)\s+(\d+\.\d+)\s*(.*)',line['text'])
        if not m or not line['spans'][0]['font'].startswith('Frutiger')or max(s['size']for s in line['spans'])<8:continue
        title=re.sub(r'^(?:Table|Figure|Box)\s+\d+\.\d+\s*','',caption_text(line));parts=[line];last=line
        for following in lines[i+1:]:
            base=max(z['size']for z in line['spans'])
            if following['bbox'][1]-last['bbox'][3]>5 or following['bbox'][1]<=last['bbox'][1]or abs(max(s['size']for s in following['spans'])-base)>=.15 or not all(s['font'].startswith('Frutiger')or s['flags']&1 for s in following['spans']):break
            if re.match(r'^(?:Table|Figure|Box)\s+\d',following['text']):break
            title+=' '+caption_text(following);parts.append(following);last=following
        labels.append({'kind':m[1].lower(),'number':m[2],'label':m[1]+' '+m[2],'title':title,'page':n,'bbox':(line['bbox'][0],line['bbox'][1],max(p['bbox'][2]for p in parts),last['bbox'][3]),'captionUids':[p['uid']for p in parts]})
    if n==629:
        labels.append({'kind':'table','number':'26.6','label':'Table 26.6','title':'Continued','page':n,'bbox':(66,60,418,66),'captionUids':[]})
    return labels

def box_rect(page,label):
    x,y,_,_=label['bbox'];candidates=[]
    for dr in page.get_drawings():
        for item in dr['items']:
            if item[0]=='re':
                r=item[1]
                if r.width>200 and r.height>25 and r.x0<x and r.x1>400 and r.y0<=y+3 and r.y1>y+15:candidates.append(r)
    assert candidates,('missing box border',label)
    return min(candidates,key=lambda r:r.get_area())

def table_geometry(page,label,lines,other_regions=()):
    cap_bottom=label['bbox'][3]
    limit=page.rect.height-48
    for r in other_regions:
        if r.y0>cap_bottom+2:limit=min(limit,r.y0-2)
    for line in lines:
        if line['bbox'][1]<=cap_bottom+5:continue
        size=max(s['size']for s in line['spans'])
        if (any(s['font'].startswith('Minion')for s in line['spans'])and size>=9.5)or size>=11:
            limit=min(limit,line['bbox'][1]-2)
    horizontal=[r for r in rules(page)if cap_bottom-1<=r[2]<limit and 40<r[0]<page.rect.width-40 and r[1]<page.rect.width-30]
    assert horizontal,('no table rules',label,limit)
    top=min(r[2]for r in horizontal);top_rules=[r for r in horizontal if abs(r[2]-top)<.7]
    left=min(r[0]for r in top_rules);right=max(r[1]for r in top_rules)
    horizontal=[r for r in horizontal if r[0]>=left-2 and r[1]<=right+2]
    ys=cluster([r[2]for r in horizontal],.6)
    xs=cluster([x for a,b,_ in horizontal for x in(a,b)],2)
    # Single shortened dotted-rule endpoints are padding, not extra columns.
    xs=[x for x in xs if len(cluster([y for a,b,y in horizontal if min(abs(a-x),abs(b-x))<2],.6))>=2 or abs(x-left)<2 or abs(x-right)<2]
    # Dotted row rules have 1.2pt insets. Prefer the full external endpoints.
    xs[0]=min(a for a,_,_ in horizontal);xs[-1]=max(b for _,b,_ in horizontal)
    return {'bbox':(xs[0],ys[0],xs[-1],ys[-1]),'xs':xs,'ys':ys,'rules':horizontal,'limit':limit}

def diagnostics(source):
    d=pdf.open(source);rd,pages=source_pages(d);report=[];PRIVATE.mkdir(parents=True,exist_ok=True)
    for n,(p,lines,_)in enumerate(pages,1):
        labels=labels_for(lines,n)
        regions=[box_rect(p,o)for o in labels if o['kind']=='box']+[figure_rect(o)for o in labels if o['kind']=='figure']
        for o in labels:
            if o['kind']!='table':continue
            others=regions+[pdf.Rect(x['bbox'])for x in labels if x is not o]
            try:
                geom=table_geometry(p,o,lines,others)
                g=pdf.Rect(geom['bbox']);ls=[l for l in lines if g.contains(pdf.Point((l['bbox'][0]+l['bbox'][2])/2,(l['bbox'][1]+l['bbox'][3])/2))]
                report.append({**o,**geom,'columns':len(geom['xs'])-1,'rows':len(geom['ys'])-1,'lines':len(ls),'firstLines':[l['text']for l in ls[:10]]})
            except AssertionError as e:report.append({**o,'error':str(e)})
    (PRIVATE/'table-diagnostics.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf8')
    for r in report:print(r['page'],r['label'],r.get('rows'),r.get('columns'),r.get('bbox'),r.get('error',''),flush=True)

if __name__=='__main__':
    ap=argparse.ArgumentParser();ap.add_argument('source');ap.add_argument('--diagnostics',action='store_true');args=ap.parse_args()
    diagnostics(args.source)if args.diagnostics else build(args.source)
