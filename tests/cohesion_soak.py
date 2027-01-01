"""Cycle real workspaces without resetting their applications.
python tests/cohesion_soak.py WEB_DIR OUT_DIR [SECONDS [PERIOD_SECONDS]]
"""
from contextlib import ExitStack
from functools import partial
import json
import os
from pathlib import Path
import platform
import sys
import threading
from time import monotonic, sleep

from playwright.sync_api import sync_playwright
from consolidation_perf import Site, Static, describe

SANDBOX = """async i=>{
  const frame=()=>new Promise(requestAnimationFrame);
  async function wait(s){
    const end=performance.now()+30000;
    while(!document.querySelector(s)){
      if(performance.now()>end)throw Error(s);
      await frame();
    }
    return document.querySelector(s);
  }
  const t=performance.now();
  document.querySelector('#learn-go').click();
  await wait('.pg-list [data-chapter]');
  const chapter=key=>document.querySelector('.pg-list [data-chapter="'+key+'"]').click();
  chapter('phase-diagram');
  const svg=await wait('.pd-plot svg'),r=svg.getBoundingClientRect(),opened=performance.now();
  const frames=[];
  let last=await frame();
  for(let j=0;j<12;j++){
    svg.dispatchEvent(new PointerEvent('pointermove',{bubbles:true,pointerType:'mouse',
      clientX:r.left+r.width*(.16+.04*j),clientY:r.top+r.height*.53}));
    const now=await frame();frames.push(now-last);last=now;
  }
  const start=performance.now();
  chapter('atlas-'+(i%12+1));await wait('.at-topic');
  const book=performance.now();
  chapter('validation');await wait('.ev-bar select');
  document.querySelector('[data-close]').click();
  await wait('#reader[hidden]');
  return {phaseMs:opened-t,bookMs:book-start,evidenceMs:performance.now()-book,frameMs:frames};
}"""

DESIGN = """async i=>{
  const q=k=>document.querySelector('[data-geo='+k+']');
  const set=(k,value,type='change')=>{
    const e=q(k);e.value=value;e.dispatchEvent(new Event(type,{bubbles:true}));
  };
  const frame=()=>new Promise(requestAnimationFrame);
  const started=performance.now(),z=112+i%11;
  set('template','gear');set('z',z,'input');q('preview').click();
  await frame();await frame();
  while(!document.querySelector('.geo-busy').hidden||q('canvas').dataset.view!=='iso'){
    await frame();if(performance.now()-started>30000)throw Error('Mesh timeout');
  }
  if(!q('error').hidden||q('source').value!=='preview')throw Error(q('error').innerText);
  const meshMs=performance.now()-started,frames=[];
  let last=await frame();
  for(let j=1;j<=12;j++){
    set('station',j*70,'input');
    const now=await frame();frames.push(now-last);last=now;
  }
  set('z',z+1,'input');q('preview').click();
  await frame();
  document.querySelector('[data-tab=store]').click();
  return {z,meshMs,frameMs:frames};
}"""

TABLE = """async()=>{
  const {readTable}=await import('./tabular.js');
  const source='L,load\\n'+('21.3,749.8\\n').repeat(30000);
  const controller=new AbortController();
  let cancelled=false;
  try{await readTable(source,{signal:controller.signal,progress:p=>{if(p>.18)controller.abort()}})}
  catch(e){if(e.name!=='AbortError')throw e;cancelled=true}
  if(!cancelled)throw Error('Table was not cancelled');
  const start=performance.now();
  const {rows,sha256}=await readTable(source);
  if(rows.length!==30001||rows.at(-1)[1]!=='749.8')throw Error('Table mismatch');
  return {parseMs:performance.now()-start,cancelled,rows:rows.length,sha256};
}"""


def wait(page, selector):
    page.wait_for_function('s=>!!document.querySelector(s)',arg=selector)


def click(page, selector):
    wait(page,selector)
    page.evaluate('s=>document.querySelector(s).click()',selector)


def report(page, selector):
    started=monotonic()
    with page.expect_download() as d:
        click(page,selector)
    data=d.value.path().read_bytes()
    doc=json.loads(data)
    assert 'parts' in doc or 'result' in doc
    d.value.delete()
    return {'reportMs':(monotonic()-started)*1000,'reportBytes':len(data)}


def research(page):
    data=page.evaluate(TABLE)
    start=monotonic()
    click(page,'[data-open-lab=tension]')
    click(page,'[data-pl=confirm]:enabled')
    wait(page,'[data-pl=import]')
    data['importMs']=(monotonic()-start)*1000
    click(page,'[data-pl=report]')
    data.update(report(page,'[data-pl=export-json]'))
    assert data['reportBytes']>500000
    page.evaluate("""()=>{
      const e=document.querySelector('[data-pl=example]');
      e.value='measure';e.dispatchEvent(new Event('change'));
    }""")
    click(page,'#labs a[href="#datasets"]')
    wait(page,'[data-open-lab=tension]')
    page.wait_for_function("!document.querySelector('#projects[data-dirty]')")
    return data


