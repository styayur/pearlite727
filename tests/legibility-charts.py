"""Reader round trip, floating readings and resized scales. URL OUT [engine]."""
import json
import os
from pathlib import Path
import re
import sys
from playwright.sync_api import expect, sync_playwright

base = sys.argv[1].rstrip('/') + '/'
out = Path(sys.argv[2])
out.mkdir(parents=True, exist_ok=True)


def check(browser, name, touch):
    viewport = dict(width=360, height=800) if touch else dict(width=1366, height=768)
    page = browser.new_page(viewport=viewport, has_touch=touch, reduced_motion='reduce')
    page.set_default_timeout(30000)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('response', lambda r: errors.append([r.status, r.url]) if r.status >= 400 else None)
    page.on('requestfailed', lambda r: errors.append([r.url, r.failure]))
    loc = page.locator
    result = dict(browser=browser.version, viewport=viewport, touch=touch, errors=errors, plots=[])

    def settle():
        page.evaluate('()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))')

    def visit(chapter):
        page.evaluate("id=>location.hash='#guide/'+id", chapter)
        loc('article[data-topic="'+chapter+'"]').wait_for()

    def preview_and_set(svg, slider, label):
        svg.evaluate("n=>n.scrollIntoView({block:'center'})")
        settle()
        slider.press('Home')
        svg.evaluate("n=>n.scrollIntoView({block:'center'})")
        initial = slider.input_value()
        box = svg.bounding_box()
        x, y = box['x']+box['width']*.73, box['y']+box['height']*.5
        page.mouse.move(x, y)
        tip = svg.locator('..').locator('.chart-tip')
        expect(tip).to_be_visible()
        assert slider.input_value() == initial and slider.evaluate('s=>s===document.activeElement'), label
        # Values use non-breaking spaces to keep their units on the same
        # line. Apply the same whitespace normalization to both readings.
        text = ' '.join(tip.inner_text().split())
        assert text and 'NaN' not in text, text
        page.keyboard.press('Escape')
        expect(tip).to_be_hidden()
        if touch:
            page.touchscreen.tap(x, y)
        else:
            page.mouse.click(x, y)
        assert slider.input_value() != initial, label
        committed = ' '.join(slider.get_attribute('aria-valuetext').split())
        if not touch:
            assert committed.startswith(text), (label, text, committed)
        result['plots'].append(dict(id=label, before=initial, preview=text, after=slider.input_value(),
                                    committed=committed))
        page.mouse.move(2, 2)

    page.goto(base+'?lang=bi#guide/phase-diagram', wait_until='domcontentloaded')
    svg = loc('.pd-plot svg')
    svg.wait_for(timeout=60000)
    svg.evaluate("n=>n.scrollIntoView({block:'center'})")
    settle()
    objects = page.evaluate("""async()=>{
      const {catalog,knowledge}=await import('./phase-knowledge.js');
      return catalog.map(item=>({id:knowledge(item).id,symbol:knowledge(item).symbol,at:item.at}))
    }""")
    ids = [item['id'] for item in objects]
    assert len(set(ids)) == len(ids) == loc('.pd-index select').first.locator('option').count()-1
    result['objects'] = ids
    svg.focus()
    for i, key in enumerate(ids):
        svg.press('ArrowRight' if i else 'Home')
        settle()
        box = svg.evaluate("""svg=>{
          const q=s=>document.querySelector(s);
          const tip=q('.pd-hover').getBoundingClientRect();
          const intersects=el=>{
            const b=el.getBoundingClientRect();
            return b.right>tip.left&&b.left<tip.right&&b.top<tip.bottom&&b.bottom>tip.top;
          };
          return {id:svg.querySelector('.pd-active')?.dataset.pd, width:tip.width,
            overlap:[q('.pg-dot'),q('.pd-pointer')].some(intersects),
            focus:document.activeElement===svg,inside:tip.left>=0&&tip.right<=innerWidth,
            retained:q('.pg-readout').dataset.temperature}
        }""")
        assert box['id'] == key and box['width'] and box['focus'] and box['inside'], (key, box)
        assert not box['overlap'] and box['retained'] == '727', (key, box)
    svg.press('Escape')
    expect(loc('.pd-hover')).to_be_hidden()
    loc('.pd-index select').first.select_option(str(ids.index('line/GS')))
    panel = loc('.pd-knowledge')
    panel.locator('select').select_option('line/ES')
    panel.locator('.pd-trial input').last.fill('1.2')
    panel.locator('.pd-steps').first.locator('button').last.click()
    panel.locator('.pd-trial input').first.fill('0.42')
    panel.locator('header button').first.click()
    panel.locator('summary').click()
    link = panel.locator('[data-chapter="atlas-3/model-lever"]')
    link.evaluate("a=>a.scrollIntoView({block:'end'})")
    settle()

    def phase():
        return page.evaluate("""()=>{
          const q=s=>document.querySelector(s);
          return {view:q('.pd-plot svg').dataset.view,selected:q('.pd-knowledge').dataset.selection,
            other:q('.pd-knowledge select').value,trial:[...document.querySelectorAll('.pd-trial input')].map(n=>n.value),
            c:q('.pg-readout').dataset.carbon,t:q('.pg-readout').dataset.temperature,
            details:q('.pd-knowledge details').open,top:q('article').scrollTop}
        }""")

    previous = phase()
    assert previous['t'] == '818.5' and previous['trial'] == ['0.42','1.2'], previous
    if touch:
        link.tap()
    else:
        link.press('Enter')
    lever = loc('.at-derivation[data-model=lever]')
    expect(lever).to_have_attribute('open','',timeout=30000)
    preview_and_set(lever.locator('svg'), lever.locator('input'), 'lever')
    back = loc('.pg-head [data-back]')
    if touch:
        back.tap()
    else:
        back.press('Enter')
    expect(link).to_be_focused()
    settle()
    restored = phase()
    result.update(previous=previous, restored=restored)
    assert abs(restored['top']-previous['top']) <= 3, (previous, restored)
    assert all(v == restored[k] for k,v in previous.items() if k!='top'), (previous,restored)
    expect(link).to_be_focused()

    if name == 'chrome':
        # Centre each target in a close-up, then release the previous lock
        # and project its physical coordinates onto the actual SVG bounds.
        hits = []
        for i, item in enumerate(objects):
            page.mouse.move(1,1)
            loc('.pd-index select').first.select_option(str(i))
            panel.locator('header button').first.evaluate('n=>n.click()')
            panel.locator('header button').last.evaluate('n=>n.click()')
            svg.evaluate("n=>n.scrollIntoView({block:'center'})")
            settle()
            x, y = svg.evaluate("""(s,[c,t])=>{
              const [a,b,l,h]=s.dataset.view.split(',').map(Number);
              const r=s.querySelector(':scope>rect').getBoundingClientRect();
              const coordinate=(v,m,w)=>m+Math.min(w-1.1,Math.max(1.1,w*v));
              return [coordinate((c-a)/(b-a),r.x,r.width),coordinate((h-t)/(h-l),r.y,r.height)]
            }""", item['at'])
            d = dict(id=item['id'],x=x,y=y)
            if touch:
                page.touchscreen.tap(x,y)
            else:
                page.mouse.move(x,y)
                expect(loc('.pd-hover')).to_be_visible()
                d['hover'] = svg.locator('.pd-active').get_attribute('data-pd')
                page.mouse.click(x,y)
            d['primary'] = panel.get_attribute('data-selection')
            if not touch:
                assert d['hover'] == d['primary'], d
            if d['primary'] != item['id']:
                # A terminal field can share its entire geometry with a
                # boundary, and a thin wedge can be narrower than one finger.
                assert item['id'].startswith('field/'), d
                alternative = panel.locator('.pd-neighbours').get_by_role('button',name=item['symbol'],exact=True)
                if touch:
                    alternative.tap()
                else:
                    alternative.click()
            d['selected'] = panel.get_attribute('data-selection')
            assert d['selected'] == item['id'], d
            hits.append(d)
        result['hits'] = hits

    visit('measurement')
    loc('#instrument').select_option('micrometer')
    for control in ['#zero','#load-part','#contact']:
        loc(control).click()
    canvas = loc('article canvas.chart-pick')
    canvas.press('Home')
    canvas.press('Enter')
    expect(canvas).to_have_class(re.compile('chart-locked'))

    def marker():
        settle()
        return canvas.evaluate("""canvas=>{
          const c=canvas.getBoundingClientRect(),m=canvas.parentNode.querySelector('.chart-marker').getBoundingClientRect();
          return [(m.x+m.width/2-c.x)/c.width,(m.y+m.height/2-c.y)/c.height];
        }""")

    first = marker()
    page.set_viewport_size(dict(width=600 if touch else 900, height=840))
    last = marker()
    assert all(abs(a-b)<.005 for a,b in zip(first,last)), (first,last)
    result['relativePosition'] = [first,last]
    canvas.press('Escape')
    visit('engineering')
    kind = loc('#engineering-plot')
    kind.wait_for()
    plots = kind.locator('option').evaluate_all('a=>a.map(o=>o.value)')
    assert set(plots) == {'curve','sn','path'}, plots
    for value in plots:
        kind.select_option(value)
        preview_and_set(loc('.eng-chart svg'), loc('[name=plotX]'), value)
    # Sweep every other atlas model once, including the two discrete
    # diagrams. The lever round trip above is repeated in every browser.
    if name == 'chrome' and not touch:
        for i in range(1,13):
            visit('atlas-'+str(i))
            models = loc('article .at-derivation')
            models.first.wait_for()
            for model in models.all():
                key = model.get_attribute('data-model')
                if key == 'lever':
                    continue
                model.evaluate('e=>e.open=true')
                preview_and_set(model.locator('svg'), model.locator('input'), key)
        assert len(result['plots']) == 28
    assert not errors, errors
    tag = name+('-touch' if touch else '-desktop')
    (out/(tag+'.json')).write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding='utf8')
    print(tag, browser.version, len(ids), 'objects,',len(result['plots']), 'plots, round trip and resize OK',flush=True)
    page.close()


with sync_playwright() as pw:
    edge = os.getenv('PRAXIS_EDGE_PATH')
    for name, engine, opts in [('chrome',pw.chromium,dict(executable_path=os.environ['CHROME_PATH']) if os.getenv('CHROME_PATH') else dict(channel='chrome')),
                               ('msedge',pw.chromium,dict(executable_path=edge) if edge else dict(channel='msedge')),
                               ('firefox',pw.firefox,{}),('webkit',pw.webkit,dict(executable_path=os.getenv('WEBKIT_PATH')))]:
        if len(sys.argv)>3 and name!=sys.argv[3]:
            continue
        with engine.launch(**opts) as browser:
            for touch in [False,True]:
                check(browser,name,touch)
