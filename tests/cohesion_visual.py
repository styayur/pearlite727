"""Matched browser audit. See docs/DESIGN-SYSTEM.md for invocation and scope.

Save measurements even when a case fails. Widths are CSS px. Only --zoom
uses browser tab zoom, keeping the CSS viewport fixed across zoom levels.
"""
import argparse
import hashlib
import json
import os
import platform
import struct
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import sync_playwright, expect

from consolidation_visual import launch, zoom

SIZES = [(1920,1080),(1536,864),(1366,768),(1280,720),(1024,768),
         (768,1024),(430,932),(390,844),(360,800),(320,700)]
PAGES = {
    'bench': ('','','#bench[data-ready=true]'),
    'workshop': ('techne.html','#design','body[data-ready=design] canvas[data-view]'),
    'research': ('research.html','#datasets','[data-open-lab=tension]'),
    'book': ('','#guide/phase-diagram','.pd-plot svg')
}
MORE = {
    'metal': ('research.html','#metal','[data-metal=demo]'),
    'atlas': ('guide.html','#guide/atlas-12/topic-4','.at-topic'),
    'theory': ('','#guide/thermodynamics','.td-state'),
    'assembly': ('techne.html','#assembly','body[data-ready=assembly]'),
    'record': ('techne.html','#record','body[data-ready=record]')
}
CHECK = """()=>{
  const visible=selector=>[...document.querySelectorAll(selector)].filter(e=>e.getClientRects().length&&e.checkVisibility({visibilityProperty:true,opacityProperty:true})&&!e.closest("[inert]"));
  const key=e=>e.id||e.dataset?.tab||e.className||e.outerHTML.slice(0,100);
  const hud='#learn-mode,#learn-go,#bench-language,#model-info,#learning>.spaces-trigger,#research-link,#techne-link,#first-step,#lab-head>*,#top>:not(.util),#top>.util>*,.pg-head>*';
  const items=visible(hud), faults=[];
  for (const [i,e] of items.entries()){
    const r=e.getBoundingClientRect();
    if(r.left<-.6||r.right>innerWidth+.6||r.top<-.6||r.bottom>innerHeight+1)faults.push([key(e),'outside']);
    if(e.scrollWidth-e.clientWidth>1||e.scrollHeight-e.clientHeight>1)faults.push([key(e),'cut']);
    for(const peer of items.slice(i+1)){
      const q=peer.getBoundingClientRect();
      if(Math.min(r.right,q.right)>Math.max(r.left,q.left)+.6&&
         Math.min(r.bottom,q.bottom)>Math.max(r.top,q.top)+.6)faults.push([key(e),'overlaps',key(peer)]);
    }
  }
  const ctx=document.createElement('canvas').getContext('2d');
  const fields=visible('select').filter(e=>e.selectedOptions.length).map(e=>{
    const s=getComputedStyle(e);
    ctx.font=s.fontStyle+' '+s.fontWeight+' '+s.fontSize+' '+s.fontFamily;
    const text=e.selectedOptions[0].text;
    const width=e.clientWidth-parseFloat(s.paddingLeft)-parseFloat(s.paddingRight);
    const need=ctx.measureText(text).width;
    const arrows=Number(s.appearance!=='none')+Number(s.backgroundImage!=='none');
    if(arrows!==1)faults.push([key(e),'arrows',arrows]);
    if(items.includes(e)&&need>width+1)faults.push([key(e),'label',text,width,need]);
    return [key(e),text,width,need];
  });
  const overflow=Math.max(0,document.documentElement.scrollWidth-innerWidth,...visible('article,.pg-shell,#work,#desk').map(e=>e.scrollWidth-e.clientWidth));
  if(overflow>1)faults.push(['page','horizontal scroll',overflow]);
  return {width:innerWidth,height:innerHeight,dpr:devicePixelRatio,overflow,faults,
    fieldReview:fields.filter(([,text,w,n])=>n>w+1),controls:items.length,
    graphics:visible('svg,canvas').filter(e=>e.clientWidth>=130).map(e=>[e.clientWidth,e.clientHeight]),
    reduced:matchMedia('(prefers-reduced-motion:reduce)').matches,forced:matchMedia('(forced-colors:active)').matches};
}"""
AXE = """async()=>{const a=await axe.run(document,{runOnly:{type:'tag',values:
 ['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}});
 return {version:axe.version,passed:a.passes.length,manual:a.incomplete.map(v=>v.id),
 violations:a.violations.map(v=>({id:v.id,impact:v.impact,nodes:v.nodes.map(n=>[n.target,n.failureSummary])}))}}"""
AFTER = """()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))"""


