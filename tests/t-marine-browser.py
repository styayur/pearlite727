"""Exercise S15 through S21 on a running Thalassa site.

python tests/t-marine-browser.py http://127.0.0.1:17801 artifacts/marine chromium
"""
import json
import math
import os
import platform
import sys
import time
from pathlib import Path
from zipfile import ZipFile

from playwright.sync_api import expect, sync_playwright

url,folder,engine=sys.argv[1:4]
out=Path(folder)
out.mkdir(parents=True,exist_ok=True)
kind='chromium' if engine in ['edge','chrome'] else engine
exe=os.getenv('PRAXIS_EDGE_PATH' if engine=='edge' else engine.upper()+'_PATH')
options={'executable_path':exe} if exe else {'channel':engine} if kind!=engine else {}
errors=[]
report=dict(browser=engine,platform=platform.platform(),errors=errors,scenarios={},timing=[],views=[])
expect.set_options(timeout=30000)


def save():
    (out/'result.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')


def visit(route):
    start=time.perf_counter()
    if p.url=='about:blank':
        p.goto(url.rstrip('/')+'/thalassa.html?lang=en#'+route)
    else:
        old=p.locator('[data-lab]').first.element_handle()
        p.evaluate('route=>{location.hash=route}',route)
        old.wait_for_element_state('hidden')
    key=route.split('/')[0]
    if key=='read':
        key='courses'
    p.locator('[data-lab='+key+'][data-ready]').wait_for()
    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),route
    report['timing'].append(dict(route=route,startup_ms=round(1000*(time.perf_counter()-start),1)))
    save()


def act(name):
    return p.locator('[data-action="'+name+'"]').first


def field(k):
    return p.locator('[data-marine="'+k+'"]')


def put(k,v):
    item=field(k)
    item.evaluate("e=>{for(const f of e.closest('.sea-inputs').querySelectorAll('details'))if(f.contains(e))f.open=true}")
    item.fill(str(v))
    item.press('Tab')
    expect(item).to_have_value(str(v))


def val(k):
    return float(p.locator('[data-marine-value="'+k+'"]').first.inner_text())


def keep():
    p.locator('#logbook').click()
    act('archive').click()
    p.locator('#dismiss').click()


def snap(key,**values):
    report['scenarios'][key]=values
    p.evaluate('window.scrollTo(0,0)')
    p.screenshot(path=out/(key+'.png'))
    save()
    print(engine,key,values,flush=True)


def check_close(a,b,eps=.002):
    assert math.isclose(a,b,abs_tol=eps), (a,b)


def drag(kind):
    pin=p.locator('[data-marine-drag='+kind+']')
    pin.scroll_into_view_if_needed()
    bounds=pin.bounding_box()
    x=bounds['x']+bounds['width']/2
    y=bounds['y']+bounds['height']/2
    previous=field('angle').input_value()
    p.mouse.move(x,y)
    p.mouse.down()
    p.mouse.move(x+23,y+49,steps=9)
    p.mouse.up()
    assert previous!=field('angle').input_value()


def archive():
    p.locator('#logbook').click()
    with p.expect_download() as downloaded:
        act('backup').click()
    file=out/'experiment.zip'
    downloaded.value.save_as(file)
    with ZipFile(file) as z:
        records=json.loads(z.read('records.json'))
        labs=json.loads(z.read('labs.json'))
    assert len(records)==7
    assert labs['flow']['propeller']['depth']==9
    assert labs['diesel']['inputs']['engine']=='crosshead'
    sha=records[1]['data']
    assert sha['source']['partId']==report['shaft'] and sha['source']['sleeveId']==report['bush']
    assert len(sha['inputs']['profile']['sections'])==2
    assert 'errorA' in records[3]['data']['outputs']
    report['record_count']=len(records)
    p.locator('#open-project').set_input_files(file)
    act('accept').click()
    p.locator('[data-lab=materials][data-ready]').wait_for()


