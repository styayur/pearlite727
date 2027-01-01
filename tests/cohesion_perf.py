"""Matched cold/warm Chromium navigations. Supply two extracted Web ZIPs.
python tests/cohesion_perf.py BASE CURRENT OUTPUT [--runs 11] [--prior PRIOR]
No throttling, source rewriting, request interception or parallel pages.
"""
from argparse import ArgumentParser
from contextlib import ExitStack
from datetime import datetime, timezone
from functools import partial
from hashlib import sha256
import json
import os
from pathlib import Path
import platform
import sys
import threading
from urllib.parse import parse_qs, urlsplit
from playwright.sync_api import sync_playwright
from consolidation_perf import Site, Static, describe

ROUTES={
    'sandbox':('','[data-ready=true]#bench'),
    'textbook':('#guide/atlas-3/topic-2','.at-topic'),
    'evidence':('#guide/validation','.ev-bar select'),
    'technē':('techne.html?lang=en#design','body[data-ready=design] [data-geo=canvas][data-view=iso]'),
    'research':('research.html?lang=en#datasets','[data-open-lab=tension]'),
    'reader':('guide.html?lang=en#guide/atlas-3/topic-2','.at-topic'),
}

class Handler(Static):
    # Small ES modules otherwise pay a local Nagle/delayed-ACK penalty.
    disable_nagle_algorithm=True

INIT="""selector=>{
  const state=window.probeState={tasks:[],frames:[]};
  performance.setResourceTimingBufferSize(1200);
  const observer=new PerformanceObserver(list=>{
    for(const e of list.getEntries())state.tasks.push([e.startTime,e.duration]);
  });
  observer.observe({type:'longtask'});
  new MutationObserver((_,o)=>{
    if(!document.querySelector(selector))return;
    state.ready=performance.now();o.disconnect();
    requestAnimationFrame(()=>requestAnimationFrame(()=>state.present=performance.now()));
  }).observe(document,{subtree:true,childList:true,attributes:true,
    attributeFilter:['data-ready','data-view','data-open-lab']});
  let last;
  function frame(now){
    if(last!==undefined)state.frames.push(now-last);
    last=now;
    if(!state.stop&&state.frames.length<1000)requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}"""
READ="""()=>{
  const s=window.probeState;
  s.stop=true;
  const nav=performance.getEntriesByType('navigation')[0];
  const resources=[nav,...performance.getEntriesByType('resource')];
  const marks=Object.fromEntries(performance.getEntriesByType('mark').map(v=>[v.name,v.startTime]));
  const total=(key,filter=()=>true)=>resources.filter(filter).reduce((a,e)=>a+e[key],0);
  return {readyMs:s.ready,presentMs:s.present,elapsedMs:performance.now(),
    beforeReadyLongTaskMs:Math.max(0,...s.tasks.filter(e=>e[0]<s.ready).map(e=>e[1])),
    longestTaskMs:Math.max(0,...s.tasks.map(e=>e[1])),taskCount:s.tasks.length,
    requests:resources.length,networkRequests:resources.filter(e=>e.transferSize>0).length,
    bytes:total('transferSize'),dataBytes:total('encodedBodySize'),
    readyRequests:resources.filter(e=>e.responseEnd<=s.ready).length,
    readyBytes:total('transferSize',e=>e.responseEnd<=s.ready),
    frames:s.frames,tasks:s.tasks,marks,
    canvasPixels:[...document.querySelectorAll('canvas')].reduce((s,c)=>s+c.width*c.height,0),
    text:document.querySelector('.at-topic h2,.ev-bar select,#identity,.db-title h1')?.innerText?.slice(0,72),
    resources:resources.map(e=>[e.name.split('/').pop(),e.startTime,e.responseEnd,e.transferSize])};
}"""


def identify(folder):
    manifest=folder/'version.json'
    return {'manifest':json.loads(manifest.read_text()) if manifest.is_file() else None,
            'sha256':{p.relative_to(folder).as_posix():sha256(p.read_bytes()).hexdigest()
                      for p in sorted(folder.rglob('*')) if p.is_file()}}


def summarize(samples):
    groups={}
    for row in samples:
        key='/'.join(row[k] for k in ('route','cache','site'))
        values=groups.setdefault(key,{})
        for k,v in row.items():
            if isinstance(v,(int,float)) and k!='run':
                values.setdefault(k,[]).append(v)
        if row['frames']:values.setdefault('frameIntervalMs',[]).extend(row['frames'])
    return {key:{k:describe(v) for k,v in group.items()} for key,group in groups.items()}


