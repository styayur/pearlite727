"""Live Technē geometry workflows. Re-run against either dist or a release build."""
from argparse import ArgumentParser
import json
import os
from pathlib import Path
import time
from playwright.sync_api import sync_playwright

VIEWPORTS = [(1920,1080),(1536,864),(1366,768),(1280,720),(1024,768),
             (768,1024),(430,932),(390,844),(360,800),(320,700)]


def run(page, url, out, results, full):
    page.set_default_timeout(15000)
    page.on('pageerror',lambda e:results['errors'].append(str(e)))
    page.on('console',lambda m:results['console'].append(m.text) if m.type=='error' else None)
    page.goto(url.rstrip('/')+'/techne.html?lang=bi#design')
    page.wait_for_selector('body[data-ready=design]')
    def node(name):
        return page.locator('[data-geo="'+name+'"]')
    def idle():
        page.evaluate('()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())))')
    def capture(tag):
        idle()
        page.screenshot(path=out/(tag+'.png'))
    def open_details(name):
        if not node(name).evaluate('e=>e.open'):
            node(name).locator(':scope > summary').click()
    def result():
        return node('result').text_content()
    for lang in ['bi','zh','en']:
        page.locator('#locale').select_option(lang)
        page.wait_for_selector('[data-geo=canvas][data-view=iso]')
        for w,h in VIEWPORTS:
            page.set_viewport_size(dict(width=w,height=h))
            idle()
            problems=page.evaluate("""()=>{
              const menus=[...document.querySelectorAll('.geo-view select,.geo-design select')];
              const c=document.createElement('canvas').getContext('2d');
              const errors=[];
              for(const s of menus.filter(s=>s.clientWidth&&s.selectedOptions.length)){
                const style=getComputedStyle(s);
                c.font=style.fontSize+' '+style.fontFamily;
                const width=s.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight);
                if(c.measureText(s.selectedOptions[0].text).width>width+1)errors.push(s.dataset.geo);
              }
              if(document.documentElement.scrollWidth>innerWidth)errors.push('page width');
              const canvas=document.querySelector('[data-geo=canvas]');
              if(canvas.clientHeight<115||!canvas.width)errors.push('canvas size');
              return errors;
            }""")
            results['layouts'].append(dict(lang=lang,width=w,height=h,problems=problems))
            if lang=='bi' and w in (1366,390,320):
                capture('after-'+str(w))
    page.set_viewport_size(dict(width=1366,height=768))
    page.locator('#locale').select_option('bi')
    page.wait_for_selector('[data-geo=canvas][data-view=iso]')
    canvas=node('canvas')
    node('plus').tap()
    idle()
    assert node('reset').text_content()=='125%'
    node('reset').tap()
    results['touchZoom']=True
    canvas.focus()
    before=canvas.screenshot()
    canvas.press('ArrowDown')
    idle()
    assert before!=canvas.screenshot()
    canvas.press('Home')
    rect=canvas.bounding_box()
    x,y=rect['x']+rect['width']/2,rect['y']+rect['height']/2
    page.mouse.move(x,y)
    start=time.perf_counter()
    page.mouse.down()
    page.mouse.move(x+60,y-30,steps=25)
    page.mouse.up()
    idle()
    results['drag25ms']=(time.perf_counter()-start)*1000
    assert before!=canvas.screenshot()
    canvas.press('Home')
    for key in ['front','top','side','section','iso']:
        node('views').select_option(key)
        page.wait_for_selector('[data-view='+key+']')
        capture(key)
    node('plus').click()
    idle()
    assert node('reset').text_content()=='125%'
    node('reset').click()
    node('template').select_option('revolve')
    node('sketch-panel').locator('summary').last.click()
    node('erase').click()
    node('entity').select_option('contour')
    node('coords').fill('0,10; 30,10; 30,13; 80,13')
    node('append').click()
    assert 'DOF 8' in node('dof').text_content()
    for k,i,n in [('x',0,0),('y',0,10),('horizontal',0,None),('length',0,30),
                  ('vertical',1,None),('length',1,3),('horizontal',2,None),('length',2,50)]:
        node('relation').select_option(k)
        node('a').fill('0')
        node('edge').fill(str(i))
        if n is not None:
            node('value').fill(str(n))
        node('constrain').click()
        assert not node('sketch-error').is_visible(),node('sketch-error').text_content()
    assert 'DOF 0' in node('dof').text_content()
    v0=result()
    node('constraint').select_option('3')
    node('value').fill('40')
    node('modify').click()
    v1=result()
    assert v1!=v0 and node('source').input_value()=='preview'
    node('undo').click()
    assert result()==v0
    node('redo').click()
    assert result()==v1
    node('constraint').select_option('3')
    node('constrain').click()
    assert 'Over-constrained' in node('sketch-error').text_content()
    node('value').fill('45')
    node('constrain').click()
    conflict=node('sketch-error').text_content()
    assert 'Conflicting' in conflict and result()==v1
    capture('S04')
    results['S04']=dict(error=conflict,retained=result())
    node('value').fill('40')
    node('modify').click()
    assert not node('sketch-error').is_visible()
    capture('S03')
    node('design').click()
    page.wait_for_function('document.getElementById("identity").textContent.includes("r1")')
    assert result()==v1 and '80 mm' in page.locator('#readings').text_content()
    node('source').select_option('design')
    node('views').select_option('section')
    idle()
    assert 'x 45' in page.locator('.geo-probe output').text_content()
    results['S03']=dict(initial=v0,target=v1,readout=page.locator('.geo-probe output').text_content(),
                        actual=page.locator('#readings').text_content())
    capture('section-rebuilt')
    if full:
        open_details('export')
        node('export-source').select_option('design')
        for ext in ['svg','dxf','stl']:
            with page.expect_download() as download:
                node(ext).click()
            destination=out/('S03.'+ext)
            download.value.save_as(destination)
            results[ext]=destination.stat().st_size
        page.set_viewport_size(dict(width=390,height=844))
        node('views').select_option('iso')
        for key in ['shaft','stepped','sleeve','blind','bearing','gear','base','extrude','flange']:
            node('template').select_option(key)
            idle()
            page.wait_for_selector('.geo-busy',state='hidden')
            assert not node('error').is_visible(),[key,node('error').text_content()]
            page.evaluate('window.scrollTo(0,0)')
            capture('mobile-'+key)
        open_details('features')
        node('operation').select_option('array')
        node('add-feature').click()
        assert not node('error').is_visible()
        node('views').select_option('side')
        page.evaluate('window.scrollTo(0,0)')
        capture('flange-holes')
        open_details('new')
        node('stock').select_option('exact')
        node('create').click()
        page.wait_for_function('document.querySelectorAll("#part option").length===2')
        assert node('template').input_value()=='flange'
        results['new']=page.locator('#readings').text_content()
    assert not page.locator('#warning').is_visible(),page.locator('#warning').text_content()
    assert not results['errors'] and not any(r['problems'] for r in results['layouts'])


