"""Check app help and the separate Pages source link on a staged or live site."""
from pathlib import Path
import json
import sys
from playwright.sync_api import expect, sync_playwright

base = sys.argv[1].rstrip('/') + '/'
folder = Path(sys.argv[2])
folder.mkdir(exist_ok=True, parents=True)
results = []
with sync_playwright() as pw, pw.chromium.launch(channel='chrome') as browser:
    for w, h, lang in [(1366,768,'zh'), (390,844,'en'), (320,800,'bi'), (755,382,'en')]:
        mobile = w < 500
        page = browser.new_page(viewport=dict(width=w, height=h), has_touch=mobile,
                                reduced_motion='reduce')
        loc = page.locator
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(base+'?lang='+lang, wait_until='domcontentloaded')
        loc('#bench[data-ready=true]').wait_for(timeout=60000)
        source = loc('body>a[href="./source-info.html"]')
        info = loc('#model-info')
        expect(source).to_be_visible()
        expect(source).to_have_attribute('data-source-label', '')
        expect(info).to_be_visible()
        expected = {'zh': '源码', 'en': 'Source', 'bi': '源码 (Source)'}[lang]
        assert source.get_attribute('aria-label')
        for surface in ['bench', 'help', 'inventory']:
            if surface == 'help':
                if mobile:
                    info.tap()
                else:
                    info.focus()
                    page.keyboard.press('Enter')
                expect(loc('article')).to_have_attribute('data-topic', 'boundaries')
                expect(loc('.pg-context')).to_contain_text('Pearlite727')
            if surface == 'inventory':
                page.keyboard.press('Escape')
                expect(info).to_be_focused()
                page.keyboard.press('b')
                expect(loc('#inventory')).to_be_visible()
            expect(source).to_have_text(expected)
            rect = source.bounding_box()
            assert rect['x'] >= 0 and rect['x']+rect['width'] <= w+1
            assert rect['y'] >= 0 and rect['y']+rect['height'] <= h+1
            assert rect['height'] >= 24
            clashes = source.evaluate("""e=>{
                const r=e.getBoundingClientRect();
                const overlap=n=>{const d=n.getBoundingClientRect();
                  return d.right>r.left && d.bottom>r.top && d.left<r.right && d.top<r.bottom};
                return [...document.querySelectorAll('#model-info,#resume-guide,#hint,.pg-body,.inv-panel')]
                  .filter(n=>n.getClientRects().length && overlap(n)).map(n=>n.id||n.className)
            }""")
            page.screenshot(path=folder/f'{w}-{surface}.png')
            results.append(dict(width=w,height=h,lang=lang,surface=surface,source=rect,
                                label=source.inner_text(),overlaps=clashes,errors=errors))
        if mobile:
            page.keyboard.press('Escape')
            for mode in ['laboratory', 'sandbox', 'discovery']:
                loc('#learn-mode').select_option(mode)
                widths = loc('#learn-mode').evaluate("""e=>{
                    const s=getComputedStyle(e), c=document.createElement('canvas').getContext('2d');
                    c.font=s.font;
                    return [c.measureText(e.selectedOptions[0].text).width,
                            e.clientWidth-parseFloat(s.paddingLeft)-parseFloat(s.paddingRight)]
                }""")
                page.screenshot(path=folder/f'{w}-{mode}.png')
                assert widths[0] <= widths[1]+1, (w,mode,widths)
        page.close()
    print(browser.version, len(results), 'surfaces', flush=True)
    (folder/'pages-help.json').write_text(json.dumps(dict(url=base,chrome=browser.version,
        results=results), ensure_ascii=False, indent=2), encoding='utf8')
    failures = [row for row in results if row['errors'] or row['overlaps']]
    assert not failures, failures
