import json,os,threading,http.server,tempfile,pathlib,zipfile,io
from playwright.sync_api import sync_playwright, expect
ROOT=pathlib.Path('code-reader-fable-experiment/work-v4/dist').resolve()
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
 page.wait_for_function('navigator.serviceWorker.controller !== null',timeout=20000)
 res['service_worker']=True
 def analyze(code,lang):
  page.click('#btn-input')
  page.fill('#src-text',code)
  page.select_option('#lang-select',lang)
  page.click('#btn-analyze')
  page.wait_for_selector('#view-reader',state='visible',timeout=30000)
  return page.locator('#rows .row').all_inner_texts()
 for lang,code in [('java','class Stock {\n int count = 3;\n int twice() { return count * 2; }\n}'),('javascript','const arr = [1, 2];\narr.push(8);\nother.clear();'),('python','items = []\nitems.append(4)\nprint(len(items))')]:
  rows=analyze(code,lang)
  res[lang]={'rows':rows,'row_count':len(rows),'expected':len(code.splitlines()),'width_ok':page.evaluate('document.documentElement.scrollWidth <= innerWidth')}
 res['reader_width']=page.evaluate('({viewport:innerWidth,body:document.documentElement.scrollWidth})')
 page.screenshot(path='code-reader-fable-experiment/v4-mobile.png',full_page=True)
 # Only local source input; verify no system script interprets a synthetic payload.
 payload='<img src=x onerror="window.__fableX=1">\n<script>window.__fableX=2</script>'
 rows=analyze(payload,'html')
 res['xss']={'literal_visible':payload.splitlines()[0] in page.locator('#rows').inner_text(),'no_dom_img':page.locator('#rows img').count()==0,'no_execution':page.evaluate('window.__fableX===undefined')}
 # ZIP with imported definition; test file list/search and actual jump.
 z=io.BytesIO()
 with zipfile.ZipFile(z,'w',zipfile.ZIP_DEFLATED) as f:
  f.writestr('src/a.js','import { add } from "./b.js";\nconst result = add(1,2);')
  f.writestr('src/b.js','export function add(a,b) { return a+b; }')
 page.click('#btn-input')
 page.set_input_files('#file-input',{'name':'example.zip','mimeType':'application/zip','buffer':z.getvalue()})
 page.wait_for_selector('#view-reader',state='visible',timeout=30000)
 res['zip_title']=page.locator('#file-title').inner_text();page.click('#btn-files')
 res['files_panel']=page.locator('#panel-body').inner_text()
 page.click('#panel-close')
 page.click('#btn-overview')
 res['overview_panel']=page.locator('#panel-body').inner_text()
 page.click('#panel-close')
 page.click('#btn-search')
 page.locator('#panel-body input[type=search]').fill('add')
 page.get_by_role('button',name='add（関数） src/b.js L1').wait_for(timeout=10000)
 res['search_panel']=page.locator('#panel-body').inner_text()
 page.get_by_role('button',name='add（関数） src/b.js L1').click()
 expect(page.locator('#file-title')).to_have_text('src/b.js')
 res['cross_file_jump']=page.locator('#file-title').inner_text()
 res['jump_row_marked']=page.locator('#L1').get_attribute('class')
 page.select_option('#lang-override','python')
 expect(page.locator('#det-info')).to_contain_text('Python')
 res['manual_override']=page.locator('#det-info').inner_text()
 # verify the two real binding bugs at the rendered UI layer too
 analyze('function repeat() { return 1; }\nfunction outer() {\n  function repeat() { return 2; }\n  return repeat();\n}\nrepeat();','javascript')
 page.locator('#L4').click()
 res['scope_detail']=page.locator('#panel-body').inner_text()
 page.click('#panel-close')
 analyze('def f():\n    return 1\nf = None\nf()','python')
 page.locator('#L4').click()
 res['rebound_detail']=page.locator('#panel-body').inner_text()
 page.click('#panel-close')
 # test offline reload and fresh analysis
 c.set_offline(True);page.reload(wait_until='domcontentloaded')
 page.wait_for_selector('#src-text')
 res['offline_new_analysis']=analyze('def plus(a,b):\n    return a+b\nprint(plus(2,3))','python')
 res['storage']=page.evaluate('async()=>({local:localStorage.length,session:sessionStorage.length,indexed:(await indexedDB.databases()).length,cache:(await caches.keys())})')
 page.reload(wait_until='domcontentloaded');res['source_cleared']=page.input_value('#src-text')==''
 res['external_requests']=external;res['page_errors']=errors
 b.close()
server.shutdown()
print(json.dumps(res,ensure_ascii=False,indent=2))
