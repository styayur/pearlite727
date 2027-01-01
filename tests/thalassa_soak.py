"""Soak the shipping route handlers and worker across labs. One NDJSON line per sample."""
import sys, time, json, os, platform
from pathlib import Path
from playwright.sync_api import sync_playwright

url, output, duration, pause = sys.argv[1:5]
routes = ['materials','bearing','fem/plate','shaft','diesel','drawing','failure/F6','evidence',
          'stress/rosette','fits','flow/propeller','fem/mode','read/mat-gibbs','voyage']
path = Path(output)
path.parent.mkdir(parents=True,exist_ok=True)
with sync_playwright() as pw, pw.chromium.launch(executable_path=os.getenv('CHROME_PATH')) as browser, path.open('w') as log:
    errors = []
    page = browser.new_page(viewport={'width':1366,'height':768})
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.on('response',lambda r: errors.append([r.status,r.url]) if r.status>=400 else None)
    channel = page.context.new_cdp_session(page)
    channel.send('Performance.enable')
    def write(row):
        log.write(json.dumps(row)+'\n')
        log.flush()
    write(dict(browser=browser.version,platform=platform.platform(),url=url,seconds=float(duration),period=float(pause)))
    t0 = time.monotonic()
    page.goto(url.rstrip('/')+'/thalassa.html?lang=bi#'+routes[0])
    i = 0
    while True:
        route = routes[i%len(routes)]
        start = time.monotonic()
        if i:
            page.evaluate('(r)=>location.hash=r',route)
        part = route.split('/')[0]
        selector = '[data-lab='+('courses' if part=='read' else part)+'][data-ready]'
        if part=='fem':
            selector += '[data-solution='+route.split('/')[1]+']'
        page.locator(selector).wait_for()
        ready = round((time.monotonic()-start)*1000,3)
        if i%3==0:
            page.locator('#info').click()
            page.keyboard.press('Escape')
        if i%len(routes)==len(routes)-1:
            channel.send('HeapProfiler.collectGarbage')
        metrics = {v['name']:v['value'] for v in channel.send('Performance.getMetrics')['metrics']
                   if v['name'] in ['JSHeapUsedSize','JSHeapTotalSize','Nodes','Documents','JSEventListeners','TaskDuration']}
        elapsed = round(time.monotonic()-t0,3)
        write(dict(elapsed=elapsed,route=route,ready_ms=ready,workers=len(page.workers),errors=errors[:12],
                   collected=i%len(routes)==len(routes)-1,**metrics))
        if elapsed>=float(duration):
            break
        time.sleep(max(0,float(pause)+start-time.monotonic()))
        i+=1
    print(browser.version,elapsed,i+1,'samples',len(errors),'errors')
    assert not errors,errors[:10]
