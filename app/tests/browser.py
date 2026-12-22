import os, subprocess, time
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
        page.locator('#source').fill('a' * (1024*1024+1))
        page.locator('#read').click()
        assert '入力上限' in page.locator('#status').inner_text()
        assert page.locator('#results').is_hidden()
        assert not errors,errors
        assert not external,external
        print('Java/JavaScript/Python offline, ambiguous and unsupported langs, manual override, 390x844 mobile viewport, row mapping, unknown API, XSS-safe text, offline reload + fresh analysis, clear, zero external requests PASS (Chromium, not physical iPhone)')
        browser.close()
finally:
    server.terminate();server.wait()