def save():
    (out/'result.json').write_text(json.dumps(data,indent=2,ensure_ascii=False),encoding='utf8')


def load(page,key,lang):
    path,suffix,selector=(PAGES|MORE)[key]
    page.goto(args.url.rstrip('/')+'/'+path+'?lang='+lang+suffix,wait_until='domcontentloaded')
    page.locator(selector).first.wait_for()
    if key=='metal':
        page.locator('[data-metal=demo]').click()
        page.locator('[data-metal=remove]:enabled').wait_for()
    page.evaluate('document.fonts.ready')
    page.evaluate(AFTER)


def audit(page,label):
    if not args.axe:return
    if not page.evaluate('!!window.axe'):page.add_script_tag(path=args.axe)
    data['axe'][label]=page.evaluate(AXE)


def attach(page):
    page.set_default_timeout(25000)
    page.on('pageerror',lambda exc:data['errors'].append([page.url,str(exc)]))
    page.on('response',lambda r:data['errors'].append([r.status,r.url]) if r.status>=400 else None)


def matrix(page,worker):
    attach(page)
    for key in (PAGES|MORE if args.extended else PAGES):
        for lang in (['zh','en','bi'] if key in PAGES else ['bi']):
            load(page,key,lang)
            for z in ([1,1.25,1.5,2] if worker and key in PAGES else [1]):
                if worker:zoom(worker,z)
                for w,h in (SIZES if key in PAGES else [SIZES[2],SIZES[-1]]):
                    page.set_viewport_size(dict(width=round(w*z),height=round(h*z)))
                    page.wait_for_function('w=>innerWidth===w',arg=w)
                    page.evaluate(AFTER)
                    row=dict(key=key,lang=lang,zoom=z,**page.evaluate(CHECK))
                    data['rows'].append(row)
                    if row['faults']:print('layout',key,lang,z,w,row['faults'],flush=True)
                    if lang=='bi' and ((z==1 and w in (1366,320)) or (z==2 and w==320)):
                        label=f'{key}-{lang}-{w}-{z}x'
                        page.screenshot(path=out/(label+'.png'),animations='disabled')
                        if z==1 and w==320:
                            audit(page,label)
                            (out/(key+'.aria.txt')).write_text(page.locator('body').aria_snapshot()[:24000])
                save()
            if worker:zoom(worker,1)
            print(args.engine,key,lang,len(data['rows']),flush=True)


def actions(page):
    page.set_viewport_size(dict(width=320,height=700))
    for key in PAGES:
        load(page,key,'bi')
        switch=page.locator('.spaces-trigger:visible')
        panel=page.locator('.spaces-panel:visible')
        switch.focus()
        page.keyboard.press('Enter')
        expect(panel).to_be_visible()
        routes=panel.locator('a').evaluate_all('nodes=>nodes.map(a=>a.href)')
        assert all(parse_qs(urlsplit(u).query)['lang']==['bi'] for u in routes)
        assert panel.locator('[aria-current=page]').get_attribute('data-workspace')==key
        page.keyboard.press('Tab')
        page.wait_for_function("document.activeElement.matches('.spaces-route')")
        page.screenshot(path=out/(key+'-switch.png'))
        audit(page,key+'-switch')
        page.keyboard.press('Escape')
        expect(switch).to_be_focused()
        expect(panel).to_have_count(0)
        data['actions'][key]={'routes':routes,'restored':True}
        if key in ('workshop','research'):
            field=page.locator('[data-geo=land]') if key=='workshop' else page.get_by_role('searchbox')
            value='27' if key=='workshop' else 'Benzing'
            field.fill(value)
            page.locator('#info').click()
            expect(page.locator('dialog[open]')).to_be_visible()
            page.keyboard.press('Escape')
            expect(field).to_be_focused()
            expect(field).to_have_value(value)
            page.locator('#info').focus()
            page.keyboard.press('i')
            expect(page.locator('dialog[open]')).to_be_visible()
            page.screenshot(path=out/(key+'-help.png'))
            audit(page,key+'-help')
            page.keyboard.press('Escape')
            expect(page.locator('#info')).to_be_focused()
            field.focus()
            page.keyboard.press('Alt+i')
            expect(page.locator('dialog[open]')).to_be_visible()
            expect(page.locator('dialog[open] .spaces-probe')).to_be_visible()
            page.keyboard.press('Escape')
            expect(field).to_be_focused()
            expect(field).to_have_value(value)
            data['actions'][key].update(pointerReturn=True,helpKey=True,editorHelp=True)
        if key=='bench':
            switch.click()
            panel.locator('[data-workspace=book]').click()
            expect(page.locator('.pg-nav')).to_be_visible()
            page.keyboard.press('Escape')
            expect(page.locator('.pg-article')).to_be_visible()
            page.keyboard.press('Escape')
            expect(switch).to_be_focused()
            data['actions'][key]['inlineReader']=True
            page.locator('#bench').focus()
            page.keyboard.press('Control+s')
            first=page.locator('#menu .choices button').first
            expect(first).to_be_focused()
            expect(first).to_contain_text('保存到浏览器')
            imports=page.locator('#menu .choices button').nth(1)
            assert imports.inner_text().splitlines()==['导入工件 JSON','Import workpiece JSON']
            page.screenshot(path=out/'bench-storage.png')
            page.keyboard.press('Enter')
            expect(page.locator('#notice')).to_contain_text('现场已保存并验证')
            expect(page.locator('#bench')).to_be_focused()
            page.keyboard.press('Control+s')
            page.locator('#menu .choices [data-help=load]').first.press('Enter')
            expect(page.locator('#notice')).to_contain_text('已恢复现场')
            expect(page.locator('#bench')).to_be_focused()
            data['actions'][key]['savedAndRestored']=True
        if key=='book':
            page.locator('.pg-info').click()
            page.wait_for_selector('article[data-topic=boundaries]')
            page.screenshot(path=out/'reader-back.png')
            data['actions'][key]['withBack']=page.evaluate(CHECK)
            page.locator('[data-back]').click()
            page.wait_for_selector('.pd-plot svg')
        save()
    page.set_viewport_size(dict(width=1024,height=768))
    load(page,'research','zh')
    page.locator('#locale').select_option('en')
    page.locator('.spaces-trigger:visible').click()
    with page.context.expect_page() as opened:
        page.locator('.spaces-panel [data-workspace=workshop]').click()
    q=opened.value
    q.wait_for_selector('body[data-ready=design]')
    expect(q.locator('#locale')).to_have_value('en')
    assert q.evaluate('!window.opener')
    data['actions']['link']=dict(url=q.url,opener=False)
    q.close()
    save()


