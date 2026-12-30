"""Matched local Chromium replay: BASE_DIST CURRENT_DIST OUT [TRIALS].

Use two extracted Web ZIPs for production-resource checks, or two dist
directories. The server binds only to loopback with an OS-assigned port.
"""
import json
import math
import os
import platform
import re
import sys
import threading
from contextlib import ExitStack
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from hashlib import sha256
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import sync_playwright


class Site(ThreadingHTTPServer):
    request_queue_size = 128


class Static(SimpleHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map,
                      '.mjs':'text/javascript', '.js':'text/javascript'}

    def end_headers(self):
        self.send_header('Cache-Control', 'public,max-age=600')
        super().end_headers()

    def log_message(self, *args):
        pass


routes = {
    'bench': ('', '#bench[data-ready=true]'),
    'book': ('#guide/atlas-3/topic-2', '.at-topic'),
    'evidence': ('#guide/validation', '.ev-bar select'),
    'research': ('research.html?lang=en#datasets', '[data-open-lab=tension]'),
}

init = """selector=>{
    window.longTasks=[];
    performance.setResourceTimingBufferSize(1000);
    new PerformanceObserver(l=>longTasks.push(...l.getEntries().map(e=>[e.startTime,e.duration])))
      .observe({type:'longtask'});
    new MutationObserver((_,o)=>{
      if(document.querySelector(selector)){window.operable=performance.now();o.disconnect()}
    }).observe(document,{subtree:true,childList:true,attributes:true,attributeFilter:['data-ready']});
}"""
metrics = """()=>{
    const nav=performance.getEntriesByType('navigation')[0];
    const resources=performance.getEntriesByType('resource');
    const marks=Object.fromEntries(performance.getEntriesByType('mark').map(e=>[e.name,e.startTime]));
    const rapier=resources.find(e=>e.name.includes('rapier.mjs'));
    return {readyMs:window.operable,physicsMs:marks['physics-ready']-marks['physics-start']||null,
      rapierMs:rapier?.duration??null,marks,
      bytes:resources.reduce((sum,e)=>sum+e.transferSize,nav.transferSize),
      requests:resources.length+1,transfers:resources.filter(e=>e.transferSize>0).length+(nav.transferSize>0),
      canvases:[...document.querySelectorAll('canvas')].map(e=>[e.width,e.height]),
      tasks:longTasks,maxLongTaskMs:Math.max(0,...longTasks.map(e=>e[1])),
      resources:resources.map(e=>[e.name.split('/').pop(),e.startTime,e.responseEnd,e.transferSize])}
}"""
first_lab = """async()=>{
    async function time(q){
      const deadline=performance.now()+60000;
      while(!document.querySelector(q)){
        await new Promise(requestAnimationFrame);
        if(performance.now()>deadline)throw Error(q);
      }
      return performance.now();
    }
    const s=performance.now();
    location.hash='guide/validation';
    const t=await time('.ev-bar select');
    document.querySelector('.ev-inspect summary').click();
    const u=await time('.ev-inspect input');
    const rs=performance.getEntriesByType('resource').filter(e=>e.startTime>=s);
    return {labMs:t-s,indexMs:u-t,indexButtons:document.querySelectorAll('.ev-inspect button').length,
      indexRequests:rs.length,indexBytes:rs.reduce((a,e)=>a+e.transferSize,0),
      resources:rs.map(e=>[e.name.split('/').pop(),e.startTime,e.responseEnd,e.transferSize]),
      tasks:longTasks.filter(e=>e[0]>=s)};
}"""
workload = """async()=>{
    const q=selector=>document.querySelector(selector);
    async function until(test){
      const end=performance.now()+60000;
      while(!test()){
        if(performance.now()>end)throw Error(String(test));
        await new Promise(requestAnimationFrame);
      }
    }
    const start=performance.now();
    q('[data-open-lab=tension]').click();
    await until(()=>q('[data-pl=confirm]'));
    q('[data-pl=confirm]').click();
    await until(()=>q('.pl-values')?.textContent.includes('817.22'));
    const importMs=performance.now()-start;
    q('#labs a[href="#metal"]').click();
    await until(()=>q('.mt-bar input[type=file]'));
    const data=new DataTransfer();
    for(const shade of ['#777','#111']){
      const c=document.createElement('canvas');c.width=1280;c.height=960;
      const g=c.getContext('2d');g.fillStyle=shade;g.fillRect(10,10,850,710);
      const blob=await new Promise(resolve=>c.toBlob(resolve));
      data.items.add(new File([blob],shade+'.png',{type:'image/png'}));
    }
    const file=q('.mt-bar input[type=file]');
    file.files=data.files;file.dispatchEvent(new Event('change'));
    const select=q('[data-metal=field]');
    await until(()=>select.options.length===2&&!select.disabled);
    const switches=[];
    for(let i=0;i<10;i++){
      const begin=performance.now();
      select.selectedIndex=i%2;select.dispatchEvent(new Event('change'));
      await until(()=>!select.disabled);
      switches.push(performance.now()-begin);
      await new Promise(requestAnimationFrame);
    }
    window.dispatchEvent(new KeyboardEvent('keydown',{key:'s',ctrlKey:true,bubbles:true}));
    await until(()=>!q('#projects[data-dirty]'));
    const {list,restore}=await import('./project.js');
    const items=await list();
    const t=performance.now();
    const {project}=await restore(items.sort((a,b)=>b.updated.localeCompare(a.updated))[0].id);
    const restoreMs=performance.now()-t;
    return {importMs,switches,restoreMs,rows:project.records.personal.state.raw.length-1,
      fields:project.records.metal.state.fields.length,tasks:longTasks.filter(e=>e[0]>=start)};
}"""


