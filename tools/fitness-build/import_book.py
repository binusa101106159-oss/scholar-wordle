"""Import Fitness for Work 6e without reconstructing or clipping original artwork.

Every PDF page is retained losslessly. A separately selectable text layer and
reflow view use the complete source text; the PDF and private audits stay local.
"""
from pathlib import Path
from html import escape
import argparse, collections, hashlib, json, re
import pymupdf as pdf
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
STARTS = [20,44,69,104,122,140,154,181,203,226,248,281,294,316,338,359,387,400,417,443,458,487,525,559,581,606,635,666,679,701,729,745,765,786,821,843]
SOURCE_SHA = '20750c0a2a41c0dbbbfb041b81316d2a9c22727da32b362ce1a1e3c5ee0a8d56'

def clean(text):
    text=text.translate(str.maketrans({'ﬀ':'ff','ﬁ':'fi','ﬂ':'fl','ﬃ':'ffi','ﬄ':'ffl'}))
    text=re.sub(r'[\x00-\x08\x0b\x0c\x0e-\x1f]','',text)
    return re.sub(r'[\s\u00a0\u202f\u2002\u2003]+',' ',text.replace('\u200b','').replace('\xad','')).strip()

def read_page(page, number):
    lines=[]; excluded=[]
    for block in page.get_text('dict')['blocks']:
        for line in block.get('lines',[]):
            text=clean(''.join(s['text'] for s in line['spans']))
            if not text: continue
            spans=line['spans']; y=line['bbox'][1]
            if y<0 or max(s['size'] for s in spans)<4:
                excluded.append({'text':text,'reason':'out-of-page or sub-4pt PDF artifact'});continue
            if y<60 and all((s['font']=='FrutigerLTStd-Light' and s['size']<7.5) or (s['font']=='FrutigerLTStd-Bold' and s['size']<8.1) for s in spans):
                excluded.append({'text':text,'reason':'running header'});continue
            # The OUP logo is a symbol font, not the digit shown by extraction.
            if all(s['font'].startswith('OUP') for s in spans):
                excluded.append({'text':text,'reason':'publisher logo retained in facsimile'});continue
            lines.append({**line,'text':text,'uid':f'{number}:{len(lines)}'})
    return lines,excluded

def readable_lines(lines, words, changes):
    result=[{**line,'joinNext':False}for line in lines]
    for a,b in zip(result,result[1:]):
        left=re.search(r'([A-Za-z]{2,})-$',a['text']);right=re.match(r'([A-Za-z]+)',b['text'])
        if not left or not right:continue
        if not 0<b['bbox'][1]-a['bbox'][1]<25 or abs(a['bbox'][0]-b['bbox'][0])>18:continue
        joined=(left[1]+right[1]).lower();compound=(left[1]+'-'+right[1]).lower()
        # Only remove a wrap hyphen when the unbroken word is independently
        # present in this book and the hyphenated form is absent. Real compounds
        # retain their hyphen. This never changes the authoritative facsimile.
        if words[joined] and not words[compound]:
            changes.append({'line':a['uid'],'from':left[1]+'- '+right[1],'to':left[1]+right[1]})
            a['text']=a['text'][:-1]
        a['joinNext']=True
    return result

def reflow_blocks(lines):
    """Group source lines by their actual font, indentation and paragraph gaps.

    Tables keep separate lines here; their authoritative relationships remain
    visible in the original-page view rather than being guessed from PDF text.
    """
    blocks=[];current=[];previous=None;current_tag=None
    def flush():
        if current:blocks.append(f'<{current_tag}>'+''.join(current)+f'</{current_tag}>')
        current.clear()
    for line in lines:
        size=max(s['size']for s in line['spans']);fonts=[s['font']for s in line['spans']]
        heading=all(f.startswith('Frutiger')for f in fonts)and size>=11
        tabular=not heading and all(f.startswith('Frutiger')for f in fonts)
        tag=('h2'if size>=12.4 else'h3')if heading else'p'
        new=not previous or tag!=current_tag or tabular
        if previous:
            gap=line['bbox'][1]-previous['bbox'][3]
            indent=line['bbox'][0]-previous['bbox'][0]
            new|=gap>5 or gap < -5 or (not heading and indent>8 and line['bbox'][1]>previous['bbox'][1])
            if previous.get('joinNext') and tag==current_tag:new=False
        if new:flush();current_tag=tag
        suffix=''if line.get('joinNext')else' '
        current.append(f'<span class="fw-source-line" data-source-line="{line["uid"]}">{escape(line["text"])}{suffix}</span>')
        previous=line
    flush()
    return ''.join(blocks)

