"""Playwright smoke for lock separation, all 45 nodes and chart probes.

Run python tests/prx_phase_browser.py URL OUTPUT [chrome|msedge|firefox|webkit].
For a local Edge binary set PRAXIS_EDGE_PATH to its executable.
"""
from pathlib import Path
import json
import os
import re
import sys
from playwright.sync_api import sync_playwright, expect

base = sys.argv[1].rstrip('/') + '/'
folder = Path(sys.argv[2])
folder.mkdir(parents=True, exist_ok=True)


def check(browser, name, mobile):
    page = browser.new_page(viewport=dict(width=390 if mobile else 1366, height=844 if mobile else 768),
                            has_touch=mobile, device_scale_factor=2 if mobile else 1,
                            reduced_motion='reduce')
    page.set_default_timeout(30000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('response', lambda r: errors.append((r.url, r.status)) if r.status >= 400 else None)
    loc = page.locator
    sample, panel = loc('.pg-phase .pg-readout'), loc('.pd-knowledge')
    svg = loc('.pd-plot svg')
    menu = loc('.pd-index select').first
    suffix = name + ('-touch' if mobile else '-desktop')
    page.goto(base+'?lang=en#guide/phase-diagram', wait_until='domcontentloaded')
    expect(svg).to_be_visible(timeout=45000)

    def capture(key):
        page.screenshot(path=folder/(suffix+'-'+key+'.png'))

    def assert_width():
        assert loc('article').evaluate('n=>n.scrollWidth<=n.clientWidth+1'), page.url
        assert not errors, errors

    def coords(c, t):
        svg.scroll_into_view_if_needed()
        rect = svg.locator(':scope > rect').bounding_box()
        return (rect['x'] + c/6.67*rect['width'], rect['y']+(1600-t)/1580*rect['height'])

    def press_at(c, t):
        pos = coords(c, t)
        if mobile:
            page.touchscreen.tap(*pos)
        else:
            page.mouse.click(*pos)

    def read():
        return sample.evaluate('n=>[n.dataset.carbon,n.dataset.temperature,n.dataset.region]')

    pre = read()
    if not mobile:
        at = coords(.38, 819.5)
        bounds = svg.bounding_box()
        page.mouse.move(*at)
        expect(loc('.pd-hover')).to_contain_text('A₃')
        assert pre == read() and bounds == svg.bounding_box()
        expect(loc('[data-pd="line/GS"]')).to_have_class(re.compile('pd-active'))
        expect(loc('.pd-plot polygon.pd-related')).to_have_count(2)
        tip = loc('.pd-hover').bounding_box()
        for obj in [loc('.pg-dot'), svg.locator('text').filter(has_text='6.67')]:
            box = obj.bounding_box()
            assert (box['x']+box['width'] < tip['x'] or tip['x']+tip['width'] < box['x'] or
                    box['y']+box['height'] < tip['y'] or tip['y']+tip['height'] < box['y']), (box, tip)
        capture('preview')
        page.keyboard.press('Escape')
        expect(loc('.pd-hover')).to_be_hidden()
        expect(svg).to_be_visible()

    press_at(.38, 819.5)
    expect(panel).to_have_attribute('data-selection', 'line/GS')
    if not mobile:
        current = read()
        page.mouse.move(*coords(1.45, 937))
        expect(loc('.pd-hover')).to_contain_text('Acm')
        assert read() == current
        expect(panel).to_have_attribute('data-selection', 'line/GS')
        page.mouse.move(10, 10)
    panel.locator('.pd-second select').select_option('line/ES')
    expect(loc('[data-pd="line/ES"]')).to_have_class(re.compile('pd-compare'))
    field = panel.locator('.pd-trial input').first
    field.fill('0.38')
    steps = panel.locator('.pd-steps').first
    expect(steps).to_contain_text('819.5')
    steps.locator('button').last.click()
    assert read() == ['0.38','818.5','alpha+gamma'], read()
    expect(panel).to_have_attribute('data-selection', 'line/GS')
    capture('compare')
    assert_width()
    press_at(.76,727)
    expect(panel).to_have_attribute('data-selection', 'point/S')
    for key in ['GS','ES','PSK']:
        expect(panel.locator('.pd-neighbours')).to_contain_text(key)
    panel.locator('.pd-neighbours button').filter(has_text='GS').first.click()
    expect(panel).to_have_attribute('data-selection', 'line/GS')
    expect(panel.locator('math')).to_have_count(1)
    panel.locator('summary').first.click()
    expect(panel.locator('math')).to_be_visible()
    assert_width()
    page.keyboard.press('Escape')
    expect(panel).to_be_hidden()
    svg.focus()
    svg.press('Home')
    expect(loc('.pd-hover')).to_contain_text('Q')
    svg.press('ArrowRight')
    svg.press('Enter')
    expect(panel).to_have_attribute('data-selection','point/P')
    expect(panel.locator('.pd-equation')).to_contain_text('w = 1')
    panel.locator('.pd-neighbours button').filter(has_text='PSK').first.click()
    expect(panel).to_have_attribute('data-selection','line/eutectoid')
    expect(panel.locator('.pd-equation')).to_contain_text('w = 1')
    expect(panel).not_to_contain_text('Vary the reaction extent')
    loc('.pd-toggle').click()
    expect(panel).to_be_hidden()
    if not mobile:
        page.mouse.move(*coords(.38,819.5))
        page.wait_for_timeout(175)
        expect(loc('.pd-hover')).to_be_hidden()
    loc('.pd-toggle').click()
    if not mobile:
        page.mouse.move(2,2)
    rows = []
    for lang in ['en','zh','bi']:
        loc('.pg-head select').select_option(lang)
        if mobile:
            bars = loc('.pd-bar').evaluate('n=>[...n.children].map(c=>[c.offsetTop,c.offsetWidth,c.offsetHeight])')
            assert len({y for y,w,h in bars}) == 2 and all(w >= 44 and h >= 44 for y,w,h in bars), bars
        result = menu.evaluate("""node=>{
          const ids=[], unlocalised=[], overflow=[]
          for(const opt of [...node.options].slice(1)){
            node.value=opt.value
            node.dispatchEvent(new Event('change'))
            const panel=document.querySelector('.pd-knowledge')
            const id=panel.dataset.selection
            ids.push(id)
            if(panel.hidden||!panel.querySelector('.pd-steps button')||!panel.querySelector('.pd-reading a[href^="https"]'))throw Error(id)
            if(['P','K','E','F','H','B'].some(k=>id==='point/'+k)&&!panel.querySelector('.pd-equation').textContent.includes('w = 1'))throw Error(id)
            if(document.documentElement.lang==='en'&&/[\u4e00-\u9fff]/.test(panel.textContent))unlocalised.push(id)
            const article=panel.closest('article')
            if(article.scrollWidth>article.clientWidth+1)overflow.push(id)
          }
          return {ids,unlocalised,overflow}
        }""")
        assert len(set(result['ids'])) == 45, result
        assert not result['unlocalised'] and not result['overflow'], result
        rows.append(result)
    assert_width()
    loc('.pg-head select').select_option('en')

    def chapter(key):
        if mobile:
            loc('[data-contents]').click()
        loc('.pg-list [data-chapter="'+key+'"]').click()
        expect(loc('article h1')).to_be_visible()

    checks = []

    def probe(key, last=False):
        chart = loc('article .chart-pick').last if last else loc('article .chart-pick').first
        chart.scroll_into_view_if_needed()
        chart.focus()
        chart.press('Home')
        holder = chart.locator('..')
        tip = holder.locator('.chart-tip')
        expect(tip).to_be_visible()
        chart.press('Enter')
        expect(tip).to_contain_text('Locked')
        chart.press('End')
        chart.press('ArrowDown')
        reading = tip.inner_text()
        assert reading and 'NaN' not in reading and not re.search('[\u4e00-\u9fff]',reading), (key, reading)
        if key in ['TTT','CCT','tensile','micrometer','rough']:
            capture(key)
        chart.press('Escape')
        expect(tip).to_be_hidden()
        holder.locator('.chart-data summary').click()
        pre = holder.locator('.chart-data pre')
        expect(pre).not_to_have_text('')
        rows = pre.inner_text()
        assert 'NaN' not in rows and 'undefined' not in rows
        checks.append([key,len(rows.splitlines())])
        assert_width()
        holder.locator('.chart-data summary').click()
        return rows

    chapter('kinetics')
    assert '10797.98 s' in probe('TTT')
    loc('article select').first.select_option('cct')
    assert '636.12 s' in probe('CCT')
    chart = loc('article .chart-pick')
    chart.click(position=dict(x=chart.bounding_box()['width']*.78, y=100))
    expect(loc('article .pg-readout').last).to_contain_text('—')
    for key in ['pure-iron','solidification']:
        chapter(key)
        probe(key)
    chapter('praxis')
    for key in ['heat','ttt','cct','freeze','tensile','indent']:
        loc('#experiment').select_option(key)
        probe(key)
    chapter('measurement')
    for key in ['caliper','micrometer','dial','cmm','plug','ring']:
        loc('#instrument').select_option(key)
        loc('#zero').click()
        loc('#load-part').click()
        while loc('#contact').is_enabled():
            loc('#contact').click()
        probe(key)
    chapter('fits')
    probe('tolerance')
    probe('chain',True)
    chapter('geometry')
    for key in ['straight','flat','round','cylinder','parallel','perpendicular','position','runout','rough']:
        loc('#feature').select_option(key)
        if loc('#datum').count():
            loc('#datum').click()
        probe(key)
    assert not errors, errors
    result = dict(name=suffix,version=browser.version,errors=errors,nodes=rows,charts=checks)
    (folder/(suffix+'.json')).write_text(json.dumps(result,ensure_ascii=False,indent=2), encoding='utf-8')
    print(json.dumps(dict(name=suffix,version=browser.version,errors=errors,locales=len(rows),charts=len(checks))),flush=True)
    page.close()


with sync_playwright() as pw:
    edge_path = os.getenv('PRAXIS_EDGE_PATH')
    edge_options = dict(executable_path=edge_path) if edge_path else dict(channel='msedge')
    for name,engine,opts in [('chrome',pw.chromium,dict(channel='chrome')),
                             ('msedge',pw.chromium,edge_options),
                             ('firefox',pw.firefox,{}),('webkit',pw.webkit,{})]:
        if len(sys.argv)>3 and sys.argv[3]!=name:
            continue
        with engine.launch(**opts) as browser:
            for touch in [False, True]:
                check(browser,name,touch)
