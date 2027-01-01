"""Thalassa S04–S09 and drawing exports. Invoke with URL and a fresh evidence directory.

Requires Playwright. Install ezdxf and pymupdf for independent DXF/PDF checks.
Use CHROMIUM_PATH, EDGE_PATH, CHROME_PATH or WEBKIT_PATH for local binaries.
"""
import argparse
import base64
import json
import os
from pathlib import Path
import traceback
from xml.etree import ElementTree

from playwright.sync_api import sync_playwright


def run(page, base, dest, log, pdf, exports):
    page.set_default_timeout(12000)
    def field(key):
        return page.locator('[data-draft="%s"]' % key)
    def read(key):
        return field(key).inner_text()
    def select(key, value):
        field(key).select_option(str(value))
    def click(key):
        field(key).click()
    def fill(key, value):
        field(key).fill(str(value))
    def capture(title):
        page.screenshot(path=dest / (title + '.png'), full_page=True)
    def go(key):
        if page.url.split('#')[-1] != key:
            prev = page.locator('#experiment > [data-lab]').element_handle()
            page.evaluate('key=>{location.hash=key}', key)
            prev.wait_for_element_state('hidden')
        page.locator('#experiment [data-ready]').wait_for()
        page.evaluate('()=>document.fonts.ready.then(()=>true)')
    def hover(node):
        # An axis-aligned SVG line has a zero-area bounding rect in Playwright.
        # Use the real pointer at its screen centre and verify the picking result.
        x,y = node.evaluate("""n=>{
            n.scrollIntoView({block:'center'})
            const {x,y,width,height}=n.getBoundingClientRect()
            return [x+width/2,y+height/2]
        }""")
        page.mouse.move(x, y)
        return x,y
    def drag(node, dx, dy):
        x,y = hover(node)
        page.mouse.down()
        page.mouse.move(x + dx, y + dy, steps=8)
        page.mouse.up()
    page.goto(base.rstrip('/') + '/thalassa.html?lang=en#fits')
    field('fit-result').wait_for()
    # Produce an actual two-part archive, crossing the public ZIP import boundary.
    raw = page.evaluate("""async()=>{
        const {makePart,freshProject,material}=await import('./tech-project.js');
        const {cylinder}=await import('./tech-geometry.js');
        const {pack}=await import('./t-archive.js');
        const project=freshProject('R3 · shaft + bush');
        const sleeve=makePart({name:'B02',actual:cylinder(46,50.01,30.012),
          design:cylinder(46,50,30),material:material('bronze')});
        project.parts.push(sleeve);
        const file=await pack({project,labs:{},reports:[],sleeve:sleeve.id});
        return await new Promise(resolve=>{
          const reader=new FileReader();reader.onload=()=>resolve(reader.result.split(',')[1]);
          reader.readAsDataURL(file);
        });
    }""")
    fixture = dest / 'two-parts.zip'
    fixture.write_bytes(base64.b64decode(raw))
    page.locator('#logbook').click()
    page.locator('#open-project').set_input_files(fixture)
    page.locator('[data-action=accept]').click()
    click('pair')
    assert field('D').input_value() == '30'
    assert 'B02' in read('source') and '+12 µm' in read('fit-table'), read('fit-table')
    initial = read('fit-result')
    assert '+34 µm' in initial and '+0' in initial
    drag(page.locator('[data-grip=shaft] rect').first, 0, -32)
    delta = float(field('es').input_value())
    assert 0 < delta < 21 and 'Transition' in read('fit-result'), (delta, read('fit-result'))
    page.locator('[data-grip=shaft]').press('ArrowUp')
    assert float(field('es').input_value()) == delta + 1
    assert '+12 µm' in read('fit-table')  # physical sizes have not moved
    select('grade', 'tight')
    assert 'Interference' in read('fit-result')
    select('grade', 'H7h6')
    field('tm').evaluate('n=>n.closest("details").open=true')
    fill('tm', 100)
    assert '-16.8 µm' in read('fit-table'), read('fit-table')
    log['S04'] = dict(initial=initial, drag_um=delta, hot=read('assembly'), limits=read('fit-table'))
    capture('S04-pair')
    fill('EI', 22)
    assert field('to-shaft').is_disabled()
    fill('EI', 0)
    click('to-shaft')
    field('sheet').wait_for()
    assert page.get_by_role('region',name='Engineering drawing, magnify and pan').is_visible()
    assert 'A01' in read('identity') and '-0.013' in field('sheet').text_content()
    go('fits/chain')
    assert '+0.09' in read('chain-result') and '+0.3' in read('chain-result')
    click('actual-chain')
    field('rss').check()
    assert field('actual-1').is_disabled() and field('actual-1').input_value() == '50.01'
    assert '+0.17 mm' in read('chain-result'), read('chain-result')
    assert 'Statistical interval' in page.locator('#experiment').inner_text()
    log['S05'] = read('chain-result')
    capture('S05-chain')
    fill('plus-2', '')
    assert read('chain-result')=='—'
    fill('plus-2', .04)
    assert '+0.17 mm' in read('chain-result')
    go('fits/gauge')
    fill('samples', '25')
    assert read('error') and not field('decision').count()
    fill('samples', '25.00 25.001 25.002')
    assert read('decision')=='Accept'
    go('fits/frame')
    assert page.get_by_role('group',name='Position',exact=True).is_visible()
    assert '34.928 / 40' in read('frame-result')
    fill('dx', 25)
    assert 'dr-danger' in field('frame-result').get_attribute('class')
    select('modifier', 'M')
    assert '/ 60' in read('frame-result') and 'Within' in read('frame-result')
    assert field('zone').locator('circle').count() >= 18
    log['S06'] = dict(frame=read('callout'), result=read('frame-result'))
    capture('S06-zone')
    select('standard', 'asme')
    assert field('modifier').is_disabled()
    select('standard', 'iso')
    for kind in ('round','cylinder','line','flat','parallel','perp','runout','total','position'):
        select('kind', kind)
        assert read('frame-result') and not read('error')
    click('measure')
    assert 'A01' in read('frame-source')
    select('feature', 'bore')
    assert 'Simulated size' in read('frame-source')
    select('feature', 'shaft')
    fill('size', 24.98)
    select('modifier', 'M')
    go('drawing/frame')
    click('from-frame')
    assert field('modifier').input_value() == 'M'
    click('read-frame')
    assert 'ISO 1101:2017' in read('detail')
    assert 'ISO 1101:2017' in field('sheet').text_content()
    capture('S06-frame')
    field('add-frame').uncheck()
    click('use-sleeve')
    assert 'B02' in read('identity') and '30.012' in read('check')
    go('drawing/views')
    select('template', 'sleeve')
    fill('d-0-0', 12)
    assert 'Conflicting total' in read('check')
    click('generate')
    assert 'does not match' in read('error')
    click('derive')
    click('generate')
    assert 'ΣL = 54 mm' in read('dimensions')
    select('information', 'outline')
    click('generate')
    assert 'ambiguous' in read('error')
    fill('assumed-bore', 16)
    click('candidate-1')
    assert '/ 16 mm' in read('check')
    click('generate')
    for side in ('plan', 'left', 'front'):
        assert field('sheet').locator('[data-view='+side+']').count() > 3
    assert field('solid').evaluate('n=>n.width*n.height') > 5000
    before = field('solid').evaluate('n=>n.toDataURL().length')
    field('solid').press('Enter')
    assert field('face').input_value() != 'f0'
    field('solid').press('ArrowRight')
    page.wait_for_function('size=>document.querySelector(".dr-solid").toDataURL().length!==size', arg=before)
    target = field('sheet').locator('.dr-hit[data-face=f1][data-view=plan]').first
    hover(target)
    page.wait_for_function("()=>document.querySelector('.dr-solid').dataset.faceId==='f1'")
    assert field('sheet').locator('.dr-selected[data-face=f1]').count() >= 2
    select('projection', 3)
    for layer in ('hidden', 'visible', 'dimension', 'center', 'cut'):
        field('show-'+layer).uncheck()
        assert not field('sheet').locator('[data-layer='+layer+']').count()
        field('show-'+layer).check()
    select('projection', 1)
    click('read-fit')
    assert 'ISO 286-1' in read('detail')
    log['S07'] = dict(rebuilt=read('dimensions'), section=read('check'), selection=read('face-reading'))
    capture('S07-reconstruction')
    go('drawing/section')
    select('template', 'stepped')
    select('template', 'sleeve')
    field('station').evaluate("""n=>{n.value=500;n.dispatchEvent(new Event('input',{bubbles:true}))}""")
    assert '36 / 22 mm' in read('check')
    n = field('sheet').locator('.dr-hit[data-station]').last
    width = field('sheet').locator('svg').evaluate('n=>n.getScreenCTM().a')
    nn = field('sheet').locator('[data-hatch]').count()
    drag(n, -21 * width, 0)
    assert '54 / 26 mm' in read('check'), read('check')
    assert abs(float(field('station').input_value()) * .052 - 5) < .5
    assert field('sheet').locator('[data-hatch]').count() != nn
    assert field('sheet').locator('[data-beyond]').count() == 0
    field('beyond').check()
    assert field('sheet').locator('[data-beyond]:not(.dr-hit)').count() == 1
    log['S08'] = dict(section=read('check'), station=read('cut-value'))
    capture('S08-cut')
    field('beyond').uncheck()
    go('drawing/repair')
    click('assess')
    first=read('repair-result')
    assert '0 / 4' in first and field('svg').is_disabled()
    click('hint')
    select('missing', 'visible')
    fill('repair-radius', 27)
    fill('repair-length', 52)
    select('closure', 'reference')
    click('assess')
    assert '4 / 4' in read('repair-result') and field('svg').is_enabled()
    log['S09'] = dict(first=first, solved=read('repair-result'))
    capture('S09-complete')
    go('drawing/print')
    field('add-frame').evaluate('n=>n.closest("details").open=true')
    field('add-frame').check()
    page.locator('#locale').select_option('bi')
    field('sheet').wait_for()
    export_log = log['exports'] = {}
    for fmt, w, h in [('A4',297,210),('A3',420,297)]:
        select('format', fmt)
        data = export_log[fmt] = {}
        if exports:
            for ext in ('svg','dxf'):
                with page.expect_download() as event:
                    click(ext)
                event.value.save_as(dest / (fmt+'.'+ext))
            root=ElementTree.parse(dest / (fmt+'.svg')).getroot()
            assert root.attrib['viewBox']==f'0 0 {w} {h}'
            assert '俯视' in ''.join(root.itertext()) and 'Top' in ''.join(root.itertext())
            assert not any('dr-hit' in n.get('class','') for n in root)
            import ezdxf
            file=ezdxf.readfile(dest / (fmt+'.dxf'))
            audit=file.audit()
            data.update(dxf_errors=len(audit.errors), dxf_fixes=len(audit.fixes),
                        dxf_lines=len(file.modelspace().query('LINE')), dxf_circles=len(file.modelspace().query('CIRCLE')))
            assert file.units == 4 and not audit.errors and not audit.fixes and data['dxf_circles'] >= 3
        if pdf:
            import fitz
            page.pdf(path=dest/(fmt+'.pdf'), prefer_css_page_size=True, print_background=True)
            with fitz.open(dest/(fmt+'.pdf')) as doc:
                data.update(pages=len(doc),mm=[x*25.4/72 for x in doc[0].rect[2:]],text=doc[0].get_text())
                assert len(doc)==1 and 'A–A' in data['text'] and fmt in data['text'],data
                assert all(abs(a-b)<.55 for a,b in zip(data['mm'], (w,h)))
                doc[0].get_pixmap().save(str(dest / (fmt+'-render.png')))
    viewport = dict(width=320, height=740)
    page.set_viewport_size(viewport)
    routes = ['fits','fits/frame','fits/gauge','fits/chain','fits/surface','drawing',
              'drawing/frame','drawing/section','drawing/views','drawing/repair','drawing/print']
    chapters = log['figures'] = {}
    for prefix,n in [('f',9),('d',10)]:
        for i in range(1,n+1):
            key=f'read/draft-{prefix}{i}'
            go(key)
            elem=field('figure-value')
            old=read('figure-result')
            elem.press('ArrowRight')
            assert old != read('figure-result'), key
            chapters[key]=read('figure-result')
            assert page.evaluate('document.documentElement.scrollWidth')<=320, key
    layouts=log['320px']={}
    for lang in ('bi','zh','en'):
        page.locator('#locale').select_option(lang)
        for key in routes:
            go(key)
            width=page.evaluate('document.documentElement.scrollWidth')
            layouts[lang+'-'+key]=width
            assert width<=320, (key,lang,width)
            if lang=='bi' and key in ['fits','drawing']:
                page.screenshot(path=dest/(key+'-mobile.png'))
    assert not log['errors'], log['errors']


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url')
    parser.add_argument('out',type=Path)
    parser.add_argument('--engine',choices=['chromium','chrome','edge','firefox','webkit'],default='chromium')
    parser.add_argument('--no-exports',action='store_true',help='Skip downloads and PDF')
    opts=parser.parse_args()
    dest=opts.out
    dest.mkdir(parents=True,exist_ok=True)
    with sync_playwright() as pw:
        kind=opts.engine if opts.engine in ['webkit','firefox'] else 'chromium'
        path=os.getenv(opts.engine.upper()+'_PATH','/usr/bin/chromium' if opts.engine=='chromium' else None)
        if opts.engine in ('edge','chrome') and not path:
            raise ValueError('Set '+opts.engine.upper()+'_PATH to the target binary')
        browser=getattr(pw,kind).launch(executable_path=path)
        page=browser.new_page(viewport=dict(width=1366,height=840))
        log=dict(engine=opts.engine, version=browser.version, errors=[], ok=False)
        page.on('pageerror',lambda e: log['errors'].append(str(e)))
        page.on('console',lambda e: log['errors'].append(e.text) if e.type=='error' else None)
        try:
            run(page,opts.url,dest,log,kind=='chromium' and not opts.no_exports,not opts.no_exports)
            log['ok']=True
            print(opts.engine, browser.version, 'S04–09 passed')
        except Exception:
            log['failure']=traceback.format_exc()
            page.screenshot(path=dest/'failure.png',full_page=True)
            raise
        finally:
            (dest/'result.json').write_text(json.dumps(log,ensure_ascii=False,indent=2)+'\n')
            browser.close()


if __name__=='__main__':
    main()
