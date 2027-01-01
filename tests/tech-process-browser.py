"""Run against an already-served Web ZIP. Usage: python tests/tech-process-browser.py URL OUT"""
import json
import os
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

URL=sys.argv[1].rstrip('/')+'/techne.html?lang=bi#process'
OUT=Path(sys.argv[2])
OUT.mkdir(parents=True,exist_ok=True)
errors=[]
records=[]
def probes(p,name,capture=False):
    p.wait_for_timeout(100)
    result=p.evaluate("""()=>({
        w:innerWidth,h:innerHeight,dpr:devicePixelRatio,
        overflow:document.documentElement.scrollWidth-innerWidth,
        controls:[...document.querySelectorAll('.tp-root :is(input,select,summary,button,label,dl,dd)')]
          .filter(x=>x.getBoundingClientRect().width>0&&x.getBoundingClientRect().right>innerWidth+1)
          .map(x=>x.textContent),
        identity:document.querySelector('#identity').textContent,
        readings:document.querySelector('#readings').innerText,
        warning:document.querySelector('#warning').innerText,
        panel:document.querySelector('.tp-root').innerText,
        pixels:[...document.querySelectorAll('.tp-root canvas')].map(c=>[c.width,c.height])
    })""")
    result['case']=name
    records.append(result)
    if capture:p.screenshot(path=str(OUT/(name+'.png')),full_page=True)
    assert result['overflow']<2 and not result['controls'] and not result['warning'],result
def action(p,name):
    p.locator('[data-action='+name+']').first.click()
def goto(p,tab):
    p.locator('[data-tab='+tab+']').click()
    p.wait_for_selector('body[data-ready='+tab+']')
def ready(p):
    p.wait_for_selector('[data-process=apply]:enabled')
def choice(p,name):
    p.locator('[data-process=type]').select_option(name)
def edit(p,name,value):
    p.locator('[data-process='+name+']').fill(str(value))
def apply(p):
    old=p.locator('#identity').inner_text()
    ready(p)
    p.locator('[data-process=apply]').click()
    p.wait_for_function("before=>document.querySelector('#identity').textContent!==before",arg=old)
    p.wait_for_selector('body[data-ready=process]')
def generated(p):
    p.wait_for_selector('[data-structure=field]:visible')
    p.wait_for_selector('.tp-root progress',state='hidden')
def exercise(p):
    p.goto(URL)
    ready(p)
    probes(p,'01-rough-preview',True)
    edit(p,'diameter',31)
    p.wait_for_selector('.tp-root .tech-risk:visible')
    assert p.locator('[data-process=apply]').is_disabled()
    assert 'r0' in p.locator('#identity').inner_text()
    edit(p,'diameter',20.4)
    ready(p)
    p.locator('.tp-root summary').first.click()
    edit(p,'rpm',800)
    edit(p,'kc',1800)
    apply(p)
    assert '20.4' in p.locator('#readings').inner_text()
    choice(p,'finish')
    edit(p,'diameter',20)
    apply(p)
    probes(p,'02-finished',True)
    choice(p,'harden')
    edit(p,'depth',.8)
    apply(p)
    goto(p,'structure')
    generated(p)
    p.locator('[data-structure=compare]').check()
    generated(p)
    p.locator('[data-structure=depth]').focus()
    p.keyboard.press('Home')
    generated(p)
    assert p.locator('[data-structure=depth]').input_value()=='0'
    a=p.locator('[data-structure=field]').evaluate('c=>c.toDataURL()')
    b=p.locator('[data-structure=before]').evaluate('c=>c.toDataURL()')
    assert a!=b
    probes(p,'03-case-surface',True)
    p.locator('[data-structure=depth]').press('End')
    generated(p)
    assert p.locator('[data-structure=field]').evaluate('c=>c.toDataURL()')!=a
    probes(p,'04-core',True)
    goto(p,'missions')
    p.locator('#mission').select_option('3')
    action(p,'make')
    p.wait_for_selector('[data-outcome=pass]')
    goto(p,'structure')
    generated(p)
    probes(p,'05-liner',True)
    goto(p,'store')
    p.locator('[data-field=shape]').select_option('block')
    p.locator('[data-field=material]').select_option('medium')
    action(p,'stock')
    p.wait_for_selector('body[data-ready=design]')
    goto(p,'process')
    for name in ['weld','roll','slot','pocket','spot']:
        choice(p,name);ready(p)
        if name in ['weld','pocket']:probes(p,'06-'+name,True)
    choice(p,'pocket');apply(p)
    choice(p,'spot')
    edit(p,'x0',40)
    apply(p)
    probes(p,'07-milled',True)
    goto(p,'structure')
    p.locator('[data-structure=location]').fill('0.5')
    p.wait_for_selector('.tp-root .tech-risk')
    p.locator('[data-structure=location]').fill('0.1')
    generated(p)
    probes(p,'08-milled-section')
    for width,height in [(320,700),(360,800),(390,844),(430,932),(768,1024),(1024,768),(1280,720),(1366,768),(1536,864),(1920,1080)]:
        p.set_viewport_size(dict(width=width,height=height))
        goto(p,'process')
        choice(p,'weld')
        for lang in ['zh','en','bi']:
            p.locator('#locale').select_option(lang)
            p.wait_for_selector('.tp-root')
            probes(p,'layout-'+lang+'-'+str(width),lang=='bi' and width in (320,390,768))
    print(len(records),'samples',len(errors),'errors')
with sync_playwright() as pw:
    engine=os.environ.get('ENGINE','chromium')
    kwargs={'executable_path':os.environ.get('CHROME_PATH','/usr/bin/chromium')} if engine=='chromium' else {}
    with getattr(pw,engine).launch(**kwargs) as browser:
        page=browser.new_page(viewport=dict(width=1366,height=768),device_scale_factor=float(os.getenv('DPR',1)))
        page.set_default_timeout(20000)
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.on('response',lambda r:errors.append([r.status,r.url]) if r.status>=400 else None)
        try:
            exercise(page)
            assert not errors,errors
        except Exception:
            page.screenshot(path=str(OUT/'failed.png'),full_page=True)
            print(page.locator('#warning').inner_text(),errors)
            raise
        finally:
            (OUT/'samples.json').write_text(json.dumps(dict(engine=engine,browser=browser.version,errors=errors,samples=records),indent=2,ensure_ascii=False))
