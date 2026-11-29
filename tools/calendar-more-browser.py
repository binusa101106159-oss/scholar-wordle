"""行事曆: search, next 14 days, jump to a day, repeated events (and deleting a series), copy a day, .ics export."""
from pathlib import Path
import argparse,functools,http.server,threading,json
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
class Quiet(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
def main():
 parser=argparse.ArgumentParser();parser.add_argument('--engines',nargs='+',default=['chromium','firefox','webkit']);parser.add_argument('--shots',default=str(ROOT/'.local/calendar-more'));args=parser.parse_args()
 server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{server.server_port}/'
 out=Path(args.shots);out.mkdir(parents=True,exist_ok=True)
 try:
  with sync_playwright()as p:
   for engine in args.engines:
    b=getattr(p,engine).launch()
    for width in [1440,390]:
     ctx=b.new_context(viewport={'width':width,'height':900},service_workers='block',accept_downloads=True)
     if engine=='chromium':ctx.grant_permissions(['clipboard-read','clipboard-write'])
     page=ctx.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.route('https://www.gstatic.com/**',lambda r:r.abort())
     page.clock.set_fixed_time('2026-11-30T09:00:00+08:00')
     page.goto(base+'#calendar');page.locator('#cal-days button').first.wait_for()
     page.wait_for_function("document.querySelectorAll('#cal-list li').length>0")
     # a signed-in account whose writes succeed (test transport)
     page.evaluate("ScholarSync.connect({uid:'test'},{commit:async op=>op.next},new Map())");page.wait_for_timeout(200)
     side=lambda:page.locator('#cal-controls')
     if width<761:page.locator('#cal-controls-toggle').click()
     # next 14 days from the roster: 12/1 OFF … 12/10 復工訪視
     items=page.locator('#cal-list .cal-list-item').all_inner_texts();assert page.locator('#cal-list-title').inner_text()=='接下來 14 天' and any('復工訪視' in t for t in items),items[:5]
     # search
     page.locator('#cal-search').fill('流病');page.wait_for_timeout(250)
     assert page.locator('#cal-list-title').inner_text().startswith('找到') and all('流病' in t for t in page.locator('#cal-list .cal-list-item').all_inner_texts())
     page.locator('#cal-search').fill('完全沒有這個事件');page.wait_for_timeout(250);assert page.locator('#cal-list-title').inner_text()=='沒有符合的事件'
     page.locator('#cal-search').fill('復工');page.wait_for_timeout(250);page.locator('#cal-list .cal-list-item').first.click();page.wait_for_timeout(300)
     assert page.evaluate("document.getElementById('cal-selected').textContent")=='2026-12-10'
     if width<761:page.locator('#cal-day-close').click()
     # repeated event: weekly × 4, then delete the whole series
     page.evaluate("document.getElementById('cal-day-add').click()");page.locator('#cal-title').fill('科會');page.locator('#cal-startTime').fill('07:30');page.locator('#cal-endTime').fill('08:30')
     page.locator('#cal-repeat').select_option('weekly');page.locator('#cal-until').fill('2026-12-31');page.locator('#cal-save').click();page.wait_for_timeout(300)
     saved=json.loads(page.evaluate("ScholarStorage.getItem('scholar-calendar-events-v1')"))
     series=[e for e in saved.values() if e.get('title')=='科會'];assert sorted(e['date'] for e in series)==['2026-12-10','2026-12-17','2026-12-24','2026-12-31'] and len({e['seriesId'] for e in series})==1,series
     assert '已新增 4 筆重複事件' in page.locator('#cal-status').inner_text()
     if width<761:page.locator('#cal-controls-toggle').click()
     page.locator('#cal-search').fill('科會');page.wait_for_timeout(250);assert page.locator('#cal-list .cal-list-item').count()==4
     if engine=='chromium':page.screenshot(path=str(out/f'side-{width}.png'))
     page.locator('#cal-list .cal-list-item').nth(1).click();page.wait_for_timeout(300)
     page.on('dialog',lambda d:d.accept())
     page.evaluate("[...document.querySelectorAll('#cal-agenda .cal-event')].find(c=>c.textContent.includes('科會')).querySelector('button').click()")
     assert page.locator('#cal-repeat-field').is_hidden()
     page.locator('#cal-delete').click();page.wait_for_timeout(300)
     saved=json.loads(page.evaluate("ScholarStorage.getItem('scholar-calendar-events-v1')"));assert all(e.get('deleted') for e in saved.values() if e.get('title')=='科會')
     # copy a day
     if engine=='chromium':
      page.evaluate("document.getElementById('cal-day-copy').click()");page.wait_for_timeout(200)
      assert page.evaluate("navigator.clipboard.readText()").startswith(page.evaluate("document.getElementById('cal-selected').textContent"))
     # colours: a day's tile, and an event (an imported roster event gets a personal override)
     page.evaluate("document.querySelector('#cal-days [data-date=\"2026-12-10\"]').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,isPrimary:true,button:0}))")
     page.evaluate("ScholarCalendar.show()")
     page.evaluate("(()=>{const d=document.querySelector('#cal-days [data-date=\"2026-12-10\"]');const r=d.getBoundingClientRect();for(const t of ['pointerdown','pointerup'])d.dispatchEvent(new PointerEvent(t,{bubbles:true,isPrimary:true,button:0,clientX:r.x+5,clientY:r.y+5}));})()");page.wait_for_timeout(300)
     assert page.evaluate("document.getElementById('cal-selected').textContent")=='2026-12-10'
     page.evaluate("document.querySelector('#cal-day-colors [data-color=\"green\"]').click()");page.wait_for_timeout(300)
     assert json.loads(page.evaluate("ScholarStorage.getItem('scholar-calendar-days-v1')"))=={'2026-12-10':{'color':'green'}}
     tile=page.locator('#cal-days [data-date="2026-12-10"]');assert 'cal-tinted' in tile.get_attribute('class') and page.locator('#cal-day-colors [data-color="green"]').get_attribute('aria-checked')=='true'
     page.evaluate("[...document.querySelectorAll('#cal-agenda .cal-event')].find(c=>c.textContent.includes('復工訪視')).querySelector('button').click()")
     page.evaluate("document.querySelector('#cal-event-colors [data-color=\"purple\"]').click()");page.locator('#cal-save').click();page.wait_for_timeout(300)
     saved=json.loads(page.evaluate("ScholarStorage.getItem('scholar-calendar-events-v1')"));assert any(e.get('title')=='復工訪視（江）' and e.get('color')=='purple' and e.get('source')=='roster' for e in saved.values())
     assert page.locator('#cal-days [data-date="2026-12-10"] .cal-preview.cal-colored').count()==1
     if engine=='chromium':page.screenshot(path=str(out/f'colors-{width}.png'))
     page.evaluate("document.querySelector('#cal-day-colors [data-color=\"\"]').click()");page.wait_for_timeout(300)
     assert json.loads(page.evaluate("ScholarStorage.getItem('scholar-calendar-days-v1')") or '{}')=={} and 'cal-tinted' not in tile.get_attribute('class')
     # .ics export
     if width<761 and not page.locator('#cal-controls').evaluate("n=>n.classList.contains('cal-sidebar-open')"):page.locator('#cal-controls-toggle').click()
     with page.expect_download() as d:page.locator('#cal-export').click()
     ics=open(d.value.path(),encoding='utf-8').read();assert ics.startswith('BEGIN:VCALENDAR') and '復工訪視' in ics and 'SUMMARY:下午 流病、環職病' in ics and '科會' not in ics,ics[:300]
     assert d.value.suggested_filename=='scholar-calendar.ics'
     assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
     assert not errors,errors;ctx.close();print(engine,width,'next 14 days / search / jump / weekly repeat ×4 / delete series / copy day / day & event colours / .ics export PASS',flush=True)
    b.close()
 finally:server.shutdown()
if __name__=='__main__':main()
