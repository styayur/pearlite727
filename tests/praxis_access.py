"""Run WCAG checks against new interactive surfaces. Pass a local axe-core JS path."""
import json,sys
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=sys.argv[1].rstrip('/')+'/'
axe=Path(sys.argv[2]).resolve()
folder=Path(sys.argv[3])
folder.mkdir(parents=True,exist_ok=True)
audit="""async()=>{const r=await axe.run(document,{runOnly:{type:'tag',
values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}});
return {passes:r.passes.length,incomplete:r.incomplete.map(x=>x.id),
violations:r.violations.map(x=>({id:x.id,impact:x.impact,nodes:x.nodes.map(n=>[n.target,n.failureSummary])}))}}"""
with sync_playwright() as p, p.chromium.launch(channel='chrome') as browser:
    results=[]
    for w,lang in [(320,'bi'),(1280,'en'),(390,'zh')]:
        page=browser.new_page(viewport=dict(width=w,height=800),has_touch=w<500,reduced_motion='reduce')
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.goto(base+'?lang='+lang+'#guide/engineering',wait_until='networkidle')
        page.wait_for_selector('#engineering-case')
        page.add_script_tag(path=axe)
        loc=page.locator
        for k in ['engineering','dossier','atlas-1','atlas-4','atlas-11','phase-diagram','pearlite']:
            if k=='engineering':
                loc('#engineering-save').click()
            else:
                page.evaluate('k=>location.hash="guide/"+k',k)
                page.wait_for_selector('article[data-topic="'+k+'"]')
            if k=='dossier':page.wait_for_selector('.ds-scroll')
            if k.startswith('atlas'):
                page.wait_for_selector('.at-topic')
                loc('.at-bar button').nth(2).click()
                formula=loc('.at-equation math').first
                formula.focus()
                expect(formula).to_be_focused()
                page.keyboard.press('Tab')
                expect(loc('.at-equation button').first).to_be_focused()
            if k=='phase-diagram':page.wait_for_selector('.pd-plot svg')
            page.wait_for_timeout(120)
            row=page.evaluate(audit)
            row.update(width=w,lang=lang,chapter=k)
            row['overflow']=loc('article').evaluate('e=>e.scrollWidth-e.clientWidth')
            tree=loc('article').aria_snapshot()
            assert 'heading' in tree and 'link' in tree
            (folder/f'{w}-{k}.txt').write_text(tree,encoding='utf8')
            print(json.dumps([w,k,row['passes'],row['overflow'],[v['id'] for v in row['violations']]]),flush=True)
            results.append(row)
            (folder/'axe.json').write_text(json.dumps(results,indent=2),encoding='utf8')
        page.emulate_media(forced_colors='active')
        loc('.pg-head [data-language]').focus()
        page.keyboard.press('Tab')
        expect(loc('.pg-head [data-close]')).to_be_focused()
        page.screenshot(path=folder/f'{w}-forced.png')
        page.keyboard.press('Escape')
        expect(loc('#reader')).to_be_hidden()
        assert not errors,errors
        page.close()
    assert all(not x['violations'] and x['overflow']<=1 for x in results)
