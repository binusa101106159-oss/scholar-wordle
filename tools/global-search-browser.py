"""全站搜尋 (⌘K / Ctrl+K): one box over 法規、指引、健檢指引、AMA、LaDou、Fitness and the tabs; Enter opens the spot."""
from pathlib import Path
import argparse,functools,http.server,threading
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
class Quiet(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
def pick(page,query,title,ctx=None):
 page.keyboard.press('Control+k');page.locator('#gs-input').wait_for(state='visible')
 page.locator('#gs-input').fill(query);page.wait_for_timeout(350)
 page.wait_for_function("document.querySelectorAll('#gs-list .gs-item').length>0",timeout=20000)
 items=page.locator('#gs-list .gs-item')
 for i in range(items.count()):
  it=items.nth(i);t=it.locator('.gs-title').inner_text();c=it.locator('.gs-ctx').inner_text()
  if t==title and (ctx is None or c==ctx):
   for _ in range(i):page.keyboard.press('ArrowDown')
   assert it.get_attribute('aria-selected')=='true'
   page.keyboard.press('Enter');assert not page.locator('#global-search').evaluate('d=>d.open');return
 raise AssertionError((query,title,[items.nth(i).inner_text() for i in range(min(8,items.count()))]))
def in_view(page,sel,scroller):
 return page.evaluate("([s,c])=>{const e=document.querySelector(s),r=document.querySelector(c);if(!e||!r)return false;const a=e.getBoundingClientRect(),b=r.getBoundingClientRect();return a.top>=b.top-2&&a.top<b.bottom-20}",[sel,scroller])
def main():
 parser=argparse.ArgumentParser();parser.add_argument('--engines',nargs='+',default=['chromium','firefox','webkit']);parser.add_argument('--shots',default=str(ROOT/'.local/global-search'));args=parser.parse_args()
 server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{server.server_port}/'
 out=Path(args.shots);out.mkdir(parents=True,exist_ok=True)
 try:
  with sync_playwright()as p:
   for engine in args.engines:
    b=getattr(p,engine).launch()
    for width in [1440,390]:
     page=b.new_page(viewport={'width':width,'height':900},service_workers='block');errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.route('https://www.gstatic.com/**',lambda r:r.abort())
     page.goto(base+'#wordle');page.locator('#global-search-button').wait_for()
     # button sits in the nav row without pushing the page wider
     assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
     page.locator('#global-search-button').click();page.locator('#gs-input').wait_for(state='visible')
     assert page.evaluate('document.activeElement.id')=='gs-input'
     page.keyboard.press('Escape');assert not page.locator('#global-search').evaluate('d=>d.open')
     # 法規 article: 職業安全衛生法 第 6 條 (spaces optional)
     pick(page,'職業安全衛生法 第6條','第 6 條','職業安全衛生法')
     page.wait_for_function("location.hash==='#laws'&&!!document.getElementById('lx-a-s02-6')",timeout=20000)
     page.wait_for_timeout(900);assert in_view(page,'#lx-a-s02-6','#lx-scroll'),'law article not in view'
     if engine=='chromium'and width==1440:
      page.keyboard.press('Control+k');page.locator('#gs-input').fill('腕隧道');page.wait_for_function("document.querySelectorAll('#gs-list .gs-item').length>3");page.wait_for_timeout(200);page.screenshot(path=str(out/f'search-{width}.png'));page.keyboard.press('Escape')
     # 指引 heading block
     pick(page,'腕隧道 醫學評估','三、醫學評估與鑑別診斷','職業性腕隧道症候群認定參考指引')
     page.wait_for_function("location.hash==='#guides'&&!!document.getElementById('gx-b-e01-15')",timeout=20000)
     page.wait_for_timeout(900);assert in_view(page,'#gx-b-e01-15','#gx-scroll'),'guide heading not in view'
     # AMA table opens its window
     pick(page,'Table 5-4','Table 5-4')
     page.wait_for_function("location.hash==='#ama'",timeout=20000)
     page.wait_for_function("[...document.querySelectorAll('dialog[open]')].some(d=>/Table 5-4/.test(d.textContent))",timeout=30000)
     page.keyboard.press('Escape');page.wait_for_timeout(200)
     # LaDou heading
     pick(page,'Building Evaluation for Mold','A. Building Evaluation for Mold Exposure')
     page.wait_for_function("location.hash==='#ladou'&&!!document.getElementById('c53-p12-h3')",timeout=30000)
     page.wait_for_timeout(900);assert in_view(page,'#c53-p12-h3','#ld-scroll'),'LaDou heading not in view'
     # a tab
     pick(page,'計算機','計算機','分頁');page.wait_for_function("location.hash==='#calculator'")
     # nothing found
     page.keyboard.press('Control+k');page.locator('#gs-input').fill('zzqqxxnotathing');page.wait_for_timeout(200);assert '找不到' in page.locator('#gs-status').inner_text();page.keyboard.press('Escape')
     assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
     assert not errors,errors;page.close();print(engine,width,'button / Ctrl+K / law article / guide heading / AMA table / LaDou heading / tab / no result PASS',flush=True)
    b.close()
 finally:server.shutdown()
if __name__=='__main__':main()
