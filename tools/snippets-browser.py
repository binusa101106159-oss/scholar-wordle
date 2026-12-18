"""Check the shared 罐頭 entry through the actual app and lazy loader."""
from pathlib import Path
import argparse, functools, http.server, json, threading
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args): pass

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--url')
    parser.add_argument('--engines', default='chromium,firefox,webkit')
    args = parser.parse_args()
    server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(ROOT)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    base = (args.url or f'http://127.0.0.1:{server.server_port}/').rstrip('/') + '/'
    out = ROOT / '.local/snippets'
    out.mkdir(parents=True, exist_ok=True)
    total = sum(len(g['snippets']) for s in json.loads((ROOT/'cases/maternal-snippets.json').read_text('utf8'))['sections'] for g in s['groups'])
    try:
        with sync_playwright() as p:
            for engine in args.engines.split(','):
                browser = getattr(p, engine).launch()
                for width in [1440, 390]:
                    page = browser.new_page(viewport={'width': width, 'height': 950}, service_workers='block', reduced_motion='reduce')
                    errors = []
                    page.on('pageerror', lambda error: errors.append(str(error)))
                    page.route('https://www.gstatic.com/firebasejs/**', lambda route: route.abort())
                    page.goto(base+'#snippets')
                    page.locator('#dc-output').wait_for()
                    top = page.locator('#game-tab-certificates')
                    assert top.inner_text().strip() == '罐頭'
                    assert top.get_attribute('aria-selected') == 'true'
                    assert page.locator('#scholar-game-tabs [data-game-tab=maternal]').count() == 0
                    assert page.locator('#snippets-nav').is_visible()
                    assert page.locator('#snippet-section-certificates').get_attribute('aria-selected') == 'true'
                    page.locator('#dc-output').fill('診斷書手動草稿')
                    page.locator('#snippet-section-maternal').click()
                    page.wait_for_function('(count)=>document.querySelectorAll(".ct-sn-card").length===count', arg=total)
                    assert page.locator('#certificates-panel').is_hidden()
                    assert top.get_attribute('aria-selected') == 'true'
                    assert page.title() == '母保 · 罐頭 · Scholar'
                    page.locator('#ct-sn-search').fill('經常／偶爾')
                    assert page.locator('.ct-sn-card').count() == 1
                    page.evaluate('window.snippetCopy="";Object.defineProperty(navigator,"clipboard",{configurable:true,value:{writeText:async text=>window.snippetCopy=text}})')
                    card = page.locator('.ct-sn-card')
                    card.get_by_role('button', name='複製', exact=True).click()
                    page.wait_for_function('window.snippetCopy.length>0')
                    card.get_by_role('button', name='加入', exact=True).click()
                    assert page.locator('#ct-sn-items textarea').count() == 1
                    # Re-entering the top-level group keeps the selected subpage.
                    page.locator('#game-tab-forms').click()
                    page.locator('#fm-bsrs').wait_for()
                    assert page.locator('#snippets-nav').is_hidden()
                    top.click()
                    assert page.locator('#maternal-panel').is_visible()
                    # Maternal composition still clears on leaving, as before.
                    assert page.locator('#ct-sn-items textarea').count() == 0
                    page.locator('#snippet-section-certificates').click()
                    assert page.locator('#dc-output').input_value() == '診斷書手動草稿'
                    page.locator('#dc-copy').click()
                    page.wait_for_function('window.snippetCopy==="診斷書手動草稿"')
                    page.locator('#snippet-section-certificates').focus()
                    page.keyboard.press('ArrowRight')
                    assert page.locator('#snippet-section-maternal').get_attribute('aria-selected') == 'true'
                    page.keyboard.press('Home')
                    assert page.locator('#certificates-panel').is_visible()
                    assert page.locator('#snippets-nav').evaluate('e=>e.scrollWidth<=e.clientWidth+1')
                    page.screenshot(path=str(out/f'{engine}-{width}.png'))
                    # Old URLs and saved ordering continue to resolve to one entry.
                    for route, target in [('maternal', 'maternal'), ('certificates', 'certificates')]:
                        page.goto(base+'#'+route)
                        page.locator('#'+target+'-panel').wait_for(state='visible')
                        assert top.get_attribute('aria-selected') == 'true'
                    page.evaluate('localStorage.setItem("scholar-tab-order-v1",JSON.stringify(["game-tab-maternal","game-tab-certificates","game-tab-forms"]))')
                    page.reload()
                    page.locator('#dc-output').wait_for()
                    assert page.locator('#scholar-game-tabs>.sg-tab:visible').first.get_attribute('id') == 'game-tab-certificates'
                    assert not errors, errors
                    print(engine, width, 'group / both routes / search / copy / drafts / keyboard / old order PASS', flush=True)
                    page.close()
                browser.close()
    finally:
        server.shutdown()

if __name__ == '__main__': main()
