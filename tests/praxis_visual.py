"""Paired reading, diagram, materials and control views with independent DPR probes."""
import json, sys, platform
from pathlib import Path
from playwright.sync_api import sync_playwright

url, path = sys.argv[1].rstrip('/')+'/', Path(sys.argv[2])
path.mkdir(exist_ok=True, parents=True)
cases = [(1920,1080),(1536,864),(1366,768),(1280,720),(1024,768),(768,1024),(390,844),(360,800)]
with sync_playwright() as pw:
    chrome = pw.chromium.launch(channel='chrome')
    data = dict(url=url,system=platform.platform(),chrome=chrome.version, samples=[], errors=[])
    for w,h in cases:
        page=chrome.new_page(viewport=dict(width=w,height=h),has_touch=w<=768,reduced_motion='reduce')
        page.on('pageerror',lambda e:data['errors'].append(str(e)))
        for chapter,ready in [('phase-diagram','.pg-readout'),('pearlite','.pg-micro svg'),('measurement','#instrument'),('discover','.lexicon summary')]:
            page.goto(url+'?lang=zh&view='+chapter+'#guide/'+chapter,wait_until='domcontentloaded')
            page.wait_for_selector(ready)
            page.wait_for_function("getComputedStyle(document.querySelector('.pg-guide')).position==='fixed'")
            page.evaluate('document.fonts.ready')
            page.wait_for_timeout(150)
            row=page.evaluate("""()=>{const a=document.querySelector('.pg-article')
              return {w:innerWidth,h:innerHeight,dpr:devicePixelRatio,over:a.scrollWidth-a.clientWidth,
                load:Math.round(performance.now()),body:getComputedStyle(a).fontSize}}""")
            data['samples'].append(dict(chapter=chapter,**row))
            page.screenshot(path=path/f'{w}x{h}-{chapter}.png')
        page.close()
        print(w,h,flush=True)
    # Independent pixel-density probes, fixed viewport. These are NOT browser zoom.
    for ratio in [1,1.25,1.5,2]:
        page=chrome.new_page(viewport=dict(width=1024,height=768),device_scale_factor=ratio)
        page.goto(url+'?lang=en#guide/phase-diagram',wait_until='networkidle')
        page.wait_for_selector('.pd-plot svg')
        page.screenshot(path=path/f'dpr-{ratio}.png')
        data['samples'].append(page.evaluate("""()=>({w:innerWidth,dpr:devicePixelRatio,
          bounds:document.querySelector('.pd-plot svg').getBoundingClientRect().toJSON()})"""))
        page.close()
    (path/'measurements.json').write_text(json.dumps(data,indent=2),encoding='utf8')
    chrome.close()
    assert not data['errors'],data['errors']
