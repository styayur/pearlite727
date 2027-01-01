"""S1 from ideal mixing to the miscibility gap, controls and return state."""
import json,sys,os
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
url=sys.argv[1].rstrip('/')+'/'
out=Path(sys.argv[2]);out.mkdir(exist_ok=True,parents=True)

def exercise(b,name,small):
    run=name+('-touch' if small else '-desktop')
    p=b.new_page(viewport=dict(width=390 if small else 1366,height=844 if small else 768),has_touch=small,reduced_motion='reduce')
    p.set_default_timeout(18000)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('response',lambda r:errors.append([r.status,r.url]) if r.status>=400 else None)
    loc=p.locator
    def press(n):
        if small:n.tap()
        else:n.press('Enter')
    def action(n):
        press(loc('.td-actions button').nth(n))
    def field(k):return loc('.td-rail input[type=number][data-input='+k+']')
    def fit():
        assert loc('article').evaluate('e=>e.scrollWidth<=e.clientWidth+1')
    try:
        p.goto(url+'?lang='+('bi' if small else 'en')+'#guide/thermodynamics',wait_until='domcontentloaded')
        state=loc('.td-state')
        expect(state).to_contain_text('Two phases',timeout=60000)
        fit()
        p.screenshot(path=out/(run+'-initial.png'))
        action(0)
        expect(state).to_contain_text('One phase')
        assert loc('.ep-stop').count()==0
        action(2)
        action(1)
        expect(loc('.td-compare')).to_contain_text('Phases) 2' if small else 'Phases 2')
        assert loc('.ep-stop').count()==4
        field('x').fill('0.1')
        expect(state).to_contain_text('Metastable')
        field('T').fill('1600')
        expect(state).to_contain_text('One phase')
        field('T').fill('')
        expect(loc('.ep-number [role=alert]:visible')).to_contain_text('350')
        expect(state).to_contain_text('One phase')
        field('T').fill('900')
        expect(loc('.ep-number [role=alert]:visible')).to_have_count(0)
        loc('input[type=range][data-input=x]').press('End')
        expect(field('x')).to_have_value('1')
        expect(loc('.td-info')).to_contain_text('−∞')
        svg=loc('.td-figures svg').last
        svg.scroll_into_view_if_needed()
        box=svg.bounding_box()
        x,y=box['x']+box['width']*.47,box['y']+box['height']*.5
        if small:p.touchscreen.tap(x,y)
        else:
            p.mouse.move(x,y)
            expect(loc('.ep-tooltip:visible')).to_have_count(1)
            p.keyboard.press('Escape')
            expect(loc('.ep-tooltip:visible')).to_have_count(0)
            expect(field('x')).to_have_value('1')
            p.mouse.down()
            p.mouse.move(x+6,y+6,steps=6)
            p.mouse.up()
        expect(state).to_contain_text('Two phases')
        before=[field(k).input_value() for k in ('x','T','omega')]
        fit()
        p.screenshot(path=out/(run+'-diagrams.png'))
        with p.expect_download() as download:action(5)
        file=out/(run+'.csv')
        download.value.save_as(file)
        assert len(file.read_text().splitlines())>=202
        press(loc('.td-lab details').first.locator('summary'))
        press(loc('.td-lab a[data-chapter=atlas-3]').first)
        expect(loc('details[data-model=lever][open]')).to_be_visible()
        press(loc('.pg-head [data-back]'))
        expect(loc('.td-compare')).to_contain_text('Phases) 2' if small else 'Phases 2')
        assert before==[field(k).input_value() for k in ('x','T','omega')]
        loc('.pg-head select').select_option('zh')
        expect(state).to_contain_text('两相平衡')
        assert not errors,errors
        print(json.dumps(dict(run=run,browser=b.version,values=before,errors=errors)),flush=True)
    finally:p.close()

with sync_playwright() as pw:
    edge={'executable_path':os.environ['PRAXIS_EDGE_PATH']} if os.getenv('PRAXIS_EDGE_PATH') else {'channel':'msedge'}
    for name,engine,options in [('chrome',pw.chromium,dict(executable_path=os.environ['CHROME_PATH']) if os.getenv('CHROME_PATH') else dict(channel='chrome')),('edge',pw.chromium,edge),('firefox',pw.firefox,{}),('webkit',pw.webkit,dict(executable_path=os.getenv('WEBKIT_PATH')))]:
        if len(sys.argv)>3 and name!=sys.argv[3]:continue
        with engine.launch(**options) as b:
            for small in (False,True):exercise(b,name,small)