def check(data,revision):
    paths=[urlsplit(r[0]).path for r in data['resources']]
    assert not data['errors'],data['errors']
    if revision:
        for url,*_ in data['resources']:
            parsed=urlsplit(url)
            if parsed.path.endswith(('.mjs','.js','.css','.json')):
                assert parse_qs(parsed.query).get('rev')==[revision],url
    route=data['route']
    if route in ('sandbox','textbook','evidence'):
        assert paths.count('rapier.mjs')==1
    else:
        assert not set(paths).intersection({'app.js','physics.js','rapier.mjs','bench-view.js'})
    if data['site']!='current':return
    if route in ('sandbox','evidence','technē','research'):
        assert not any(path.startswith('textbook-') and path[9:10].isdigit() for path in paths)
    if route in ('reader','textbook'):
        assert 'guide-atlas-derivations.json' not in paths
        assert [p for p in paths if p.startswith('textbook-') and p[9:10].isdigit()]==['textbook-3.json']
    if route in ('evidence','textbook'):
        assert next(r[1] for r in data['resources'] if r[0].split('?')[0]=='rapier.mjs')>=data['readyMs']-1
    if route=='technē':
        assert not set(paths).intersection({'workshop.js','tech-library.js','tech-archive.js',
                                            'tech-assembly-view.js','research.js','nist-tension.json'})
    if route=='research':
        assert not set(paths).intersection({'workshop.js','specimen-view.js','techne.js','metal-view.js'})
    if route=='sandbox':
        assert not set(paths).intersection({'guide.js','nist-tension.json','techne.js','research.js'})
    assert len([p for p in paths if p=='terms.js'])<=1


def replay(browser,site,version,revision,run,name,save,viewport):
    path,selector=ROUTES[name]
    with browser.new_context(viewport=viewport,device_scale_factor=1) as context:
        for cache in ('cold','warm'):
            errors=[]
            with context.new_page() as page:
                page.on('pageerror',lambda e:errors.append(str(e)))
                page.on('response',lambda r:errors.append((r.url,r.status)) if r.status>=400 else None)
                page.on('requestfailed',lambda r:errors.append((r.url,r.failure)))
                page.set_default_timeout(60000)
                page.add_init_script('('+INIT+')('+json.dumps(selector)+')')
                session=context.new_cdp_session(page)
                session.send('Performance.enable')
                page.goto(site+path,wait_until='domcontentloaded')
                page.wait_for_function("window.probeState.present>0")
                if name in ('evidence','textbook'):
                    page.wait_for_function('!!document.querySelector("#bench[data-ready=true]")')
                page.wait_for_timeout(125)
                cpu={m['name']:m['value'] for m in session.send('Performance.getMetrics')['metrics']}
                heap=session.send('Runtime.getHeapUsage')
                data=page.evaluate(READ)
                data.update(site=version,route=name,cache=cache,run=run,errors=errors,
                    mainMs=cpu['TaskDuration']*1000,scriptMs=cpu['ScriptDuration']*1000,
                    layoutMs=cpu['LayoutDuration']*1000,workers=len(page.workers),
                    heapBytes=heap['usedSize'],backingBytes=heap['backingStorageSize'],
                    nodes=cpu['Nodes'],listeners=cpu['JSEventListeners'])
                save(data)
                check(data,revision)


def main():
    parser=ArgumentParser(description=__doc__)
    for k in ('base','current','out'):parser.add_argument(k,type=Path)
    parser.add_argument('--prior',type=Path)
    parser.add_argument('--runs',type=int,default=11)
    parser.add_argument('--routes',nargs='+',choices=ROUTES,default=list(ROUTES))
    args=parser.parse_args()
    assert args.runs>0
    out=args.out
    out.mkdir(parents=True,exist_ok=True)
    folders={'base':args.base,'current':args.current}
    if args.prior:folders['prior']=args.prior
    identities={k:identify(f) for k,f in folders.items()}
    (out/'inputs.json').write_text(json.dumps(identities,indent=2)+'\n')
    with ExitStack() as stack:
        sites={}
        for version,folder in folders.items():
            server=stack.enter_context(Site(('127.0.0.1',0),partial(Handler,directory=folder)))
            threading.Thread(target=server.serve_forever,daemon=True).start()
            stack.callback(server.shutdown)
            sites[version]='http://127.0.0.1:'+str(server.server_port)+'/'
        pw=stack.enter_context(sync_playwright())
        browser=stack.enter_context(pw.chromium.launch(executable_path=os.getenv('CHROME_PATH','/usr/bin/chromium')))
        viewport=dict(width=1366,height=768)
        info={'started':datetime.now(timezone.utc).isoformat(),'browser':browser.version,'viewport':viewport,
              'cpu':next((s.split(':')[-1].strip() for s in Path('/proc/cpuinfo').read_text().splitlines()
                          if s.startswith('model name')),platform.processor()) if sys.platform=='linux' else platform.processor(),
              'platform':platform.platform(),'logicalCPUs':os.cpu_count(),'runs':args.runs}
        (out/'environment.json').write_text(json.dumps(info,indent=2)+'\n')
        stream=stack.enter_context((out/'samples.jsonl').open('x'))
        samples=[]
        def save(data):
            print(json.dumps(data,ensure_ascii=False),file=stream,flush=True)
            samples.append(data)
        for run in range(args.runs):
            for i,name in enumerate(args.routes):
                for version in list(sites)[::1 if (run+i)%2==0 else -1]:
                    if version=='prior' and name not in ('textbook','evidence'):continue
                    manifest=identities[version]['manifest']
                    replay(browser,sites[version],version,manifest and manifest['commit'],run,name,save,viewport)
                print(run,name,len(samples),flush=True)
            (out/'summary.json').write_text(json.dumps(summarize(samples),indent=2)+'\n')
        info['ended']=datetime.now(timezone.utc).isoformat()
        (out/'environment.json').write_text(json.dumps(info,indent=2)+'\n')


if __name__=='__main__':
    main()
