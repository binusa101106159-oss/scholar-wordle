"""自訂 additions: gradient wallpaper, 外觀 (light/auto mode, panel strength, corners, lines, compact), 閱讀, 畫線顏色 and names,
分頁 order / hide / start tab, 我的主題 with share codes, 自動切換, and the uploaded picture following the account."""
from pathlib import Path
import argparse,functools,http.server,json,threading,base64
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
class Quiet(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
JPEG=base64.b64decode('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAAQABABAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACP/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==')
def main():
 parser=argparse.ArgumentParser();parser.add_argument('--engines',nargs='+',default=['chromium','firefox','webkit']);parser.add_argument('--shots',default=str(ROOT/'.local/customize-more'));args=parser.parse_args()
 server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{server.server_port}/'
 out=Path(args.shots);out.mkdir(parents=True,exist_ok=True);img=out/'pic.jpg';img.write_bytes(JPEG)
 try:
  with sync_playwright()as p:
   for engine in args.engines:
    b=getattr(p,engine).launch()
    for width in [1440,390]:
     ctx=b.new_context(viewport={'width':width,'height':900},service_workers='block');page=ctx.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.route('https://www.gstatic.com/**',lambda r:r.abort());page.route('https://fonts.googleapis.com/**',lambda r:r.abort())
     page.clock.install(time='2026-12-09T10:00:00+08:00')  # a Wednesday morning
     page.goto(base+'#wordle');page.wait_for_function('window.ScholarSync&&window.ScholarStorage')
     page.evaluate("ScholarSync.connect({uid:'test'},{commit:async op=>op.next},new Map())");page.wait_for_timeout(200)
     page.evaluate("location.hash='#customize'");page.locator('.cz-card').first.wait_for()
     saved=lambda:json.loads(page.evaluate("ScholarStorage.getItem('scholar-customize-v1')"))
     css=lambda sel,prop:page.evaluate(f"getComputedStyle(document.querySelector({json.dumps(sel)}))[{json.dumps(prop)}]")
     wall=lambda:page.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--wallpaper').trim()")
     # 漸層 wallpaper
     page.get_by_role('radio',name='漸層').click();assert wall()=='linear-gradient(135deg, #0b1a33, #3a0f1a)',wall()
     page.get_by_role('textbox',name='第三色（可空白）色碼').fill('#204060');page.get_by_role('textbox',name='第三色（可空白）色碼').press('Enter')
     ang=page.get_by_role('slider',name='角度');ang.fill('90');ang.dispatch_event('change')
     assert wall()=='linear-gradient(90deg, #0b1a33, #3a0f1a, #204060)',wall();assert saved()['g3']=='#204060' and saved()['gangle']==90
     # 外觀: corners, lines, panel strength, compact
     card=lambda p:css('.cz-card',p)
     r0=float(card('borderTopLeftRadius')[:-2]);pad0=float(card('paddingTop')[:-2])
     s=page.get_by_role('slider',name='圓角');s.fill('0');s.dispatch_event('change');page.wait_for_timeout(100);assert card('borderTopLeftRadius')=='0px'
     s.fill('150');s.dispatch_event('change');page.wait_for_timeout(100);assert abs(float(card('borderTopLeftRadius')[:-2])-r0*1.5)<.1
     s=page.get_by_role('slider',name='線條粗細');s.fill('200');s.dispatch_event('change');page.wait_for_timeout(100);assert card('borderTopWidth')=='2px',card('borderTopWidth')
     g0=page.evaluate("getComputedStyle(document.querySelector('.cz-swatch')).backgroundColor")
     s=page.get_by_role('slider',name='面板濃度');s.fill('200');s.dispatch_event('change');page.wait_for_timeout(100)
     g1=page.evaluate("getComputedStyle(document.querySelector('.cz-swatch')).backgroundColor");assert g0.endswith('0.03)') and g1.endswith('0.06)'),(g0,g1)
     page.get_by_role('switch',name='緊湊模式').click();page.wait_for_timeout(100);assert abs(float(card('paddingTop')[:-2])-pad0*.75)<.1
     # 淺色 and 依時間
     page.get_by_role('radio',name='淺色',exact=True).click();page.wait_for_timeout(150)
     bg=page.evaluate("getComputedStyle(document.body,'::before').backgroundImage");assert 'linear-gradient' in bg
     txt=page.evaluate("getComputedStyle(document.querySelector('.cz-card h2')).color");assert sum(map(int,txt[4:-1].split(',')[:3]))<200,txt
     assert page.evaluate("'light' in document.documentElement.dataset")
     page.get_by_role('radio',name='依時間').click();assert page.evaluate("'light' in document.documentElement.dataset")  # 10:00 is inside 07–19
     assert '現在是淺色' in page.locator('.cz-card:has(> h2:text-is("外觀"))').inner_text()
     page.clock.fast_forward(10*3600*1000);page.wait_for_timeout(200);assert not page.evaluate("'light' in document.documentElement.dataset")  # 20:00
     assert saved()['mode']=='auto'
     page.get_by_role('radio',name='深色').click()
     # 閱讀: writes the readers' shared setting; 法規 follows
     page.get_by_role('radio',name='閱讀字型 明體').click()
     s=page.get_by_role('slider',name='行距');s.fill('2.3');s.dispatch_event('change')
     rd=json.loads(page.evaluate("ScholarStorage.getItem('scholar-reading-v1')"));assert rd['style']['font']=='serif' and rd['style']['lead']==2.3,rd
     page.get_by_role('switch',name='也套用到 AMA、LaDou、Fitness').click();assert 'Noto Serif TC' in page.evaluate("document.getElementById('cz-extra').textContent")
     # 畫線: colour and name reach the 法規 reader
     hx=page.get_by_role('textbox',name='黃色畫線色碼');hx.fill('#ff0000');hx.press('Enter')
     nm=page.get_by_role('textbox',name='黃色畫線名稱');nm.fill('重點');nm.press('Tab')
     assert saved()['hl']=={'yellow':'#ff0000'} and saved()['hlNames']=={'yellow':'重點'}
     # 分頁: move 計算機 up, hide IARC, start at 法規
     ids=lambda:page.evaluate("[...document.querySelectorAll('#scholar-game-tabs>.sg-tab')].filter(t=>!t.hidden).map(t=>t.id)")
     before=ids();i=before.index('game-tab-calculator')
     page.get_by_role('button',name='計算機 上移').click();after=ids();assert after.index('game-tab-calculator')==i-1,after
     assert json.loads(page.evaluate("localStorage.getItem('scholar-tab-order-v1')"))==after
     page.get_by_role('checkbox',name='顯示 IARC').uncheck();assert page.locator('#game-tab-iarc').is_hidden();assert 'game-tab-iarc' in saved()['hiddenTabs']
     assert page.get_by_role('checkbox',name='顯示 自訂').is_disabled()
     page.get_by_role('combobox',name='起始分頁').select_option('laws');assert saved()['start']=='laws'
     # 我的主題: save, share code, import, apply
     page.get_by_role('textbox',name='主題名稱').fill('晨光');page.get_by_role('button',name='儲存目前外觀').click()
     th=saved()['themes'];assert len(th)==1 and th[0]['name']=='晨光' and th[0]['look']['wallpaper']=='gradient' and th[0]['look']['radius']==150
     code=page.evaluate("ScholarCustomize.shareCode(ScholarCustomize.settings.themes[0].look)");assert code.startswith('SCHOLAR-THEME:')
     page.get_by_role('radio',name='純黑').click()
     page.get_by_role('textbox',name='分享碼').fill(code);page.get_by_role('button',name='匯入',exact=True).click();assert len(saved()['themes'])==2
     page.get_by_role('textbox',name='分享碼').fill('nonsense');page.get_by_role('button',name='匯入',exact=True).click();assert '無法辨識' in page.locator('.cz-status').inner_text()
     page.get_by_role('radio',name='晨光').click();assert saved()['wallpaper']=='gradient' and page.get_by_role('radio',name='晨光').get_attribute('aria-checked')=='true'
     # 自動切換: 林野 on weekdays, 紅磚 at weekends; display only, saved look unchanged
     page.get_by_role('radio',name='純黑').click()
     page.get_by_role('switch',name='自動切換主題').click();page.get_by_role('radio',name='平日／週末').click()
     page.get_by_role('combobox',name='平日').select_option('b:wild');page.get_by_role('combobox',name='週末').select_option('b:brick')
     assert wall()=='#13301f',wall();assert saved()['wallpaper']=='black'
     assert '現在套用：林野' in page.locator('.cz-card:has(> h2:text-is("自動切換"))').inner_text()
     page.clock.fast_forward(80*3600*1000);page.wait_for_timeout(200);assert wall()=='#5a1712',wall()  # Saturday
     if engine=='chromium':page.screenshot(path=str(out/f'panel-{width}.png'),full_page=True)
     page.get_by_role('switch',name='自動切換主題').click();assert wall()=='#000000'
     # uploaded picture follows the account
     page.locator('#cz-upload').set_input_files(str(img));page.wait_for_function("document.documentElement.dataset.wallpaper==='image'")
     assert page.evaluate("(ScholarStorage.getItem('scholar-wallpaper-image-v1')||'').startsWith('data:image/jpeg')")
     assert '同步到帳號' in page.locator('.cz-status').inner_text()
     assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
     # reload: start tab, hidden tab, renamed highlight in 法規, picture from the account only
     page.evaluate("localStorage.removeItem('scholar-wallpaper-image')")
     page.goto(base);page.wait_for_function("location.hash==='#laws'");page.locator('#lx-doc').wait_for()
     assert page.locator('#game-tab-iarc').is_hidden()
     assert page.evaluate("ScholarCustomize.hlName('yellow')")=='重點' and 'rgba(255,0,0,.38)' in page.evaluate("document.getElementById('cz-extra').textContent")
     assert not errors,errors;ctx.close();print(engine,width,'gradient / corners / lines / panel strength / compact / light + auto / reading / highlight colour + name / tab order + hide + start / my themes + share code / schedule / picture sync PASS',flush=True)
    b.close()
 finally:server.shutdown()
if __name__=='__main__':main()
