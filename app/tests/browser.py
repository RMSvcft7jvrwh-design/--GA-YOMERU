import os, subprocess, time, io, zipfile
from playwright.sync_api import sync_playwright
port=18762
server=subprocess.Popen(['python3','-m','http.server',str(port),'--bind','127.0.0.1','--directory','dist'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
try:
    time.sleep(.6)
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
        ctx=browser.new_context(viewport={'width':390,'height':844})
        page=ctx.new_page()
        errors=[]; external=[]
        page.on('pageerror',lambda e: errors.append(str(e)))
        ctx.on('request',lambda r: external.append(r.url) if not r.url.startswith(f'http://127.0.0.1:{port}/') else None)
        page.goto(f'http://127.0.0.1:{port}/')
        page.locator('#source').fill('class Demo {\n  void f(){\n    mystery("<img src=x onerror=alert(1)>");\n  }\n}\n')
        page.locator('#language').select_option('java')
        page.locator('#read').click()
        page.locator('#rows .row').first.wait_for(timeout=10000)
        assert page.locator('#rows .row').count()==6
        assert '不明' in page.locator('#rows .row').nth(2).inner_text()
        assert page.locator('#rows img').count()==0
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        page.evaluate('navigator.serviceWorker.ready')
        page.wait_for_function('!!navigator.serviceWorker.controller')
        page.screenshot(path='/tmp/code-yomeru-g3-mobile.png')
        ctx.set_offline(True)
        page.reload()
        assert page.locator('#source').input_value()==''
        page.locator('#source').fill('class Offline { void f() { return; } }')
        page.locator('#language').select_option('java')
        page.locator('#read').click()
        page.locator('#rows .row').first.wait_for(timeout=8000)
        assert 'Offline' in page.locator('#rows').inner_text()
        page.locator('#clear').click()
        assert page.locator('#source').input_value()==''
        assert page.locator('#results').is_hidden()
        page.locator('#file').set_input_files({'name':'Local.java','mimeType':'text/plain','buffer':b'class Local { int x = 2; }'})
        page.locator('#read').click()
        page.locator('#rows .row').first.wait_for(timeout=8000)
        assert 'Local' in page.locator('#rows').inner_text()
        # Both extra language parsers are already locally cached.
        page.locator('#source').fill('function total(n) {\n  return mystery(n);\n}\n')
        page.locator('#read').click()
        page.locator('#rows .row').first.wait_for(timeout=8000)
        assert 'JavaScript' in page.locator('#status').inner_text()
        assert '不明' in page.locator('#rows .row').nth(1).inner_text()
        assert page.locator('#rows .row').count()==4
        page.locator('#source').fill('def total(n):\n    return mystery(n)\n')
        page.locator('#read').click()
        page.locator('#rows .row').first.wait_for(timeout=8000)
        assert 'Python' in page.locator('#status').inner_text()
        assert '不明' in page.locator('#rows .row').nth(1).inner_text()
        assert page.locator('#rows .row').count()==3
        page.locator('#source').fill('x = 1')
        page.locator('#read').click()
        assert '判別できません' in page.locator('#status').inner_text()
        page.locator('#language').select_option('python')
        page.locator('#read').click()
        page.locator('#rows .row').first.wait_for(timeout=8000)
        assert '代入' in page.locator('#rows .row').first.inner_text()
        page.locator('#language').select_option('auto')
        page.locator('#source').fill('SELECT * FROM items;')
        page.locator('#read').click()
        assert 'SQL はまだ未対応' in page.locator('#status').inner_text()
        # Offline ZIP open and switch among files after all entries are validated.
        archive=io.BytesIO()
        with zipfile.ZipFile(archive,'w',compression=zipfile.ZIP_DEFLATED) as z:
            z.writestr('A.java','class A { int n = 1; }')
            z.writestr('main.py','def f():\n return 1\n')
            z.writestr('a.js','export function totalCount() {return 1;}')
            z.writestr('b.js','const x = totalCount();')
        page.locator('#file').set_input_files({'name':'example.zip','mimeType':'application/zip','buffer':archive.getvalue()})
        page.locator('#projectFile').wait_for(timeout=8000)
        assert page.locator('#projectFile option').count()==4
        assert page.locator('#source').get_attribute('readonly') is not None
        page.locator('#read').click()
        page.locator('#rows .row').first.wait_for(timeout=8000)
        assert 'Java' in page.locator('#status').inner_text()
        page.locator('#projectFile').select_option('1')
        page.locator('#read').click()
        page.locator('#rows .row').first.wait_for(timeout=8000)
        assert 'Python' in page.locator('#status').inner_text()
        # Local cross-file index: a.js definition and b.js call are name candidates,
        # not falsely claimed to be a resolved import/binding.
        page.locator('#buildIndex').click()
        page.wait_for_function("document.querySelector('#status').textContent.includes('索引を作成しました')")
        page.locator('#query').fill('totalCount')
        page.locator('#find').click()
        assert 'a.js' in page.locator('#matches').inner_text()
        assert 'b.js' in page.locator('#matches').inner_text()
        assert '解決未確定' in page.locator('#matches').inner_text()
        assert '推測' in page.locator('#hints').inner_text()
        page.locator('#query').fill('clear')
        page.locator('#find').click()
        assert 'java.util.List.clear' in page.locator('#apiMatches').inner_text()
        assert '同名候補・未解決' in page.locator('#apiMatches').inner_text()
        page.locator('#query').fill('totalCount')
        page.locator('#find').click()
        assert page.locator('#apiDetails').is_hidden()
        page.locator('#matches li').filter(has_text='a.js:1 関数宣言').first.get_by_role('button',name='開く').first.click()
        page.locator('#rows .row').first.wait_for(timeout=8000)
        assert page.locator('#projectFile').input_value()=='2'
        assert 'totalCount' in page.locator('#rows').inner_text()
        page.locator('#clear').click()
        assert page.locator('#searchPanel').is_hidden()
        assert page.locator('#projectPanel').is_hidden()
        assert page.locator('#source').input_value()==''
        assert page.locator('#source').get_attribute('readonly') is None
        archive=io.BytesIO()
        with zipfile.ZipFile(archive,'w') as z:
            z.writestr('../bad.py','x=1')
        page.locator('#file').set_input_files({'name':'bad.zip','mimeType':'application/zip','buffer':archive.getvalue()})
        page.wait_for_function("document.querySelector('#status').textContent.includes('危険')")
        assert page.locator('#projectPanel').is_hidden()
        page.locator('#source').fill('a' * (1024*1024+1))
        page.locator('#read').click()
        assert '入力上限' in page.locator('#status').inner_text()
        assert page.locator('#results').is_hidden()
        assert not errors,errors
        assert not external,external
        print('ZIP offline, traversal rejection, cross-file candidate index/search/jump and hints, Java/JavaScript/Python offline, ambiguous and unsupported langs, manual override, 390x844 mobile viewport, row mapping, unknown API, XSS-safe text, offline reload + fresh analysis, clear, zero external requests PASS (Chromium, not physical iPhone)')
        browser.close()
finally:
    server.terminate();server.wait()
