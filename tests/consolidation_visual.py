"""Responsive control regression. Run with URL OUT [--baseline] [--browser chromium|firefox|webkit|edge].

Chromium uses real tab zoom via an isolated test extension. Keep CSS widths
constant across zoom levels. Other engines run at native zoom. Windows font
families are tried first, then the installed fallbacks, without spoofing an OS.
"""
import argparse
import json
import os
from pathlib import Path
from tempfile import TemporaryDirectory

from playwright.sync_api import sync_playwright

WIDTHS = [320, 340, 360, 375, 390, 412, 430]
MODES = ['discovery', 'laboratory', 'sandbox']
LANGS = ['zh', 'en', 'bi']
FONTS = ['', '"Segoe UI","Microsoft YaHei","Noto Sans CJK SC",sans-serif',
         '"DejaVu Sans","Noto Serif CJK SC",serif']
# Use explicit font components. Shorthand .font can be empty for tabular numerals.
MEASURE = """() => {
  const canvas = document.createElement('canvas').getContext('2d');
  const visible = s => [...document.querySelectorAll(s)].filter(e=>e.getClientRects().length&&e.checkVisibility());
  const menus = visible('select').filter(e=>e.selectedOptions.length).map(e=>{
    const css=getComputedStyle(e);
    canvas.font=css.fontStyle+' '+css.fontWeight+' '+css.fontSize+' '+css.fontFamily;
    const label=e.selectedOptions[0].text;
    const width=e.clientWidth-parseFloat(css.paddingLeft)-parseFloat(css.paddingRight);
    const need=canvas.measureText(label).width;
    const arrows=Number(css.appearance!=='none')+Number(css.backgroundImage!=='none');
    return {id:e.id||e.className||e.dataset.metal||'select',label,width,need,arrows};
  });
  const items=visible('#learn-mode,#bench-language,#learn-go,#research-link,#model-info,#resume-guide,[data-source-label],#first-step,#lab-head>*');
  const collisions=[];
  for (const [i,a] of items.entries()) {
    const r=a.getBoundingClientRect();
    if(r.left<-.5||r.right>innerWidth+.5||r.top<0||r.bottom>innerHeight+.5)collisions.push(a.id+' outside viewport');
    if(a.scrollWidth>a.clientWidth+1||a.scrollHeight>a.clientHeight+1)collisions.push(a.id+' overflows');
    for (const b of items.slice(i+1)) {
      const q=b.getBoundingClientRect();
      if(q.right>r.left&&r.right>q.left&&q.bottom>r.top&&r.bottom>q.top)collisions.push(a.id+' / '+b.id);
    }
  }
  return {width:innerWidth,height:innerHeight,dpr:devicePixelRatio,menus,collisions,
    overflow:Math.max(document.documentElement.scrollWidth-innerWidth,
      ...visible('.pg-article,#drawer').map(e=>e.scrollWidth-e.clientWidth))};
}"""
MATRIX = """([langs,modes,fonts])=>{
  const rows=[], measure="""+MEASURE+""";
  function change(id,key){
    const e=document.getElementById(id);
    e.value=key;e.dispatchEvent(new Event('change',{bubbles:true}));
    if(e.value!==key)throw Error('Selection lost: '+key);
  }
  for(const lang of langs){
    change('bench-language',lang);
    for(const mode of modes){
      change('learn-mode',mode);
      for(const font of fonts){
        for(const el of document.querySelectorAll('#learn-mode,#bench-language,#learn-go'))el.style.fontFamily=font;
        rows.push({...measure(),lang,mode,font});
      }
    }
  }
  for(const el of document.querySelectorAll('#learn-mode,#bench-language,#learn-go'))el.style.fontFamily='';
  return rows;
}"""


