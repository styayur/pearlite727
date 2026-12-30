"""Navigate all marine cases and the evidence index. URL OUT [engine] [revision]."""
import os,sys,json,re
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright,expect

url=sys.argv[1].rstrip('/')+'/'
dest=Path(sys.argv[2])
engine=sys.argv[3] if len(sys.argv)>3 else 'chrome'
rev=sys.argv[4] if len(sys.argv)>4 else None
dest.mkdir(exist_ok=True,parents=True)
studies={'crank':('diameter',320),'liner':('rise',45),'ring':('gap',0),'valve':('hot',690),
    'propeller':('speed',24),'stern':('gap',0),'tube':('loss',2),'pump':('area',8)}

def run(browser,width,language,control):
    name=f'{engine}-{width}-{language}'
    page=browser.new_page(viewport={'width':width,'height':844},has_touch=control=='touch',
        device_scale_factor=2 if width==390 else 1,accept_downloads=True)
    errors=[]; seen=[]; rows=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('request',lambda r:seen.append(r.url))
    page.on('response',lambda r:errors.append([r.status,r.url]) if r.status>=400 else None)
    page.set_default_timeout(75000 if rev else 12000)
    loc=page.locator
    def use(x):
        if control=='touch': x.tap()
        elif control=='keyboard':x.press('Enter')
        else:x.click()
    def check(selector):
        assert loc('article').evaluate('e=>e.scrollWidth<=e.clientWidth+1'),(name,selector)
        if language=='en':
            assert not re.search('[一-鿿]',loc(selector).inner_text()),loc(selector).inner_text()
        assert not errors,errors
    def get(button,target):
        with page.expect_download() as dl:use(button)
        if not (width==1366 and engine=='chrome'):
            return json.loads(dl.value.path().read_bytes())
        dl.value.save_as(target)
        return json.loads(target.read_bytes())
    try:
        page.goto(url+'?lang='+language+'#guide/marine',wait_until='domcontentloaded')
        case=loc('#sea-case')
        case.wait_for()
        assert not any('evidence-data' in r or 'knowledge-map' in r for r in seen)
        bar=loc('.sea-bar button')
        for key,(parameter,value) in studies.items():
            if key!=case.input_value():case.select_option(key)
            check('.sea-lab')
            assert loc('.sea-drawing svg').count()==1
            loc('[data-sea=process]').select_option('1')
            use(bar.nth(1))
            use(bar.first)
            loc('[data-sea=environment]').select_option('1')
            field=loc(f'[type=number][data-input={parameter}]')
            field.fill('')
            expect(field).to_have_attribute('aria-invalid','true')
            expect(bar.last).to_be_disabled()
            expect(loc('.sea-steps button').last).to_be_disabled()
            field.fill(str(value))
            expect(bar.last).to_be_enabled()
            if key=='tube':
                loc('[type=number][data-input=wall]').fill('2')
                expect(loc('.sea-reading')).to_have_attribute('data-condition','blocked')
                loc('[type=number][data-input=wall]').fill('3')
            use(loc('.sea-lab .ep-explain summary'))
            assert loc('.sea-lab .ep-explain a[href^=https]').count()>=2
            check('.sea-lab')
            if key in ('crank','stern') and engine=='chrome':
                loc('.sea-lab').evaluate('e=>e.scrollIntoView({block:"start"})')
                page.screenshot(path=dest/(name+'-'+key+'.png'))
            use(bar.first)
            loc('.sea-lab textarea').fill('Inspect P · Δ 0.01 mm')
            check('.sea-lab')
            note=get(bar.last,dest/(name+'-'+key+'.json'))
            assert note['result']['id']==key and note['reference']['params']['process']==1
            assert note['result']['params'][parameter]==value and note['result']['params']['environment']==1
            assert note['reference']['params'][parameter]!=value and '0.01 mm' in note['notes']
            assert all(r['url'].startswith('https://') for r in note['references'])
            if key in ['ring','stern']:assert note['result']['value']<0
            if key=='crank':assert abs(note['reference']['value']/note['result']['value']-8)<1e-9
            related=loc('.sea-links [data-case]')
            target=related.get_attribute('data-case')
            use(related)
            expect(loc('#engineering-case')).to_have_value(target,timeout=55000)
            use(loc('.pg-head [data-back]'))
            expect(loc('.sea-lab textarea')).to_have_value(note['notes'])
            expect(related).to_be_focused()
            rows.append([key,target,note['result']['value'],note['result']['unit']])
        use(loc('.sea-lab .ep-explain summary'))
        use(loc('.sea-lab .ep-explain a[data-chapter=validation]'))
        data=loc('.ev-bar select')
        data.wait_for()
        for key in ['thermal','fatigue','cooling','tensile','hardness']:
            data.select_option(key)
            use(loc('.ev-lab details:not([class]) summary').first)
            check('.ev-lab')
            observed=get(loc('.ev-bar button'),dest/(name+'-'+key+'.json'))
            assert observed['source']['redistribute'] and observed['observations']
        assert not any('knowledge-map' in r for r in seen)
        use(loc('.ev-inspect summary'))
        search=loc('.ev-inspect input')
        search.fill('result/sea-pump')
        use(loc('.ev-inspect button').first)
        use(loc('.ev-related button').filter(has_text='ref/sea-evidence-pump'))
        pump_source = 'https://restservice.epri.com/publicdownload/000000003002003191/0/Product#page=26'
        expect(loc('.ev-inspect a').first).to_have_attribute('href', pump_source)
        index=get(loc('.ev-inspect > button'),dest/(name+'-index.json'))
        assert len(index)==len({row['id'] for row in index})>500
        check('.ev-lab')
        if rev:
            unbound=[s for s in seen if urlsplit(s).path.endswith(('.js','.mjs','.css','.json')) and 'rev='+rev not in s
                     and not s.endswith(('/version.json','/source-info.json'))]
            assert not unbound,unbound
        assert not errors,errors
        summary=dict(url=url,version=browser.version,control=control,engine=engine,lang=language,width=width,
                     revision=rev,requests=len(seen),index=len(index),cases=rows,errors=errors)
        (dest/(name+'-verified.json')).write_text(json.dumps(summary,ensure_ascii=False,indent=2),encoding='utf8')
        print(name,summary,flush=True)
    except Exception:
        print(name,rows,errors,page.url,flush=True)
        page.screenshot(path=dest/(name+'-failure.png'))
        raise
    finally:
        page.close()

with sync_playwright() as pw:
    kind,kwargs={'chrome':(pw.chromium,dict(executable_path=os.environ['CHROME_PATH']) if os.getenv('CHROME_PATH') else dict(channel='chrome')),
        'edge':(pw.chromium,dict(executable_path=os.environ['PRAXIS_EDGE_PATH']) if os.getenv('PRAXIS_EDGE_PATH') else dict(channel='msedge')),
        'firefox':(pw.firefox,{}),'webkit':(pw.webkit,dict(executable_path=os.getenv('WEBKIT_PATH')))}[engine]
    with kind.launch(**kwargs) as browser:
        run(browser,1366,'en','mouse')
        if not rev:
            run(browser,390,'bi','touch')
            run(browser,768,'zh','keyboard')