def extra(browser):
    for key in PAGES:
        page=browser.new_page(viewport={'width':390,'height':844},device_scale_factor=3,
                              has_touch=True,reduced_motion='reduce')
        attach(page)
        load(page,key,'bi')
        page.locator('.spaces-trigger:visible').tap()
        expect(page.locator('.spaces-panel:visible')).to_be_visible()
        page.keyboard.press('Escape')
        if key=='workshop':
            page.locator('[data-geo=views]').select_option('section')
            page.locator('[data-geo=plus]').tap()
            page.wait_for_selector('canvas[data-view=section]')
        page.screenshot(path=out/(key+'-touch.png'))
        data['touch'][key]=page.evaluate(CHECK)
        page.emulate_media(forced_colors='active',reduced_motion='reduce')
        page.screenshot(path=out/(key+'-contrast.png'))
        data['contrast'][key]=page.evaluate(CHECK)
        page.emulate_media(forced_colors='none')
        cdp=page.context.new_cdp_session(page)
        cdp.send('Emulation.setEmulatedVisionDeficiency',{'type':'achromatopsia'})
        page.screenshot(path=out/(key+'-grayscale.png'))
        page.close()
        save()
    page=browser.new_page(viewport=dict(width=1920,height=1080))
    attach(page)
    load(page,'workshop','bi')
    geo=lambda part:page.locator(f'[data-geo="{part}"]')
    for count,kind in enumerate(['shaft','sleeve','flange','bearing','gear'],2):
        geo('template').select_option(kind)
        if kind=='gear':
            geo('z').fill('144')
            geo('preview').click()
            page.wait_for_selector('.geo-busy',state='hidden')
        geo('new').locator('summary').click()
        geo('stock').select_option('exact')
        geo('create').click()
        expect(page.locator('#part option')).to_have_count(count)
        page.wait_for_selector('body[data-ready=design] canvas[data-view]')
    page.evaluate('scrollTo(0,0)')
    page.screenshot(path=out/'six-parts-144-teeth.png')
    geo('export').locator('summary').click()
    with page.expect_download() as download:geo('svg').click()
    sheet=out/'gear-144.svg'
    download.value.save_as(sheet)
    data['drawing']=dict(parts=page.locator('#part option').count(),bytes=sheet.stat().st_size)
    page.goto(sheet.resolve().as_uri())
    page.wait_for_selector('svg')
    data['drawing']['viewBox']=page.locator('svg').get_attribute('viewBox')
    # This XML document has no HTML body. Fit the viewport to its SVG root
    # and inspect the PNG dimensions directly, without full-page scrolling.
    size=page.locator('svg').evaluate('''s=>{
      const r=s.getBoundingClientRect();
      return {width:Math.ceil(r.width),height:Math.ceil(r.height)};
    }''')
    page.set_viewport_size(size)
    png=page.screenshot(path=out/'gear-drawing.png')
    actual=struct.unpack_from('>II',png,16)
    data['drawing'].update(viewport=size,png=actual)
    assert actual==(size['width'],size['height']) and min(actual)>1000
    page.close()
    save()

    page=browser.new_page(viewport=dict(width=320,height=700))
    attach(page)
    page.goto(args.url.rstrip('/')+'/?lang=bi#guide/atlas-3/model-lever')
    chapter=page.locator('.at-derivation[open][data-model=lever]')
    expect(chapter).to_be_visible()
    chapter.locator('input').press('End')
    before=chapter.locator('input').input_value()
    page.locator('.pg-info').click()
    page.wait_for_selector('article[data-topic=boundaries]')
    page.locator('[data-back]').click()
    expect(chapter.locator('input')).to_have_value(before)
    page.locator('.at-bar button').nth(2).click()
    maths=page.locator('.at-derivation[open] math')
    expect(maths.first).to_be_visible()
    data['math']={'equations':maths.evaluate_all('ms=>ms.map(m=>[m.clientWidth,m.scrollWidth,m.tabIndex])'),
                  'article':page.locator('.pg-article').evaluate('a=>[a.clientWidth,a.scrollWidth,a.scrollHeight]')}
    widest=max(range(maths.count()),key=lambda i:data['math']['equations'][i][1])
    maths.nth(widest).scroll_into_view_if_needed()
    page.screenshot(path=out/'textbook-equations.png')
    page.pdf(path=out/'textbook-equations.pdf',format='A4',print_background=True)
    page.close()
    save()

    for key in ('book','theory','atlas','assembly','record','research'):
        page=browser.new_page(viewport=dict(width=1536,height=864))
        attach(page)
        load(page,key,'bi')
        page.pdf(path=out/(key+'.pdf'),format='A4',print_background=True)
        page.close()


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url')
    parser.add_argument('output',type=Path)
    parser.add_argument('--engine',choices=['chromium','chrome','edge','firefox','webkit'],default='chromium')
    parser.add_argument('--axe',type=Path)
    parser.add_argument('--zoom',action='store_true')
    parser.add_argument('--extended',action='store_true')
    parser.add_argument('--baseline',action='store_true')
    parser.add_argument('--actions-only',action='store_true',help='Run keyboard and navigation checks without resizing')
    args=parser.parse_args()
    if args.zoom and args.engine!='chromium':parser.error('--zoom requires Chromium')
    out=args.output
    out.mkdir(parents=True,exist_ok=True)
    data=dict(url=args.url,engine=args.engine,platform=platform.platform(),baseline=args.baseline,
              rows=[],actions={},axe={},errors=[],touch={},contrast={})
    if args.axe:data['axeSha256']=hashlib.sha256(args.axe.read_bytes()).hexdigest()
    with sync_playwright() as pw, TemporaryDirectory() as folder:
        try:
            if args.zoom:
                ctx,worker=launch(pw,'chromium',Path(folder))
                browser=ctx.browser
                p=ctx.pages[0]
            else:
                name='chromium' if args.engine in ('edge','chrome') else args.engine
                path=os.getenv(args.engine.upper()+'_PATH')
                kwargs={'executable_path':path} if path else ({'channel':{'edge':'msedge','chrome':'chrome'}[args.engine]} if args.engine!=name else {})
                browser=getattr(pw,name).launch(**kwargs)
                ctx=browser.new_context()
                worker=None
                p=ctx.new_page()
            data['version']=browser.version
            if args.actions_only:attach(p)
            else:matrix(p,worker)
            if not args.baseline:actions(p)
            ctx.close()
            if args.extended and not args.baseline and args.engine=='chromium':
                with pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH')) as b:extra(b)
            if browser.is_connected():browser.close()
        except Exception as exc:
            data['errors'].append(str(exc))
            raise
        finally:save()
    failures=[r for r in data['rows'] if r['faults']]
    violations=[(k,v['id'],v['impact']) for k,a in data['axe'].items() for v in a['violations']]
    print(args.engine,'layout',len(failures),'axe',violations,'errors',data['errors'])
    if not args.baseline:
        assert not failures and not data['errors'] and not violations
        assert not data['actions']['book']['withBack']['faults']
        if data.get('math'):
            width,scroll,height=data['math']['article']
            assert scroll<=width+1 and height>1500 and data['drawing']['parts']==6
        assert all(not r['faults'] and r['dpr']==3 and r['reduced'] for r in data['touch'].values())
        assert all(not r['faults'] and r['forced'] for r in data['contrast'].values())
