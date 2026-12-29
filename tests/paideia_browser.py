"""Run the complete public Paideia path with fresh anonymous Playwright contexts."""
from pathlib import Path
import json
import sys
from playwright.sync_api import sync_playwright, expect

base = sys.argv[1].rstrip('/') + '/'
folder = Path(sys.argv[2])
folder.mkdir(parents=True, exist_ok=True)


def check(browser, engine, mobile):
    name = engine + ('-mobile' if mobile else '-desktop')
    page = browser.new_page(viewport={'width': 360 if mobile else 1200, 'height': 800},
                            has_touch=mobile, reduced_motion='reduce')
    errors, timings = [], []
    page.set_default_timeout(20000)
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('response', lambda r: errors.append([r.url, r.status]) if r.status >= 400 else None)
    page.on('requestfailed', lambda r: errors.append([r.url, r.failure]))
    loc = page.locator
    article = loc('article')

    def snap(key, target=None):
        if target:
            loc(target).first.scroll_into_view_if_needed()
        if article.evaluate('a=>a.scrollWidth>a.clientWidth+1'):
            page.screenshot(path=folder/(name+'-overflow.png'))
            raise AssertionError((name, key, article.evaluate("""a=>[...a.querySelectorAll('*')].filter(e=>
                e.getBoundingClientRect().right>a.getBoundingClientRect().right).map(e=>[e.tagName,e.className,e.offsetWidth]).slice(0,10)""")))
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        missing = article.evaluate("""a=>[...a.querySelectorAll('input,select,canvas,svg,button')].filter(
            e=>e.getClientRects().length && !(e.labels?.length || e.getAttribute('aria-label') ||
               e.getAttribute('aria-hidden') || e.textContent.trim())).map(e=>e.outerHTML.slice(0,140))""")
        assert not missing, (key, missing)
        assert not errors, errors
        page.screenshot(path=folder/(name+'-'+key+'.png'))

    def press(selector):
        target = loc(selector).first
        if mobile:
            target.tap()
        else:
            target.click()

    def chapter(key):
        if mobile:
            press('[data-contents]')
        press('.pg-list [data-chapter="'+key+'"]')
        expect(article.locator('h1')).to_be_visible()
        assert page.url.endswith('#guide/'+key)

    def change(selector, value):
        loc(selector).first.evaluate("""(e,v)=>{ e.value=String(v)
          e.dispatchEvent(new Event('input',{bubbles:true}))
          e.dispatchEvent(new Event('change',{bubbles:true})) }""", value)

    page.goto(base+'?lang=en', wait_until='domcontentloaded')
    expect(loc('#bench')).to_have_attribute('data-ready', 'true', timeout=40000)
    expect(loc('#learn-mode')).to_have_value('discovery')
    assert page.evaluate("!performance.getEntriesByType('resource').some(v=>v.name.endsWith('/praxis.js'))")
    ready_ms = round(page.evaluate('performance.now()'))
    page.wait_for_function("""()=>{const c=document.querySelector('#bench')
        const rgba=c.getContext('2d').getImageData(0,0,c.width,c.height).data
        for(let i=3;i<rgba.length;i+=252) if(rgba[i]>128) return true
        return false}""")
    page.evaluate("()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true))))")
    page.screenshot(path=folder/(name+'-bench.png'))
    press('#first-step')
    expect(loc('.pg-readout')).to_have_attribute('data-region', 'eutectoid-invariant')
    page.keyboard.press('Escape')
    page.keyboard.press('b')
    expect(loc('#inventory')).to_be_visible()
    page.keyboard.press('Escape')
    press('#learn-go')
    loc('.pg-article input[type=search]').fill('TTT')
    assert loc('.lexicon > details').count() >= 1
    press('.lexicon summary')
    press('.lexicon button')
    assert loc('.lexicon > details[open]').count() == 1
    snap('discovery')
    page.keyboard.press('Escape')
    loc('#learn-mode').select_option('sandbox')
    expect(loc('#reader')).to_be_hidden()
    loc('#learn-mode').select_option('laboratory')
    press('#learn-go')
    expect(loc('#experiment')).to_be_visible()
    chapter('phase-diagram')
    loc('.pd-index select').last.select_option('0')
    expect(loc('.pg-readout')).to_have_attribute('data-region','alpha+gamma')
    change('.pd-lever input',35)
    expect(loc('.pd-lever')).to_contain_text('35%')
    snap('lever','.pd-model')
    for index in range(3):
        loc('.pd-actions button').nth(index).click()
        expect(loc('.pg-readout')).to_contain_text('indeterminate')
        change('.pg-controls input[type=range]', 0)
        start = loc('.pd-model').inner_text()
        change('.pg-controls input[type=range]', 100)
        assert loc('.pd-model').inner_text() != start
        expect(loc('.pg-readout')).to_contain_text('indeterminate')
    press('.pg-controls button')
    page.wait_for_timeout(300)
    expect(loc('.pg-controls input[type=range]')).not_to_have_value('0')
    press('.pg-controls button')
    snap('reaction','.pd-model')
    if not mobile:
        svg = loc('.pd-plot svg')
        svg.scroll_into_view_if_needed()
        rect = svg.locator(':scope > rect').bounding_box()
        x = rect['x'] + .76/6.67*rect['width']
        y = rect['y'] + (1600-727)/1580*rect['height']
        page.mouse.move(x,y)
        expect(loc('.pd-hover')).to_contain_text('727')
        page.mouse.click(x,y)
        expect(loc('.pg-readout')).to_have_attribute('data-region','eutectoid-invariant')
    chapter('praxis')
    options = loc('#experiment option').evaluate_all('es=>es.map(e=>e.value)')
    assert len(options) == 14
    for key in options:
        loc('#experiment').select_option(key)
        loc('#prediction').select_option('down')
        press('#run')
        expect(loc('.lab-result')).to_contain_text('control')
        assert 'NaN' not in loc('.lab-result').inner_text()
        if key in ['heat','ttt','cct','lattice']:
            snap(key,'.pg-trial canvas')
    records = loc('.pg-trial select').last
    records.select_option('0')
    page.get_by_role('button',name='Repeat selected').click()
    expect(loc('#experiment')).to_have_value('lattice')
    expect(records).to_have_value('0')
    page.get_by_role('button', name='Replay trials').click()
    expect(loc('#experiment')).to_have_value('freeze')
    page.get_by_role('button',name='Stop replay').click()
    change('.pg-trial input[name=rate]',2)
    loc('.pg-head select').select_option('bi')
    expect(loc('.lab-result')).to_contain_text('Inputs changed')
    snap('control-bi')
    loc('.pg-head select').select_option('en')
    chapter('measurement')
    for key in ['caliper','micrometer','dial','plug','ring','cmm']:
        loc('#instrument').select_option(key)
        expect(loc('#contact')).to_be_disabled()
        press('#zero')
        press('#load-part')
        for repeat in range(2):
            for _ in range(3 if key=='cmm' else 2 if key in ['plug','ring'] else 1):
                press('#contact')
            expect(loc('#record')).to_be_enabled()
            if repeat == 0:
                snap(key,'.pg-trial canvas')
            press('#record')
        expect(article).to_contain_text('Checks 2' if key in ['plug','ring'] else 'uA =')
        assert 'NaN' not in article.inner_text()
    chapter('fits')
    for offset,expected in [(-5,'Clearance'),(7,'Transition'),(40,'Interference')]:
        change('[name="offset"]',offset)
        expect(loc('.lab-result')).to_contain_text(expected+' fit')
    snap('fit','.pg-trial canvas')
    loc('.pg-head select').select_option('zh')
    snap('chain','.pg-trial canvas:last-of-type')
    loc('.pg-head select').select_option('en')
    chapter('geometry')
    for key in ['straight','flat','round','cylinder','parallel','perpendicular','position','runout','rough']:
        loc('#feature').select_option(key)
        if loc('#datum').count():
            expect(loc('.lab-result')).to_contain_text('Set the datum')
            press('#datum')
        change('[name=tolerance]',0)
        expect(loc('.lab-result')).to_contain_text('Fail')
        change('[name=tolerance]',100)
        expect(loc('.lab-result')).to_contain_text('Pass')
        if key in ['flat','rough','cylinder','position']:
            snap(key,'.pg-trial canvas')
    chapter('precision')
    loc('#seed').fill('-1')
    expect(loc('#machine')).to_be_disabled()
    loc('#seed').fill('727')
    for index in range(2):
        press('#machine')
        press('#inspect')
        press('#assemble')
        expect(loc('.lab-result')).to_contain_text('61/61')
    snap('batch','.lab-result')
    change('[name=instrument]', 'caliper')
    press('#machine')
    press('#inspect')
    press('#assemble')
    expect(loc('.lab-result')).to_contain_text('No good pair')
    for key in ['discover','phase-diagram','praxis','measurement','geometry','fits','precision']:
        chapter(key)
        timings.append(page.evaluate("""()=>{const start=performance.now()
          const e=document.querySelector('article input[type=range]:not(:disabled)')
          if (!e) return null
          for(let i=0;i<20;i++){
            e.value=Number(e.min)+(Number(e.max)-Number(e.min))*i/20
            e.dispatchEvent(new Event('input',{bubbles:true}))
          }
          return Math.round(100*(performance.now()-start)/20)/100}"""))
    page.keyboard.press('Escape')
    expect(loc('#reader')).to_be_hidden()
    assert not errors, errors
    print(json.dumps(dict(name=name,version=browser.version,errors=errors,ready_ms=ready_ms,
                          ms_per_input=timings,experiments=len(options),instruments=6,features=9)),flush=True)
    page.close()


with sync_playwright() as pw:
    for name,engine,options in [('chrome',pw.chromium,dict(channel='chrome')),('firefox',pw.firefox,{}),('webkit',pw.webkit,{})]:
        if len(sys.argv)>3 and sys.argv[3]!=name:
            continue
        with engine.launch(**options) as browser:
            for mobile in [False,True]:
                check(browser,name,mobile)
