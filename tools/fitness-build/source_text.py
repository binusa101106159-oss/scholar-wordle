"""Shared source extraction and conservative wrap normalization for Fitness for Work."""
import re,collections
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
                excluded.append({'text':text,'reason':'publisher logo rendered separately'});continue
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
        # retain their hyphen. This leaves the source PDF unchanged.
        if words[joined] and not words[compound]:
            changes.append({'line':a['uid'],'from':left[1]+'- '+right[1],'to':left[1]+right[1]})
            a['text']=a['text'][:-1]
        a['joinNext']=True
    return result
