"""Drive Technē via the assembly and metrology controls. Supply only a locally served app.

python tests/tech-assembly-browser.py http://127.0.0.1:8419/ OUT chromium
"""
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
import json,os,sys,time,traceback,zipfile,statistics
from urllib.parse import urlsplit

def run(browser,base,out,engine,full):
    out.mkdir(parents=True,exist_ok=True)
    url=base.rstrip('/')+'/techne.html?lang=en#missions'
    report={'engine':engine,'version':browser.version,'actions':[],'layouts':[],'errors':[],'external':[]}
    errors=report['errors']
    def store(): (out/'browser.json').write_text(json.dumps(report,indent=2,ensure_ascii=False)+'\n',encoding='utf8')
    def observe(page):
        page.set_default_timeout(40000)
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.on('dialog',lambda d:d.accept())
        page.on('request',lambda req:report['external'].append(req.url) if urlsplit(req.url).netloc and urlsplit(req.url).netloc!=urlsplit(url).netloc else None)
        return page
    def mark(name):
        print(engine,name,flush=True)
        report['actions'].append(name)
        assert not errors and not report['external'],report
        assert not page.locator('#warning:visible').count(),page.locator('#warning').inner_text()
        store()
    def action(k):return page.locator('[data-action="'+k+'"]')
    def ta(k):return page.locator('[data-ta="'+k+'"]')
    def tm(k):return page.locator('[data-tm="'+k+'"]')
    def ready(k):page.locator('body[data-ready="'+k+'"]').wait_for()
    def tab(k):
        page.locator('[data-tab="'+k+'"]').click()
        ready(k)
    def mission(i,fault=False):
        tab('missions')
        page.locator('#mission').select_option(str(i))
        action('fault' if fault else 'make').click()
        expect(page.locator('[data-outcome]')).to_have_attribute('data-outcome','fail' if fault else 'pass')
    def snap(name,whole=False):
        if full:page.screenshot(path=out/(name+'.png'),full_page=whole)
    def grab(button,name):
        with page.expect_download() as event:button.click()
        target=out/name;event.value.save_as(target)
        if name.endswith('.json'):return json.loads(target.read_bytes())
        return target
    def layout(key,width,height,lang):
        page.set_viewport_size(dict(width=width,height=height))
        if page.locator('#locale').input_value()!=lang:
            page.locator('#locale').select_option(lang)
        ready(key)
        page.locator('.tx-lab').wait_for()
        # Inspect all controls and member rows in their expanded layout.
        page.locator('.tx-lab details').evaluate_all('rows=>rows.forEach(item=>item.open=true)')
        check=page.evaluate("""()=>{const host=document.querySelector('.tx-lab'),b=host.getBoundingClientRect();
        const overflow=Array.from(host.querySelectorAll('button,select,input,summary,canvas,strong')).filter(el=>{
         const r=el.getBoundingClientRect();return r.width>0&&(r.right>b.right+1||r.left<b.left-1||r.width<10||r.height<10)
        }).map(el=>el.outerHTML.slice(0,80));
        const c=document.createElement('canvas').getContext('2d');
        const cut=Array.from(host.querySelectorAll('select')).filter(el=>{
          if(el.closest('.tx-select')){const text=el.nextElementSibling;return text.scrollWidth>text.clientWidth+1}
          if(!el.getBoundingClientRect().width)return false;
          const st=getComputedStyle(el);c.font=st.fontSize+' '+st.fontFamily;
          return c.measureText(el.selectedOptions[0]?.textContent??'').width>el.clientWidth-parseFloat(st.paddingRight)-parseFloat(st.paddingLeft)+1;
        }).map(el=>el.selectedOptions[0]?.textContent);
        return {width:innerWidth,scroll:document.documentElement.scrollWidth,overflow,cut};}""")
        report['layouts'].append(dict(key=key,height=height,lang=lang,**check));store()
        assert check['width']+1>=check['scroll'] and not check['overflow'] and not check['cut'],check
    context=browser.new_context(viewport={'width':1366,'height':768},reduced_motion='reduce',accept_downloads=True)
    page=observe(context.new_page())
    try:
        page.goto(url,wait_until='domcontentloaded');ready('missions')
        mission(0,True);tab('measure')
        expect(tm('result')).to_contain_text('Out of limits')
        overcut=grab(tm('report'),'overcut.json')
        assert not overcut['current']['pass'] and overcut['current']['value']<20
        snap('overcut')
        mission(0);tab('measure')
        expect(tm('result')).to_contain_text('In limits')
        tm('instrument').select_option('cmm')
        tm('probe').focus();old=float(tm('x').input_value());tm('probe').press('ArrowRight')
        assert float(tm('x').input_value())>old
        tm('samples').fill('7')
        tm('record').click()
        expect(tm('samples')).to_have_value('7')
        measured=grab(tm('report'),'shaft.json')
        assert measured['current']['pass'] and measured['partId']!=overcut['partId']
        assert len(measured['history'][-1]['readings'])==7
        snap('shaft')
        mark('S06 rework, probe keyboard, independent identity, report')
        tab('assembly')
        expect(ta('stats')).to_contain_text('0.032 mm')
        cold=grab(ta('save'),'cold.json')['current']
        assert abs(cold['gap']-.032)<1e-8 and cold['pass']
        ta('temperature').fill('240')
        hot=grab(ta('save'),'hot.json')['current']
        assert hot['gap']<0 and not hot['pass'] and ta('start').is_disabled()
        snap('interference')
        ta('temperature').fill('20');ta('type').select_option('bearing')
        ta('dry').click();dry=grab(ta('save'),'dry.json')['current']
        ta('oil').click();oil=grab(ta('save'),'oil.json')['current']
        assert abs(dry['power']/oil['power']-12)<1e-9
        ta('assemble').click()
        ta('detach').click();expect(ta('explode')).to_have_attribute('aria-pressed','true')
        assert ta('start').is_disabled()
        ta('explode').click();ta('assemble').click()
        expect(ta('type')).to_have_value('bearing')
        mark('S07 S08 S11 cold/hot fit, lubrication, detach and remount')
        mission(1);tab('assembly')
        expect(ta('type')).to_have_value('gear')
        r=grab(ta('save'),'gear.json')['current']
        assert r['center']==60 and r['outputRpm']==-300 and r['ratio']==2
        ta('center').fill('55');assert ta('start').is_disabled()
        expect(ta('status')).to_contain_text('Interference')
        ta('reset-center').click()
        ta('type').select_option('reducer')
        ta('rpm').fill('720');ta('extra').select_option('fixed')
        expect(ta('status')).to_contain_text('locked');assert ta('start').is_disabled()
        ta('release').click();ta('assemble').click()
        expect(ta('stats')).to_contain_text('-360 rpm')
        old=ta('angle').inner_text()
        ta('step').click()
        assert ta('angle').inner_text()!=old
        ta('start').click()
        deltas=page.evaluate("""()=>new Promise(resolve=>{
          const samples=[],begin=performance.now();let last=begin;
          function update(now){if(now>last)samples.push(now-last);last=now;if(samples.length>=45||now-begin>5000)resolve(samples);else requestAnimationFrame(update)}
          requestAnimationFrame(update)
        })""")
        report['frameIntervalsMs']=deltas
        report['medianIntervalMs']=statistics.median(deltas)
        ta('pause').click();old=ta('angle').inner_text();page.wait_for_timeout(120);assert old==ta('angle').inner_text()
        snap('reducer')
        mark('S09 S10 gear centres, 2:1 reduction, drive stop, contradiction and recovery')
        for w,h in [(1920,1080),(1536,864),(1366,768),(1280,720),(1024,768),(768,1024),(430,932),(390,844),(360,800),(320,700)]:
            layout('assembly',w,h,'bi')
            if w in (1366,390,320):snap('reducer-bi-'+str(w),True)
        layout('assembly',1366,768,'zh');snap('reducer-zh')
        layout('assembly',1366,768,'en')
        ta('type').select_option('joint');ta('joint').select_option('parallel')
        ta('extra').select_option('perpendicular')
        assert ta('start').is_disabled()
        ta('release').click();ta('joint').select_option('prismatic')
        before=ta('angle').inner_text();ta('step').click();assert before!=ta('angle').inner_text()
        snap('prismatic')
        mark('S10 joint axes, prismatic motion, full-width checks')
        mission(3);tab('measure')
        tm('type').select_option('inner');tm('sections').fill('3');tm('instrument').select_option('bore')
        tm('record').click()
        liner=grab(tm('report'),'liner.json')
        assert all(abs(row['truth']-80)<1e-6 for row in liner['current']['stations'])
        assert len(liner['current']['stations'])==3
        tm('type').select_option('roughness')
        tm('inner').check()
        rough=grab(tm('report'),'roughness.json')
        assert rough['current']['profile']['method']=='hone'
        snap('roughness',True)
        tm('type').select_option('perpendicularity')
        tm('instrument').select_option('dial')
        for name in ['inner','x','start','end','lobe','eccentricity']:
            expect(tm(name)).to_have_count(0)
        tm('probe').press('ArrowRight')
        expect(tm('datum')).to_have_value('right')
        face=grab(tm('report'),'right-face.json')
        assert face['current']['x']==122 and face['current']['stats']['rows']==9
        assert 'inner' not in face['op']
        tm('probe').press('Home')
        expect(tm('datum')).to_have_value('left')
        for w,h in [(1366,768),(1024,768),(768,1024),(430,932),(390,844),(360,800),(320,700)]:
            layout('measure',w,h,'bi')
            if w in (1366,320):snap('measure-bi-'+str(w),True)
        layout('measure',1366,768,'en')
        expect(tm('type')).to_have_value('perpendicularity')
        expect(tm('instrument')).to_have_value('dial')
        mark('S12 three bore levels, process roughness, bilingual probe')
        tab('store')
        package=grab(action('export'),'workshop.zip')
        with zipfile.ZipFile(package) as z:
            assert z.testzip() is None
            p=json.loads(z.read('project.json'))
            assert len(p['assemblies'])>=4
        context.close()
        context=browser.new_context(viewport={'width':390,'height':844},has_touch=True,device_scale_factor=2,reduced_motion='reduce')
        page=observe(context.new_page());page.goto(base.rstrip('/')+'/techne.html?lang=en#store',wait_until='domcontentloaded')
        ready('store');page.locator('#project-file').set_input_files(package)
        expect(page.locator('#part option')).to_have_count(len(p['parts']))
        reducer=next(q for q in p['assemblies'] if q['type']=='reducer')
        page.locator('#part').select_option(reducer['partId']);page.locator('[data-tab=assembly]').tap()
        ready('assembly');expect(ta('stats')).to_contain_text('-360 rpm')
        before=ta('angle').inner_text();ta('step').tap();assert before!=ta('angle').inner_text()
        snap('fresh-profile-390',True)
        mark('S18 clean profile, restored coordinates and touch step at DPR 2')
    except Exception:
        report['traceback']=traceback.format_exc();store()
        try:
            print(page.locator('#warning').all_text_contents(),flush=True)
            page.screenshot(path=out/'error.png')
        except Exception:pass
        raise
    finally:
        context.close()

if __name__=='__main__':
    base=sys.argv[1];out=Path(sys.argv[2])
    assert urlsplit(base).hostname in ('localhost','127.0.0.1','::1')
    expect.set_options(timeout=30000)
    with sync_playwright() as pw:
        for k,engine in enumerate(sys.argv[3:] or ['chromium']):
            executable=os.getenv('TECH_'+engine.upper())
            family='chromium' if engine in ('chrome','edge') else engine
            options={'executable_path':executable} if executable else {'channel':'msedge' if engine=='edge' else 'chrome'} if engine!=family else {}
            with getattr(pw,family).launch(**options) as browser:run(browser,base,out/engine,engine,k==0)
