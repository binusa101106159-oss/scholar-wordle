"""Exercise the published reader path, both layouts, all pages and quick views."""
from pathlib import Path
import argparse,functools,http.server,json,threading
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[2]
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*args):pass

def main():
    ap=argparse.ArgumentParser();ap.add_argument('--engines',default='chromium');ap.add_argument('--widths',default='1440,390');ap.add_argument('--chapters');ap.add_argument('--sample-objects',action='store_true');ap.add_argument('--url');args=ap.parse_args()
    out=ROOT/'.local/fitness-native/browser';out.mkdir(parents=True,exist_ok=True)
    manifest=json.loads((ROOT/'fitness/index.json').read_text('utf8'));reports=[];audit=json.loads((ROOT/'.local/fitness-native/native-audit.json').read_text('utf8'))
    server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start()
    base=(args.url or f'http://127.0.0.1:{server.server_port}/').rstrip('/')+'/'
    try:
        with sync_playwright()as p:
            for engine in args.engines.split(','):
                browser=getattr(p,engine).launch()
                for width in map(int,args.widths.split(',')):
                    page=browser.new_page(viewport={'width':width,'height':950},service_workers='block',reduced_motion='reduce');errors=[];failures=[]
                    page.on('pageerror',lambda e:errors.append(str(e)));page.on('response',lambda r:failures.append(r.url)if r.status>=400 and '/fitness/'in r.url else None)
                    page.route('https://www.gstatic.com/firebasejs/**',lambda r:r.abort())
                    page.goto(base+'#fitness');page.locator('#fw-chapter-select').wait_for(state='attached')
                    assert page.locator('#fw-chapter-select option').count()==38
                    entries=[c for c in manifest['chapters']if not args.chapters or c['id']in args.chapters.split(',')]
                    for entry in entries:
                        ident=entry['id'];data=json.loads((ROOT/entry['file']).read_text('utf8'))
                        print(engine,width,ident,'start',flush=True)
                        if not page.locator('#fw-side').is_visible():page.locator('#fw-menu').click()
                        page.locator('#fw-chapter-select').select_option(ident)
                        page.locator(f'#{ident}-page-{entry["sourceStart"]}').wait_for(state='attached')
                        assert page.locator('.fw-page').count()==entry['pages']
                        if width<1200 and page.locator('#fw-side').is_visible():page.locator('#fw-close-left').click()
                        assert page.locator('.fw-facsimile,.fw-text-layer').count()==0
                        page.locator('#fw-document img').evaluate_all('ns=>ns.forEach(im=>im.loading="eager")')
                        page.wait_for_function('[...document.querySelectorAll("#fw-document img")].every(im=>im.complete&&im.naturalWidth>0)')
                        assert page.locator('#fw-document').evaluate('e=>e.scrollWidth<=e.clientWidth+1'),(ident,width,'native overflow')
                        # Expand the browser's actual HTML rowspan/colspan matrix
                        # and compare every source line with its PDF-derived cell.
                        for obj in audit['objects']:
                            if not entry['sourceStart']<=obj['page']<=entry['sourceEnd']:continue
                            stats=obj['stats'];mapping=stats.get('cellMap')or stats.get('nestedTable',{}).get('cellMap')
                            if not mapping:continue
                            table=page.locator('#'+obj['id']+'-p'+str(obj['page'])+' table').first
                            actual=table.evaluate("""table=>{const grid=[],map={};for(const [r,row]of [...table.rows].entries()){grid[r]||=[];let c=0;for(const cell of row.cells){while(grid[r][c])c++;for(let rr=r;rr<r+cell.rowSpan;rr++){grid[rr]||=[];for(let cc=c;cc<c+cell.colSpan;cc++){if(grid[rr][cc])throw Error('overlapping cells');grid[rr][cc]=true;}}for(const source of cell.querySelectorAll('[data-source-line]'))map[source.dataset.sourceLine]=[r,c,cell.rowSpan,cell.colSpan];c+=cell.colSpan;}}return {map,widths:grid.map(row=>row.length),complete:grid.every(row=>row.every(Boolean))};}""")
                            assert actual['map']==mapping,(ident,obj['label'],obj['page'],'cell association mismatch')
                            cols=(stats.get('nestedTable')or stats)['columns'];assert actual['complete'] and all(x==cols for x in actual['widths']),(obj['label'],actual['widths'],cols)
                        for kind in ['table','figure','box']:
                            objects=[o for o in data['objects']if o['kind']==kind]
                            if not objects:continue
                            if not page.locator('#fw-rail').is_visible():page.locator('#fw-quick').click()
                            page.locator('#fw-kind-'+kind).click()
                            assert page.locator('#fw-object-list [data-fw-object]').count()==len(objects)
                            for obj in objects[:1]if args.sample_objects else objects:
                                page.locator(f'#fw-object-list [data-fw-object="{obj["id"]}"]').click()
                                page.wait_for_function('document.querySelector("#fw-dialog").open')
                                page.wait_for_function('[...document.querySelectorAll("#fw-dialog-body img")].every(im=>im.complete&&im.naturalWidth>0)')
                                if kind=='table':
                                    assert page.locator('#fw-dialog-body table').count()==len(obj['sourcePages']);assert page.locator('#fw-dialog-body img').count()==0
                                elif kind=='box':assert page.locator('#fw-dialog-body img').count()==0
                                else:assert page.locator('#fw-dialog-body .fw-artwork').count()==1
                                assert obj['title'] in page.locator('#fw-dialog').inner_text()
                                assert page.locator('#fw-dialog').evaluate('e=>{let r=e.getBoundingClientRect();return r.top>=-1&&r.bottom<=innerHeight+1&&r.right<=innerWidth+1}')
                                if kind=='table':
                                    assert page.locator('#fw-dialog-body table').evaluate_all('tables=>tables.every(t=>{const cell=t.rows[t.rows.length-1].cells[t.rows[t.rows.length-1].cells.length-1];if(!cell)return true;cell.scrollIntoView({block:"nearest",inline:"nearest"});const r=cell.getBoundingClientRect(),b=document.querySelector("#fw-dialog-body").getBoundingClientRect();return r.bottom>b.top&&r.top<b.bottom;})')
                                if obj==objects[0]:
                                    if kind=='figure':
                                        page.locator('#fw-dialog-zoom').select_option('2')
                                        assert page.locator('#fw-dialog-body').evaluate('e=>e.scrollWidth>e.clientWidth')
                                        page.locator('#fw-dialog-zoom').select_option('1')
                                    page.screenshot(path=str(out/f'{engine}-{width}-{obj["id"]}.png'))
                                page.locator('#fw-dialog-body').evaluate('e=>{e.scrollTop=e.scrollHeight;e.scrollLeft=e.scrollWidth}')
                                page.locator('#fw-dialog-close').click();page.wait_for_function('!document.querySelector("#fw-dialog").open')
                        if width<1200 and page.locator('#fw-rail').is_visible():page.locator('#fw-close-right').click()
                        assert page.locator('#fw-view').count()==0
                        assert page.locator('#fw-document').evaluate('e=>[...e.querySelectorAll("[data-source-line]")].every(n=>getComputedStyle(n).position!=="absolute")')
                        assert page.locator('#fw-document').evaluate('e=>e.scrollWidth<=e.clientWidth+1'),(ident,width,'native text overflow')
                        for source_page in data['pages']:
                            node=page.locator('#'+source_page['id']);node.scroll_into_view_if_needed()
                            assert node.evaluate('e=>e.scrollWidth<=e.clientWidth+1'),(ident,source_page['number'],'page overflow')
                        query=next((x['text'].split()[0]for x in data['pages']if len(x['text'].split())>4),'')
                        if query:
                            page.locator('#fw-find').fill(query);page.locator('#fw-search-form button[type="submit"]').click()
                            assert page.locator('#fw-find-count').inner_text().startswith('1 / ')
                            page.locator('#fw-find').fill('')
                        # A global PDF page jump must cross chapters and must not
                        # have its typed value replaced by scroll observers.
                        page.locator('#fw-page-number').fill(str(entry['sourceEnd']))
                        page.locator('#fw-scroll').evaluate('e=>e.scrollTop=0');page.wait_for_timeout(100)
                        assert page.locator('#fw-page-number').input_value()==str(entry['sourceEnd'])
                        page.locator('#fw-page-form button').click();page.wait_for_timeout(100)
                        assert page.locator(f'#{ident}-page-{entry["sourceEnd"]}').is_visible()
                        page.screenshot(path=str(out/f'{engine}-{width}-{ident}-native.png'))
                        reports.append({'engine':engine,'width':width,'chapter':ident,'pages':entry['pages'],'objects':len(data['objects'])})
                    # Exercise the actual top-level dropdown and reader isolation.
                    page.locator('#game-tab-study').click();page.locator('[data-study-menu="ladou"]').click()
                    page.locator('#ld-chapter-select').wait_for(state='attached');assert not page.locator('#fitness-panel').is_visible()
                    page.locator('#game-tab-study').click();page.locator('[data-study-menu="fitness"]').click();assert page.locator('#fitness-panel').is_visible()
                    page.locator('#fw-page-number').fill('745');page.locator('#fw-page-form button').click()
                    page.locator('#c32-page-745').wait_for(state='attached');assert page.locator('#fw-chapter-select').input_value()=='c32'
                    # Stub only the clipboard API, retaining the real button path.
                    page.evaluate('window.__fwCopied="";Object.defineProperty(navigator,"clipboard",{configurable:true,value:{writeText:async text=>{window.__fwCopied=text}}})')
                    page.wait_for_function('document.querySelector("#fw-page-number").value==="745"');page.locator('#fw-copy-page').click();page.wait_for_function('window.__fwCopied.includes("Hidden impairments")')
                    assert not errors,errors;assert not failures,failures
                    page.close()
                browser.close()
    finally:server.shutdown()
    (out/'results.json').write_text(json.dumps(reports,indent=2),encoding='utf8');print('PASS',len(reports),'chapter/layout checks',flush=True)
if __name__=='__main__':main()
