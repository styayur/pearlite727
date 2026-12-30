"""Visual and accessibility regression for two live roots. Requires local axe-core.

python tests/episteme_visual.py BASE CURRENT ARTIFACTS AXE_JS [visual|access|zoom|focus]
"""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
from tempfile import TemporaryDirectory
import base64,sys,json,platform,time,traceback
old,now,root,axe=sys.argv[1:5]
part=sys.argv[5:] or ['visual','access','zoom','focus','detail']
historical={'discover':'.lexicon summary','phase-diagram':'.pd-plot svg','pearlite':'.pg-micro svg',
    'measurement':'#instrument','engineering':'#engineering-case','dossier':'.ds-workbench',
    'atlas-1':'.at-topic','atlas-12':'.at-topic'}
new='curriculum thermodynamics crystal diffusion grains continuity validation marine'.split()
routes=list(historical)+new
shots=Path(root)/'visual-comparison'
access=Path(root)/'accessibility'
for p in [shots,access]:p.mkdir(parents=True,exist_ok=True)
def save(path,rows):path.write_text(json.dumps(rows,indent=2,ensure_ascii=False),encoding='utf8')
def attach(page,errors):
    page.set_default_timeout(24000)
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('response',lambda r:errors.append([r.status,r.url]) if r.status>=400 else None)
def ready(page,key):
    page.wait_for_selector('article[data-topic="'+key+'"]')
    page.wait_for_selector(historical.get(key,'figure.ep-lab:not([aria-busy]) > :first-child'))
    page.evaluate('document.fonts.ready')
    page.wait_for_timeout(160)
def visit(page,base,key,lang):
    url=base.rstrip('/')+'/?lang='+lang+'#guide/'+key
    if page.url.split('#')[0]==url.split('#')[0]:
        page.evaluate("k=>location.hash='guide/'+k",key)
    else:page.goto(url,wait_until='domcontentloaded')
    ready(page,key)
def frame(page):
    return page.evaluate("""()=>{
      const a=document.querySelector('article'),ar=a.getBoundingClientRect();
      const visible=e=>e.getClientRects().length>0;
      const widgets=[...a.querySelectorAll('button,select,input:not([type=hidden]),textarea,summary,math,svg,canvas')].filter(visible);
      const controls=widgets.map(e=>({tag:e.tagName.toLowerCase(),id:e.id||e.className?.baseVal||e.className||'',r:e.getBoundingClientRect()}));
      const hang=controls.filter(o=>o.r.right>ar.right+2||o.r.left<ar.left-2).map(o=>[o.tag,o.id,Math.round(o.r.width)]);
      const small=controls.filter(o=>!['svg','math','canvas'].includes(o.tag)&&Math.min(o.r.width,o.r.height)<23.9);
      const s=getComputedStyle(a);
      return {width:innerWidth,height:innerHeight,dpr:devicePixelRatio,visibleControls:controls.length,hang,
        small:small.map(o=>[o.tag,o.id,Math.round(o.r.width),Math.round(o.r.height)]),
        article:a.scrollWidth-a.clientWidth,page:document.documentElement.scrollWidth-innerWidth,
        fontSize:s.fontSize,lineHeight:s.lineHeight,heading:a.querySelector('h1')?.innerText,
        forced:matchMedia('(forced-colors:active)').matches, reduced:matchMedia('(prefers-reduced-motion:reduce)').matches};
    }""")
def article_top(page):
    page.locator('article').evaluate('e=>e.scrollTop=0')
    page.wait_for_timeout(70)
def visual(browser):
    cases=[(1920,1080,'zh'),(1536,864,'zh'),(1366,768,'zh'),(1280,720,'en'),(1024,768,'en'),(768,1024,'zh'),(390,844,'zh'),(360,800,'en'),(320,700,'bi')]
    for suffix,base,keys in [('legibility',old,historical),('episteme',now,routes)]:
        folder=shots/suffix
        folder.mkdir(exist_ok=True)
        rows=[];errors=[]
        for w,h,lang in cases:
            page=browser.new_page(viewport={'width':w,'height':h},has_touch=w<=768,reduced_motion='reduce')
            attach(page,errors)
            if w in (1366,390,320):
                page.goto(base.rstrip('/')+'/?lang='+lang,wait_until='domcontentloaded')
                page.wait_for_selector('#bench[data-ready=true]',timeout=60000)
                page.wait_for_timeout(240)
                page.screenshot(path=folder/(str(w)+'-bench.png'))
            for key in keys:
                try:
                    visit(page,base,key,lang)
                    article_top(page)
                    row=dict(chapter=key,lang=lang,**frame(page))
                    rows.append(row)
                    page.screenshot(path=folder/(str(w)+'-'+key+'.png'))
                    if row['article']>1 or row['page']>1: print('OVERFLOW',row,flush=True)
                except Exception as e:
                    errors.append([key,str(e)[:300]])
                    print('ERROR',w,key,errors[-1],flush=True)
            print(suffix,w,len(rows),len(errors),flush=True)
            save(folder/'layout.json',dict(base=base,browser=browser.version,platform=platform.platform(),rows=rows,errors=errors))
            page.close()
