"""Measure real viewport widths, tab zoom, clipping, accessible names and output examples."""
import sys, os, json, platform, hashlib
from tempfile import TemporaryDirectory
from pathlib import Path
from playwright.sync_api import sync_playwright
from cohesion_visual import AXE, AFTER, CHECK, SIZES
from consolidation_visual import launch, zoom

url, folder, engine = sys.argv[1:4]
mode = sys.argv[4] if len(sys.argv)>4 else 'matrix'
out=Path(folder)
out.mkdir(parents=True,exist_ok=True)
routes=['fits','drawing','stress/rosette','fem/plate','materials','bearing','shaft','diesel','flow','failure/F3','evidence','voyage','courses','read/mat-time']
if mode in ('audit','extra'):
    routes+=['drawing/section','drawing/repair','fits/frame','fits/chain','diesel/cycle','diesel/mechanism','flow/propeller','fem/heat','evidence/compare','evidence/scope','read/draft-f1','read/mech-force','read/marine-motion']
results=dict(engine=engine,mode=mode,platform=platform.platform(),errors=[],rows=[],axe={})
def save():
    (out/'result.json').write_text(json.dumps(results,ensure_ascii=False,indent=1))

with sync_playwright() as pw, TemporaryDirectory() as temp:
    if engine=='zoom':
        ctx,worker=launch(pw,'chromium',Path(temp))
        b=ctx.browser
        page=ctx.pages[0]
    else:
        kind='chromium' if engine in ('edge','chrome') else engine
        exe=os.getenv('PRAXIS_EDGE_PATH' if engine=='edge' else engine.upper()+'_PATH')
        opts={'executable_path':exe} if exe else {'channel':engine} if kind!=engine else {}
        b=getattr(pw,kind).launch(**opts)
        worker=None
        page=b.new_page(device_scale_factor=2 if mode=='extra' else 1,has_touch=mode=='extra',reduced_motion='reduce')
    results['version']=b.version
    page.on('pageerror',lambda e:results['errors'].append(str(e)))
    page.on('response',lambda r:results['errors'].append([r.url,r.status]) if r.status>=400 else None)
    try:
        for lang in (['bi'] if mode in ['audit','extra'] else ['zh','en','bi']):
            page.goto(url.rstrip('/')+'/thalassa.html?lang='+lang+'#fits')
            if mode=='audit':
                page.add_script_tag(path=os.environ['AXE'])
                results['axe_sha256']=hashlib.sha256(Path(os.environ['AXE']).read_bytes()).hexdigest()
            for i,key in enumerate(routes):
                if i:
                    page.evaluate('route=>{location.hash=route}',key)
                lab=key.split('/')[0]
                selector='[data-lab='+('courses' if lab=='read' else lab)+'][data-ready]'
                if lab=='fem':
                    selector+='[data-solution='+key.split('/')[1]+']'
                page.locator(selector).wait_for()
                name=key.replace('/','-')
                for z in ([1,1.25,1.5,2] if worker else [1]):
                    if worker: zoom(worker,z)
                    for w,h in ([SIZES[2],SIZES[-1]] if mode in ('audit','extra') else SIZES):
                        page.set_viewport_size(dict(width=round(w*z),height=round(h*z)))
                        page.wait_for_function('(w)=>innerWidth===w',arg=w)
                        page.evaluate(AFTER)
                        info=dict(route=key,lang=lang,zoom=z,**page.evaluate(CHECK))
                        results['rows'].append(info)
                        if info['faults']:print('fault',key,lang,w,z,info['faults'],flush=True)
                        if mode=='audit' and w==320:
                            results['axe'][name]=page.evaluate(AXE)
                            print(name,[v['id'] for v in results['axe'][name]['violations']],flush=True)
                            (out/(name+'.aria.txt')).write_text(page.locator('body').aria_snapshot()[:24000])
                        if lang=='bi' and w in (1366,320) and (z==1 or w==320 and z==2):
                            page.screenshot(path=out/f'{name}-{w}-{z}.png',animations='disabled')
                        if mode=='extra' and w==1366:
                            page.emulate_media(forced_colors='active')
                            page.screenshot(path=out/f'{name}-contrast.png')
                            page.emulate_media(forced_colors='none')
                            page.add_style_tag(content='main{filter:grayscale(1)}').evaluate('(s)=>s.id="grayscale"')
                            page.screenshot(path=out/f'{name}-grey.png')
                            page.locator('#grayscale').evaluate('(s)=>s.remove()')
                            page.pdf(path=out/f'{name}.pdf',format='A4',print_background=True)
                    save()
                if worker:zoom(worker,1)
    finally:
        save()
        b.close()
bad=[r for r in results['rows'] if r['faults']]
violations=[(k,v['id']) for k,a in results['axe'].items() for v in a['violations']]
print(engine,len(results['rows']),'failed',len(bad),violations,results['errors'][:5])
assert not (bad or violations or results['errors'])
