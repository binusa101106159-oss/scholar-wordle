"""計算機 tab: 暴露評估 — 噪音、化學物質、WBGT、腰椎 MDD."""
from pathlib import Path
import argparse,functools,http.server,threading
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
class Quiet(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
def fill(page,path,value):page.locator(f'[data-path="{path}"]').fill(str(value))
def main():
 parser=argparse.ArgumentParser();parser.add_argument('--engines',nargs='+',default=['chromium','firefox','webkit']);parser.add_argument('--shots',default=str(ROOT/'.local/exposure'));args=parser.parse_args()
 server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{server.server_port}/'
 out=Path(args.shots);out.mkdir(parents=True,exist_ok=True)
 try:
  with sync_playwright()as p:
   for engine in args.engines:
    b=getattr(p,engine).launch()
    for width in [1440,390]:
     page=b.new_page(viewport={'width':width,'height':900},service_workers='block');errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.route('https://www.gstatic.com/**',lambda r:r.abort())
     page.goto(base+'#calculator');page.locator('#cl-exposure .ex-app').wait_for()
     # it comes after the 過負荷 calculator
     assert page.evaluate("document.getElementById('cl-overload').nextElementSibling.id")=='cl-exposure'
     o=page.locator('#ex-noise-out')
     fill(page,'noise.0.level',95);fill(page,'noise.0.minutes',240)
     page.locator('[data-add="noise"]').click();fill(page,'noise.1.level',90);fill(page,'noise.1.minutes',240)
     t=o.inner_text();assert '150%' in t and '92.9 dBA' in t and '超出容許暴露劑量' in t and '防音防護具' in t,t
     page.locator('[data-add="noise"]').click();fill(page,'noise.2.level',118);fill(page,'noise.2.minutes',1)
     assert '115 dBA' in o.inner_text()
     page.locator('[data-remove="noise.2"]').click();assert page.locator('[data-path^="noise."][data-path$=".level"]').count()==2
     if engine=='chromium':page.locator('#cl-exposure').screenshot(path=str(out/f'noise-{width}.png'))
     # 化學物質
     page.locator('#ex-tab-chem').click()
     fill(page,'chem.0.name','甲苯');fill(page,'chem.0.pel',100);fill(page,'chem.0.rows.0.c',120);fill(page,'chem.0.rows.0.minutes',120)
     page.locator('[data-add="chem.0.rows"]').click();fill(page,'chem.0.rows.1.c',80);fill(page,'chem.0.rows.1.minutes',240);fill(page,'chem.0.peak',130)
     t=page.locator('[data-chem-out="0"]').inner_text();assert '八小時日時量平均 70 ppm' in t and '比值 0.7' in t and '變量係數 1.25' in t and '超出' in t,t
     page.locator('[data-add="chem"]').click();fill(page,'chem.1.pel',50);fill(page,'chem.1.rows.0.c',30);fill(page,'chem.1.rows.0.minutes',480)
     t=page.locator('#ex-mix-out').inner_text();assert '0.7＋0.6＝1.3' in t and '超出容許濃度' in t,t
     fill(page,'conv.mw',92.14);fill(page,'conv.ppm',100);assert page.locator('[data-path="conv.mg"]').input_value()=='376.8507'
     if engine=='chromium':page.locator('#cl-exposure').screenshot(path=str(out/f'chem-{width}.png'))
     # WBGT
     page.locator('#ex-tab-heat').click()
     fill(page,'heat.rows.0.nwb',25);fill(page,'heat.rows.0.globe',40);fill(page,'heat.rows.0.minutes',60)
     t=page.locator('#ex-heat-out').inner_text();assert '29.5 °C（中度工作）' in t and '50% 休息' in t,t
     page.locator('[data-path="heat.rows.0.sun"]').check();assert '有日曬' in page.locator('#ex-heat-out').inner_text() or '輸入溫度' in page.locator('#ex-heat-out').inner_text()
     fill(page,'heat.rows.0.dry',32);t=page.locator('#ex-heat-out').inner_text();assert '28.7 °C' in t and '25% 休息' in t,t
     page.locator('[data-path="heat.load"]').select_option('heavy');t=page.locator('#ex-heat-out').inner_text();assert '重工作' in t and '50% 休息' in t,t
     # 腰椎 MDD
     page.locator('#ex-tab-mdd').click()
     fill(page,'mdd.rows.0.kg',25);fill(page,'mdd.rows.0.count',400);fill(page,'mdd.rows.0.seconds',3);fill(page,'mdd.years',10)
     assert page.locator('[data-force="0"]').inner_text()=='F 3,675 N'
     t=page.locator('#ex-mdd-out').inner_text();assert '每日累積負荷 6,001 Nh' in t and '超過' in t and '年總劑量 1.32 MNh' in t and '13.2 MNh' in t and '12.5–25' in t and '10 噸' in t,t
     page.locator('[data-path="mdd.sex"]').select_option('female');t=page.locator('#ex-mdd-out').inner_text();assert '女性閾值 3,500' in t and '8.5–17' in t,t
     if engine=='chromium':page.locator('#cl-exposure').screenshot(path=str(out/f'mdd-{width}.png'))
     # state survives a tab switch away and back
     page.locator('#ex-tab-noise').click();assert page.locator('[data-path="noise.1.level"]').input_value()=='90'
     page.locator('[data-reset]').click();assert page.locator('[data-path="noise.0.level"]').input_value()==''
     assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
     assert not errors,errors;page.close();print(engine,width,'noise / chemical + mixture + ppm / WBGT / MDD / reset PASS',flush=True)
    b.close()
 finally:server.shutdown()
if __name__=='__main__':main()