def snapshot(page,client):
    return {**client.send('Runtime.getHeapUsage'),**client.send('Memory.getDOMCounters'),
            'workers':len(page.workers),'canvases':page.locator('canvas').count()}


def soak(ctx,base,duration,period,output):
    errors=[]
    pages={}
    def monitor(page):
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.on('response',lambda r:errors.append([r.url,r.status]) if r.status>=400 else None)
        page.on('dialog',lambda d:d.accept())
        page.set_default_timeout(30000)
    ctx.on('page',monitor)
    bench=pages['sandbox']=ctx.new_page()
    bench.goto(base+'?lang=en')
    wait(bench,'#bench[data-ready]')
    for name,selector,ready in [('techne','#techne-link','[data-geo=canvas][data-view=iso]'),
                                ('research','#research-link','[data-open-lab=tension]')]:
        with ctx.expect_page() as opened:
            click(bench,selector)
        pages[name]=opened.value
        wait(opened.value,ready)
    sessions={name:ctx.new_cdp_session(page) for name,page in pages.items()}
    results=[]
    started=monotonic()
    with (output/'cycles.jsonl').open('x') as stream:
        while True:
            tick=monotonic()
            i=len(results)
            cycle={'i':i}
            for name,page in pages.items():
                client=sessions[name]
                t=monotonic()
                page.bring_to_front()
                if name=='sandbox':
                    work=page.evaluate(SANDBOX,i)
                elif name=='techne':
                    work=page.evaluate(DESIGN,i)
                    wait(page,'body[data-ready=store]')
                    work.update(report(page,'[data-action=report]'))
                    click(page,'[data-tab=design]')
                    wait(page,'[data-geo=canvas][data-view=iso]')
                else:
                    work=research(page)
                work['activeMs']=(monotonic()-t)*1000
                work['before']=snapshot(page,client)
                client.send('HeapProfiler.collectGarbage')
                work['after']=snapshot(page,client)
                cycle[name]=work
            elapsed=monotonic()-started
            cycle.update(elapsed=elapsed,duration=monotonic()-tick,errors=errors[:])
            print(json.dumps(cycle),file=stream,flush=True)
            print(i,round(elapsed,1),*[cycle[k]['after']['usedSize'] for k in pages],flush=True)
            assert not errors,errors
            assert all(cycle[k]['after']['workers']==0 for k in pages)
            results.append(cycle)
            if elapsed>=duration:break
            sleep(max(0,period-monotonic()+tick))
    summary={'cycles':len(results),'elapsed':elapsed,'errors':errors}
    for k in pages:
        measurements=summary[k]={}
        for key in results[0][k]:
            if key.endswith(('Bytes','Ms')):
                values=[r[k][key] for r in results]
                measurements[key]=describe(sum(values,[]) if isinstance(values[0],list) else values)
        for key in results[0][k]['after']:
            values=[r[k]['after'][key] for r in results]
            measurements[key]={**describe(values),'first':values[0],'last':values[-1]}
    (output/'summary.json').write_text(json.dumps(summary,indent=2)+'\n')


if __name__=='__main__':
    root,output=map(Path,sys.argv[1:3])
    output.mkdir(parents=True,exist_ok=True)
    duration=float(sys.argv[3]) if len(sys.argv)>3 else 300
    period=float(sys.argv[4]) if len(sys.argv)>4 else 8
    with ExitStack() as stack:
        server=stack.enter_context(Site(('127.0.0.1',0),partial(Static,directory=root)))
        threading.Thread(target=server.serve_forever,daemon=True).start()
        stack.callback(server.shutdown)
        pw=stack.enter_context(sync_playwright())
        browser=stack.enter_context(pw.chromium.launch(executable_path=os.getenv('CHROME_PATH','/usr/bin/chromium')))
        profile=dict(width=1366,height=768)
        context=stack.enter_context(browser.new_context(viewport=profile,accept_downloads=True))
        info={'browser':browser.version,'platform':platform.platform(),'viewport':profile,
              'seconds':duration,'period':period,
              'manifest':json.loads((root/'version.json').read_text()) if (root/'version.json').exists() else None}
        (output/'environment.json').write_text(json.dumps(info,indent=2)+'\n')
        soak(context,'http://127.0.0.1:'+str(server.server_port)+'/',duration,period,output)