AXE="""async()=>{const r=await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}});
return {axeVersion:axe.version,passes:r.passes.length,incomplete:r.incomplete.map(x=>x.id),
violations:r.violations.map(x=>({id:x.id,impact:x.impact,nodes:x.nodes.map(n=>[n.target,n.failureSummary])}))}}"""
def scan(browser):
    rows=[];errors=[]
    for w,lang in [(320,'bi'),(1280,'en'),(390,'zh')]:
        page=browser.new_page(viewport={'width':w,'height':800},has_touch=w<500,reduced_motion='reduce')
        attach(page,errors)
        for key in new+list(historical):
            try:
                visit(page,now,key,lang)
                if not page.evaluate("Boolean(window.axe)"):page.add_script_tag(path=Path(axe).resolve())
                if key in new:
                    page.locator('.ep-lab .ep-explain,.ep-lab .td-info details').evaluate_all('els=>els.forEach(el=>el.open=true)')
                if key.startswith('atlas'):
                    page.locator('.at-bar button').nth(2).click()
                page.wait_for_timeout(100)
                tree=page.locator('article').aria_snapshot()
                (access/(str(w)+'-'+key+'.txt')).write_text(tree,encoding='utf8')
                row=dict(chapter=key,lang=lang,**frame(page),**page.evaluate(AXE))
                rows.append(row)
                print('axe',w,key,row['passes'],row['article'],[v['id'] for v in row['violations']],flush=True)
            except Exception as e:
                errors.append([key,str(e)[:300]])
                print('ERROR',w,key,errors[-1],flush=True)
            save(access/'axe.json',dict(url=now,browser=browser.version,rows=rows,errors=errors))
        page.close()
