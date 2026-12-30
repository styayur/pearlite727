"""Playwright end-to-end runs. URL OUT [chrome|msedge|firefox|webkit]."""
import csv
import json
import os
from pathlib import Path
import re
import sys
from playwright.sync_api import expect, sync_playwright

url = sys.argv[1].rstrip('/')+'/'
out = Path(sys.argv[2])
out.mkdir(parents=True, exist_ok=True)


def check(browser,engine,width,language,zoom=1):
    touch=width<=400
    page=browser.new_page(viewport={'width':width,'height':900},reduced_motion='reduce',
                          device_scale_factor=1,has_touch=touch)
    errors=[]
    page.set_default_timeout(14000)
    page.on('pageerror',lambda x:errors.append(str(x)))
    page.on('response',lambda x:errors.append([x.url,x.status]) if x.status>=400 else None)
    loc=page.locator
    prefix=engine+'-'+str(width)+'-'+language+'-'+str(zoom)+'x'
    result=dict(engine=engine,version=browser.version,width=width,touch=touch,language=language,
                zoom_css=zoom,errors=errors,widths=[],S3=[],S4=[],defects={},strength={})
    canvas=loc('.ms-canvas').first
    lab=loc('.ms-lab')
    def settle():
        page.evaluate('()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))')
    def click(node):
        if touch:
            node.tap()
        else:
            node.click()
    def shot(name,node=None):
        if engine!='chrome':
            return
        (node or canvas).evaluate('n=>n.scrollIntoView({block:"center"})')
        settle()
        page.screenshot(path=out/(prefix+'-'+name+'.png'))
    def visit(chapter):
        page.goto(url+'?lang='+language+'#guide/'+chapter,wait_until='domcontentloaded')
        canvas.wait_for()
        if zoom!=1:
            page.evaluate("z=>document.body.style.zoom=z",zoom)
        settle()
    def choice(name,value):
        lab.locator('[data-choice="'+name+'"]').select_option(value)
    def number(name):
        return lab.locator('input[type=number][data-input="'+name+'"]')
    def put(name,value):
        number(name).fill(str(value))
        assert number(name).get_attribute('aria-invalid')!='true',name
    def value(name):
        return lab.locator('[data-value="'+name+'"]').inner_text()
    def action(name):
        return lab.locator('[data-action="'+name+'"]')
    def tap(name):
        click(action(name))
    def widthCheck(name):
        settle()
        checks=lab.evaluate("""n=>{
          const a=n.closest('article');
          return {width:a.clientWidth,content:a.scrollWidth,canvas:n.querySelector('canvas').clientWidth,
             tooWide:[...n.querySelectorAll('.ms-layout,.ms-tools,.ms-readings,select,button,.ms-pair,summary,.ep-number')]
               .filter(x=>x.clientWidth&&x.scrollWidth>x.clientWidth+3).map(x=>[x.className,x.innerText.slice(0,28),x.scrollWidth-x.clientWidth])}
        }""")
        result['widths'].append({'name':name,**checks})
        assert checks['width']+2>=checks['content'],(name,checks)
        assert checks['canvas']>=195 and not checks['tooWide'],(name,checks)
        content=lab.inner_text()
        assert not re.search(r'\b(?:NaN|Infinity|undefined)\b',content)
        if language=='en':
            assert not re.search(r'[\u4e00-\u9fff]',content),(name,content[:150])
    def hashFrame():
        settle()
        return canvas.evaluate("""n=>{
          const c=n.getContext('2d').getImageData(0,0,n.width,n.height).data;
          let h=0;for(let i=0;i<c.length;i+=16)h=(Math.imul(h,31)+c[i])|0;
          return h;
        }""")
    def through(chapter,back):
        link=lab.locator('a[data-chapter="'+chapter+'"]').first
        click(link)
        loc('article[data-topic="'+chapter+'"] .ms-canvas').first.wait_for()
        settle()
        click(loc('.pg-head [data-back]'))
        loc('article[data-topic="'+back+'"] .ms-canvas').first.wait_for()
        settle()

    try:
        visit('crystal')
        widthCheck('crystal')
        def crystal():
            state={k:value(k) for k in ('volume','density','near','units','short')}
            state['axes']=[number(a).input_value() for a in 'abc']
            state['hash']=hashFrame()
            result['S3'].append(state)
        crystal()
        assert value('density')=='7.7129 g/cm³'
        assert value('near')=='6 Fe'
        shot('S3-reference')
        number('a').fill('0.1')
        expect(number('a')).to_have_attribute('aria-invalid','true')
        assert value('density')=='7.7129 g/cm³'
        put('a',.65)
        crystal()
        assert value('density')=='6.0338 g/cm³' and value('near')=='1 Fe'
        tap('equal')
        crystal()
        assert value('volume')=='0.274625 nm³' and value('units')=='12 Fe + 4 C'
        assert len({row['hash'] for row in result['S3']})==3
        shot('S3-equal')
        tap('fit')
        assert value('near')=='6 Fe'
        h=loc('input[name=hkl]')
        h.fill('0 0 0')
        expect(h).to_have_attribute('aria-invalid','true')
        h.fill('1 -1 0')
        loc('input[name=uvw]').fill('1 1 0')
        put('offset',55)
        put('copies',2)
        put('radius',45)
        tap('normal')
        shot('S3-slice')
        expect(lab.locator('[data-choice=show]')).to_have_value('slice')
        h0=hashFrame()
        canvas.press('ArrowRight')
        assert h0!=hashFrame()
        canvas.press('+')
        assert h0!=hashFrame()
        first=canvas.evaluate('c=>Array.from(c.getContext("2d").getImageData(0,0,c.width,c.height).data.filter((_,i)=>i%16===0))')
        through('diffusion','crystal')
        assert number('copies').input_value()=='2' and h.input_value()=='1 -1 0'
        later=canvas.evaluate('c=>Array.from(c.getContext("2d").getImageData(0,0,c.width,c.height).data.filter((_,i)=>i%16===0))')
        assert len(first)==len(later),(len(first),len(later))
        # GPU/CPU rasterization may differ slightly at antialiased edges.
        result['restored_pixel_mae']=sum(abs(x-y) for x,y in zip(first,later))/len(first)
        assert result['restored_pixel_mae']<1,result['restored_pixel_mae']
        for s,n in [('sc','6'),('bcc','8'),('fcc','12'),('hcp','12'),('alpha','8'),('gamma','12')]:
            choice('structure',s)
            assert value('near')==n
            assert lab.locator('input:invalid').count()==0
        choice('mode','defects')
        for mode in ['vacancy','interstitial','substitution','edge','screw','circuit','boundary','glide','barrier']:
            choice('defect',mode)
            tap('reset')
            tap('step')
            assert number('stepNumber').input_value()=='1'
            put('stepNumber',20)
            result['defects'][mode]=lab.locator('.ms-readings').inner_text()
            if mode=='circuit':
                assert value('jump')=='[1 0 0]'
                choice('circuitType','screw')
                assert value('jump')=='[0 0 1]'
                choice('jump','outside')
                assert value('jump')=='[0 0 0]'
            if mode=='barrier':
                assert lab.locator('.ms-warning').inner_text()
                shot('barrier')
                tap('remove')
                assert lab.locator('.ms-warning').inner_text()==''
                tap('play')
                page.wait_for_timeout(530)
                tap('play')
                stop=number('stepNumber').input_value()
                page.wait_for_timeout(360)
                assert number('stepNumber').input_value()==stop and 0<int(stop)<20
        widthCheck('defects')
        click(lab.locator('a[data-chapter=atlas-2]').first)
        loc('article[data-topic=atlas-2] .at-topic').first.wait_for()
        target=loc('article[data-topic=atlas-2] .at-topic').nth(3)
        expect(target).to_have_attribute('tabindex','-1')
        assert page.url.endswith('#guide/atlas-2/topic-4')
        click(target.locator('summary').first)
        expect(target.locator('details').first).to_have_attribute('open','')
        click(loc('.pg-head [data-back]'))
        expect(number('stepNumber')).to_have_value(stop)

        visit('diffusion')
        widthCheck('diffusion')
        def profile():
            page.mouse.move(1,1)
            settle()
            state={k:value(k) for k in ('depth','coefficient','balance','minimum')}
            state.update(temperature=number('temperature').input_value(),hours=number('hours').input_value(),
                         probe=lab.locator('.ms-chart .ms-info').inner_text(),hash=hashFrame())
            result['S4'].append(state)
        profile()
        assert value('depth')=='0.833 mm'
        tap('compare')
        put('temperature',1373)
        profile()
        assert value('depth')=='1.5154 mm'
        assert '0.48495' in result['S4'][-1]['probe'] and 'Δ =' in result['S4'][-1]['probe']
        shot('S4-temperature')
        put('hours',8)
        profile()
        assert value('depth')=='≥ 3 mm'
        assert len({row['hash'] for row in result['S4']})==3
        shot('S4-time')
        canvas.press('Home')
        canvas.press('ArrowRight')
        assert number('face').input_value()=='1'
        if touch:
            canvas.tap()
        else:
            canvas.hover()
            assert number('face').input_value()=='1'
            page.keyboard.press('Escape')
            canvas.click()
        face=number('face').input_value()
        assert int(face)>10
        click(lab.locator('[data-value=depth]').locator('..').locator('button'))
        expect(lab.locator('details[data-ms-key=depth]')).to_have_attribute('open','')
        widthCheck('explain')
        through('grains','diffusion')
        assert number('face').input_value()==face
        assert number('hours').input_value()=='8'
        expect(action('erase')).to_be_visible()
        expect(lab.locator('details[data-ms-key=depth]')).to_have_attribute('open','')
        if width>1000 and zoom==1:
            click(lab.locator('details[data-ms-key=table] > summary'))
            with page.expect_download() as waiter:
                tap('savePair')
            target=out/(prefix+'-profile.csv')
            waiter.value.save_as(target)
            rows=list(csv.DictReader(target.open(encoding='utf8')))
            assert len(rows)==162 and {r['run'] for r in rows}=={'current','reference'}
        tap('erase')
        choice('quantity','flux')
        put('hours',0)
        assert value('depth')=='0 mm'
        choice('boundaryType','closed')
        choice('quantity','gradient')
        put('hours',2)
        assert value('inlet')=='0 kg/m²' and value('outlet')=='0 kg/m²'
        choice('diffMode','manual')
        put('dInput',14)
        choice('boundaryType','reservoirs')
        put('right',.05)
        assert value('depth')=='—'
        click(lab.locator('details[data-ms-key=numerics] > summary'))
        put('cells',160)
        put('ratio',.05)
        put('dInput',150)
        put('hours',12)
        assert '368640' in lab.locator('[data-ms-key=numerics]').inner_text()
        assert abs(float(value('balance').split()[0]))<1e-12
        result['extreme']={key:value(key) for key in ('coefficient','balance','minimum')}
        for key in ['audit','observations']:
            click(lab.locator('details[data-ms-key='+key+'] > summary'))
        widthCheck('audit')
        shot('observations',lab.locator('details[data-ms-key=observations]'))

        visit('grains')
        widthCheck('grains')
        shot('grain')
        before=lab.locator('.ms-poly+.ms-bar+.ms-info').inner_text()
        canvas.press('ArrowRight')
        assert before!=lab.locator('.ms-poly+.ms-bar+.ms-info').inner_text()
        put('under',0)
        assert value('critical')=='—' and action('play').is_disabled()
        put('under',120)
        assert '3.177' in value('critical')
        tap('reset')
        assert value('grainsCount')=='45'
        tap('step')
        for kind in ['coarsen','recrystallize']:
            choice('kind',kind)
            old=float(value('energy').split()[0])
            tap('step')
            assert float(value('energy').split()[0])<=old
            widthCheck(kind)
            if kind=='recrystallize':
                tap('play')
                page.wait_for_timeout(760)
                tap('play')
                shot('recrystallize')
        assert '220 MPa' in value('strength')
        for kind in ['hall','misfit','particle','forest','thermalPath']:
            choice('mechanism',kind)
            if kind=='thermalPath':
                put('heat',700)
                choice('cooling','fast')
                assert lab.locator('.ms-mechanism .ms-warning').inner_text()
            result['strength'][kind]=value('strength')
        widthCheck('strength')
        assert not errors,errors
        print('PASS',prefix,flush=True)
    except Exception:
        page.screenshot(path=out/(prefix+'-failure.png'))
        raise
    finally:
        (out/(prefix+'.json')).write_text(json.dumps(result,indent=2,ensure_ascii=False)+'\n',encoding='utf8')
        page.close()


def main():
    with sync_playwright() as pw:
        for engine in sys.argv[3:] or ['chrome','msedge','firefox','webkit']:
            if engine=='msedge' and os.environ.get('PRAXIS_EDGE_PATH'):
                browser=pw.chromium.launch(executable_path=os.environ['PRAXIS_EDGE_PATH'])
            elif engine in ('chrome','msedge'):
                browser=pw.chromium.launch(channel=engine)
            else:
                browser=getattr(pw,engine).launch()
            with browser:
                check(browser,engine,1366,'zh')
                check(browser,engine,390,'bi')
                if engine=='chrome':
                    check(browser,engine,1280,'en',2)


if __name__=='__main__':
    main()
