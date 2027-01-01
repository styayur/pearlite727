"""Textbook paths, drafts, numerical feedback, progressive disclosure and browser checks.

Arguments: site URL, evidence directory, optional local axe-core JS, optional baseline URL.
"""
import base64
import json
import os
import re
import sys
import time
from pathlib import Path
from tempfile import TemporaryDirectory
from playwright.sync_api import expect, sync_playwright

base=sys.argv[1].rstrip('/')+'/'
out=Path(sys.argv[2])
out.mkdir(exist_ok=True,parents=True)
axe=Path(sys.argv[3]).resolve() if len(sys.argv)>3 else None
old=sys.argv[4].rstrip('/')+'/' if len(sys.argv)>4 else None
edge=os.environ.get('PRAXIS_EDGE_PATH')
results=[]
errors=[]

def ready(p,site,lang,topic):
    p.goto(site+'?lang='+lang+'#guide/'+topic,wait_until='networkidle')
    expect(p.locator('article')).to_have_attribute('data-topic',topic.split('/')[0])

def audit(p,name):
    if not axe:return
    p.add_script_tag(path=axe)
    report=p.evaluate("""async()=>{const r=await axe.run(document,{runOnly:{type:'tag',
      values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}})
      return {passes:r.passes.length,incomplete:r.incomplete.map(x=>x.id),violations:
        r.violations.map(x=>({id:x.id,nodes:x.nodes.map(n=>[n.target,n.failureSummary])}))}}""")
    (out/(name+'-axe.json')).write_text(json.dumps(report,indent=2),encoding='utf8')
    assert report['violations']==[],report

def check(p,name,save=False):
    p.wait_for_timeout(75)
    a=p.locator('article')
    overflow=a.evaluate('e=>e.scrollWidth-e.clientWidth')
    assert overflow<=1,(name,overflow)
    if save:p.screenshot(path=out/(name+'.png'))
    assert not errors,errors
    results.append(dict(state=name,overflow=overflow))

def chapters(p):
    q=p.locator
    loads=[]
    p.on('request',lambda r:loads.append(r.url))
    ready(p,base,'en','curriculum')
    expect(q('.tb-route select')).to_be_visible()
    assert not [u for u in loads if re.search(r'(guide-atlas|textbook)-\d+\.json',u)]
    expect(q('.tb-route option')).to_have_count(7)
    expect(q('.tb-route h2')).to_have_text('Materials from scratch')
    assert not re.search(r'[\u4e00-\u9fff]',q('.tb-route').text_content())
    for k in ['intro','major','process','metrology','iron','mechanics','marine']:
        q('.tb-route select').select_option(k)
        assert q('.tb-route li').count()>=6
        q('.tb-route input').first.press('Space')
        assert q('.tb-route output').text_content().startswith('1 /')
        assert q('.tb-route a').last.get_attribute('href').endswith('/practice')
    p.reload(wait_until='networkidle')
    expect(q('.tb-route select')).to_have_value('marine')
    expect(q('.tb-route input').first).to_be_checked()
    q('.tb-route select').select_option('iron')
    q('.tb-route a').first.press('Enter')
    expect(q('article')).to_have_attribute('data-topic','atlas-4')
    expect(q('.at-topic').nth(7)).to_be_focused()
    p.wait_for_timeout(100)
    assert sum('/textbook-4.json' in u for u in loads)==1
    assert not [u for u in loads if re.search(r'/textbook-(?!4)\d+\.json',u)]
    q('[data-back]').click()
    expect(q('.tb-route select')).to_have_value('iron')
    q('.tb-route a').last.click()
    expect(q('.tb-practice')).to_have_attribute('open','')
    expect(q('.tb-kind')).to_have_value('concept')
    for i,x in enumerate(['.212','5.00e-6','0.900','10.0','22.1','40.0','37.5','17.2','167','37.7','5.00','.400'],1):
        topic='atlas-'+str(i)
        p.evaluate("id=>location.hash='guide/'+id+'/practice'",topic)
        expect(q('article')).to_have_attribute('data-topic',topic)
        expect(q('.tb-practice')).to_have_attribute('open','')
        for kind in ['concept','graph','lab','decision']:
            q('.tb-kind').select_option(kind)
            expect(q('.tb-solution p').first).to_be_hidden()
            q('.tb-answer textarea').fill('Notes '+topic+' '+kind)
            q('.tb-first summary').press('Enter')
            expect(q('.tb-first p')).to_be_visible()
            q('.tb-next summary').press('Enter')
            expect(q('.tb-next p')).to_be_visible()
            q('.tb-solution summary').press('Enter')
            expect(q('.tb-solution .at-limit')).to_be_visible()
            assert not re.search(r'[\u4e00-\u9fff]',q('.tb-question').text_content())
        q('.tb-kind').select_option('calculation')
        field=q('.tb-answer input')
        for raw,status in [('1e999','invalid'),('0','retry'),(x,'match')]:
            field.fill(raw)
            field.press('Enter')
            expect(q('.tb-message')).to_have_attribute('data-result',status)
        q('.tb-variants select').select_option('5')
        expect(field).to_have_value('')
        field.fill('3.14')
        q('.tb-variants select').select_option('0')
        expect(field).to_have_value(x)
        expect(q('.tb-message')).to_have_attribute('data-result','match')
        q('.tb-kind').select_option('lab')
        expect(q('.tb-answer textarea')).to_have_value('Notes '+topic+' lab')
        expect(q('.tb-solution p').first).to_be_visible()
        # The toggle event may still be queued when tasks change.
        assert q('.tb-kind').evaluate("""el=>{
          const fold=()=>document.querySelector('.tb-solution');
          for(const open of [false,true]){
            fold().open=open;
            for(const kind of ['graph','lab']){
              el.value=kind;
              el.dispatchEvent(new Event('change'));
            }
            if(fold().open!==open)return false;
          }
          return true;
        }""")
        check(p,'tasks-'+topic)