def launch(pw, browser, folder):
    if browser != 'chromium':
        if browser == 'edge':
            engine = pw.chromium
            exe = os.getenv('PRAXIS_EDGE_PATH')
            opts = dict(executable_path=exe) if exe else dict(channel='msedge')
        else:
            engine = getattr(pw, browser)
            exe = os.getenv(browser.upper()+'_PATH')
            opts = dict(executable_path=exe) if exe else {}
        ctx = engine.launch_persistent_context(folder/'profile', headless=True, **opts)
        return ctx, None
    ext = folder/'zoom'
    ext.mkdir()
    (ext/'manifest.json').write_text(json.dumps(dict(manifest_version=3, name='Zoom test',
        version='1.0', background=dict(service_worker='worker.js'))))
    (ext/'worker.js').write_text('chrome.runtime.onInstalled.addListener(()=>{});')
    ctx = pw.chromium.launch_persistent_context(folder/'profile', channel='chromium',
        headless=True, no_viewport=True, executable_path=os.getenv('CHROMIUM_PATH'),
        args=['--disable-extensions-except='+str(ext), '--load-extension='+str(ext)])
    return ctx, ctx.service_workers[0] if ctx.service_workers else ctx.wait_for_event('serviceworker', timeout=60000)


def zoom(worker, ratio):
    actual = worker.evaluate("""async scale=>{
        const [tab]=await chrome.tabs.query({active:true,lastFocusedWindow:true});
        await chrome.tabs.setZoom(tab.id,scale);
        return chrome.tabs.getZoom(tab.id);
    }""",ratio)
    assert abs(actual-ratio)<.001, actual


def bench(page, worker, out, data):
    page.goto(data['url']+'?lang=bi')
    page.wait_for_selector('#bench[data-ready=true]')
    page.evaluate('document.fonts.ready')
    for ratio in ([1,1.25,1.5,2] if worker else [1]):
        if worker:
            zoom(worker, ratio)
        for width in WIDTHS:
            page.set_viewport_size(dict(width=round(width*ratio),height=round(700*ratio)))
            page.wait_for_function('w=>innerWidth===w',arg=width)
            rows = page.evaluate(MATRIX,[LANGS,MODES,FONTS])
            data['rows'].extend(dict(zoom=ratio,**r) for r in rows)
            if width==320 and ratio==1:
                for lang in LANGS:
                    page.locator('#bench-language').select_option(lang)
                    for mode in MODES:
                        node=page.locator('#learn-mode')
                        node.select_option(mode)
                        page.screenshot(path=out/(lang+'-'+mode+'.png'))
                        if worker:
                            node.press('Alt+ArrowDown')
                            opened=node.evaluate("s=>s.matches(':open')")
                            page.keyboard.press('Escape')
                            closed=node.evaluate("s=>!s.matches(':open')&&document.activeElement===s")
                            data['popup'].append(dict(lang=lang,mode=mode,opened=opened,closed=closed))
        print(data['browser'],ratio,len(data['rows']),flush=True)
        store(out,data)
    if worker:
        zoom(worker,1)


