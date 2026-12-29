"""Bilingual lessons, native equations, plots and export in real engines."""
import json, re, sys
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

url = sys.argv[1].rstrip('/') + '/'
out = Path(sys.argv[2])
out.mkdir(parents=True, exist_ok=True)
with sync_playwright() as pw:
    for name, engine, opts in [('chrome', pw.chromium, {'channel':'chrome'}),
                               ('firefox', pw.firefox, {}), ('webkit', pw.webkit, {})]:
        b = engine.launch(**opts)
        p = b.new_page(viewport={'width':390,'height':844},has_touch=True)
        p.set_default_timeout(12000)
        errors = []
        p.on('pageerror', lambda e:errors.append(str(e)))
        p.on('response', lambda r:errors.append([r.url,r.status]) if r.status>=400 else None)
        p.goto(url+'?lang=en#guide/atlas-1',wait_until='networkidle')
        models = 0
        topics = 0
        for number in range(1,13):
            if number>1:
                p.evaluate("n=>location.hash='#guide/atlas-'+n",number)
            root = p.locator('[data-topic="atlas-'+str(number)+'"] .atlas')
            root.locator('.at-bar button').nth(2).click()
            expect(root.locator('.at-derivation[open] math').first).to_be_visible()
            assert not re.search('[\u4e00-\u9fff]',root.text_content())
            assert root.evaluate('e=>e.scrollWidth<=e.clientWidth+1')
            models += root.locator('math').count()
            topics += root.locator('.at-topic').count()
            if number==3:
                lever=root.locator('[data-model=lever]')
                lever.scroll_into_view_if_needed()
                p.screenshot(path=out/(name+'-lever.png'))
                slider=lever.locator('input')
                slider.press('End')
                expect(lever.locator('output')).to_contain_text('= 1')
                slider.press('Home')
                expect(lever.locator('output')).to_contain_text('= 0')
                p.locator('.pg-head select').select_option('bi')
                expect(lever.locator('output')).to_contain_text('= 0')
                expect(lever).to_contain_text('杠杆定律')
                lever.locator('svg').tap()
                assert .3 < float(slider.input_value()) < .4
                p.locator('.pg-head select').select_option('en')
            if number==12:
                root.locator('.at-cite button').first.tap()
                expect(root.locator('.at-refs')).to_have_attribute('open','')
                with p.expect_download() as transfer:
                    root.locator('.at-refs .at-bar button').nth(1).click()
                path=out/(name+'-bibliography.bib')
                transfer.value.save_as(path)
                assert path.read_text(encoding='utf-8').count('@misc{')>=44
                root.locator('.at-refs li button').nth(1).click()
                assert root.locator('.at-cite button').first.evaluate('e=>e===document.activeElement')
        assert (models,topics)==(25,108)
        assert not errors, errors
        print(json.dumps(dict(engine=name,version=b.version,models=models,topics=topics,errors=errors)),flush=True)
        b.close()
