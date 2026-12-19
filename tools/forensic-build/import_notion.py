"""Import the user-supplied CR review text, keeping source line provenance.

Input is the private Notion fetch JSON, not a public record of patient examples.
Only explicit names, hospital names and case dates become the site's ○ blanks.
Images are excluded at the user's request. No AMA references are corrected.
"""
from pathlib import Path
import argparse, html, json, re

ROOT=Path(__file__).resolve().parents[2]
HOSPITALS=['三軍總醫院附設民眾診療服務處','臺北榮民總醫院','林口長庚醫院','汐止國泰醫院','敏盛綜合醫院','署立雙和醫院','羅東聖母醫院','羅東博愛醫院','振興醫院','馬偕醫院']
GROUPS=[('cr-court','法院問題'),('cr-assessment','鑑定時評估項目'),('cr-decline','不克受託'),('cr-records','相關資料不足'),('cr-partial','同意受託—部分回覆'),('cr-consults','同意受託—照會他科')]
TITLES={
    'cr-decline':['原診斷醫院與職業傷病因果關係','原醫院職業醫學科鑑定','本院無嗅覺檢查','非本院病患且無嗅味覺檢查','因果關係、看護及治療事項','同部位不同時間傷害','原就診醫院回覆','看護照顧事項','MMI 尚待穩定之受託條件','法院函詢與診斷不一致','同一診斷不同原因無法分配比例','第9、10項：不克受託'],
    'cr-records':['補齊其他醫院病歷','提供完整就醫病歷','完整病歷資料清單','第9、10項：待補病歷'],
    'cr-partial':['勞動能力減損比例','勞保失能等級及勞動能力減損','指定函詢項次','傷殘程度及特定工作能力','義肢前後評估範圍','鑑定範圍補充說明'],
    'cr-consults':['眼科：視力與視野','眼科：Central scotoma','眼科：複視、視力與視野','精神科：創傷壓力症候群','精神科：憂鬱症及創傷壓力症候群','精神科：MMI 與 GAF、PIRS、BPRS','職能治療師：工作能力','耳鼻喉科：純音聽力']
}

def clean(text):return html.unescape(re.sub(r'<[^>]+>','',text)).strip()