with sync_playwright() as pw, getattr(pw,kind).launch(**options) as browser:
    report['version']=browser.version
    p=browser.new_page(viewport={'width':1366,'height':820},has_touch=True,accept_downloads=True)
    p.set_default_timeout(30000)
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('response',lambda r:errors.append([r.status,r.url]) if r.status>=400 else None)
    try:
        visit('bearing')
        field('mode').select_option('given')
        put('ecc',.65)
        p0=val('pMax')
        act('marine-compare').click()
        put('viscosity',.09)
        p1=val('pMax')
        put('rpm',1800)
        p2=val('pMax')
        put('clearance',.24)
        p3=val('pMax')
        check_close(p1,2*p0);check_close(p2,4*p0,.003);check_close(p3,p0)
        assert p.locator('.sea-delta').count()>4
        p.locator('[data-marine-chart=pressure] input').press('ArrowLeft')
        keep()
        snap('S15',pressure_MPa=[p0,p1,p2,p3],load_N=val('capacity'))
        visit('voyage')
        for i in range(6):
            act('next').click()
        report['shaft']=p.locator('#part').input_value()
        report['bush']=p.locator('#sleeve').input_value()
        assert report['shaft'] and report['bush'] and report['shaft']!=report['bush']
        visit('bearing')
        act('marine-use').click()
        expect(field('diameter')).to_be_disabled()
        check_close(float(field('diameter').input_value()),50,.01)
        put('station',.75)
        expect(p.locator('.sea-inputs [role=alert]')).to_contain_text('bore')
        put('station',.25)
        act('marine-manual').click()
        check_close(float(field('diameter').input_value()),80)
        visit('shaft')
        act('marine-use').click()
        expect(field('diameter')).to_be_disabled()
        assert int(field('length').input_value())==480
        r0=[val('R'+str(i)) for i in (1,2,3)]
        put('bearingPosition',.53)
        r1=[val('R'+str(i)) for i in (1,2,3)]
        put('load',420)
        put('offset',0)
        r2=[val('R'+str(i)) for i in (1,2,3)]
        assert r0!=r1 and r2!=r1
        check_close(sum(r1),sum(r0),.004)
        check_close(sum(r1)-sum(r2),1080,.004)
        keep()
        snap('S16',R_before_N=r0,R_moved_N=r1,R_loaded_N=r2)
        put('temp',20);put('sleeveTemp',20)
        cold=val('hotClearance')
        friction=val('loss')
        put('temp',85)
        warm=val('hotClearance')
        assert warm<0<cold
        assert p.locator('[data-marine-value=loss]').inner_text()=='—'
        put('temp',30)
        assert val('hotClearance')>0 and val('loss')!=friction
        keep()
        snap('S17',cold_gap_mm=cold,warm_gap_mm=warm,loss_W=friction,after_loss_W=val('loss'))
        act('marine-film').click()
        field('mode').wait_for()
        act('marine-return').click()
        expect(field('mode')).to_have_value('given')
        visit('diesel')
        put('radius',135);put('rod',620);put('angle',45)
        err=val('error')
        put('rod',315)
        assert val('error')>err
        keep()
        snap('S18',before_mm=err,after_mm=val('error'),position_mm=val('position'))
        before=val('position')
        put('rod',115)
        expect(p.locator('.sea-inputs [role=alert]')).to_contain_text('rod')
        check_close(before,val('position'))
        put('rod',315)
        field('engine').select_option('crosshead')
        drag('crank')
        act('marine-play').click()
        p.wait_for_timeout(520)
        act('marine-play').click()
        paused=field('angle').input_value()
        p.wait_for_timeout(150)
        assert field('angle').input_value()==paused
        act('marine-tdc').click()
        check_close(val('velocity'),0)
        act('marine-step').click()
        check_close(float(field('angle').input_value()),1)
        put('angle',234)
        assert val('velocity')<0 and val('acceleration')<0
        assert 'Up' in p.locator('.sea-cursor').inner_text()
        keep()
        snap('S19',angle=234,velocity=val('velocity'),acceleration=val('acceleration'))
        visit('diesel/cycle')
        before=val('work')
        act('marine-dual').click()
        assert val('work')>before and abs(val('residual'))<1e-7
        for route in ['diesel/mechanism','diesel/cam']:
            visit(route)
            drag('input')
            p.locator('[data-marine-range=angle]').press('ArrowRight')
        visit('flow')
        q=val('flow')
        act('marine-compare').click()
        put('valve',.25)
        q1=val('flow')
        assert 0<q1<q
        field('branch').select_option('series')
        assert val('flow')<q1
        put('valve',0)
        assert p.locator('[data-marine-value=flow]').inner_text()=='—'
        put('valve',.9);put('height',60)
        expect(p.locator('.sea-view .sea-warn')).to_contain_text('shutoff')
        put('height',10);put('lift',10)
        assert val('margin')<0
        keep()
        snap('S20',flow_before=q,flow_throttled=q1,series=val('flow'),NPSH_margin=val('margin'))
        visit('flow/propeller')
        sig=val('sigma')
        put('depth',9)
        assert val('sigma')>sig
        expect(p.locator('.sea')).to_contain_text('Electrochemical corrosion')
        keep()
        snap('S21',sigma_at_3m=sig,sigma_at_9m=val('sigma'),thrust_N=val('thrust'))
        p.locator('.sea a[href="#materials"]').click()
        expect(p.locator('#experiment')).to_contain_text('Cavitation erosion')
        expect(p.locator('#experiment')).to_contain_text('Electrochemical')
        archive()
        visit('shaft');expect(field('diameter')).to_be_disabled()
        check_close(float(field('temp').input_value()),30)
        visit('diesel')
        expect(field('engine')).to_have_value('crosshead')
        check_close(float(field('angle').input_value()),234)
        p.locator('#locale').select_option('bi')
        expect(p.locator('.sea h2')).to_contain_text('柴油机')
        for w in [320,390,1024]:
            p.set_viewport_size({'width':w,'height':800})
            act('marine-bdc').tap()
            check_close(val('position'),270)
            p.evaluate('window.scrollTo(0,0)')
            width=p.evaluate('document.documentElement.scrollWidth')
            report['views'].append([w,width])
            assert width<=w+1,(w,width)
            p.screenshot(path=out/f'touch-{w}.png')
        visit('read/marine-motion')
        expect(p.locator('.tc-test').first).to_be_visible()
        assert not errors,errors
        report['passed']=True
    except Exception:
        p.screenshot(path=out/'failure.png')
        (out/'failure.txt').write_text(p.locator('body').inner_text()[:5000])
        raise
    finally:
        save()
        browser.close()