def visual(p,site,lang,key,before=False):
    q=p.locator
    ready(p,site,lang,'atlas-3')
    expect(q('.at-topic').first).to_be_visible()
    expect(q('.at-unit').first).not_to_have_attribute('open','')
    check(p,key+'-l1',True)
    q('.at-bar button').nth(1).click()
    q('.at-topic').first.evaluate("e=>e.scrollIntoView({block:'start'})")
    check(p,key+'-l2',True)
    q('.at-bar button').nth(2).click()
    check(p,key+'-l3',True)
    q('.at-bar button').nth(3).click()
    check(p,key+'-l4',True)
    if before:return
    q('.at-bar button').nth(1).click()
    p.evaluate("()=>location.hash='guide/atlas-2'")
    expect(q('article')).to_have_attribute('data-topic','atlas-2')
    expect(q('.at-unit').first).to_have_attribute('open','')
    expect(q('.tb-inquiry').first).not_to_have_attribute('open','')
    for keyid,rank in [('hall',1),('arrhenius',2)]:
        panel=q('[data-model='+keyid+']')
        panel.locator('summary').click()
        expect(panel.locator('.at-plot svg')).to_have_attribute('aria-label',re.compile('L'+str(rank)))
        if keyid=='arrhenius':
            assert '6.6269\u00a0×\u00a010⁻¹⁰\u00a0m²/s' in panel.locator('.at-output').text_content()
        panel.locator('.at-plot').evaluate("e=>e.scrollIntoView({block:'start'})")
        check(p,key+'-'+keyid,True)
        panel.locator('summary').click()
    q('.tb-contents button').click()
    q('.tb-kind').select_option('calculation')
    q('.tb-answer input').fill('-5.00e-6')
    q('.tb-check').click()
    q('.tb-first summary').click()
    q('.tb-practice').evaluate("e=>e.scrollIntoView({block:'start'})")
    check(p,key+'-retry',True)
    audit(p,key+'-retry')
    q('.tb-answer input').fill('5.00e-6')
    q('.tb-check').click()
    q('.tb-solution summary').click()
    q('.tb-answer input').evaluate("e=>e.scrollIntoView({block:'start'})")
    check(p,key+'-answer',True)
    assert q('.tb-solution p').first.text_content().count('≈')==1
    p.emulate_media(media='print')
    expect(q('.tb-solution p').first).to_be_visible()
    p.pdf(path=out/(key+'-task.pdf'),format='A4')
    p.emulate_media(media='screen')
    q('.tb-answer').evaluate("e=>e.scrollIntoView({block:'start'})")
    position='e=>e.getBoundingClientRect().top-e.closest("article").getBoundingClientRect().top'
    before_language=q('.tb-answer').evaluate(position)
    q('.pg-head select').select_option('en')
    expect(q('.tb-answer input')).to_have_value('5.00e-6')
    assert abs(q('.tb-answer').evaluate(position)-before_language)<2
    expect(q('.tb-answer input')).to_be_in_viewport()
    expect(q('.tb-message')).to_have_attribute('data-result','match')
    q('.tb-question a').click()
    expect(q('[data-model=flux]')).to_have_attribute('open','')
    q('[data-back]').click()
    expect(q('.tb-answer input')).to_have_value('5.00e-6')
    expect(q('.tb-solution p').first).to_be_visible()
    q('.pg-head select').select_option(lang)
    q('.tb-contents a').click()
    expect(q('.tb-route')).to_be_visible()
    check(p,key+'-path',True)
    q('.tb-route input').first.check()
    audit(p,key+'-path')
    p.emulate_media(forced_colors='active')
    check(p,key+'-forced',True)
    p.emulate_media(forced_colors='none',media='print')
    expect(q('.tb-route h2')).to_be_visible()
    expect(q('.tb-route select')).to_be_hidden()
    p.pdf(path=out/(key+'-print.pdf'),format='A4')

