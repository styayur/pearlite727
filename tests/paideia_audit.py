"""Pass URL and local path to axe.min.js. No third-party script ships in the app."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import json
import sys

base = sys.argv[1].rstrip('/') + '/'
axe = Path(sys.argv[2]).resolve()
violations = 0
with sync_playwright() as pw:
    with pw.chromium.launch(channel='chrome') as browser:
        for width, lang in [(320, 'bi'), (1200, 'en')]:
            page = browser.new_page(viewport=dict(width=width, height=780), has_touch=width<400)
            page.goto(base+'?lang='+lang)
            page.wait_for_selector('#bench[data-ready=true]')
            page.add_script_tag(path=axe)
            for key in ['bench','discover','phase-diagram','praxis','measurement','fits','geometry','precision']:
                if key != 'bench':
                    page.evaluate("k=>location.hash='guide/'+k",key)
                    page.wait_for_selector('article h1')
                result = page.evaluate("""async()=>{const r=await axe.run(document,{
                  runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}})
                  return r.violations.map(v=>[v.id,v.impact,v.nodes.map(n=>n.target)])}""")
                print(json.dumps([width,lang,key,result]),flush=True)
                violations += len(result)
                if key == 'discover':
                    page.locator('article input[type=search]').fill('<img src=x onerror=window.testMarker=1>')
                    assert not page.evaluate('Boolean(window.testMarker || document.querySelector(".lexicon img"))')
                if key != 'bench':
                    page.keyboard.press('Escape')
                    page.wait_for_selector('article', state='detached')
            page.close()
if violations:
    raise AssertionError(f'{violations} page/rule combinations failed')
