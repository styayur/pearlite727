"""Material lifecycle via public controls only. Pass URL, output directory and minor release (10 or newer)."""
import json
import re
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright, expect


def exercise(browser, engine, mobile):
    lang = 'bi' if mobile else 'en'
    page = browser.new_page(viewport=dict(width=390 if mobile else 1120, height=844 if mobile else 760),
                            has_touch=mobile)
    errors = []
    page.set_default_timeout(14000)
    page.on('pageerror', lambda e: (print(str(e),flush=True),errors.append(str(e))))
    page.on('requestfailed', lambda r: print(r.url,r.failure,flush=True))
    page.on('response', lambda r: errors.append(r.status) if r.status >= 400 else None)
    page.goto(sys.argv[1].rstrip('/')+'/?lang='+lang, wait_until='networkidle')

    def click(node):
        node.tap() if mobile else node.click()

    def action(key):
        click(page.locator('#menu .choices button[data-help="'+key+'"]').first)

    def close():
        for _ in range(7):
            if page.locator('#menu').is_hidden():
                break
            page.keyboard.press('Escape')

    def scene():
        close()
        page.wait_for_selector('#bench[data-ready]')
        # The bilingual introduction can cover the previous fixed coordinate.
        y=page.evaluate('''()=>[100,150,190,230].find(y=>document.elementFromPoint(25,y)?.id==='bench')''')
        assert y is not None,'No exposed workbench alongside the objects'
        if mobile:page.touchscreen.tap(25,y)
        else:page.mouse.click(25,y)
        expect(page.locator('#menu')).to_be_visible()

    def steel():
        scene()
        click(page.locator('#menu button').filter(has_text='Choose item'))
        click(page.locator('#menu button').filter(has_text='p1').first)

    def snap(name):
        page.screenshot(path=out/f'{engine}-{lang}-{name}.png')

    def thermal(key):
        steel()
        action('process')
        action(key)
        click(page.locator('#menu button.apply'))
        expect(page.locator('#menu')).to_be_hidden()

    thermal('heat')
    steel()
    action('metallogenesis')
    micro=page.locator('.micro-panel')
    expect(micro.locator('.micro-status')).to_contain_text('850.0',timeout=15000)
    page.keyboard.press('Escape')
    thermal('slow')
    steel()
    action('metallogenesis')
    expect(micro.locator('.micro-status')).to_contain_text(re.compile(r'^20\.0 °C'),timeout=20000)
    click(micro.locator('canvas'))
    click(micro.locator('.history-track summary'))
    track=micro.locator('.history-track input')
    track.focus()
    track.press('Home')
    expect(micro.locator('.history-track output')).to_contain_text('0 · 20')
    track.press('End')
    micro.locator('.micro-controls select').last.select_option('grain')
    assert micro.locator('.history-track img').count()==2
    click(micro.locator('.micro-controls button').filter(has_text='Local transformation history'))
    expect(micro.locator('.micro-events')).to_contain_text('Austenite')
    micro.locator('.history-track img').first.scroll_into_view_if_needed()
    snap('compare')
    click(micro.locator('header button').filter(has_text='Fe–C diagram'))
    phase=page.locator('.pg-article')
    expect(phase.locator('.pd-probe [data-grain]')).to_be_visible()
    cursor=phase.locator('.history-track input')
    cursor.focus()
    cursor.press('Home')
    cursor.press('ArrowRight')
    expect(phase.locator('.pg-readout')).to_have_attribute('data-temperature','50')
    click(phase.locator('.pd-probe canvas'))
    click(phase.locator('.pd-probe button'))
    snap('probe')
    page.keyboard.press('Escape')
    expect(micro.locator('.micro-status')).to_contain_text(re.compile(r'^20\.0 °C'))
    assert micro.locator(':focus').count()==1
    page.keyboard.press('Escape')
    expect(micro).to_be_hidden()
    scene()
    action('save')
    action('save')
    expect(page.locator('#notice')).to_contain_text('verified',timeout=10000)
    page.reload(wait_until='networkidle')
    scene()
    action('save')
    action('load')
    expect(page.locator('#notice')).to_contain_text('restored',timeout=10000)
    steel()
    action('metallogenesis')
    expect(micro.locator('.history-track output')).to_contain_text('Pearlite')
    page.keyboard.press('Escape')
    if int(sys.argv[3])>=11:
        def craft(op):
            steel()
            action('craft')
            page.locator('#menu form select').select_option(op)
            click(page.locator('#menu button.apply'))
            expect(page.locator('#menu')).to_be_hidden()
        craft('roll')
        steel()
        action('inspect')
        expect(page.locator('#menu')).to_contain_text('Flat rolling')
        expect(page.locator('#menu')).to_contain_text('Cold work present')
        snap('rolling')
        craft('normalize')
        steel()
        action('metallogenesis')
        expect(micro.locator('.micro-status')).to_contain_text('refinement',timeout=20000)
        expect(micro.locator('.micro-status')).to_contain_text(re.compile(r'^20\.0 °C'),timeout=20000)
        snap('normalized')
        page.keyboard.press('Escape')
        scene()
        action('craft')
        click(page.locator('#menu .choices button').filter(has_text='Cold work and annealing'))
        expect(page.locator('#menu')).to_contain_text('Roll two copper')
        snap('experiment')
        click(page.locator('#menu button').filter(has_text='Add specimen set'))
        expect(page.locator('#notice')).to_contain_text('Specimens added')
    if int(sys.argv[3])>=12:
        lab=page.locator('dialog.lab')
        steel()
        action('notebook')
        click(lab.locator('button').filter(has_text='Save snapshot').first)
        expect(lab.locator('.lab-body select').last).to_have_value('m0')
        page.keyboard.press('Escape')
        expect(lab).to_be_hidden()
        craft('draw')
        steel()
        action('notebook')
        expect(lab.locator('.lab-specimen')).to_have_count(2)
        expect(lab.locator('.lab-specimen').first).to_contain_text('Axial tension')
        expect(lab.locator('.lab-specimen').last).not_to_contain_text('Axial tension')
        assert lab.evaluate('x=>x.scrollWidth<=x.clientWidth+1')
        if lang=='en':
            expect(lab.locator('header select')).to_have_value('en')
            expect(lab.locator('header select option')).to_have_text(['简体中文','English','中英对照 / Bilingual'])
            expect(lab.locator('header h2')).to_have_text('Compare specimens')
            expect(lab.locator('header button')).to_have_text('Back to bench')
            body=lab.locator('.lab-body')
            assert not re.search(r'[\u4e00-\u9fff]',body.inner_text()),body.inner_text()
        snap('notebook')
        click(lab.locator('.lab-body>details summary'))
        expect(lab).to_contain_text('370 MPa')
        snap('reference')
        def export(typ):
            with page.expect_download() as wait:
                click(lab.locator('footer button').filter(has_text=typ))
            file=out/(engine+'-'+lang+'-'+wait.value.suggested_filename)
            wait.value.save_as(file)
            return file
        data=export('JSON')
        raw=json.loads(data.read_text(encoding='utf8'))
        a,b=raw['experiment']['samples']
        assert a['size'][0]>b['size'][0] and a['field']==b['field'] and a['mass']==b['mass']
        assert raw['scene']['comparison']==['p1','m0']
        rows=export('CSV').read_text().splitlines()
        assert len(rows)==len(a['history'])+len(b['history'])+1
        assert export('PNG').read_bytes().startswith(b'\x89PNG\r\n\x1a\n')
        click(lab.locator('header button'))
        scene()
        action('save')
        action('import')
        page.locator('#menu input[type=file]').set_input_files(data)
        click(page.locator('#menu button.apply'))
        expect(page.locator('#menu')).to_be_hidden()
        scene()
        action('notebook')
        expect(lab.locator('.lab-body select').last).to_have_value('m0')
        click(lab.locator('button').filter(has_text='Remove snapshot'))
        expect(lab.locator('button').filter(has_text='Remove snapshot')).to_have_count(0)
        page.keyboard.press('Escape')
        expect(lab).to_be_hidden()
    assert not errors,errors
    print(json.dumps(dict(engine=engine,version=browser.version,lang=lang,errors=errors)),flush=True)
    page.close()


if __name__=='__main__':
    out=Path(sys.argv[2])
    out.mkdir(parents=True,exist_ok=True)
    with sync_playwright() as pw:
        for name,engine,options in [('chrome',pw.chromium,dict(channel='chrome')),('firefox',pw.firefox,{}),('webkit',pw.webkit,{})]:
            with engine.launch(**options) as browser:
                exercise(browser,name,False)
                exercise(browser,name,True)