def focus(browser):
    folder=access/'focus'
    folder.mkdir(exist_ok=True)
    rows=[];errors=[]
    for w,h,lang,dpr,forced,gray in [(1366,768,'zh',1,False,True),(390,844,'en',2,False,False),
            (320,720,'bi',1,True,False),(1024,768,'en',2,True,False)]:
        touch=w<500
        page=browser.new_page(viewport=dict(width=w,height=h),device_scale_factor=dpr,has_touch=touch,
            reduced_motion='reduce',forced_colors='active' if forced else 'none')
        attach(page,errors)
        select=page.locator
        for key in new:
            row=dict(key=key,width=w,lang=lang,touch=touch,forced=forced,gray=gray,dpr=dpr)
            try:
                page.goto(now.rstrip('/')+'/?lang='+lang+'&focus='+key+'#guide/'+key,wait_until='domcontentloaded')
                ready(page,key)
                if gray:page.add_style_tag(content='body{filter:grayscale(1)}')
                lab=select('.ep-lab')
                ctrl=lab.locator('select:visible,input:visible,button:visible').first
                if touch:
                    # Press a native control, keeping calculation input unchanged.
                    target=lab.locator('button:visible:not([disabled]),input[type=checkbox]:visible').first
                    if target.count() and key in ('curriculum','marine','crystal'):
                        target.tap()
                        row['tap']=target.evaluate("e=>e.tagName")
                ctrl.focus()
                page.keyboard.press('Tab')
                row['forward']=page.evaluate("()=>({name:document.activeElement.tagName,lab:!!document.activeElement.closest('.ep-lab')})")
                page.keyboard.press('Shift+Tab')
                row['reverse']=ctrl.evaluate("e=>document.activeElement===e")
                lab.evaluate('e=>e.scrollIntoView({block:"start"})')
                page.wait_for_timeout(120)
                row['layout']=frame(page)
                page.screenshot(path=folder/f'{w}-{key}.png')
                if key=='thermodynamics':
                    for i,label,u in [(0,'tangent',.5),(0,'contact',.054181269925817586),(1,'critical',.5)]:
                        svg=lab.locator('.ep-chart svg').nth(i)
                        svg.evaluate('e=>e.scrollIntoView({block:"center"})')
                        point=svg.evaluate("""(svg,[idx,u])=>{
                          const line=svg.querySelector('.ep-line.aux polyline').points;
                          const y=idx?line.getItem(Math.floor(line.length/2)).y:line.getItem(0).y;
                          const v=new DOMPoint(56+304*u,y).matrixTransform(svg.getScreenCTM());
                          return [v.x,v.y]
                        }""",[i,u])
                        if touch:
                            page.touchscreen.tap(*point)
                            page.wait_for_timeout(120)
                            row.setdefault('probe',[]).append(dict(label=label,point=point,
                                result=select('.td-state').inner_text(),x=lab.locator('input[type=number]').first.input_value()))
                        else:
                            page.mouse.move(*point)
                            page.wait_for_timeout(120)
                            tip=lab.locator('.ep-tooltip').nth(i)
                            info=tip.evaluate("""(e,[x,y])=>{const b=e.getBoundingClientRect();return {
                              text:e.innerText,visible:!e.hidden,
                              covers:b.left<=x&&b.right>=x&&b.top<=y&&b.bottom>=y,
                              onscreen:b.left>=0&&b.right<=innerWidth&&b.top>=0&&b.bottom<=innerHeight,
                              hits:e.closest('.ep-chart').querySelectorAll('.ep-hot').length}}""",point)
                            row.setdefault('probe',[]).append(dict(label=label,point=point,**info))
                            page.screenshot(path=folder/f'{w}-{key}-{label}.png')
                            if info['visible']:page.keyboard.press('Escape')
                            page.wait_for_timeout(50)
                            row['escape']=lab.is_visible() and not tip.is_visible()
                # Open the paragraph's related link, then return with the same modality.
                ref=select('article footer a[data-chapter]').first
                ref.focus()
                ref.evaluate("e=>e.scrollIntoView({block:'center'})")
                prev=select('article').evaluate('e=>e.scrollTop')
                target=ref.get_attribute('data-chapter')
                if touch:ref.tap()
                else:ref.press('Enter')
                page.wait_for_selector('article[data-topic="'+target+'"] h1')
                if target.startswith('atlas'):page.wait_for_selector('.at-topic')
                if target in new:ready(page,target)
                row['destination']=target
                row['heading']=page.evaluate("document.activeElement.tagName==='H1'")
                back=select('.pg-head [data-back]')
                if touch:back.tap()
                else:back.press('Enter')
                ready(page,key)
                page.wait_for_timeout(200)
                row['returnFocus']=ref.evaluate("e=>document.activeElement===e")
                row['scrollDelta']=round(select('article').evaluate('e=>e.scrollTop')-prev,1)
                row['active']=page.evaluate("document.activeElement.outerHTML.slice(0,175)")
                if touch:
                    menu=select('.pg-head [data-contents]')
                    menu.tap()
                    page.keyboard.press('Escape')
                    row['menuFocus']=menu.evaluate('e=>document.activeElement===e')
                page.keyboard.press('Escape')
                row['closes']=not select('#reader').is_visible()
                print(w,key,{k:row[k] for k in ['reverse','heading','returnFocus','scrollDelta','closes']},flush=True)
            except Exception as e:
                errors.append([key,w,str(e)[:350]])
                print('ERROR',key,w,traceback.format_exc()[-500:],flush=True)
            rows.append(row)
            save(folder/'results.json',dict(browser=browser.version,rows=rows,errors=errors))
        page.close()

