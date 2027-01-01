"""python tests/t-mech-browser.py http://127.0.0.1:17801/ OUT [chromium|firefox|webkit]"""
from datetime import datetime, timezone
import json
from pathlib import Path
import os
import platform
import sys
from playwright.sync_api import sync_playwright

base=sys.argv[1].rstrip('/')+'/thalassa.html?lang='
out=Path(sys.argv[2]);out.mkdir(parents=True,exist_ok=True)
engine=sys.argv[3] if len(sys.argv)>3 else 'chromium'
errors=[]
workers=[]
results=dict(started=datetime.now(timezone.utc).isoformat(),platform=platform.platform(),engine=engine,errors=errors,
             scenarios={},views=[],lessons=[],workers=workers)
def attach(p):
    p.set_default_timeout(18000)
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('response',lambda r:errors.append([r.url,r.status]) if r.status>=400 else None)
    p.on('worker',lambda w:workers.append(w.url.split('/')[-1]))
def control(k):return page.locator('[data-mech="'+k+'"]')
def number(k):return float(page.locator('[data-result="'+k+'"] strong').inner_text().split()[0])
def ready(kind):
    page.wait_for_selector('[data-solution="'+kind+'"]')
    assert page.locator('.me-lab svg').count()>=1
    assert not page.workers,page.workers
def snap(name):
    page.screenshot(path=out/(name+'.png'),full_page=True)
def inspect(route):
    info=page.evaluate("""()=>{
      const r=document.documentElement;
      return {width:r.clientWidth,layout:r.scrollWidth,height:r.scrollHeight,
        svg:document.querySelectorAll('.me-lab svg').length,locale:document.documentElement.lang};
    }""")
    info['route']=route;results['views'].append(info)
    assert info['width']>=info['layout']-1 and info['svg'],info
def go(route,lang='en'):
    page.goto(base+lang+'#'+route)
    key,sub=route.split('/')
    if key=='read':page.wait_for_selector('[data-mech=example]')
    else:ready(sub)
    inspect(route)
def switch(k,v,kind):
    control(k).select_option(v);ready(kind)
def measure(name):
    results['scenarios'][name]=page.locator('.me-readings').inner_text()
    print(name,flush=True)
