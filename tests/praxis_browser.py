"""Exercise actual workshop, reports and navigation in fresh browser profiles."""
from pathlib import Path
import json,os,sys,xml.etree.ElementTree as xml
from playwright.sync_api import sync_playwright,expect

base=sys.argv[1].rstrip('/')+'/'
path=Path(sys.argv[2])
path.mkdir(exist_ok=True,parents=True)
def exercise(browser,name,mobile):
    errors=[]
    page=browser.new_page(viewport={'width':390 if mobile else 1366,'height':844 if mobile else 768},
                          has_touch=mobile,reduced_motion='reduce',accept_downloads=True)
    page.set_default_timeout(22000)
    page.on('pageerror',lambda error:errors.append(str(error)))
    page.on('response',lambda r:errors.append([r.url,r.status]) if r.status>=400 else None)
    page.on('console',lambda c:errors.append(c.text) if c.type=='error' else None)
    run=name+('-touch' if mobile else '-desktop')
    loc=page.locator
    def press(selector):
        target=loc(selector).first
        if mobile: target.tap()
        else: target.click()
    def act(key):
        press('[data-record="'+key+'"]')
    def width():
        assert page.evaluate("""()=>[document.documentElement,document.querySelector('article')].every(
          a=>a.scrollWidth<=a.clientWidth+1)"""),(run,page.url)
    def snap(tag):
        page.screenshot(path=path/(run+'-'+tag+'.png'))
        width()
        assert not errors,errors
    def go(chapter):
        if mobile:press('[data-contents]')
        press('.pg-list [data-chapter="'+chapter+'"]')
        assert page.url.endswith('#guide/'+chapter)
    def compare():
        press('[data-action=compare]')
        expect(loc('.ds-scroll table')).to_be_visible()
    try:
        page.goto(base+'?lang=en#guide/dossier',wait_until='domcontentloaded')
        expect(loc('[data-record=workpiece]')).to_have_value('p1',timeout=60000)
        act('pin')
        loc('[data-record=previous]').select_option('m0')
        expect(loc('.ds-pair section')).to_have_count(2)
        snap('specimens')
        act('clone')
        expect(loc('#engineering-case')).to_have_value('shaft')
        expect(loc('#engineering-apply')).to_be_visible()
        snap('shaft')
        press('#engineering-save')
        page.once('dialog',lambda d:d.dismiss())
        press('#engineering-apply')
        expect(loc('#engineering-apply')).to_be_enabled()
        page.once('dialog',lambda d:d.accept())
        press('#engineering-apply')
        expect(loc('#engineering-apply')).to_be_disabled()
        compare()
        expect(loc('select[data-record=pick] option')).to_have_count(2)
        expect(loc('.ds-pair')).to_contain_text('tempered',ignore_case=True)
        act('undo')
        expect(loc('select[data-record=pick] option')).to_have_count(1)
        act('redo')
        expect(loc('select[data-record=pick] option')).to_have_count(2)
        act('blank')
        for part in ['shaft','gear','bearing','base']:
            loc('#engineering-case').select_option(part)
            expect(loc('#engineering-verdict')).to_have_attribute('data-state','pass')
            press('#engineering-save')
            snap(part+'-saved')
        compare()
        expect(loc('select[data-record=pick] option')).to_have_count(6)
        act('fork')
        expect(loc('#engineering-case')).to_have_value('base')
        press('[data-action=remove]')
        expect(loc('#engineering-verdict')).to_have_attribute('data-state','fail')
        press('#engineering-save')
        compare()
        loc('input[name=name]').fill('Trial α · ε 轴')
        loc('textarea[name=measured]').fill('20.10 ± 0.03 mm')
        loc('textarea[name=discussion]').fill('<b>User</b> − 1 °C')
        act('save')
        expect(loc('input[name=name]')).to_have_value('Trial α · ε 轴')
        snap('notes')
        model=page.evaluate("async () => (await import('./engineering-input.js')).version")
        assert model
        for fmt in ['md','csv','html','json','svg']:
            with page.expect_download() as download:
                press('[data-export='+fmt+']')
            f=path/(run+'-report.'+fmt)
            download.value.save_as(f)
            body=f.read_text(encoding='utf-8-sig')
            assert all(v in body for v in ['Trial α','20.10 ± 0.03 mm',model,'https://','727']),fmt
            if fmt=='json':
                report=json.loads(body)
                assert report['run']['model']==report['record']['model']==model
                assert not report['run']['pass'] and 'unfinished' in report['run']['problems']
                assert report['record']['memo']['discussion']=='<b>User</b> − 1 °C'
            if fmt=='svg':
                assert xml.parse(f).getroot().tag.endswith('svg')
            if fmt=='html':
                assert '<b>User</b>' not in body
                printed=browser.new_page()
                printed.set_content(body)
                expect(printed.locator('table')).to_be_visible()
                if name=='chrome' and not mobile:
                    printed.pdf(path=path/'print.pdf',format='A4')
                printed.close()
        loc('.pg-head select').select_option('zh')
        expect(loc('.ds-workbench')).to_contain_text('实验记录')
        loc('.pg-head select').select_option('en')
        expect(loc('.ds-workbench')).to_contain_text('Experiment notes')
        go('pearlite')
        loc('article').evaluate('a=>a.scrollTop=500')
        top=loc('article').evaluate('a=>a.scrollTop')
        page.keyboard.press('Escape')
        press('#resume-guide')
        expect(loc('article')).to_have_attribute('data-topic','pearlite')
        page.wait_for_timeout(300)
        assert abs(loc('article').evaluate('a=>a.scrollTop')-top)<4
        if mobile:
            press('[data-contents]')
            press('[data-contents]')
            expect(loc('[data-contents]')).to_be_focused()
            assert abs(loc('article').evaluate('a=>a.scrollTop')-top)<4
            press('[data-contents]')
            page.keyboard.press('Escape')
            expect(loc('article')).to_be_visible()
        page.keyboard.press('Escape')
        expect(loc('#reader')).to_be_hidden()
        page.keyboard.press('b')
        expect(loc('#inventory')).to_be_visible()
        page.keyboard.press('Escape')
        assert not errors,errors
        print(json.dumps(dict(run=run,version=browser.version,parts=4,applied=1,refused=1,exports=5,errors=errors)),flush=True)
    except Exception:
        page.screenshot(path=path/(run+'-failure.png'))
        print(errors,flush=True)
        raise
    finally:
        page.close()

with sync_playwright() as p:
    engines=[('chrome',p.chromium,dict(executable_path=os.environ['CHROME_PATH']) if os.getenv('CHROME_PATH') else dict(channel='chrome')),('firefox',p.firefox,{}),('webkit',p.webkit,dict(executable_path=os.getenv('WEBKIT_PATH')))]
    if os.environ.get('PRAXIS_EDGE_PATH'):
        engines.append(('edge',p.chromium,{'executable_path':os.environ['PRAXIS_EDGE_PATH']}))
    assert len(sys.argv)<=3 or sys.argv[3] in [e[0] for e in engines], 'Requested engine is unavailable'
    for name,engine,opts in engines:
        if len(sys.argv)>3 and name!=sys.argv[3]:continue
        with engine.launch(**opts) as browser:
            for mobile in [False,True]:exercise(browser,name,mobile)
