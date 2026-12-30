"""Public reading, help, asset recovery and import failure paths in real engines."""
import json, os, re, sys
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

base=sys.argv[1].rstrip('/')+'/'
out=Path(sys.argv[2])
out.mkdir(parents=True,exist_ok=True)
version=json.loads((Path(__file__).resolve().parents[1]/'package.json').read_text(encoding='utf8'))['version']
def check(browser,name,small):
    run=name+('-touch' if small else '-keyboard')
    p=browser.new_page(viewport=dict(width=390 if small else 1366,height=844 if small else 768),has_touch=small)
    p.set_default_timeout(15000)
    loc=p.locator
    errors=[]
    requests=[]
    p.on('pageerror', lambda e:errors.append(str(e)))
    p.on('requestfailed',lambda r:errors.append([r.url,r.failure]) if not r.url.endswith('/guide-atlas-9.json') else None)
    p.on('request',lambda r:requests.append(r.url))
    def activate(selector):
        n=loc(selector).first
        if small:n.tap()
        else:n.press('Enter')
    def drawer():
        if small:activate('[data-contents]')
    try:
        p.goto(base+'?lang=en',wait_until='networkidle')
        expect(loc('#bench')).to_have_attribute('data-ready','true',timeout=45000)
        assert not [u for u in requests if re.search(r'/guide-atlas-\d+\.json|/(praxis|engineering-view|guide-atlas)\.js',u)]
        activate('#model-info')
        expect(loc('article')).to_have_attribute('data-topic','boundaries')
        expect(loc('.pg-context')).to_contain_text(version)
        expect(loc('.pg-context .pg-source')).to_have_attribute('href',re.compile('github.com/styayur/pearlite727'))
        p.keyboard.press('Escape')
        expect(loc('#model-info')).to_be_focused()
        activate('#learn-go')
        drawer()
        search=loc('.pg-nav input')
        search.fill('Gibbs')
        match='.pg-list [data-chapter=atlas-3]'
        expect(loc(match+' .pg-match')).to_contain_text(re.compile('gibbs',re.I))
        expect(loc(match)).to_have_attribute('href','#guide/atlas-3/topic-2')
        activate(match)
        expect(loc('.at-topic').nth(1)).to_be_in_viewport()
        expect(loc('.at-topic')).to_have_count(8)
        entries=[u for u in requests if re.search(r'/guide-atlas-\d+\.json',u)]
        assert len(entries)==1 and entries[0].endswith('/guide-atlas-3.json'),entries
        activate('.at-topic .at-unit summary')
        link='.at-topic .at-unit[open] a'
        loc(link).first.scroll_into_view_if_needed()
        top=loc('article').evaluate('a=>a.scrollTop')
        activate(link)
        expect(loc('article')).not_to_have_attribute('data-topic','atlas-3')
        activate('[data-back]')
        expect(loc(link).first).to_be_focused()
        assert abs(loc('article').evaluate('a=>a.scrollTop')-top)<4
        drawer()
        expect(search).to_have_value('Gibbs')
        search.fill('<img src=x onerror=alert()>')
        expect(loc('.pg-list img')).to_have_count(0)
        search.fill('')
        if small:p.keyboard.press('Escape')
        p.goto(base+'?lang=bi#guide/atlas-3/model-lever',wait_until='networkidle')
        level=loc('details[data-model=lever]')
        expect(level).to_have_attribute('open','')
        expect(level).to_be_in_viewport()
        level.locator('input').press('End')
        value=level.locator('input').input_value()
        drawer()
        activate('.pg-list [data-chapter=atlas-6]')
        expect(loc('[data-topic=atlas-6] .at-topic').first).to_be_visible()
        activate('[data-back]')
        expect(level.locator('input')).to_have_value(value)
        expect(level).to_have_attribute('open','')
        expect(level).to_be_in_viewport()
        assert loc('article').evaluate('a=>a.scrollWidth-a.clientWidth')<=1
        if name=='chrome':p.screenshot(path=out/(run+'-return.png'))
        if name=='chrome' and not small:
            p.route('**/guide-atlas-9.json',lambda route:route.abort(),times=1)
            activate('.pg-list [data-chapter=atlas-9]')
            expect(loc('.pg-retry')).to_be_visible()
            activate('.pg-retry')
            expect(loc('[data-topic=atlas-9] .at-topic')).to_have_count(9)
            p.keyboard.press('Escape')
            p.mouse.click(25,100)
            activate('#menu .choices [data-help=save]')
            activate('#menu .choices [data-help=import]')
            file=loc('#menu input[type=file]')
            file.set_input_files(dict(name='broken.json',mimeType='application/json',buffer=b'{}'))
            activate('#menu .apply')
            p.wait_for_timeout(3500)
            expect(loc('#menu [role=alert]')).to_be_visible()
            assert file.evaluate("n=>n.files[0].name")=='broken.json'
            legacy=json.loads(Path(__file__).with_name('workshop-v020-fixture.json').read_text(encoding='utf8'))
            file.set_input_files(dict(name='scene.json',mimeType='application/json',buffer=json.dumps(legacy['scene']).encode()))
            activate('#menu .apply')
            expect(loc('#menu')).to_be_hidden()
        if loc('.pg-guide').count():activate('[data-close]')
        p.evaluate('''()=>localStorage.setItem("pearlite727.reading.v1",JSON.stringify({
          id:"atlas-3",details:7,top:-1,figure:{values:1},focus:1000}))''')
        p.goto(base+'?lang=en',wait_until='networkidle')
        activate('#resume-guide')
        expect(loc('[data-topic=atlas-3] .at-topic')).to_have_count(8)
        assert not errors,errors
        print(json.dumps(dict(run=run,browser=browser.version,first_chapter=entries,errors=errors)),flush=True)
    except Exception:
        p.screenshot(path=out/(run+'-failure.png'))
        print(p.url,errors,flush=True)
        raise
    finally:
        p.close()

with sync_playwright() as pw:
    edge=os.environ.get('PRAXIS_EDGE_PATH')
    browsers=[('chrome',pw.chromium,dict(channel='chrome')),
              ('edge',pw.chromium,dict(executable_path=edge) if edge else dict(channel='msedge')),
              ('firefox',pw.firefox,{}),('webkit',pw.webkit,{})]
    for name,engine,opts in browsers:
        if len(sys.argv)>3 and sys.argv[3]!=name:continue
        with engine.launch(**opts) as browser:
            for small in [False,True]:check(browser,name,small)
