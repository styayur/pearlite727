"""Check bilingual workshop stations with real Chromium tab zoom, keyboard, touch, print and axe."""
import json,sys,tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
from consolidation_visual import launch,zoom
base=sys.argv[1].rstrip('/')+'/techne.html?lang=bi'
out=Path(sys.argv[2]);out.mkdir(parents=True,exist_ok=True)
axe=sys.argv[3]
data={'url':base,'rows':[],'errors':[],'axe':{}}
stations='design process structure measure assembly missions store record research'.split()
def store():(out/'review.json').write_text(json.dumps(data,indent=2,ensure_ascii=False))
def tab(k):
    p.locator('[data-tab='+k+']').click()
    p.wait_for_selector('body[data-ready='+k+']')
    expect(p.locator('#warning')).to_be_hidden()
with sync_playwright() as pw, tempfile.TemporaryDirectory() as folder:
    ctx,worker=launch(pw,'chromium',Path(folder))
    data['engine']=ctx.browser.version
    p=ctx.pages[0]
    p.set_default_timeout(25000)
    p.on('pageerror',lambda err:data['errors'].append(str(err)))
    p.goto(base)
    p.locator('body[data-ready=design]').wait_for()
    p.add_script_tag(path=axe)
    tab('missions')
    p.locator('[data-action=make]').click()
    expect(p.locator('[data-outcome]')).to_have_attribute('data-outcome','pass')
    p.locator('#info').focus()
    p.keyboard.press('Enter');expect(p.locator('#details')).to_be_visible()
    p.keyboard.press('Escape');expect(p.locator('#info')).to_be_focused()
    for z in [1,1.25,1.5,2]:
        zoom(worker,z)
        for width,height in [(320,700),(1366,768)]:
            p.set_viewport_size(dict(width=round(z*width),height=round(z*height)))
            p.wait_for_function('w=>innerWidth===w',arg=width)
            for k in stations:
                tab(k)
                row=p.evaluate("""() => ({w:innerWidth,dpr:devicePixelRatio,
                  overflow:document.documentElement.scrollWidth-innerWidth,
                  clipped:[...document.querySelectorAll('button,summary,select,input')].filter(e=>{
                    const r=e.getBoundingClientRect();
                    if(!r.width||r.right<=innerWidth+1)return false;
                    for(let t=e.parentElement;t;t=t.parentElement)
                      if(/auto|scroll/.test(getComputedStyle(t).overflowX))return false;
                    return true;
                  }).map(e=>e.outerHTML.slice(0,95))})""")
                data['rows'].append(dict(station=k,zoom=z,**row))
                if z==1 and width==320 and k=='design':
                    # Text spacing and a wider fallback font must reflow the
                    # utility row instead of pushing the help button offscreen.
                    style=p.add_style_tag(content='#top .util>*{letter-spacing:.12em;font-family:monospace!important}')
                    data['wideLabels']=p.locator('#top .util').evaluate("""e=>({
                      overflow:document.documentElement.scrollWidth-innerWidth,
                      bounds:[...e.children].map(x=>[x.id,x.getBoundingClientRect().left,x.getBoundingClientRect().right])
                    })""")
                    style.evaluate('e=>e.remove()')
                    assert data['wideLabels']['overflow']<=1
                    assert all(a>=-1 and b<=321 for _,a,b in data['wideLabels']['bounds'])
                if z==1 and width==320:
                    data['axe'][k]=p.evaluate("""async()=> (await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}})).violations.map(v=>({id:v.id,impact:v.impact,targets:v.nodes.map(n=>n.target),failure:v.nodes[0].failureSummary}))""")
                if z==2 and width==320 and k in ['missions','assembly','record','measure','design']:
                    p.screenshot(path=out/(k+'-200.png'),full_page=True)
                if z==1 and width==1366 and k in ['measure','missions','assembly']:
                    p.pdf(path=out/(k+'.pdf'),format='A4',print_background=True)
                store()
            print(z,width,flush=True)
    ctx.close()
    with pw.chromium.launch() as b:
        p=b.new_page(viewport=dict(width=390,height=844),device_scale_factor=3,has_touch=True)
        p.goto(base)
        p.locator('[data-tab=missions]').tap();p.locator('[data-action=make]').tap()
        expect(p.locator('[data-outcome]')).to_have_attribute('data-outcome','pass')
        p.locator('[data-tab=assembly]').tap();p.locator('[data-ta=step]').tap()
        data['touch']=p.locator('[data-ta=stats]').inner_text()
        data['DPR']=p.evaluate('devicePixelRatio')
        p.screenshot(path=out/'touch-390.png')
        store()
    failures=[r for r in data['rows'] if r['overflow']>1 or r['clipped']]
    serious=[(k,v['id']) for k,a in data['axe'].items() for v in a if v['impact'] in ('serious','critical')]
    print('layout',len(failures),failures[:1],'axe',serious,'errors',data['errors'])
    assert not failures and not serious and not data['errors']