def inspect(page, out, data):
    """Matched views and interaction checks. Preserve raw findings for review."""
    page.goto(data['url']+'?lang=bi#guide/phase-diagram')
    page.wait_for_selector('.pd-plot svg')
    data['surfaces']=[]
    def capture(key):
        page.evaluate('document.fonts.ready')
        for width,height in [(320,700),(390,844),(1366,768)]:
            page.set_viewport_size(dict(width=width,height=height))
            page.evaluate('()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())))')
            info=page.evaluate(MEASURE)
            info.update(key=key)
            data['surfaces'].append(info)
            page.screenshot(path=out/(str(width)+'-'+key+'.png'))
        store(out,data)
    capture('phase')
    page.goto(data['url']+'research.html?lang=bi#datasets')
    page.wait_for_selector('[data-open-lab=tension]')
    capture('datasets')
    # A wide chart must reflow at phone width, retaining the selected sample.
    slider=page.locator('.db-chart input[type=range]')
    slider.press('ArrowRight')
    pinned=slider.input_value()
    page.set_viewport_size(dict(width=320,height=700))
    if not data['baseline']:
        page.wait_for_function("document.querySelector('.db-chart svg').viewBox.baseVal.width===410")
        assert slider.input_value()==pinned and slider.evaluate('e=>e===document.activeElement')
    page.set_viewport_size(dict(width=1366,height=768))
    field=page.get_by_role('searchbox')
    field.fill('Benzing')
    page.locator('#info').click()
    page.keyboard.press('Escape')
    page.wait_for_function('document.activeElement.type==="search"')
    assert field.input_value()=='Benzing'
    field.fill('')
    for key in ['metal','calibration','personal','fields','reliability']:
        page.evaluate('key=>location.hash=key',key)
        page.wait_for_selector('#work[data-ready="'+key+'"]')
        if key=='metal':
            page.locator('[data-metal=demo]').click()
            page.wait_for_selector('[data-metal=remove]:enabled')
            page.locator('#info').press('Enter')
            page.wait_for_selector('#drawer[open]')
            # A paste intended for a dialog must not go to the microscope.
            data['pasteUnconsumed']=page.evaluate("""()=>{
                const ev=new Event('paste',{bubbles:true,cancelable:true});
                ev.clipboardData={files:[new File(['test'],'a.png',{type:'image/png'})]};
                return document.querySelector('#drawer').dispatchEvent(ev);
            }""")
            page.keyboard.press('Escape')
            page.wait_for_function('document.activeElement.id==="info"')
        capture(key)
    page.locator('#projects').press('Enter')
    page.wait_for_selector('#drawer[open]')
    capture('projects')
    page.keyboard.press('Escape')
    page.wait_for_function('document.activeElement.id==="projects"')


def store(out,data):
    (out/'matrix.json').write_text(json.dumps(data,ensure_ascii=False,indent=1),encoding='utf8')


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url')
    parser.add_argument('out',type=Path)
    parser.add_argument('--browser',default='chromium',choices=['chromium','edge','firefox','webkit'])
    parser.add_argument('--surfaces',action='store_true',help='Check the handbook and all six laboratories instead of the zoom matrix')
    parser.add_argument('--baseline',action='store_true',help='Save the known defective historical build for comparison')
    args=parser.parse_args()
    args.out.mkdir(exist_ok=True,parents=True)
    data=dict(url=args.url.rstrip('/')+'/',browser=args.browser,baseline=args.baseline,rows=[],popup=[],errors=[])
    with sync_playwright() as pw, TemporaryDirectory(dir=args.out.resolve()) as folder:
        if args.surfaces and args.browser=='chromium':
            ctx=pw.chromium.launch_persistent_context(folder,headless=True,reduced_motion='reduce',
                has_touch=True,viewport=dict(width=320,height=700))
        else:
            ctx,worker=launch(pw,args.browser,Path(folder))
        data['version']=ctx.browser.version
        page=ctx.pages[0]
        page.on('pageerror',lambda e:data['errors'].append(str(e)))
        page.set_default_timeout(60000)
        try:
            if args.surfaces:
                inspect(page,args.out,data)
            else:
                bench(page,worker,args.out,data)
        finally:
            store(args.out,data)
            ctx.close()
    failures=[r for r in data['rows'] if r['overflow']>1 or r['collisions'] or len(r['menus'])!=2 or
              any(m['need']>m['width']+1 or m['arrows']!=1 for m in r['menus'])]
    failures.extend(r for r in data.get('surfaces',[]) if r['overflow']>1 or r['collisions']
        or any(m['arrows']!=1 or (m['id'] in ['small-labs','locale'] and m['need']>m['width']+1) for m in r['menus']))
    missed=[r for r in data['popup'] if not r['opened'] or not r['closed']]
    print('Failed layouts',len(failures),failures[:2],'popup',missed,'errors',data['errors'])
    if not args.baseline:
        assert not failures and not missed and not data['errors'] and data.get('pasteUnconsumed',True)


if __name__=='__main__':
    main()
