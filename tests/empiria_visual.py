"""Research workspace, matched viewports and real tab zoom. Pass URL OUT AXE [engines]."""
import json
import os
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
from playwright.sync_api import sync_playwright

base=sys.argv[1].rstrip('/')+'/research.html?lang='
root=Path(sys.argv[2])
root.mkdir(exist_ok=True,parents=True)
axe=sys.argv[3]
cases=[(1920,1080,'zh'),(1536,864,'en'),(1366,768,'zh'),(1280,720,'en'),
       (1024,768,'bi'),(768,1024,'zh'),(430,932,'bi'),(390,844,'en'),(360,800,'bi'),(320,700,'zh')]
labs=['datasets','personal','calibration','metal','fields','reliability']
rows=[];errors=[]

def attend(page):
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('dialog',lambda d:d.accept())
    page.set_default_timeout(20000)

def tab(page,lab):
    page.evaluate('k=>location.hash=k',lab)
    page.locator(f'#work[data-ready="{lab}"]').wait_for()
    if lab=='datasets':page.locator('[data-open-lab=tension]').wait_for()
    if lab=='metal':
        demo=page.locator('[data-metal=demo]')
        if demo.is_visible():demo.click()
        page.locator('[data-metal=remove]:enabled').wait_for()
    page.evaluate('document.fonts.ready')
    page.evaluate('window.scrollTo(0,0)')
    page.wait_for_timeout(90)

def inspect(page,lab,name,version,locale,zoom=None,audit=False):
    geometry=page.evaluate("""()=>{
    const all=s=>[...document.querySelectorAll(s)].filter(e=>e.getClientRects().length);
    const width=innerWidth;
    return {width,height:innerHeight,dpr:devicePixelRatio,over:document.documentElement.scrollWidth-width,
     title:document.title,toolbar:document.querySelector('header').clientHeight,
     plots:all('svg,canvas').filter(e=>e.clientWidth>100).map(e=>[e.clientWidth,e.clientHeight]),
     clipped:all('#lab-head a,#lab-head button').filter(e=>e.scrollWidth>e.clientWidth+2).map(e=>e.id||e.textContent),
     overflowInside:all('table').map(e=>[e.clientWidth,e.parentNode.clientWidth,getComputedStyle(e.parentNode).overflowX]),
     reduced:matchMedia('(prefers-reduced-motion:reduce)').matches, contrast:matchMedia('(forced-colors:active)').matches}
    }""")
    row=dict(engine=name,browser=version,lang=locale,lab=lab,zoom=zoom,**geometry)
    path=root/(name+'-'+str(round(100*zoom))+'pct' if zoom else name)
    path.mkdir(exist_ok=True)
    label=str(row['width'])+'-'+lab
    if zoom or name=='chrome' or row['width'] in [1366,360]:
        page.screenshot(path=path/(label+'.png'),animations='disabled')
    if audit:
        if not page.evaluate('!!window.axe'):page.add_script_tag(path=axe)
        row['axe']=page.evaluate("""async()=>{let r=await axe.run(document,{runOnly:{type:'tag',
        values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}});
        return {version:axe.version,pass:r.passes.length,incomplete:r.incomplete.map(v=>v.id),
         violations:r.violations.map(v=>[v.id,v.nodes.slice(0,4).map(n=>n.target)])}}""")
    if row['over']>1 or row.get('axe',{}).get('violations') or row['clipped']:
        print('REVIEW',name,lab,row['width'],row['over'],row['clipped'],row.get('axe',{}).get('violations'),flush=True)
    rows.append(row)
    (root/'layouts.json').write_text(json.dumps(dict(rows=rows,errors=errors),indent=2,ensure_ascii=False))

def run(browser,name):
    for w,h,lang in cases:
        page=browser.new_page(viewport=dict(width=w,height=h),has_touch=w<=768,reduced_motion='reduce')
        attend(page)
        page.goto(base+lang+'#datasets')
        for lab in labs:
            tab(page,lab)
            inspect(page,lab,name,browser.version,lang,audit=name=='chrome' and w in [1366,360])
            if name=='chrome' and w==1366:
                page.pdf(path=root/('print-'+lab+'.pdf'),format='A4',print_background=True)
                cdp=page.context.new_cdp_session(page)
                cdp.send('Emulation.setEmulatedVisionDeficiency',{'type':'deuteranopia'})
                page.screenshot(path=root/('deuteranopia-'+lab+'.png'))
                cdp.send('Emulation.setEmulatedVisionDeficiency',{'type':'none'})
                cdp.detach()
            if name=='chrome' and w==360:
                page.emulate_media(forced_colors='active')
                page.screenshot(path=root/('contrast-'+lab+'.png'))
                page.emulate_media(forced_colors='none')
        page.locator('#info').press('Enter')
        page.locator('#drawer[open]').wait_for()
        if w in [360,1366]:page.screenshot(path=root/name/(str(w)+'-help.png'))
        page.keyboard.press('Escape')
        page.wait_for_function("document.activeElement.id==='info'")
        page.close()
        print(name,w,len(rows),len(errors),flush=True)

def zoom(pw):
    with TemporaryDirectory() as folder:
        ext=Path(folder)/'zoom'
        ext.mkdir()
        (ext/'manifest.json').write_text(json.dumps(dict(manifest_version=3,name='Tab zoom test',
            version='1.0',background=dict(service_worker='worker.js'))))
        (ext/'worker.js').write_text('chrome.runtime.onInstalled.addListener(()=>{});')
        ctx=pw.chromium.launch_persistent_context(str(Path(folder)/'profile'),no_viewport=True,headless=True,
            executable_path=os.getenv('CHROMIUM_PATH'),channel='chromium',
            args=['--window-size=1536,864','--disable-extensions-except='+str(ext),'--load-extension='+str(ext)])
        pg=ctx.pages[0];attend(pg)
        worker=ctx.service_workers[0] if ctx.service_workers else ctx.wait_for_event('serviceworker')
        pg.goto(base+'bi#datasets')
        for ratio in [1,1.25,1.5,2]:
            scale=worker.evaluate("""async s=>{const [tab]=await chrome.tabs.query({active:true,lastFocusedWindow:true});
                await chrome.tabs.setZoom(tab.id,s);return chrome.tabs.getZoom(tab.id)}""",ratio)
            assert abs(scale-ratio)<.001
            pg.wait_for_timeout(200)
            for lab in labs:
                tab(pg,lab);inspect(pg,lab,'zoom',ctx.browser.version,'bi',scale)
            print('zoom',scale,len(rows),flush=True)
        ctx.close()

with sync_playwright() as p:
    for name in sys.argv[4:] or ['chrome','zoom','edge','firefox','webkit']:
        if name=='zoom':
            zoom(p)
            continue
        engine={'chrome':'chromium','edge':'chromium'}.get(name,name)
        exe=os.getenv({'edge':'PRAXIS_EDGE_PATH'}.get(name,name.upper()+'_PATH'))
        options={'executable_path':exe} if exe else {'channel':name} if name!=engine else {}
        with getattr(p,engine).launch(**options) as browser:run(browser,name)
    failures=[(r['engine'],r['lab'],r['width']) for r in rows if r['over']>1 or r.get('axe',{}).get('violations')]
    assert not failures and not errors,(failures,errors)
