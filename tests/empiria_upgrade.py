"""Test upgrade links on a LOCAL packaged server only. URL OUT [engine]."""
import json
import os
import sys
from pathlib import Path
from urllib.parse import urlsplit,parse_qs
from playwright.sync_api import sync_playwright

base=sys.argv[1].rstrip('/')+'/'
assert urlsplit(base).hostname in ('127.0.0.1','localhost','::1')
out=Path(sys.argv[2])
out.mkdir(parents=True,exist_ok=True)
engine=sys.argv[3] if len(sys.argv)>3 else 'chrome'
binary=os.getenv({'chrome':'CHROME_PATH','edge':'PRAXIS_EDGE_PATH','webkit':'WEBKIT_PATH'}.get(engine,''))
rev='a'*40
rows=[]
with sync_playwright() as pw:
    kind='chromium' if engine in ('chrome','edge') else engine
    with getattr(pw,kind).launch(executable_path=binary) as b:
        for sub in ('','index.html?lang=en#guide/atlas-3','?lang=en','research.html?lang=en#datasets'):
            context=b.new_context()
            page=context.new_page()
            errors=[]
            page.on('pageerror',lambda e:errors.append(str(e)))
            page.route('**/version.json*',lambda r:r.fulfill(json={'commit':rev}))
            page.goto(base+sub)
            a=page.locator('#upgrade')
            a.wait_for()
            if sub.startswith('research'):
                page.wait_for_selector('#work[data-ready=datasets]')
                page.locator('#labs a[href="#personal"]').click()
                page.locator('[data-pl=import]').click()
                page.locator('[data-fold=paste] summary').click()
                draft=page.locator('[data-pl=paste]')
                draft.fill('n,mm\n1,0.1')
            elif 'atlas' in sub:
                page.wait_for_selector('.at-topic')
            else:
                page.wait_for_selector('#bench[data-ready]')
            original=page.url
            old=urlsplit(original)
            with context.expect_page() as new:
                a.click()
            nxt=new.value
            nxt.wait_for_load_state('domcontentloaded')
            url=urlsplit(nxt.url)
            query=parse_qs(old.query)
            query['rev']=[rev]
            assert url.fragment==old.fragment and url.path==old.path and parse_qs(url.query)==query
            assert nxt.evaluate('!window.opener') and page.url==original and not errors
            if sub.startswith('research'):
                assert draft.input_value()=='n,mm\n1,0.1'
                assert page.evaluate("!dispatchEvent(new Event('beforeunload',{cancelable:true}))")
            rows.append({'browser':b.version,'from':original,'to':nxt.url,'draftChecked':sub.startswith('research')})
            context.close()
(out/(engine+'.json')).write_text(json.dumps(rows,indent=2))