def main():
    ap=argparse.ArgumentParser();ap.add_argument('source');args=ap.parse_args()
    source=json.loads(Path(args.source).read_text('utf8'));body=source['text'].split('<content>\n',1)[1].split('</content>',1)[0]
    lines=body.splitlines();url=source['url'];sections={key:{'id':key,'title':title,'snippets':[]}for key,title in GROUPS}
    target=ROOT/'forensic/snippets.json';catalog=json.loads(target.read_text('utf8'))
    additions=[(section['id'],row)for section in catalog['sections']if section['id'].startswith('cr-')for row in section['snippets']if row.get('origin')=='user-addition']
    catalog['sections']=[s for s in catalog['sections']if not s['id'].startswith('cr-')]
    for section in catalog['sections']:
        if section['id']=='section-11':
            section['kind']='short'
            for row in section['snippets']:row['kind']='short'
    previous={(r['title'],r['text']):r for s in catalog['sections']for r in s['snippets']}
    replacements=[];used=set();skipped={};current=[];current_path=[];group=None;top='';chapter='';sub='';li=False;li_first=False;serial=0
    def redact(text):
        def date(match):
            replacements.append({'from':match.group(),'to':'○年○月○日','kind':'date'});return '○年○月○日'
        text=re.sub(r'\d{2,4}年\d{1,2}月\d{1,2}日',date,text)
        for name in HOSPITALS:
            if name in text:replacements.append({'from':name,'to':'○○醫院','kind':'hospital'});text=text.replace(name,'○○醫院')
        for name in ['朱君','林君','OOO']:
            if name in text:replacements.append({'from':name,'to':'○○○','kind':'person'});text=text.replace(name,'○○○')
        return text
    def flush():
        nonlocal current,serial
        if not current:return
        assert group,(current_path,current)
        text=redact('\n'.join(text for _,text in current))
        if group=='cr-assessment':title=' / '.join(current_path[1:])
        elif group=='cr-court':title='法院問題—勞動能力減損與看護範圍'
        else:
            first=current[0][1]
            if first.startswith('9, 10：'):title='第9、10項：'+('不克受託'if group=='cr-decline'else'待補病歷')
            elif first.startswith('完整資料：'):title='完整病歷資料清單'
            elif first.startswith('Central scotoma：'):title='Central scotoma'
            elif first.startswith('(補充說明：'):title='鑑定範圍補充說明'
            elif '原因：'in first:title=redact(first.split('原因：',1)[1].split('。',1)[0])
            else:title=redact(first)
        ref={'url':url,'headings':list(current_path),'lines':[current[0][0],current[-1][0]]}
        key=(title,text)
        if key in previous:previous[key].setdefault('sourceRefs',[]).append(ref)
        else:
            serial+=1;row={'id':f'cr-{serial:03}','kind':'paragraph','title':title,'text':text,'sourceRefs':[ref]}
            sections[group]['snippets'].append(row);previous[key]=row
        used.update(no for no,_ in current);current=[]
    for no,raw in enumerate(lines,1):
        stripped=raw.strip()
        if '<image' in stripped:skipped[no]='image omitted by user';continue
        if stripped=='<li>':li=True;li_first=True;skipped[no]='HTML list marker';continue
        if stripped=='</li>':li=False;skipped[no]='HTML list marker';continue
        if stripped=='<li></li>':skipped[no]='empty HTML list marker';continue
        plain=clean(raw)
        if not plain:
            if top!='10'and not li:flush()
            if stripped:skipped[no]='HTML structure'
            continue
        if plain.startswith('#'):
            flush();level=len(plain)-len(plain.lstrip('#'));heading=plain[level:].strip();skipped[no]='heading preserved as category or card context'
            if level==1:
                top=heading.split('.',1)[0];chapter='';sub='';current_path=[heading]
                group='cr-court'if top=='8'else'cr-assessment'if top=='10'else None
            elif level==2:
                chapter=heading;sub='';current_path=[current_path[0],heading]
                if top=='5':group={'不克受託':'cr-decline','相關資料不足':'cr-records','同意受託':None}[heading]
            else:
                sub=heading;current_path=[current_path[0],chapter,sub]
                if top=='5':group={'部分回覆':'cr-partial','照會他科':'cr-consults'}[heading]
            continue
        if top=='10':
            is_child=raw.startswith(('  ','\t'))
            if li and li_first:plain='- '+plain;li_first=False;is_child=False
            elif li:is_child=True
            if plain.startswith('- '):
                if not is_child:flush()
                current.append((no,plain[2:]))
            else:raise ValueError(('Unexpected assessment line',no,raw))
        elif top in ('8','5'):
            if plain=='施：':skipped[no]='doctor label; templates are grouped by purpose';continue
            current.append((no,plain))
        else:raise ValueError(('Unexpected source section',no,raw))
    flush()
    content={i for i,line in enumerate(lines,1)if clean(line)and not clean(line).startswith('#')and clean(line)!='施：'}
    assert content==used,(sorted(content-used),sorted(used-content))
    assert len([reason for reason in skipped.values()if reason=='image omitted by user'])==2
    for key,titles in TITLES.items():
        assert len(sections[key]['snippets'])==len(titles),(key,'source changed; review card labels')
        for row,title in zip(sections[key]['snippets'],titles):row['title']=title
    for key,row in additions:sections[key]['snippets'].append(row)
    catalog['sections'] += [sections[key]for key,_ in GROUPS]
    catalog['sources']=[{'url':url,'title':source['title'],'pageLastEdited':source['page_last_edited_at'],'omittedImages':2}]
    target.write_text(json.dumps(catalog,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
    private=ROOT/'.local/forensic';private.mkdir(parents=True,exist_ok=True)
    audit={'sourceUrl':url,'sourceLines':len(lines),'coveredContentLines':len(used),'usedLines':sorted(used),'skipped':skipped,'replacements':replacements,'newSections':[{k:v for k,v in s.items()if k!='snippets'}|{'count':len(s['snippets'])}for s in sections.values()]}
    (private/'notion-import-audit.json').write_text(json.dumps(audit,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
    print(json.dumps({'newPhrases':serial,'sections':[(s['title'],len(s['snippets']))for s in sections.values()],'coveredContentLines':len(used)},ensure_ascii=False))

if __name__=='__main__':main()
