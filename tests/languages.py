"""Run against a served site and record browser/viewport evidence."""
import os
import sys, json
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

url=sys.argv[1].rstrip('/')+'/'
out=Path(sys.argv[2])
out.mkdir(parents=True,exist_ok=True)
with sync_playwright() as pw:
    for name,engine,options in [('chrome',pw.chromium,{'executable_path':os.environ['CHROME_PATH']} if os.getenv('CHROME_PATH') else {'channel':'chrome'}),('firefox',pw.firefox,{}),('webkit',pw.webkit,{'executable_path':os.getenv('WEBKIT_PATH')})]:
        browser=engine.launch(**options)
        page=browser.new_page(viewport=dict(width=320,height=680),has_touch=True)
        errors=[]
        page.set_default_timeout(10000)
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.on('response',lambda res:errors.append([res.url,res.status]) if res.status>=400 else None)
        page.goto(url+'?lang=bi#guide/phase-diagram',wait_until='networkidle')
        expect(page.locator('.pg-readout')).to_contain_text('Cementite')
        expect(page.locator('.pg-article h1')).to_contain_text('沿铁碳相图')
        page.locator('.pd-actions button').nth(3).tap()
        assert page.locator('article').evaluate('e=>e.scrollWidth<=e.clientWidth+1')
        page.screenshot(path=out/(name+'-phase-bi.png'))
        page.locator('.pg-head select').select_option('en')
        expect(page.locator('.pg-readout')).to_have_attribute('data-temperature','726')
        page.keyboard.press('Escape')
        page.goto(url,wait_until='networkidle')
        expect(page.locator('html')).to_have_attribute('lang','en')
        page.keyboard.press('b')
        expect(page.locator('.inventory h2')).to_have_text('Inventory')
        page.locator('header [data-language]').select_option('bi')
        expect(page.locator('.inv-card').first).to_contain_text('Pure iron')
        assert page.locator('.inv-body').evaluate('e=>e.scrollWidth<=e.clientWidth+1')
        page.screenshot(path=out/(name+'-stock-bi.png'))
        page.keyboard.press('Escape')
        page.set_viewport_size(dict(width=1100,height=730))
        page.goto(url+'?lang=en#guide/index',wait_until='networkidle')
        ids=page.locator('.pg-list a').evaluate_all('nodes=>nodes.map(n=>n.dataset.chapter)')
        for key in ids:
            page.locator('.pg-list [data-chapter="'+key+'"]').click()
            text=page.locator('article').inner_text()
            if key == 'phase-diagram':
                expect(page.locator('.pd-bar button').last).to_have_text('中文')
                text=text.replace('中文','',1)
            import re
            assert not re.search('[\u4e00-\u9fff]',text),(key,text[:800])
        assert not errors,errors
        print(json.dumps(dict(engine=name,version=browser.version,chapters=len(ids),errors=errors)),flush=True)
        browser.close()
