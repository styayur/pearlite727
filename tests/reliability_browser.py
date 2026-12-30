"""Run S10–S12 on an isolated browser context and replay its project in a fresh one."""
from pathlib import Path
import argparse
import json
import os
import zipfile
from playwright.sync_api import sync_playwright, expect

def run(browser, url, out, engine):
    base = url.rstrip('/') + '/'
    main = base + 'research.html?lang=zh#reliability'
    out.mkdir(parents=True, exist_ok=True)
    errors = []
    log = {'engine':engine, 'version':browser.version, 'flows':{}, 'errors':errors}
    desktop = {'width':1366,'height':768}
    def observe(tab):
        tab.set_default_timeout(15000)
        tab.on('pageerror',lambda e:errors.append(str(e)))
        tab.on('response',lambda response:errors.append([response.status,response.url]) if response.status>=400 else None)
        return tab
    def ready(name='reliability'):
        page.wait_for_selector('#work[data-ready="'+name+'"]')
        assert not errors, errors
    def action(key):
        return page.locator('[data-rel-action="'+key+'"]')
    def control(name):
        return page.locator('[data-rel="'+name+'"]')
    def value(key):
        return page.locator('[data-metric="'+key+'"]').inner_text()
    def select(key):
        page.locator('#reliability-case').select_option(key)
    def capture(name):
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth+1'), name
        assert page.locator('.rel').evaluate("""e=>Array.from(e.querySelectorAll('input,button,select')).every(x=>{
            const b=x.getBoundingClientRect()
            return !b.width||(b.left>=0&&b.right<=innerWidth+1)})"""), name
        if engine in ('chromium','chrome'):
            page.evaluate('window.scrollTo(0,0)')
            page.screenshot(path=out/(name+'.png'))
    def route(key,lab):
        action(key).click()
        ready(lab)
    def back(expected):
        page.go_back()
        ready()
        expect(page.locator('#reliability-case')).to_have_value(expected)
    def case_report(key):
        with page.expect_download() as event:
            action('report').click()
        report=json.loads(event.value.path().read_text())
        assert report['id']==key and report['result']['servicePrediction'] is None
        assert report['safety'] and report['references']['dataset']['license']
        return report

    context = browser.new_context(viewport=desktop)
    page = observe(context.new_page())
    page.goto(main)
    ready()
    capture('after')
    assert '5/7' in page.locator('.rel-comparison').inner_text()
    # Select the actual medium-carbon block in the pristine scene and use its menu.
    bench = observe(context.new_page())
    bench.goto(base+'?lang=zh')
    bench.wait_for_selector('#bench[data-ready=true]',timeout=40000)
    bench.evaluate('()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))')
    bench.mouse.move(370,320)
    bench.keyboard.press('e')
    start=bench.locator('#menu').get_by_role('button',name='复制到轮机研究')
    expect(start).to_be_visible()
    if engine in ('chromium','chrome'):
        bench.screenshot(path=out/'bench.png')
    with context.expect_page() as event:
        start.click()
    page = observe(event.value)
    ready()
    assert 'copy=' not in page.url
    sample = page.locator('.rel > div > details').first
    expect(sample).to_contain_text('p1')
    sample.locator('summary').click()
    expect(sample).to_contain_text('medium')
    sample.locator('summary').click()
    old = value('damage')
    control('diameter').fill('0')
    assert action('pin').is_disabled() and action('report').is_disabled() and action('fatigue').is_disabled()
    assert value('damage')==old
    control('diameter').fill('240')
    action('pin').press('Enter')
    control('torque').fill('75')
    control('water').select_option('0')
    control('alloy').select_option('1')
    high=value('damage')
    assert float(high)>float(old)
    page.locator('.rel-detail summary').click()
    page.locator('.rel-detail input[type=range]').press('End')
    expect(page.locator('.rp-reading')).to_contain_text('100000000')
    page.locator('.rel-panel details summary').first.click()
    control('depth').fill('.8')
    assert value('ellipse')=='3' and value('damage')==high
    expect(page.locator('.rel-detail input[type=range]')).to_be_visible()
    capture('shaft-trial')
    page.locator('.rel-body > details summary').nth(1).click()
    page.locator('.rel textarea').fill('inspection-XYZ')
    public=case_report('stern')
    assert 'workpiece' not in public and 'notes' not in public
    page.locator('.rel input[type=checkbox]').check()
    private=case_report('stern')
    assert private['workpiece']['id']=='p1' and private['notes']=='inspection-XYZ'
    assert private['workpiece']['recipe']['id']=='medium' and private['workpiece']['history'][0]['action']=='取材'
    assert private['comparison']['inputs']['torque']==40 and private['inputs']['torque']==75
    assert private['keys']['alloy'][1][0]=='调质中碳钢' and private['result']['servicePrediction'] is None
    assert not private['result']['detail']['evidence']['appliesToShaft']
    action('restore').click()
    assert value('damage')==old
    control('torque').fill('75')
    control('water').select_option('0')
    route('fatigue','calibration')
    expect(page.locator('#cal-model')).to_have_value('fatigue')
    back('stern')
    assert value('damage')==high and control('water').input_value()=='0'
    log['flows']['S10']={'copy':'p1','damage':[old,high],'fatigue':'S460NL','publicReportOmitsPrivateKeys':True}

    select('liner')
    capture('liner')
    action('pin').click()
    control('x1').fill('420.24')
    control('bottom').fill('55')
    control('origin').select_option('1')
    assert value('maximum')=='0.16 mm'
    liner=case_report('liner')
    assert liner['result']['detail']['sections'][1]['rise']==70
    route('measure','personal')
    expect(page.locator('[data-pl=origin]')).to_have_value('manual')
    expect(page.locator('[data-pl=template-preview]')).to_have_value('measure')
    expect(page.locator('#work')).to_contain_text('420.24')
    page.locator('[data-pl=confirm]').click()
    expect(page.locator('[data-pl=template-preview]')).to_be_hidden()
    expect(page.locator('#work')).to_contain_text('420.24')
    back('liner')
    route('metal','metal')
    back('liner')
    route('heat','fields')
    expect(page.locator('[data-field-action=heat]')).to_have_attribute('aria-pressed','true')
    back('liner')
    assert value('maximum')=='0.16 mm'
    log['flows']['S11']={'axes':6,'maxSpread':value('maximum'),'topTrend':value('trend'),
                         'routes':['personal/measure/manual','metal','fields/heat']}

    select('valve')
    action('pin').click()
    assert value('exposure')=='660 h'
    control('hot').fill('690')
    control('hours').fill('2400')
    control('alloy').select_option('1')
    control('environment').select_option('1')
    assert value('original').startswith('5460') and value('dwell')=='1320 h'
    hot=value('exposure')
    assert float(hot.split()[0])>1320
    capture('valve')
    valve=case_report('valve')
    assert valve['comparison']['inputs']['hot']==650 and valve['references']['dataset']['material']=='P92'
    route('source','datasets')
    expect(page.locator('#work')).to_contain_text('P92')
    back('valve')
    assert value('exposure')==hot
    log['flows']['S12']={'headC':690,'elapsedHours':2400,'hotTime':value('dwell'),'equivalent':hot,'comparison':'P92'}

    page.locator('#locale').select_option('en')
    page.wait_for_selector('.rel-limit:has-text("Teaching only")')
    others={}
    for key,parameter,test,metric in [('crank','kt','2','local'),('ring','reserve','.6','margin'),
       ('propeller','dip','200','stagnation'),('tube','deposit','2.5','thinner'),('pump','jc','4','anode')]:
        select(key)
        initial=value(metric)
        control(parameter).fill(test)
        others[key]=[initial,value(metric)]
        assert initial!=value(metric)
        assert not page.locator('.rel').evaluate(r'e=>/\p{Script=Han}/u.test(e.innerText)'),key
        report=case_report(key)
        assert report['references']['knowledge']=='part/sea-'+key
    assert others['propeller'][1]==others['tube'][1]=='Stopped'
    log['flows']['remaining']=others
    select('valve')
    capture('valve-en')
    page.locator('#projects').click()
    page.get_by_role('checkbox',name='Include raw tables',exact=False).check()
    with page.expect_download() as event:
        page.get_by_role('button',name='Export ZIP').click()
    package=event.value.path().read_bytes()
    with zipfile.ZipFile(event.value.path()) as archive:
        assert archive.testzip() is None
        assert b'420.24' in archive.read('data/personal.json')
        experiment=json.loads(archive.read('processed/reliability.json'))
        assert 'notes' not in experiment and 'workpiece' not in experiment
        assert len(experiment['records'])==8
        assert 'inspection-XYZ' not in archive.read('results/reliability.json').decode()
    assert not errors, errors
    context.close()
    mobile = browser.new_context(viewport={'width':390,'height':844},has_touch=True,reduced_motion='reduce')
    page = observe(mobile.new_page())
    page.goto(main)
    ready()
    page.locator('#projects').tap()
    page.locator('#import-project').set_input_files({'name':'test.zip','mimeType':'application/zip','buffer':package})
    page.wait_for_selector('#drawer',state='hidden')
    ready()
    expect(page.locator('#reliability-case')).to_have_value('valve')
    expect(page.locator('#risk')).to_be_hidden()
    assert value('exposure')==hot
    capture('narrow-valve')
    select('liner')
    assert value('maximum')=='0.16 mm'
    capture('narrow')
    page.locator('.rel-preview').tap()
    expect(page.locator('.rel-summary')).to_be_focused()
    select('stern')
    assert value('damage')==high
    action('restore').tap()
    assert value('damage')==old
    page.locator('#locale').select_option('both')
    page.wait_for_selector('.rel-limit:has-text("Teaching only")')
    capture('both')
    for key in ['liner','valve','crank','ring','pump','tube','propeller']:
        select(key)
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth+1')
    log['flows']['ZIP']={'cases':8,'freshContext':True,'workpieceOmitted':True,'notesOmitted':True}
    mobile.close()
    # Half the CSS viewport and twice the device scale emulate the layout of a 200% desktop zoom.
    zoom=browser.new_context(viewport={'width':683,'height':384},device_scale_factor=2)
    page=observe(zoom.new_page())
    page.goto(main)
    ready()
    assert page.evaluate('devicePixelRatio')==2
    capture('zoom')
    zoom.close()
    log['layouts']=['1366×768','390×844 touch, reduced motion','683×384 DPR2']
    assert not errors, errors
    (out/(engine+'.json')).write_text(json.dumps(log,ensure_ascii=False,indent=2)+'\n')
    print(engine,'ok',log['version'],flush=True)

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('url')
    parser.add_argument('directory',type=Path)
    parser.add_argument('engines',nargs='*',default=['chromium'])
    args=parser.parse_args()
    with sync_playwright() as playwright:
        for name in args.engines:
            path=os.environ.get('MARINE_'+name.upper())
            kind='chromium' if name in ('chrome','msedge') else name
            opts={'executable_path':path} if path else {'channel':name} if name!=kind else {}
            browser=getattr(playwright,kind).launch(**opts)
            try:
                run(browser,args.url,args.directory,name)
            finally:
                browser.close()
