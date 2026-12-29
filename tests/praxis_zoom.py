"""Real tab zoom via Chromium's local extension API, no OS display changes."""
from pathlib import Path
from tempfile import TemporaryDirectory
from playwright.sync_api import sync_playwright
import sys,json,base64

base=sys.argv[1].rstrip('/')+'/'
out=Path(sys.argv[2])
out.mkdir(parents=True,exist_ok=True)
with sync_playwright() as pw, TemporaryDirectory() as tmp:
    folder=Path(tmp)/'zoom'
    folder.mkdir()
    (folder/'manifest.json').write_text(json.dumps(dict(manifest_version=3,name='Tab zoom test',
        version='1.0',background=dict(service_worker='worker.js'))))
    (folder/'worker.js').write_text('chrome.runtime.onInstalled.addListener(()=>{});')
    ctx=pw.chromium.launch_persistent_context(str(Path(tmp)/'browser'),channel='chromium',headless=True,
        viewport=None,no_viewport=True,args=['--window-size=1536,864','--disable-extensions-except='+str(folder),
                      '--load-extension='+str(folder)])
    page=ctx.pages[0]
    worker=ctx.service_workers[0] if ctx.service_workers else ctx.wait_for_event('serviceworker')
    page.goto(base+'?lang=en#guide/phase-diagram',wait_until='networkidle')
    page.wait_for_selector('.pd-plot svg')
    for ratio in [1,1.25,1.5,2]:
        actual=worker.evaluate("""async scale=>{
          const [tab]=await chrome.tabs.query({active:true,lastFocusedWindow:true});
          await chrome.tabs.setZoom(tab.id,scale);
          return chrome.tabs.getZoom(tab.id);
        }""",ratio)
        page.wait_for_timeout(250)
        stats=page.evaluate("""()=>({width:innerWidth,height:innerHeight,dpr:devicePixelRatio,visual:visualViewport.scale,
          overflow:document.querySelector('article').scrollWidth-document.querySelector('article').clientWidth})""")
        # With tab zoom, a CSS viewport clip would crop the physical screenshot.
        cdp=ctx.new_cdp_session(page)
        frame=cdp.send('Page.captureScreenshot',{'format':'png','fromSurface':True})
        (out/f'zoom-{round(ratio*100)}.png').write_bytes(base64.b64decode(frame['data']))
        cdp.detach()
        print(json.dumps(dict(zoom=actual,engine=ctx.browser.version,**stats)),flush=True)
        assert abs(actual-ratio)<.001 and stats['overflow']<=1
    ctx.close()