def zoom(pw):
    folder=access/'zoom'
    folder.mkdir(exist_ok=True)
    with TemporaryDirectory() as tmp:
        ext=Path(tmp)/'zoom'
        ext.mkdir()
        (ext/'manifest.json').write_text(json.dumps(dict(manifest_version=3,name='Tab zoom test',
            version='1.0',background=dict(service_worker='worker.js'))))
        (ext/'worker.js').write_text('chrome.runtime.onInstalled.addListener(()=>{});')
        ctx=pw.chromium.launch_persistent_context(str(Path(tmp)/'browser'),executable_path=os.getenv('CHROMIUM_PATH'),channel='chromium',headless=True,
            no_viewport=True,args=['--window-size=1536,864','--disable-extensions-except='+str(ext),'--load-extension='+str(ext)])
        page=ctx.pages[0]
        errors=[];rows=[]
        attach(page,errors)
        worker=ctx.service_workers[0] if ctx.service_workers else ctx.wait_for_event('serviceworker')
        cdp=ctx.new_cdp_session(page)
        for test,url,keys in [('legibility',old,historical),('episteme',now,routes)]:
            for ratio in [1,1.25,1.5,2]:
                # Zoom is per origin, so set it after navigation.
                visit(page,url,'phase-diagram','en')
                actual=worker.evaluate("""async scale=>{
                  const [tab]=await chrome.tabs.query({active:true,lastFocusedWindow:true});
                  await chrome.tabs.setZoom(tab.id,scale);
                  return chrome.tabs.getZoom(tab.id);
                }""",ratio)
                page.wait_for_timeout(250)
                for key in (keys if ratio==2 else ['phase-diagram']):
                    visit(page,url,key,'en')
                    article_top(page)
                    record=dict(test=test,zoom=actual,chapter=key,**frame(page))
                    image=cdp.send('Page.captureScreenshot',{'format':'png','fromSurface':True})
                    (folder/f'{test}-{round(ratio*100)}-{key}.png').write_bytes(base64.b64decode(image['data']))
                    record['scale']=page.evaluate('visualViewport.scale')
                    record['ok']=abs(actual-ratio)<.001 and record['article']<=1 and record['page']<=1
                    rows.append(record)
                    save(folder/'results.json',dict(engine=ctx.browser.version,rows=rows,errors=errors))
                    print('zoom',test,key,actual,record['width'],record['dpr'],record['ok'],flush=True)
        cdp.detach()
        ctx.close()
def detail(browser):
    folder=access/'detail'
    folder.mkdir(exist_ok=True)
    rows=[];errors=[]
    for w,h,lang in [(320,700,'bi'),(390,844,'zh'),(1366,768,'en')]:
        page=browser.new_page(viewport=dict(width=w,height=h),reduced_motion='reduce')
        attach(page,errors)
        loc=page.locator
        for key in new:
            visit(page,now,key,lang)
            lab=loc('.ep-lab')
            modes=['first']
            if key=='validation':modes=loc('.ev-bar select option').evaluate_all('s=>s.map(o=>o.value)')
            if key=='marine':modes=loc('#sea-case option').evaluate_all('s=>s.map(o=>o.value)')
            for which in modes:
                if key=='validation':loc('.ev-bar select').select_option(which)
                if key=='marine':
                    loc('#sea-case').select_option(which)
                    loc('.sea-next').first.press('Enter')
                    page.wait_for_timeout(60)
                if key=='continuity':
                    loc('[data-ct=execute]').click()
                    expect(loc('[data-ct=action]')).to_have_value('harden')
                if key=='thermodynamics':
                    lab.locator('details').evaluate_all('d=>d.forEach(e=>e.open=true)')
                lab.locator('.ep-explain').evaluate_all('d=>d.forEach(e=>e.open=true)')
                page.wait_for_timeout(110)
                # Inspect true text geometry in the SVG viewport. Also examine
                # contrast of opaque text with a known flat background.
                info=lab.evaluate("""e=>{
                  const visible=x=>x.getClientRects().length>0;
                  const clipped=[],tiny=[],checked=[];
                  for(const x of [...e.querySelectorAll('svg text')].filter(visible)){
                    const svg=x.closest('svg'),r=svg.getBoundingClientRect(),s=x.getBoundingClientRect();
                    if(s.width<1)continue;
                    const d=Math.max(r.left-s.left,r.top-s.top,s.right-r.right,s.bottom-r.bottom);
                    if(d>1)clipped.push([x.textContent,d]);
                    const size=parseFloat(getComputedStyle(x).fontSize)*svg.getScreenCTM().a;
                    if(size<11)tiny.push([x.textContent,size]);
                  }
                  const rgb=s=>s.match(/[\\d.]+/g)?.map(Number);
                  const lum=a=>a.map(x=>x/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4)
                    .reduce((a,x,i)=>a+[.2126,.7152,.0722][i]*x,0);
                  const labels=[...e.querySelectorAll('p,span,small,li,strong,label,summary,dt,dd,button,th,td,a,output')];
                  for(const x of labels.filter(visible)){
                    if(!x.textContent.trim()||x.disabled||!Array.from(x.childNodes).some(n=>n.nodeType===3&&n.textContent.trim())) continue;
                    const s=getComputedStyle(x);let b=x,c,ambiguous=false;
                    while(b){const z=getComputedStyle(b);
                      if(z.backgroundImage!=='none'||+z.opacity!==1){ambiguous=true;break}
                      const v=rgb(z.backgroundColor);
                      if(v?.length===3){c=v;break}
                      if(v?.length===4&&v[3]>0){ambiguous=true;break}
                      b=b.parentElement;
                    }
                    if(ambiguous||!c)continue;
                    const a=rgb(s.color);
                    if(a?.length!==3)continue;
                    const ratio=(Math.max(lum(a),lum(c))+.05)/(Math.min(lum(a),lum(c))+.05);
                    checked.push([x.innerText.slice(0,50),ratio]);
                  }
                  const label=e.querySelector('.tb-route li label')?.getBoundingClientRect();
                  return {clipped,tiny,labels:checked.length,minContrast:Math.min(...checked.map(r=>r[1])),
                    weak:checked.filter(r=>r[1]<4.5),completedHit:label?[label.width,label.height]:null};
                }""")
                row=dict(chapter=key,mode=which,**frame(page),**info)
                rows.append(row)
                if info['weak'] or info['clipped'] or row['article']>1:
                    print('REVIEW',key,which,w,info['clipped'][:3],info['weak'][:2],row['article'],flush=True)
                if (w==320 and which in ('first','thermal','fatigue','cooling','stern','tube','ring')) or (w==1366 and which=='fatigue'):
                    target=lab.locator('.ep-explain dd,.td-equation,.ms-canvas,select').first
                    if key=='thermodynamics':target=lab.locator('.td-equation').first
                    if key=='marine':target=lab.locator('.ep-explain')
                    if key=='validation':target=lab.locator('.ep-chart')
                    if target.count():target.first.evaluate("e=>e.scrollIntoView({block:'center'})")
                    page.screenshot(path=folder/f'{w}-{key}-{which}.png')
                save(folder/'results.json',dict(url=now,browser=browser.version,rows=rows,errors=errors))
        page.close()