def main():
    parser=ArgumentParser()
    parser.add_argument('url')
    parser.add_argument('out',type=Path)
    parser.add_argument('--browser',choices=['chromium','firefox','webkit','edge'],default='chromium')
    parser.add_argument('--full',action='store_true')
    parser.add_argument('--dpi',type=float,default=1)
    args=parser.parse_args()
    args.out.mkdir(parents=True,exist_ok=True)
    name=args.browser
    path=os.getenv('PRAXIS_EDGE_PATH' if name=='edge' else name.upper()+'_PATH')
    options=dict(executable_path=path) if path else (dict(channel='msedge') if name=='edge' else {})
    with sync_playwright() as pw:
        browser=getattr(pw,'chromium' if name=='edge' else name).launch(headless=True,**options)
        page=browser.new_page(device_scale_factor=args.dpi,has_touch=True,reduced_motion='reduce')
        results=dict(browser=name,version=browser.version,url=args.url,dpi=args.dpi,errors=[],console=[],layouts=[])
        try:
            run(page,args.url,args.out,results,args.full)
            results['pass']=True
        except Exception as e:
            results['pass']=False
            results['failure']=str(e)
            page.screenshot(path=args.out/'failure.png')
            raise
        finally:
            (args.out/'workflow.json').write_text(json.dumps(results,ensure_ascii=False,indent=2),encoding='utf8')
            browser.close()

if __name__=='__main__':
    main()
