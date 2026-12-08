"""職專 › 畫線總覽: highlights from 法規、AMA and LaDou on one page with the reader's own text; search, filter, jump back, export."""
from pathlib import Path
import argparse,functools,http.server,json,threading
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
class Quiet(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
AMA_TEXT="""(()=>{const page=document.getElementById('ax-page-80');const w=document.createTreeWalker(page,NodeFilter.SHOW_TEXT,{acceptNode:n=>n.parentElement.closest('button,svg,.ax-page-label')?NodeFilter.FILTER_REJECT:NodeFilter.FILTER_ACCEPT});let t='',n;while(n=w.nextNode())t+=n.data;return t;})()"""
def norm(s):return ' '.join(s.split())
def main():
 parser=argparse.ArgumentParser();parser.add_argument('--engines',nargs='+',default=['chromium','firefox','webkit']);parser.add_argument('--shots',default=str(ROOT/'.local/highlights'));args=parser.parse_args()
 server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{server.server_port}/'
 out=Path(args.shots);out.mkdir(parents=True,exist_ok=True)
 try:
  with sync_playwright()as p:
   for engine in args.engines:
    b=getattr(p,engine).launch()
    for width in [1440,390]:
     ctx=b.new_context(viewport={'width':width,'height':900},service_workers='block',accept_downloads=True);page=ctx.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.route('https://www.gstatic.com/**',lambda r:r.abort())
     page.goto(base+'#wordle');page.wait_for_function('window.ScholarSync&&window.ScholarStorage')
     page.evaluate("ScholarSync.connect({uid:'test'},{commit:async op=>op.next},new Map())");page.wait_for_timeout(200)
     # empty state
     page.evaluate("location.hash='#highlights'");page.locator('#highlights-panel .hl-wrap').wait_for()
     page.wait_for_function("document.querySelector('#highlights-panel .hl-status').textContent.includes('還沒有畫線')")
     # read the reader's own page text, then store marks exactly as the readers do
     page.evaluate("location.hash='#ama'");page.wait_for_function('!!(window.ScholarAMA&&window.ScholarAMA.go)');page.evaluate("ScholarAMA.go({chapter:'c05',anchor:'ax-page-80'})");page.locator('#ax-page-80').wait_for(state='attached',timeout=30000)
     ama=page.evaluate(AMA_TEXT);ama_exp=norm(ama[200:260])
     page.evaluate("location.hash='#ladou'");page.wait_for_function('!!(window.ScholarLadou&&window.ScholarLadou.go)');page.evaluate("ScholarLadou.go({chapter:'c05'})");page.locator('#c05-page-1-content').wait_for(state='attached',timeout=30000)
     ld=page.evaluate("document.getElementById('c05-page-1-content').textContent");ld_exp=norm(ld[20:70])
     page.evaluate("([a,l])=>{ScholarStorage.setItem('scholar-ama-marks-v1',JSON.stringify({c05:{'80':{length:a,textVersion:2,ranges:[{id:'t1',start:200,end:260}]}}}));ScholarStorage.setItem('scholar-ladou-marks-v1',JSON.stringify({c05:[{page:'c05-page-1-content',start:20,end:70}]}));ScholarStorage.setItem('scholar-laws-hl-v1',JSON.stringify({s02:[{id:'h1',g:'h1',b:'lx-a-s02-6',s:0,e:8,t:'雇主對下列事項',c:'green'}]}));}",[len(ama),0])
     page.evaluate("location.hash='#highlights'");page.wait_for_function("document.querySelectorAll('#highlights-panel .hl-item').length===3",timeout=30000)
     texts=[norm(t) for t in page.locator('.hl-item .hl-body').all_inner_texts()]
     assert texts[0]=='第 6 條 雇主對下列事項',texts
     assert texts[1].endswith(ama_exp) and '原書第 80 頁' in texts[1],(texts[1],ama_exp)
     assert texts[2].endswith(ld_exp) and 'p.1' in texts[2],(texts[2],ld_exp)
     heads=page.locator('.hl-group h2').all_inner_texts();assert '職業安全衛生法' in heads[0] and 'Pulmonary' in heads[1] and 'Chapter 5' in heads[2],heads
     assert '共 3 處畫線' in page.locator('.hl-status').inner_text()
     if engine=='chromium':page.screenshot(path=str(out/f'highlights-{width}.png'),full_page=True)
     # search and filter
     page.locator('#hl-query').fill('雇主');assert page.locator('.hl-item').count()==1;page.locator('#hl-query').fill('')
     page.locator('[data-source="ama"]').click();assert page.locator('.hl-item').count()==1;page.locator('[data-source="all"]').click()
     # export
     with page.expect_download() as d:page.locator('[data-download]').click()
     md=Path(d.value.path()).read_text(encoding='utf-8');assert md.startswith('# 畫線總覽') and '## 法規 · 職業安全衛生法' in md and '- 〔第 6 條〕雇主對下列事項' in md,md
     # jump back to the law article
     page.locator('.hl-item button').first.click()
     page.wait_for_function("location.hash==='#laws'&&!!document.getElementById('lx-a-s02-6')",timeout=20000);page.wait_for_timeout(900)
     assert page.evaluate("(()=>{const e=document.getElementById('lx-a-s02-6').getBoundingClientRect(),s=document.getElementById('lx-scroll').getBoundingClientRect();return e.top>=s.top-2&&e.top<s.bottom-20})()")
     # the readers' marks are untouched
     assert json.loads(page.evaluate("ScholarStorage.getItem('scholar-ladou-marks-v1')"))=={'c05':[{'page':'c05-page-1-content','start':20,'end':70}]}
     assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
     assert not errors,errors;ctx.close();print(engine,width,'empty / 法規 + AMA + LaDou text as the reader counts it / search / filter / .md / jump back / marks untouched PASS',flush=True)
    b.close()
 finally:server.shutdown()
if __name__=='__main__':main()
