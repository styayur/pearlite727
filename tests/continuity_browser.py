"""Operate a live workshop, using browser UI, downloads and optional historic captures.

python tests/continuity_browser.py URL OUT [chrome|edge|firefox|webkit] [legacy-013.json ...]
"""
from pathlib import Path
import sys, json, os, xml.etree.ElementTree as xml
from playwright.sync_api import sync_playwright, expect

base=sys.argv[1].rstrip('/')+'/'
out=Path(sys.argv[2])
out.mkdir(exist_ok=True,parents=True)
engine=sys.argv[3] if len(sys.argv)>3 else 'chrome'
fixtures=[Path(x) for x in sys.argv[4:]]
rows=[]
def run(browser,w,h,lang,control,zoom=1,forced=False,gray=False):
    name=f'{engine}-{control}-{w}-{lang}' + ('-contrast' if forced else '')
    page=browser.new_page(viewport={'width':w,'height':h},device_scale_factor=zoom,
        has_touch=control=='touch',reduced_motion='reduce',accept_downloads=True,forced_colors='active' if forced else 'none')
    errors=[]
    page.on('pageerror',lambda error:errors.append(str(error)))
    page.on('response',lambda response:errors.append([response.status,response.url]) if response.status>=400 else None)
    page.set_default_timeout(13000)
    loc=page.locator
    ct=lambda key:loc('[data-ct="'+key+'"]')
    val=lambda key:loc('[data-ct-value="'+key+'"]')
    verdict=loc('[data-ct-verdict]')
    def go(target):
        if control=='touch':target.tap()
        elif control=='keyboard':
            target.focus()
            target.press('Enter')
        else:target.click()
    def press(key):go(ct(key))
    def select(key,value):
        if control=='keyboard':
            choices=ct(key).locator('option').evaluate_all('opts=>opts.map(o=>o.value)')
            ct(key).focus()
            ct(key).press('Home')
            for _ in range(choices.index(value)):ct(key).press('ArrowDown')
            ct(key).press('Enter') if engine!='chrome' else None
        else:ct(key).select_option(value)
        expect(ct(key)).to_have_value(value)
    def step(expected):
        if expected!='form':expect(ct('action')).to_have_value(expected)
        press('execute')
        assert not loc('.ct-notice').inner_text().startswith('Operation failed')
    def fill(key,v):
        if control=='keyboard':
            ct(key).focus()
            ct(key).press('Control+a')
            ct(key).press_sequentially(str(v))
        else:ct(key).fill(str(v))
    def snap(key,target='.ct-lab'):
        loc(target).first.evaluate('e=>e.scrollIntoView({block:"start"})')
        page.wait_for_timeout(100)
        assert loc('article').evaluate('a=>a.scrollWidth<=a.clientWidth+1'),(name,key)
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
        assert loc('.ct-lab').evaluate("""h=>Array.from(h.querySelectorAll('input:not([type=file]),select,button,svg')).filter(e=>e.getClientRects().length)
            .every(e=>{const b=e.getBoundingClientRect(),c=h.getBoundingClientRect();return b.width>0&&b.left>=c.left-2&&b.right<=c.right+2})"""),(name,key)
        if lang=='en':assert not loc('.ct-lab').evaluate("e=>/\\p{Script=Han}/u.test(e.innerText)"),(name,key)
        page.screenshot(path=out/(name+'-'+key+'.png'))
        assert not errors,errors
    def get(key,file):
        with page.expect_download() as download:press(key)
        download.value.save_as(file)
        return file.read_text(encoding='utf-8-sig')
    def open_stock():
        stock=loc('[data-ct-panel=stock]')
        if stock.get_attribute('open') is None:go(stock.locator('summary'))
    def restore(path):
        open_stock()
        page.once('dialog',lambda d:d.accept())
        ct('file').set_input_files(path)
        expect(loc('.ct-notice')).to_contain_text('恢复' if lang!='en' else 'restored')
    try:
        page.goto(base+'?lang='+lang+'#guide/continuity')
        ct('execute').wait_for(timeout=45000)
        if gray:page.add_style_tag(content='body{filter:grayscale(1)}')
        if zoom==2 and w==683: # Chromium desktop page zoom uses half the CSS viewport at twice the DPR.
            assert page.evaluate('devicePixelRatio')==2
        expect(loc('.ct-caption')).to_contain_text('0.45 wt% C')
        snap('start')
        step('form')
        expect(loc('.ct-caption')).to_contain_text('0.45 wt% C')
        step('harden')
        step('temper')
        step('rough')
        fill('offset',45)
        step('finish')
        expect(verdict).to_have_attribute('data-ct-verdict','fail')
        step('measure')
        expect(verdict).to_have_attribute('data-ct-verdict','fail')
        press('bearing')
        step('assemble')
        expect(verdict).to_have_attribute('data-ct-verdict','fail')
        expect(val('coldGap')).to_contain_text('-35')
        snap('interference','.ct-live')
        step('diagnose')
        select('node','4')
        press('fork')
        expect(ct('item')).to_have_value('p5')
        expect(ct('compare')).to_have_value('p1')
        fill('offset',-10)
        fill('taper',4)
        step('finish')
        expect(val('actual')).to_contain_text('19.99')
        press('undo')
        expect(val('actual')).to_contain_text('20.3')
        press('redo')
        expect(val('actual')).to_contain_text('19.99')
        if control=='touch':
            loc('.ct-probe').tap(position={'x':49,'y':66})
            assert int(ct('station').input_value())<40
        ct('probe').press('Home')
        expect(val('actual')).to_contain_text('19.988')
        ct('probe').press('End')
        expect(val('actual')).to_contain_text('19.992')
        fill('temperature',35)
        step('measure')
        expect(verdict).to_have_attribute('data-ct-verdict','pass')
        snap('inspection','.ct-outcome')
        step('assemble')
        expect(val('coldGap')).to_contain_text('18')
        step('service')
        expect(verdict).to_have_attribute('data-ct-verdict','pass')
        gap=val('hotGap').inner_text()
        snap('service','.ct-live')
        fill('shaftTemp',170)
        fill('torque',300)
        step('service')
        expect(verdict).to_have_attribute('data-ct-verdict','fail')
        expect(val('power')).to_have_text('—')
        snap('seizure','.ct-live')
        select('action','diagnose')
        step('diagnose')
        snap('comparison','.ct-branch')
        sizes={}
        for fmt in ['md','json','csv','svg','html']:
            path=out/(name+'-report.'+fmt)
            text=get('export-'+fmt,path)
            assert all(v in text for v in ['continuity-1','p1','p5','p4','ct-metrology','ct-bearing','https://']),fmt
            if fmt=='svg':assert xml.parse(path).getroot().tag.endswith('svg')
            if fmt=='html':
                printed=browser.new_page()
                printed.set_content(text)
                expect(printed.locator('table')).to_be_visible()
                if control=='mouse' and engine=='chrome':printed.pdf(path=out/'report.pdf',format='A4')
                printed.close()
            if fmt=='json':
                doc=json.loads(text)
                assert doc['log']['branch']=={'id':'p1','step':4}
                assert doc['state']['service']['problems']==['seizure','overload']
                assert doc['state']['fit']['mate']['id']=='p4'
            sizes[fmt]=path.stat().st_size
        select('action','service')
        fill('shaftTemp',50)
        fill('torque',60)
        step('service')
        expect(verdict).to_have_attribute('data-ct-verdict','pass')
        assert val('hotGap').inner_text()==gap
        fill('torque',401)
        step('service')
        expect(ct('torque')).to_have_value('401')
        expect(ct('torque')).to_have_attribute('aria-invalid','true')
        expect(verdict).to_have_attribute('data-ct-verdict','pass')
        fill('torque',60)
        page.locator('.pg-head select').select_option('bi' if lang!='bi' else 'en')
        expect(ct('torque')).to_have_value('60')
        page.locator('.pg-head select').select_option(lang)
        select('action','measure')
        fill('temperature',67)
        link=loc('.ct-lab a[data-chapter=dossier]')
        go(link)
        expect(loc('[data-record=workpiece]')).to_have_value('p5')
        go(loc('[data-back]'))
        expect(ct('temperature')).to_have_value('67')
        expect(ct('item')).to_have_value('p5')
        press('save')
        expect(loc('.ct-notice')).to_contain_text('读回' if lang!='en' else 'Verified')
        page.reload()
        page.once('dialog',lambda d:d.accept())
        press('restore')
        expect(ct('item').locator('option[value=p5]')).to_have_count(1)
        expect(ct('item')).to_have_value('p5')
        expect(verdict).to_have_attribute('data-ct-verdict','pass')
        expect(val('coldGap')).to_contain_text('18')
        expect(ct('torque')).to_have_value('60')
        assert val('hotGap').inner_text()==gap
        open_stock()
        exported=json.loads(get('export-scene',out/(name+'-scene.json')))
        assert exported['version']==9 and exported['model']=='workshop-8'
        assert len(exported['scene']['items'])==5
        page.keyboard.press('Escape')
        page.wait_for_timeout(400)
        page.screenshot(path=out/(name+'-bench.png'))
        restored=[]
        if control=='mouse' and fixtures:
            page.evaluate("location.hash='#guide/continuity'")
            ct('execute').wait_for()
            for src in fixtures:
                restore(src)
                expect(ct('item')).to_have_value('p1')
                step('form')
                select('action','rough')
                step('rough')
                step('finish')
                step('measure')
                expect(verdict).to_have_attribute('data-ct-verdict','pass')
                press('save')
                expect(loc('.ct-notice')).to_contain_text('读回' if lang!='en' else 'Verified')
                page.reload()
                page.once('dialog',lambda d:d.accept())
                press('restore')
                expect(verdict).to_have_attribute('data-ct-verdict','pass')
                expect(val('actual')).to_contain_text('19.99')
                open_stock()
                prior=json.loads(src.read_text(encoding='utf-8-sig'))
                updated=json.loads(get('export-scene',out/(name+'-'+src.stem+'-resaved.json')))
                old=next(row for row in prior['scene']['items'] if row['id']=='p1')
                after=next(row for row in updated['scene']['items'] if row['id']=='p1')
                assert old['thermal']==after['fabrication']['source']['thermal']
                assert prior['scene'].get('casebook')==updated['scene'].get('casebook')
                restored.append({'file':src.name,'version':prior['version'],'model':prior['model'],'restored':True})
            bad=out/'broken.json'
            bad.write_text('{"version":9}',encoding='utf8')
            ct('file').set_input_files(bad)
            expect(loc('.ct-notice')).to_contain_text('失败' if lang!='en' else 'validation')
            expect(val('actual')).to_contain_text('19.99')
        assert not errors,errors
        result=dict(name=name,version=browser.version,width=w,height=h,language=lang,control=control,
            dpi=zoom,forcedColors=forced,grayscale=gray,fitFailureMicrons=-35,goodGap=gap,
            branch='p1 #4 → p5',mate='p4',restored=True,legacy=restored,formats=sizes,errors=errors)
        rows.append(result)
        print(json.dumps(result,ensure_ascii=False),flush=True)
        (out/(engine+'-continuity.json')).write_text(json.dumps(rows,ensure_ascii=False,indent=2),encoding='utf8')
    except Exception:
        print('errors',errors,'url',page.url,flush=True)
        page.screenshot(path=out/(name+'-error.png'))
        raise
    finally:page.close()

with sync_playwright() as api:
    options={'chrome':(api.chromium,dict(executable_path=os.environ['CHROME_PATH']) if os.getenv('CHROME_PATH') else dict(channel='chrome')),'edge':(api.chromium,
        dict(executable_path=os.environ['PRAXIS_EDGE_PATH']) if os.getenv('PRAXIS_EDGE_PATH') else dict(channel='msedge')),
        'webkit':(api.webkit,dict(executable_path=os.getenv('WEBKIT_PATH'))),'firefox':(api.firefox,{})}
    runner,kwargs=options[engine]
    with runner.launch(**kwargs) as browser:
        run(browser,1366,768,'zh','mouse')
        run(browser,390,844,'en','touch',2)
        if engine=='chrome':
            run(browser,683,384,'bi','keyboard',2,True)
            run(browser,320,700,'zh','touch',1,False,True)