def replay(browser, site, version, name, run, save):
    errors = []
    path, selector = routes[name]
    with browser.new_context(viewport={'width':1366,'height':768}) as context:
        for cache in ('cold', 'warm'):
            with context.new_page() as page:
                page.on('pageerror', lambda e: errors.append(str(e)))
                page.on('response', lambda r: errors.append((r.url,r.status)) if r.status>=400 else None)
                page.on('requestfailed', lambda r: errors.append((r.url,r.failure)))
                page.set_default_timeout(90000)
                page.add_init_script('('+init+')('+json.dumps(selector)+')')
                cdp=page.context.new_cdp_session(page)
                cdp.send('Performance.enable')
                page.goto(site+path, wait_until='domcontentloaded')
                page.wait_for_function('window.operable>0')
                if name in ('book','evidence'):
                    page.wait_for_function("!!document.querySelector('#bench[data-ready=true]')")
                page.wait_for_timeout(140)
                sample=page.evaluate(metrics)
                sample.update(browser=browser.version,site=version,scenario=name,cache=cache,run=run,
                              workers=len(page.workers),errors=errors,platform=platform.platform())
                cpu={m['name']:m['value'] for m in cdp.send('Performance.getMetrics')['metrics']}
                sample.update(mainMs=1000*cpu['TaskDuration'],scriptMs=1000*cpu['ScriptDuration'],
                              heapBytes=cpu['JSHeapUsedSize'],nodes=cpu['Nodes'],listeners=cpu['JSEventListeners'])
                sample['buffersBytes']=cdp.send('Runtime.getHeapUsage')['backingStorageSize']
                if name=='bench':
                    sample['first']=page.evaluate(first_lab)
                if name=='research' and cache=='warm':
                    sample['work']=page.evaluate(workload)
                save(sample)
                assert not errors,errors
                resources=[r[0] for r in sample['resources']]
                if name=='research':
                    assert not any(r.startswith(('app.js','physics.js','rapier.mjs')) for r in resources)
                    if cache=='warm':
                        assert (sample['work']['fields'],sample['work']['rows'])==(2,12848)
                else:
                    assert len([r for r in resources if r.startswith('rapier.mjs')])==1
                if name=='bench':
                    assert not any(r.startswith(('guide.js','nist-tension.json','research.js')) for r in resources)
                if version=='current' and name in ('book','evidence'):
                    guide=next(r[1] for r in sample['resources'] if r[0].startswith('guide.js'))
                    rapier=next(r[1] for r in sample['resources'] if r[0].startswith('rapier.mjs'))
                    assert guide<rapier
                if version=='current' and name=='bench':
                    assert 1<sample['first']['indexButtons']<=43
                    index=[r[0] for r in sample['first']['resources']]
                    assert not any(re.match(r'textbook-\d+[.]json',name) for name in index)
                    resources+=index
                if version=='current' and revision:
                    for url in resources:
                        if urlsplit(url).path.endswith(('.mjs','.js','.css','.json')):
                            assert parse_qs(urlsplit(url).query).get('rev')==[revision],url


