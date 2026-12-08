"""職專 › 學習護照: progress cards, entries with a flag, settings, calendar keyword count, CSV export, sync storage only."""
from pathlib import Path
import argparse,functools,http.server,threading
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
class Quiet(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
def main():
 parser=argparse.ArgumentParser();parser.add_argument('--engines',nargs='+',default=['chromium','firefox','webkit']);parser.add_argument('--shots',default=str(ROOT/'.local/passport'));args=parser.parse_args()
 server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{server.server_port}/'
 out=Path(args.shots);out.mkdir(parents=True,exist_ok=True)
 try:
  with sync_playwright()as p:
   for engine in args.engines:
    b=getattr(p,engine).launch()
    for width in [1440,390]:
     ctx=b.new_context(viewport={'width':width,'height':900},service_workers='block',accept_downloads=True);page=ctx.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.route('https://www.gstatic.com/**',lambda r:r.abort())
     page.clock.set_fixed_time('2026-12-08T09:00:00+08:00')
     page.goto(base+'#wordle');page.wait_for_function('window.ScholarSync&&window.ScholarStorage')
     page.evaluate("ScholarSync.connect({uid:'test'},{commit:async op=>op.next},new Map())");page.wait_for_timeout(200)
     page.evaluate("location.hash='#passport'");page.locator('#passport-panel .pp-card').first.wait_for()
     # it is a 職專 sub-tab
     assert page.locator('#study-section-passport').get_attribute('aria-selected')=='true'
     names=page.locator('.pp-card .pp-name').all_inner_texts();assert names[0].startswith('門診訓練') and '暫停' in names[3],names
     assert '0 / 100 診次' in page.locator('.pp-card').first.inner_text().replace('\n',' ')
     # 職業病診療: add two reports, one with 訪視
     page.locator('[data-open="odreport"]').click();page.locator('#pp-new-date').wait_for()
     assert page.locator('#pp-new-date').input_value()=='2026-12-08'
     page.locator('[data-add-entry] [name=label]').fill('A01 腕隧道');page.locator('[data-add-entry] [name=flag]').check();page.locator('[data-add-entry] button[type=submit]').click()
     page.locator('[data-add-entry] [name=label]').fill('A02 半月板');page.locator('[data-add-entry] button[type=submit]').click()
     card=page.locator('[data-open="odreport"]').inner_text().replace('\n',' ');assert '2 / 10 份' in card and '含現場訪視 1 / 3' in card,card
     assert page.locator('.pp-entry').count()==2
     page.locator('.pp-entry [data-flag]').nth(1).check();assert '含現場訪視 2 / 3' in page.locator('[data-open="odreport"]').inner_text().replace('\n',' ')
     # stored only through ScholarStorage (cloud), not localStorage
     stored=page.evaluate("JSON.parse(ScholarStorage.getItem('scholar-passport-v1'))");assert len(stored['entries'])==2
     assert page.evaluate("!JSON.stringify(localStorage).includes('A01')")
     if engine=='chromium':page.screenshot(path=str(out/f'passport-{width}.png'),full_page=True)
     # 門診訓練 counts calendar events with a keyword (roster events up to today only)
     page.locator('[data-open="opd"]').click();page.locator('[data-edit]').click()
     page.locator('[data-settings] [name=keyword]').fill('流病');page.locator('[data-settings] button[type=submit]').click()
     expected=page.evaluate("fetch('calendar/roster.json').then(r=>r.json()).then(d=>d.events.filter(e=>e.title.includes('流病')&&e.date<='2026-12-08').length)")
     assert expected>0
     card=page.locator('[data-open="opd"]').inner_text().replace('\n',' ');assert f'{expected} / 100 診次' in card and f'行事曆 {expected}' in card,(card,expected)
     assert f'共 {expected} 筆' in page.locator('.pp-cal summary').inner_text()
     # new category, target, delete
     page.on('dialog',lambda d:d.accept())
     page.locator('[data-add-cat]').click();page.locator('[data-settings] [name=name]').fill('臨場服務');page.locator('[data-settings] [name=target]').fill('5');page.locator('[data-settings] button[type=submit]').click()
     assert '0 / 5 次' in page.locator('.pp-card').last.inner_text().replace('\n',' ')
     page.locator('[data-edit]').click();page.locator('[data-delete-cat]').click();assert page.locator('.pp-card').count()==5
     # CSV
     with page.expect_download() as d:page.locator('[data-export]').click()
     text=Path(d.value.path()).read_text(encoding='utf-8-sig');assert '"職業病診療（報告書）","2026-12-08","A01 腕隧道","","是"' in text,text
     # remove an entry
     page.locator('[data-open="odreport"]').click();page.locator('.pp-remove').first.click();assert '1 / 10 份' in page.locator('[data-open="odreport"]').inner_text().replace('\n',' ')
     assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
     assert not errors,errors;ctx.close();print(engine,width,'sub-tab / defaults / entries + flag / sync only / calendar keyword / add+delete category / CSV / remove PASS',flush=True)
    b.close()
 finally:server.shutdown()
if __name__=='__main__':main()