def verify():
    failed=[]
    for name,path,n in [('visual',shots/'legibility/layout.json',9*len(historical)),('visual',shots/'episteme/layout.json',9*len(routes)),
                        ('access',access/'axe.json',3*len(routes)),('focus',access/'focus/results.json',4*len(new)),
                        ('zoom',access/'zoom/results.json',len(historical)+len(routes)+6),('detail',access/'detail/results.json',57)]:
        if name not in part:continue
        d=json.loads(path.read_bytes())
        if d['errors'] or len(d['rows'])!=n:failed.append([name,'count or errors',len(d['rows']),n,d['errors']])
        for row in d['rows']:
            layout=row.get('layout',row)
            if layout['article']>1 or layout['page']>1 or row.get('violations') or not row.get('ok',True):
                failed.append([name,row.get('chapter'),layout['width'],'overflow, zoom or axe'])
            if name=='detail' and (row['clipped'] or row['weak'] or row['tiny']):
                failed.append([row['chapter'],row['mode'],row['width'],'text geometry or contrast'])
            if name=='focus':
                if not all(row.get(field,True) for field in ['reverse','heading','returnFocus','closes','menuFocus','escape']) or abs(row['scrollDelta'])>2:
                    failed.append([row['key'],row['width'],'focus'])
                if row['key']=='thermodynamics' and not row['touch']:
                    points=row['probe']
                    if ([p['hits'] for p in points]!=[1,2,2] or any(not p['visible'] or p['covers'] or not p['onscreen'] for p in points)
                            or 'Geq = -0.346' not in points[0]['text'] or 'Tspin = 1443.3' not in points[2]['text']):
                        failed.append([row['key'],row['width'],'tooltip'])
    if failed:raise AssertionError(failed)
with sync_playwright() as pw:
    with pw.chromium.launch(**({'executable_path':os.environ['CHROME_PATH']} if os.getenv('CHROME_PATH') else {'channel':'chrome'})) as browser:
        if 'visual' in part:visual(browser)
        if 'access' in part:scan(browser)
        if 'focus' in part:focus(browser)
        if 'detail' in part:detail(browser)
    if 'zoom' in part:zoom(pw)
verify()
