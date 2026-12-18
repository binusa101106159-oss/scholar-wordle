"""Verify all supplied forensic text and the real dropdown/search/copy paths."""
from pathlib import Path
import argparse, functools, http.server, json, threading
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[1]
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*args): pass

def main():
    ap=argparse.ArgumentParser();ap.add_argument('--url');ap.add_argument('--engines',default='chromium,firefox,webkit');args=ap.parse_args()
    data=json.loads((ROOT/'forensic/snippets.json').read_text('utf8'))
    rows=[r for section in data['sections'] for r in section['snippets']]
    assert len(rows)==75 and len(data['sections'])==11
    assert [len(s['snippets']) for s in data['sections']]==[5,7,8,7,8,6,4,3,4,7,16]
    assert [r['id'] for r in rows[:59]]==[f'{i:02}' for i in range(1,60)]
    assert [r['id'] for r in rows[59:]]==[f's{i:02}' for i in range(1,17)]
    # This is the original pasted text before the JSON was produced.
    source=ROOT/'.local/forensic/source.txt'
    if source.exists():
        original=[line.split('|',2) for line in source.read_text('utf8').splitlines() if not line.startswith('# ')]
        assert original==[[r['id'],r['title'],r['text']] for r in rows]
    server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)))
    threading.Thread(target=server.serve_forever,daemon=True).start()
    base=(args.url or f'http://127.0.0.1:{server.server_port}/').rstrip('/')+'/'
    out=ROOT/'.local/forensic';out.mkdir(parents=True,exist_ok=True)
    try:
        with sync_playwright() as p:
            for engine in args.engines.split(','):
                browser=getattr(p,engine).launch()
                for width in [1440,390]:
                    page=browser.new_page(viewport={'width':width,'height':950},service_workers='block',reduced_motion='reduce');errors=[];loads=[]
                    page.on('pageerror',lambda e:errors.append(str(e)))
                    page.on('request',lambda r:loads.append(r.url)if 'forensic/forensic.js'in r.url else None)
                    page.route('https://www.gstatic.com/firebasejs/**',lambda r:r.abort())
                    page.goto(base+'#certificates');page.locator('#dc-output').wait_for()
                    assert not loads,'forensic code should load on demand'
                    page.locator('#game-tab-certificates').click()
                    assert page.locator('#snippets-group-menu [role=menuitemradio]').all_text_contents()==['診斷書','母保','法鑑']
                    page.locator('[data-snippet-menu=forensic]').click()
                    page.wait_for_function('document.querySelectorAll(".fs-card").length===75')
                    assert len(loads)==1
                    assert page.title()=='法鑑 · 罐頭 · Scholar'
                    assert page.locator('#game-tab-certificates').get_attribute('aria-selected')=='true'
                    assert page.locator('#snippets-nav').is_hidden()
                    assert page.locator('#wordle-toolbar').is_hidden()
                    actual=page.locator('.fs-card').evaluate_all('ns=>Object.fromEntries(ns.map(n=>[n.dataset.fsId,n.querySelector(".fs-text").textContent]))')
                    assert actual=={r['id']:r['text']for r in rows}
                    assert rows[54]['text']=='現有資料未明示個案是否於傷後及手術後接受復健治療。'
                    page.evaluate('window.fsCopied="";Object.defineProperty(navigator,"clipboard",{configurable:true,value:{writeText:async text=>window.fsCopied=text}})')
                    targets=rows if engine=='chromium'and width==1440 else [rows[0],rows[58],rows[-1]]
                    for row in targets:
                        page.locator('[data-fs-id="'+row['id']+'"] button').click()
                        page.wait_for_function('(text)=>window.fsCopied===text',arg=row['text'])
                    def category(value):
                        if width<900:page.locator('#fs-category').select_option(value)
                        else:page.locator('[data-fs-category="'+value+'"]').click()
                    for section in data['sections']:
                        category(section['id'])
                        assert page.locator('.fs-card').count()==len(section['snippets'])
                    category('all')
                    search=page.locator('#fs-search');search.fill('（ct）')
                    assert page.locator('.fs-card').count()==1
                    assert page.locator('.fs-card').get_attribute('data-fs-id')=='29'
                    search.fill('不存在的搜尋字串');assert page.locator('.fs-card').count()==0
                    assert page.locator('.fs-empty').is_visible()
                    search.fill('手術 骨折');assert page.locator('[data-fs-id="14"]').count()==1
                    search.fill('');category('section-10')
                    assert page.locator('#forensic-panel').evaluate('e=>e.scrollWidth<=e.clientWidth+1')
                    page.screenshot(path=str(out/f'{engine}-{width}.png'))
                    # A denied clipboard still selects the exact unmodified text.
                    page.evaluate('()=>{navigator.clipboard.writeText=async()=>{throw new Error("blocked")}}')
                    row=rows[52];page.locator('[data-fs-id="53"] button').click()
                    page.wait_for_function('(text)=>getSelection().toString()===text',arg=row['text'])
                    assert 'Ctrl+C'in page.locator('#fs-status').inner_text()
                    search.fill('法院');before=search.input_value()
                    page.locator('#game-tab-forms').click();page.locator('#fm-bsrs').wait_for()
                    assert page.locator('#forensic-panel').is_hidden()
                    page.locator('#game-tab-certificates').click();page.locator('[data-snippet-menu=forensic]').click()
                    assert search.input_value()==before and len(loads)==1
                    page.goto(base+'#forensic');page.locator('#forensic-panel').wait_for(state='visible')
                    assert page.locator('#snippet-section-forensic').get_attribute('aria-selected')=='true'
                    assert not errors,errors
                    print(engine,width,'75 exact texts / copy / 11 categories / search / clipboard fallback / lazy route PASS',flush=True)
                    page.close()
                browser.close()
    finally:server.shutdown()

if __name__=='__main__':main()
