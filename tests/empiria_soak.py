"""Repeat a fixed laboratory workload in one renderer, reporting before and after GC."""
import json, os, sys, time
from pathlib import Path
from playwright.sync_api import sync_playwright

base, dest = sys.argv[1:3]
seconds = float(sys.argv[3]) if len(sys.argv)>3 else 1800
period = float(sys.argv[4]) if len(sys.argv)>4 else 20
with sync_playwright() as p, p.chromium.launch(executable_path=os.getenv('CHROME_PATH','/usr/bin/chromium')) as browser, Path(dest).open('x') as out:
    page = browser.new_page(viewport={'width':1366,'height':768},accept_downloads=True)
    page.set_default_timeout(14000)
    page.on('dialog',lambda d:d.accept())
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto(base.rstrip('/')+'/research.html?lang=en#datasets')
    # Playwright's element handles can keep detached elements alive in
    # the DevTools console. Use scalar results in the long-running probe.
    def click(selector):
        page.wait_for_function('q=>!!document.querySelector(q+":enabled,"+q+"[href]")?.getClientRects().length',arg=selector)
        page.evaluate("q=>document.querySelector(q).click()",selector)
    def change(selector,name):
        page.evaluate("([q,v])=>{const e=document.querySelector(q);e.value=v;e.dispatchEvent(new Event('change'))}",[selector,name])
    def wait_for(selector,state='visible'):
        page.wait_for_function("([q,h])=>Boolean(document.querySelector(q)?.getClientRects().length)!==h",arg=[selector,state=='hidden'])
    wait_for('[data-open-lab=tension]')
    cdp=page.context.new_cdp_session(page)
    start=time.monotonic()
    i=0
    def goto(key):
        click(f'#labs a[href="#{key}"]')
        wait_for(f'#work[data-ready="{key}"]')
    def snapshot():
        return {**cdp.send('Runtime.getHeapUsage'),**cdp.send('Memory.getDOMCounters'),
            'canvases':page.locator('canvas').count(),'workers':len(page.workers)}
    while True:
        tick=time.monotonic()
        click('[data-open-lab=tension]')
        click('[data-pl=confirm]')
        wait_for('[data-pl=import]')
        click('[data-pl=report]')
        with page.expect_download() as dl:click('[data-pl=export-json]')
        size=dl.value.path().stat().st_size
        dl.value.delete()
        assert size>500000
        loaded=snapshot()
        change('[data-pl=example]','measure')
        goto('metal')
        for _ in range(2):
            click('[data-metal=demo]')
            wait_for('[data-metal=remove]:enabled')
            page.wait_for_timeout(350)
            click('[data-metal=tab-mask]')
            wait_for('.mt-progress',state='hidden')
            click('[data-metal=threshold]')
            page.wait_for_timeout(100)
            wait_for('.mt-progress',state='hidden')
            wait_for('[data-reading=mask]')
            click('[data-metal=remove]')
        goto('fields')
        click('[data-field-action=play]')
        page.wait_for_timeout(180)
        click('[data-field-action=cancel]')
        goto('calibration')
        change('#cal-model','thermal')
        goto('datasets')
        wait_for('[data-open-lab=tension]')
        page.wait_for_timeout(1200)
        before=snapshot()
        cdp.send('HeapProfiler.collectGarbage')
        after=snapshot()
        elapsed=time.monotonic()-start
        result=dict(cycle=i,elapsed=elapsed,duration=time.monotonic()-tick,browser=browser.version,
                    reportBytes=size,loaded=loaded,before=before,after=after,errors=errors)
        print(json.dumps(result),flush=True,file=out)
        assert not errors and not after['workers'] and not after['canvases'],result
        if elapsed>=seconds:break
        i+=1
        time.sleep(max(0,period-time.monotonic()+tick))