def restore(p,key):
    q=p.locator
    ready(p,base,'bi','atlas-11/practice')
    expect(q('.tb-practice')).to_have_attribute('open','')
    q('.tb-kind').select_option('calculation')
    q('.tb-variants select').select_option('4')
    q('.tb-answer input').fill('4.00')
    q('.tb-check').click()
    expect(q('.tb-message')).to_have_attribute('data-result','match')
    q('.tb-question a').click()
    expect(q('[data-model=uncertainty]')).to_have_attribute('open','')
    q('[data-back]').click()
    expect(q('.tb-variants select')).to_have_value('4')
    expect(q('.tb-answer input')).to_have_value('4.00')
    q('.pg-head select').select_option('en')
    expect(q('.tb-answer input')).to_have_value('4.00')
    check(p,key+'-back')
    q('.tb-contents a').click()
    expect(q('.tb-route')).to_be_visible()
    q('.tb-route select').select_option('metrology')
    q('.tb-route input').first.check()
    q('.pg-head select').select_option('zh')
    expect(q('.tb-route select')).to_have_value('metrology')
    expect(q('.tb-route input').first).to_be_checked()
    check(p,key+'-path')

def unavailable(p):
    # A failed chapter companion or stylesheet must be retriable in the same tab.
    q=p.locator
    def retry(pattern,lang,topic):
        # Browsers can re-request a failed resource automatically. Keep the
        # outage active until a reader can see the recovery control.
        target=re.compile(pattern)
        blocked=[]
        def outage(route):
            blocked.append(route.request.url)
            route.abort()
        p.route(target,outage)
        try:
            ready(p,base,lang,topic)
            expect(q('.pg-retry')).to_be_visible()
            assert blocked,topic
        finally:
            p.unroute(target,outage)
        q('.pg-retry').click()
    retry(r'/textbook-8\.json(?:\?.*)?$','en','atlas-8/practice')
    expect(q('.tb-practice')).to_have_attribute('open','')
    expect(q('.tb-kind')).to_be_in_viewport()
    check(p,'retry-supplement')
    retry(r'/guide-atlas\.css(?:\?.*)?$','zh','atlas-7/model-hooke')
    expect(q('[data-model=hooke]')).to_have_attribute('open','')
    expect(q('[data-model=hooke]')).to_be_in_viewport()
    check(p,'retry-styles')