def main():
    ap=argparse.ArgumentParser();ap.add_argument('source');ap.add_argument('--text-only',action='store_true');args=ap.parse_args()
    path=Path(args.source);assert hashlib.sha256(path.read_bytes()).hexdigest()==SOURCE_SHA
    doc=pdf.open(path);assert len(doc)==883
    out=ROOT/'fitness';assets=out/'pages';assets.mkdir(parents=True,exist_ok=True)
    private=ROOT/'.local/fitness';private.mkdir(parents=True,exist_ok=True)
    all_pages=[];labels=[];audit=[];counts=collections.Counter();caption_uids=set()
    prior={p['page']:p for p in json.loads((private/'import-audit.json').read_text('utf8'))['pages']}if args.text_only else{}
    for n,page in enumerate(doc,1):
        lines,excluded=read_page(page,n);all_pages.append(lines)
        image_path=assets/f'p{n:03d}.webp'
        if args.text_only:
            assert hashlib.sha256(image_path.read_bytes()).hexdigest()==prior[n]['imageSha256']
            pixel_hash=prior[n]['pixelSha256']
        else:
            pix=page.get_pixmap(matrix=pdf.Matrix(2,2),alpha=False)
            original=Image.frombytes('RGB',[pix.width,pix.height],pix.samples)
            if not image_path.exists():original.save(image_path,'WEBP',lossless=True,method=4)
            with Image.open(image_path)as check:
                assert check.size==original.size and check.convert('RGB').tobytes()==original.tobytes(),f'Page {n}: lossless verification failed'
            pixel_hash=hashlib.sha256(original.tobytes()).hexdigest()
        audit.append({'page':n,'lines':len(lines),'excluded':excluded,'imageSha256':hashlib.sha256(image_path.read_bytes()).hexdigest(),'pixelSha256':pixel_hash})
        for i,line in enumerate(lines):
            match=re.match(r'^(Table|Figure|Fig\.?|Box)\s+(\d+\.\d+)\s*(.*)',line['text'])
            if not match or not line['spans'][0]['font'].startswith('Frutiger') or max(s['size'] for s in line['spans'])<8:continue
            kind='figure' if match[1].startswith('Fig') else match[1].lower()
            caption_uids.add(line['uid'])
            title=match[3]; j=i+1;last=line
            while j<len(lines):
                following=lines[j]
                if following['bbox'][1]-last['bbox'][3]>5 or following['bbox'][1]<=last['bbox'][1] or not all(s['font'].startswith('Frutiger') and abs(s['size']-max(z['size']for z in line['spans']))<.15 for s in following['spans']):break
                if re.match(r'^(?:Table|Figure|Box)\s+\d',following['text']):break
                title+=' '+following['text'];caption_uids.add(following['uid']);last=following;j+=1
            labels.append({'kind':kind,'number':match[2],'label':('Figure' if kind=='figure' else kind.title())+' '+match[2],'title':title,'page':n,'bbox':line['bbox']})
        if n%25==0:print(f'Losslessly verified {n}/883 pages',flush=True)
    words=collections.Counter(w.lower()for page in all_pages for line in page for w in re.findall(r'[A-Za-z]+(?:-[A-Za-z]+)*',line['text']))
    changes=[];readable=[readable_lines(page,words,changes)for page in all_pages]
    texts=[''.join(line['text']+(''if line.get('joinNext')else'\n')for line in page).rstrip()for page in readable]
    toc=doc.get_toc();entries=[]
    specs=[('front','前置頁','Front matter','',1,19)]
    for i,start in enumerate(STARTS,1):
        entry=next(t for _,t,_ in toc if re.match(rf'^{i}\s',t))
        title,_,author=re.sub(r'^\d+\s+','',entry).partition(' • ')
        specs.append((f'c{i:02d}',f'Chapter {i}',title,author,start,STARTS[i] - 1 if i<36 else 861))
    specs.append(('back','索引','Index','',862,883))
    for ident,label,title,author,start,end in specs:
        pages=[];outline=[];objects=[]
        for n in range(start,end+1):
            page=doc[n-1];w,h=page.rect.width,page.rect.height;lines=all_pages[n-1];overlay=[]
            for i,line in enumerate(lines):
                x,y,x1,y1=line['bbox'];size=max(s['size'] for s in line['spans']);text=escape(line['text'])
                overlay.append(f'<span data-source-line="{line["uid"]}" style="left:{100*x/w:.5f}%;top:{100*y/h:.5f}%;width:{100*(x1-x)/w:.5f}%;height:{100*(y1-y)/h:.5f}%;font-size:{100*size/w:.5f}cqw">{text} </span>')
                fonts=[s['font'] for s in line['spans']]
                heading=all(f.startswith('Frutiger') for f in fonts) and size>=11
                if heading and size<13 and line['uid']not in caption_uids and not re.match(r'^(?:Chapter|Box|Table|Figure)\s+\d',line['text']):
                    level=2 if size>=12.4 else 3
                    if outline and outline[-1]['page']==n and outline[-1]['level']==level and 0<y-outline[-1]['bottom']<4:
                        outline[-1]['title']+=' '+line['text'];outline[-1]['bottom']=y1
                    else:outline.append({'id':f'{ident}-page-{n}','key':f'{ident}-heading-{n}-{i}','title':line['text'],'page':n,'level':level,'bottom':y1})
                    # Outline anchors belong to the page, independent of view mode.
            html=f'<div class="fw-facsimile" style="aspect-ratio:{w}/{h}"><img src="fitness/pages/p{n:03d}.webp" width="{round(w*2)}" height="{round(h*2)}" loading="lazy" decoding="async" alt="原書 PDF 第 {n} 頁"><div class="fw-text-layer">'+''.join(overlay)+'</div></div><div class="fw-reflow">'+reflow_blocks(readable[n-1])+'</div>'
            page_objects=[o for o in labels if o['page']==n]
            html+='<div class="fw-page-objects">'+''.join(f'<button type="button" data-fw-object="{ident}-{o["kind"]}-{o["number"].replace(".","-")}">{escape(o["label"])}</button>'for o in page_objects)+'</div>'
            pages.append({'number':n,'id':f'{ident}-page-{n}','html':html,'text':texts[n-1],'sourceLineCount':len(lines),'image':f'fitness/pages/p{n:03d}.webp'})
        grouped={}
        for o in labels:
            if start<=o['page']<=end:grouped.setdefault((o['kind'],o['number']),[]).append(o)
        for (kind,number),parts in grouped.items():
            first=parts[0];oid=f'{ident}-{kind}-{number.replace(".","-")}';body=[]
            for part in parts:
                n=part['page'];page=doc[n-1];y=part['bbox'][1]/page.rect.height
                body.append(f'<section class="fw-original-object" data-caption-y="{y:.5f}"><p>PDF p.{n} · 原頁</p><img src="fitness/pages/p{n:03d}.webp" width="{round(page.rect.width*2)}" height="{round(page.rect.height*2)}" alt="{escape(first["label"])} 所在的完整原頁 {n}"></section>')
            objects.append({'id':oid,'kind':kind,'label':first['label'],'title':first['title'],'page':first['page'],'sourcePages':[p['page']for p in parts],'html':''.join(body),'text':'\n\n'.join(f'PDF p.{p["page"]}\n'+texts[p['page']-1]for p in parts)})
        # First-line source heading may span several lines; the chapter picker
        # carries its complete title, while the outline keeps source anchors.
        for item in outline:item.pop('bottom',None)
        unique=[];seen=set()
        for item in outline:
            key=(item['page'],item['title'])
            if key not in seen:unique.append(item);seen.add(key)
        if ident=='front':unique=[{'id':f'front-page-{n}','key':f'front-{n}','title':t,'page':n,'level':2}for n,t in [(1,'Cover'),(4,'Title and publication'),(6,'Contents'),(10,'Abbreviations'),(16,'Contributors')]]
        if ident=='back':unique=[{'id':'back-page-862','key':'back-index','title':'Index','page':862,'level':2}]
        chapter={'id':ident,'label':label,'title':title,'author':author,'edition':'6e','pages':pages,'outline':unique,'objects':objects,'sourceStart':start,'sourceEnd':end}
        name=f'fitness/{ident}.json';(ROOT/name).write_text(json.dumps(chapter,ensure_ascii=False,separators=(',',':')),encoding='utf8')
        entries.append({'id':ident,'label':label,'title':title,'pages':len(pages),'file':name,'sourceStart':start,'sourceEnd':end});counts.update(o['kind']for o in objects)
    manifest={'title':'Fitness for Work: The Medical Aspects','edition':'Sixth edition','editors':'John Hobson and Julia Smedley','totalPages':883,'sourceSha256':SOURCE_SHA,'chapters':entries,'objects':dict(counts),'sourceBookmarkCorrections':[{'chapter':32,'pdfBookmarkPage':51,'actualPdfPage':745}]}
    (out/'index.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2),encoding='utf8')
    (private/'import-audit.json').write_text(json.dumps({'pages':audit,'objects':labels,'totals':dict(counts),'textWrapRepairs':changes},ensure_ascii=False,indent=2),encoding='utf8')
    print(json.dumps({'pages':883,'entries':len(entries),'objects':dict(counts),'sourceLines':sum(len(p)for p in all_pages),'publicBytes':sum(p.stat().st_size for p in out.rglob('*')if p.is_file())}),flush=True)

if __name__=='__main__':main()