def tests():
    go('fem/bar')
    assert abs(number('end')-25000*600/(210000*250))<1e-6
    assert number('stress')==100 and number('left')==-25000
    measure('S10');snap('S10')
    for n in range(1,7):control('next').click()
    control('step').select_option('3')
    assert page.locator('.me-matrix td').count()==4
    control('support').select_option('free')
    page.wait_for_function("document.querySelector('.me-alert').textContent.includes('Singular')")
    snap('diagnostic')
    switch('support','both','bar')
    control('part').click();ready('bar')
    assert 'r0' in page.locator('.me-row').first.inner_text()
    go('fem/beam')
    assert abs(number('deflection')+1000*1200**3/(48*210000*160000))<1e-5 and number('left')==500
    measure('S11-simple');snap('S11')
    switch('support','cantilever','beam')
    assert abs(number('rootMoment')-1200000)<1.
    measure('S11-cantilever')
    switch('support','continuous','beam')
    assert abs(number('balance'))<1e-5
    go('fem/plate')
    coarse=number('coeff')
    control('refine').click();ready('plate')
    control('refine').click();ready('plate')
    assert coarse<number('coeff')<3.2
    control('peak').click()
    assert int(control('index').input_value())>1
    control('trace').click();ready('plate')
    control('step').select_option('2')
    assert page.locator('.me-matrix td').count()>=45
    control('gain').click();control('mesh').click()
    measure('S12');snap('S12')
    control('n').select_option('20')
    page.evaluate("""()=>{
      const btn=k=>document.querySelector('[data-mech='+k+']');
      btn('solve').click();btn('stop').click();
    }""")
    page.wait_for_timeout(220)
    assert 'Cancelled' in page.locator('.me-alert').inner_text() and not page.workers
    switch('n','4','plate')
    switch('shape','notch','plate')
    go('fem/tube','zh')
    assert abs(number('inner')-number('exactInner'))<2.1e-6
    measure('S13');snap('S13')
    switch('fit','1','tube')
    assert number('pi')>0
    go('fem/heat')
    assert abs(number('leftHeat')-number('steady'))<1e-6
    switch('transient','1','heat')
    assert abs(number('balance'))<1e-6
    snap('heat')
    switch('boundary','flux','heat')
    control('flux').fill('-1000000')
    control('solve').click()
    page.wait_for_function("document.querySelector('.me-alert').textContent.includes('absolute zero')")
    go('fem/mode')
    first=number('freq')
    assert abs(first-16.71033)<1e-3
    switch('support','simple','mode')
    assert number('freq')>first and abs(number('freq')-46.9066)<.001
    switch('support','free','mode')
    assert number('rigid')==2
    control('play').click();page.wait_for_timeout(180);control('play').click()
    measure('S14');snap('S14')
    go('stress/spatial')
    old=page.locator('.me-readings strong').first.inner_text()
    control('theta').focus();page.keyboard.press('ArrowRight')
    assert page.locator('.me-readings strong').first.inner_text()!=old
    control('phi').focus();page.keyboard.press('ArrowRight')
    snap('tensor')
    control('part').click();ready('shaft')
    measure('actual stress')
    page.evaluate("location.hash='fem/bar'");ready('bar')
    page.evaluate("location.hash='stress/shaft'");ready('shaft')
    assert ' · r0' in page.locator('.me-lab').inner_text()
    page.locator('aside details summary').last.click()
    # Build actual Research output from its independent personal-experiment engine.
    doc=page.evaluate("""async()=>{
      const {setupFor,analyze,demoRows}=await import('./personal-model.js');
      const [names,...raw]=demoRows('rosette');
      const settings=setupFor('rosette',names);
      const rows=raw.map((cells,i)=>({id:i+1,cells}));
      const result=analyze({names,rows,settings});
      return {settings,result};
    }""")
    control('upload').set_input_files({'name':'gauges.json','mimeType':'application/json','buffer':json.dumps(doc).encode()})
    control('row').fill('3');control('read-report').click();ready('rosette')
    assert abs(float(control('a').input_value())-300)<1e-6
    measure('rosette');snap('rosette')
    origin=page.locator('.me-lab p').filter(has_text='rosette · #').inner_text()
    page.evaluate("location.hash='fem/bar'");ready('bar')
    page.evaluate("location.hash='stress/rosette'");ready('rosette')
    assert origin in page.locator('.me-lab').inner_text()
    control('case').select_option('thermal')
    control('case').select_option('rosette')
    assert page.locator('.me-matrix').nth(2).locator('td').first.inner_text()=='300'
    lessons=page.evaluate("async()=> (await import('./t-mech-book.js')).lessons.map(q=>q.id)")
    assert len(lessons)>=24
    for i,key in enumerate(lessons):
        route='read/'+key
        page.evaluate('r=>location.hash=r',route)
        page.wait_for_function('id=>document.querySelector(".me-lab [data-mech=example]") && document.querySelector("#experiment [data-ready]") && location.hash.endsWith(id)',arg=key)
        control('example').focus()
        page.keyboard.press('ArrowRight')
        text=page.locator('.me-lab output').inner_text()
        assert text and 'NaN' not in text
        inspect(route)
        results['lessons'].append([key,text])
        if i in (1,8,21):snap(key)
with sync_playwright() as pw:
    executable={'chromium':os.getenv('CHROME_PATH','/usr/bin/chromium'),'firefox':os.getenv('FIREFOX_PATH'),'webkit':os.getenv('WEBKIT_PATH')}[engine]
    browser=getattr(pw,engine).launch(executable_path=executable)
    results['browser']=browser.version
    try:
        page=browser.new_page(viewport={'width':1366,'height':768})
        attach(page);tests();page.close()
        for width,lang in [(390,'bi'),(320,'bi'),(320,'zh'),(768,'en')]:
            page=browser.new_page(viewport={'width':width,'height':844},has_touch=True,device_scale_factor=2,reduced_motion='reduce')
            attach(page)
            for route in ('fem/plate','fem/tube','fem/beam','stress/shaft','read/mech-beam'):
                go(route,lang)
                if route=='fem/plate':
                    control('peak').tap()
                    assert int(control('index').input_value())>1
                if width==390:snap('mobile-'+route.split('/')[1])
            page.close()
        assert not errors,errors
        results['passed']=True
    finally:
        results['ended']=datetime.now(timezone.utc).isoformat()
        (out/'result.json').write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n')
        browser.close()
