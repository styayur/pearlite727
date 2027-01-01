"""Paired table import and mesh probes. python tests/cohesion_compute.py BASE CURRENT OUTPUT_JSON"""
from contextlib import ExitStack
from functools import partial
import json
import os
from pathlib import Path
import sys
import threading
from playwright.sync_api import sync_playwright
from consolidation_perf import Site,Static,describe

SETUP="""async()=>{
  const {readTable}=await import('./tabular.js');
  await readTable('a,b\\n1,2');
  const n=60000;
  const source=Array.from({length:n},(_,i)=>[i,'22.7182818','985.845904','45.2359876','212.158159']);
  const files={
    json:new File([JSON.stringify(source)],'input.json'),
    csv:new File([source.map(row=>row.join(',')).join('\\n')],'input.csv')
  };
  window.parseProbe=async format=>{
    const frames=[],frame=()=>new Promise(requestAnimationFrame);
    await frame();
    let active=true,last=performance.now();
    // Record when the callback actually runs. Its supplied timestamp can
    // precede a long synchronous JSON parse in the same rendering step.
    const record=()=>{
      const t=performance.now();
      frames.push(t-last);last=t;
      if(active)requestAnimationFrame(record);
    };
    requestAnimationFrame(record);
    const start=performance.now();
    const {sha256,rows}=await readTable(files[format]);
    const elapsedMs=performance.now()-start;
    if(rows.length!==n||rows.at(-1)[0]!=='59999')throw Error('Rows changed');
    active=false;await frame();
    return {sha256,elapsedMs,frameMs:frames,longestFrameMs:Math.max(...frames),bytes:files[format].size};
  };
}"""


MESH="""async i=>{
  const q=k=>document.querySelector('[data-geo='+k+']');
  const set=(k,v,event='input')=>{
    const e=q(k);e.value=v;e.dispatchEvent(new Event(event,{bubbles:true}));
  };
  const frame=()=>new Promise(requestAnimationFrame);
  set('template','gear','change');
  set('z',112+i);
  await frame();await frame();
  const canvas=q('canvas');
  let painted=false;
  const observer=new MutationObserver(()=>{
    if(canvas.dataset.view==='iso'&&document.querySelector('.geo-busy').hidden)painted=true;
  });
  observer.observe(canvas,{attributes:true,attributeFilter:['data-view']});
  const frames=[],start=performance.now();
  q('preview').click();
  let last=start;
  do{
    await frame();
    const now=performance.now();
    frames.push(now-last);last=now;
    if(now-start>30000)throw Error('No paint');
  }while(!painted);
  observer.disconnect();
  if(q('source').value!=='preview'||!q('error').hidden)throw Error('Preview rejected');
  return {elapsedMs:last-start,frameMs:frames,longestFrameMs:Math.max(...frames),z:112+i};
}"""


def run(pages,formats):
    rows=[]
    signature={}
    def duration(client):
        return next(m['value'] for m in client.send('Performance.getMetrics')['metrics'] if m['name']=='TaskDuration')*1000
    for step in range(7):
        for i,fmt in enumerate(formats):
            for key in list(pages)[::1 if (i+step)%2 else -1]:
                page,session=pages[key]
                page.bring_to_front()
                page.wait_for_timeout(60)
                t=duration(session)
                row=page.evaluate('window.parseProbe',fmt) if fmt!='mesh' else page.evaluate(MESH,step)
                row.update(mainMs=duration(session)-t,site=key,iteration=step,format=fmt)
                if fmt!='mesh':assert row['sha256']==signature.setdefault(fmt,row['sha256'])
                rows.append(row)
                session.send('HeapProfiler.collectGarbage')
                assert not page.workers
    summary={}
    for key in pages:
        for fmt in formats:
            matching=[r for r in rows if r['format']==fmt and r['site']==key]
            summary[key+'/'+fmt]={k:describe([r[k] for r in matching]) for k in ('elapsedMs','mainMs','longestFrameMs')}
    return {'samples':rows,'summary':summary}


if __name__=='__main__':
    base,current,out=map(Path,sys.argv[1:4])
    with ExitStack() as stack:
        pw=stack.enter_context(sync_playwright())
        browser=stack.enter_context(pw.chromium.launch(executable_path=os.getenv('CHROME_PATH','/usr/bin/chromium')))
        pages={}
        meta={'browser':browser.version}
        for key,root in [('base',base),('current',current)]:
            server=stack.enter_context(Site(('127.0.0.1',0),partial(Static,directory=root)))
            threading.Thread(target=server.serve_forever,daemon=True).start()
            stack.callback(server.shutdown)
            manifest=root/'version.json'
            meta[key]=json.loads(manifest.read_text())['commit'] if manifest.exists() else None
            page=stack.enter_context(browser.new_page(viewport={'width':1366,'height':768}))
            page.goto('http://127.0.0.1:'+str(server.server_port)+'/research.html?lang=en#datasets')
            page.wait_for_selector('[data-open-lab=tension]')
            page.evaluate(SETUP)
            session=page.context.new_cdp_session(page)
            session.send('Performance.enable')
            pages[key]=(page,session)
        result=run(pages,('json','csv'))
        for page,session in pages.values():
            page.goto(page.url.replace('research.html?lang=en#datasets','techne.html?lang=en#design'))
            page.wait_for_selector('[data-geo=canvas][data-view=iso]')
        mesh=run(pages,('mesh',))
        result['samples'].extend(mesh['samples'])
        result['summary'].update(mesh['summary'])
        out.parent.mkdir(parents=True,exist_ok=True)
        with out.open('x') as stream:print(json.dumps({'environment':meta,**result},indent=2),file=stream)
