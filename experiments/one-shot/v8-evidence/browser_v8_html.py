import json,os,threading,http.server,tempfile,pathlib,zipfile,io
from playwright.sync_api import sync_playwright, expect
ROOT=pathlib.Path('code-reader-fable-experiment/work-v8/dist').resolve()
class Handler(http.server.SimpleHTTPRequestHandler):
 def __init__(self,*a,**kw):super().__init__(*a,directory=str(ROOT),**kw)
 def log_message(self,*a):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),Handler)
threading.Thread(target=server.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{server.server_port}/'
res={};external=[];errors=[];allrequests=[]
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/tmp/chromium',headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE localhost, EXCLUDE 127.0.0.1'])
 c=b.new_context(viewport={'width':390,'height':844},device_scale_factor=1,is_mobile=True,has_touch=True)
 c.on('request',lambda r: (allrequests.append(r.url),external.append(r.url) if not r.url.startswith(url) and not r.url.startswith('data:') else None))
 page=c.new_page();page.on('pageerror',lambda e:errors.append(str(e)))
 page.goto(url,wait_until='networkidle')
 page.wait_for_function('() => navigator.serviceWorker.controller !== null',timeout=20000)
 res['service_worker']=True
 page.screenshot(path='code-reader-fable-experiment/v8-start-mobile.png',full_page=True)
 def analyze(code,lang):
  page.click('#btn-input')
  page.fill('#src-text',code)
  page.select_option('#lang-select',lang)
  page.click('#btn-analyze')
  page.wait_for_selector('#view-reader',state='visible',timeout=30000)
  return page.locator('#rows .row').all_inner_texts()

 code='<header><nav aria-label="ページ内メニュー">\n<a href="#how">体験の流れ</a>\n</nav></header>\n<main>\n<section id="how"><h2>体験の流れ</h2></section>\n</main>'
 res['menu_rows']=analyze(code,'html')
 page.locator('#L2').click();res['detail']=page.locator('#panel-body').inner_text()
 # exact displayed line link: choose a button whose text includes L5
 buttons=page.locator('#panel-body button').all_text_contents();res['detail_buttons']=buttons
 for item in buttons:
  if 'L5' in item:
   page.get_by_role('button',name=item,exact=True).first.click();break
 res['detail_jump']='hit' in (page.locator('#L5').get_attribute('class') or '')
 page.click('#panel-close') if page.locator('#panel-close').is_visible() else None;page.click('#btn-overview')
 res['overview']=page.locator('#panel-body').inner_text()
 page.screenshot(path='code-reader-fable-experiment/v8-html-overview-mobile.png')
 buttons=page.locator('#panel-body button').all_text_contents();res['overview_buttons']=buttons
 for item in buttons:
  if 'L5' in item:
   page.get_by_role('button',name=item,exact=True).first.click();break
 res['overview_jump']='hit' in (page.locator('#L5').get_attribute('class') or '')
 page.click('#panel-close') if page.locator('#panel-close').is_visible() else None
 z=io.BytesIO()
 with zipfile.ZipFile(z,'w',zipfile.ZIP_DEFLATED) as f:
  f.writestr('index.html','<link rel="stylesheet" href="assets/a.css">\n<script src="assets/a.js"></script>\n<button id="go" class="action">押す</button>\n<link rel="stylesheet" href="missing.css">')
  f.writestr('assets/a.css','#go { color: red; }\n@media(max-width:640px) {.action {color:blue}}')
  f.writestr('assets/a.js','document.getElementById("go").addEventListener("click",()=>console.log("go"));')
 page.click('#btn-input');page.set_input_files('#file-input',{'name':'site.zip','mimeType':'application/zip','buffer':z.getvalue()})
 page.wait_for_selector('#view-reader',state='visible',timeout=30000)
 res['zip_title']=page.locator('#file-title').inner_text()
 page.click('#btn-overview');res['zip_overview']=page.locator('#panel-body').inner_text()
 buttons=page.locator('#panel-body button').all_text_contents();res['zip_buttons']=buttons
 page.get_by_role('button',name='開く',exact=True).first.click()
 page.wait_for_function("() => document.querySelector('#file-title').textContent.includes('assets/a.css')",timeout=10000)
 res['zip_crossfile']=page.locator('#file-title').inner_text()
 page.click('#panel-close') if page.locator('#panel-close').is_visible() else None
 payload='<script>window.__fableX=1; fetch("https://example.invalid/ping");</script>\n<img src="https://example.invalid/asset" onerror="window.__fableX=2">\n<iframe src="https://example.invalid/iframe"></iframe>\n<a href="javascript:alert(1)">危険</a>'
 res['hostile']=analyze(payload,'html')
 res['hostile_no_execution']=page.evaluate('() => window.__fableX===undefined')
 res['hostile_no_dom']=page.locator('#rows img,#rows script,#rows iframe,#rows a').count()==0
 c.set_offline(True);page.reload(wait_until='domcontentloaded');page.wait_for_selector('#src-text')
 res['offline_rows']=analyze('<details>\n<summary>質問</summary>\n</details>','html')
 res['width']=page.evaluate('({viewport:innerWidth,body:document.documentElement.scrollWidth})')
 res['storage']=page.evaluate('async()=>({local:localStorage.length,session:sessionStorage.length,indexed:(await indexedDB.databases()).length})')
 res['external_requests']=external;res['page_errors']=errors
 b.close()
server.shutdown()
print(json.dumps(res,ensure_ascii=False,indent=2))