def describe(values):
    values=sorted(values)
    return dict(n=len(values),p50=values[math.ceil(len(values)*.5)-1],
                p95=values[math.ceil(len(values)*.95)-1],maximum=values[-1])


def summarize(rows):
    out={}
    for row in rows:
        group=out.setdefault('/'.join(row[k] for k in ('scenario','cache','site')), {})
        for k,v in {**row,**row.get('first',{}),**row.get('work',{})}.items():
            if k.endswith(('Ms','Bytes')) and v is not None or k in ('requests','transfers','bytes','indexRequests','indexButtons','listeners','nodes'):
                group.setdefault(k,[]).append(v)
        if 'work' in row:
            group.setdefault('switchMs',[]).extend(row['work']['switches'])
        for k in ('first','work'):
            if k in row:
                group.setdefault(k+'MaxLongTaskMs',[]).append(max((t[1] for t in row[k]['tasks']),default=0))
    return {k:{n:describe(v) for n,v in group.items()} for k,group in out.items()}


if __name__=='__main__':
    old,new,out=map(Path,sys.argv[1:4])
    runs=int(sys.argv[4]) if len(sys.argv)>4 else 7
    out.mkdir(parents=True,exist_ok=True)
    revision=json.loads((new/'version.json').read_text())['commit'] if (new/'version.json').exists() else None
    rows=[]
    identities={}
    for k,location in [('base',old),('current',new)]:
        manifest=location/'version.json'
        digests={f.relative_to(location).as_posix():sha256(f.read_bytes()).hexdigest()
                 for f in sorted(location.rglob('*')) if f.is_file()}
        identities[k]={'manifest':json.loads(manifest.read_text()) if manifest.exists() else None,
                       'sha256':digests}
    (out/'inputs.json').write_text(json.dumps(identities,indent=2)+'\n')
    with ExitStack() as stack:
        sites={}
        for version,location in [('base',old),('current',new)]:
            server=stack.enter_context(Site(('127.0.0.1',0),partial(Static,directory=location)))
            threading.Thread(target=server.serve_forever,daemon=True).start()
            stack.callback(server.shutdown)
            sites[version]=f'http://127.0.0.1:{server.server_port}/'
        pw=stack.enter_context(sync_playwright())
        browser=stack.enter_context(pw.chromium.launch(executable_path=os.getenv('CHROME_PATH','/usr/bin/chromium')))
        file=stack.enter_context((out/'samples.jsonl').open('x'))
        def save(sample):
            rows.append(sample)
            print(json.dumps(sample),file=file,flush=True)
            print(sample['scenario'],sample['cache'],sample['site'],round(sample['readyMs']),flush=True)
        assert runs>0
        for run in range(runs):
            for name in routes:
                for version in list(sites)[::1 if run%2==0 else -1]:
                    replay(browser,sites[version],version,name,run,save)
                (out/'summary.json').write_text(json.dumps(summarize(rows),indent=2)+'\n')