def zoom(pw):
    # Use real Chromium tab zoom. CSS transform and viewport emulation do not test reflow.
    with TemporaryDirectory() as tmp:
        folder=Path(tmp)/'zoom'
        folder.mkdir()
        (folder/'manifest.json').write_text(json.dumps(dict(manifest_version=3,name='Tab zoom test',
          version='1.0',background=dict(service_worker='worker.js'))))
        (folder/'worker.js').write_text('chrome.runtime.onInstalled.addListener(()=>{});')
        ctx=pw.chromium.launch_persistent_context(str(Path(tmp)/'browser'),channel='chromium',headless=True,
            viewport=None,no_viewport=True,args=['--window-size=1536,864','--disable-extensions-except='+str(folder),
                          '--load-extension='+str(folder)])
        p=ctx.pages[0]
        p.on('pageerror',lambda e:errors.append(str(e)))
        worker=ctx.service_workers[0] if ctx.service_workers else ctx.wait_for_event('serviceworker')
        ready(p,base,'bi','curriculum')
        def delay_styles(route):
            time.sleep(.25)
            route.continue_()
        p.route(re.compile(r'/guide-atlas\.css(?:\?.*)?$'),delay_styles)
        actual=worker.evaluate("""async()=>{
          const [tab]=await chrome.tabs.query({active:true,lastFocusedWindow:true});
          await chrome.tabs.setZoom(tab.id,2);
          return chrome.tabs.getZoom(tab.id);
        }""")
        assert actual==2
        for i,state in enumerate(['path','tasks']):
            if i:
                p.locator('.tb-route a').last.click()
                p.locator('.tb-kind').select_option('calculation')
            p.wait_for_timeout(250)
            if i:
                position=p.locator('.tb-practice').evaluate('e=>e.getBoundingClientRect().top-e.closest("article").getBoundingClientRect().top')
                assert -1<=position<=24,position
                expect(p.locator('.tb-kind')).to_be_in_viewport()
            check(p,'zoom-'+state)
            cdp=ctx.new_cdp_session(p)
            frame=cdp.send('Page.captureScreenshot',{'format':'png','fromSurface':True})
            (out/('zoom-'+state+'.png')).write_bytes(base64.b64decode(frame['data']))
            cdp.detach()
            print(state,actual,p.evaluate('()=>[innerWidth,innerHeight,devicePixelRatio]'),flush=True)
        ctx.close()

with sync_playwright() as pw:
    for key,engine,options in [('chrome',pw.chromium,dict(executable_path=os.environ['CHROME_PATH']) if os.getenv('CHROME_PATH') else dict(channel='chrome')),
       ('edge',pw.chromium,dict(executable_path=edge) if edge else dict(channel='msedge')),
       ('firefox',pw.firefox,{}),('webkit',pw.webkit,dict(executable_path=os.getenv('WEBKIT_PATH')))]:
        with engine.launch(**options) as browser:
            def new(w,h):
                p=browser.new_page(viewport=dict(width=w,height=h),has_touch=w<=390,reduced_motion='reduce')
                p.set_default_timeout(12000)
                p.on('pageerror',lambda e:errors.append(str(e)))
                return p
            p=new(390,844)
            restore(p,key)
            p.close()
            if key=='chrome':
                p=new(1366,768)
                chapters(p)
                p.close()
                p=new(390,844)
                unavailable(p)
                p.close()
                for w,h,lang in [(1366,768,'zh'),(390,844,'bi'),(320,800,'en')]:
                    for site,label in [(old,'before'),(base,'after')]:
                        if not site:continue
                        p=new(w,h)
                        visual(p,site,lang,label+'-'+str(w),label=='before')
                        p.close()
            print(key,browser.version,'ok',flush=True)
    zoom(pw)
(out/'states.json').write_text(json.dumps(results,indent=2),encoding='utf8')
print(len(results),'states checked, page errors',errors)
