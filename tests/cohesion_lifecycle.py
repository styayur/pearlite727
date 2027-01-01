"""Browser checks for chart selection, stale mounts and resource lifetimes.
python tests/cohesion_lifecycle.py CURRENT OUTPUT_JSON
"""
from contextlib import ExitStack
from functools import partial
import json
import os
from pathlib import Path
import sys
import threading
from urllib.parse import parse_qs,urlsplit
from playwright.sync_api import sync_playwright
from consolidation_perf import Site,Static
from cohesion_soak import TABLE

CURSOR="""async()=>{
  const q=s=>document.querySelector(s),frame=()=>new Promise(requestAnimationFrame);
  const slider=q('.db-chart [type=range]'),svg=q('.db-chart svg'),read=q('.rp-reading');
  const filter=q('.db [type=search]');
  const pick=i=>{slider.value=i;slider.dispatchEvent(new Event('input'))};
  const move=()=>svg.dispatchEvent(new PointerEvent('pointermove',{pointerType:'mouse',clientX:37,clientY:93}));
  for(let i=0;i<200;i++)move();
  pick(4321);await frame();
  if(+slider.value!==4321)throw Error('Stale pointer overwrote keyboard input');
  const label=read.textContent,cursor=svg.querySelector('[pointer-events=none]');
  move();await frame();
  if(!read.textContent.includes('Preview'))throw Error('No preview');
  move();svg.dispatchEvent(new PointerEvent('pointerleave'));
  for(const text of ['N','NI','NIS','NIST','']){
    filter.value=text;filter.dispatchEvent(new Event('input'));await frame();
    if(!slider.isConnected||+slider.value!==4321||label!==read.textContent||
         !cursor?.isConnected)throw Error('Cursor or chart was replaced');
  }
  return {label,pinned:+slider.value,row:+q('.db tr[aria-selected] button').textContent};
}"""

JSON_TEST="""async()=>{
  const {readTable}=await import('./tabular.js');
  const source=JSON.stringify(Array.from({length:30000},(_,i)=>[i,'load']));
  const {rows,sha256}=await readTable(new File([source],'table.json'));
  if(rows.length!==30000||rows.at(-1)[0]!=='29999')throw Error('JSON mismatch');
  return {rows:rows.length,sha256};
}"""


def exercise(browser,base,revision):
    errors=[]
    result={'browser':browser.version,'commit':revision,'errors':errors}
    with browser.new_page(viewport={'width':1366,'height':768}) as p:
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.on('response',lambda r:errors.append([r.url,r.status]) if r.status>=400 else None)
        workers=[]
        p.on('worker',lambda w:workers.append(w.url))
        p.goto(base+'research.html?lang=en#datasets')
        p.wait_for_selector('[data-open-lab=tension]')
        result['cursor']=p.evaluate(CURSOR)
        assert result['cursor']['row']==4322
        result['csv']=p.evaluate(TABLE)
        result['json']=p.evaluate(JSON_TEST)
        result['workers']=[w.split('/')[-1] for w in workers]
        assert len(workers)==3,workers
        for w in workers:
            parsed=urlsplit(w)
            assert parsed.path.endswith('/tabular-codec.js')
            if revision:assert parse_qs(parsed.query)['rev']==[revision]
        p.evaluate("""()=>{
          document.querySelector('#specimens').click();
          document.querySelector('#dismiss').click();
        }""")
        p.evaluate("async()=>{await import('./specimen-view.js')}")
        p.wait_for_function("!document.querySelector('#drawer').open && !document.querySelector('#drawer-content').childElementCount")
        assert not p.workers,p.workers
        p.goto(base+'guide.html?lang=en#guide/validation')
        p.locator('.ev-inspect summary').click()
        p.wait_for_selector('.ev-inspect input')
        files=p.evaluate("performance.getEntriesByType('resource').map(e=>new URL(e.name).pathname.split('/').pop())")
        assert not any(f.startswith('textbook-') and f[9:10].isdigit() for f in files)
        assert not set(files).intersection({'rapier.mjs','guide-atlas-plots.js','workshop.js'})
        result['indexFiles']=files
        p.goto(base+'techne.html?lang=en#measure')
        p.wait_for_selector('body[data-ready=measure] [data-geo=canvas][data-view=iso]')
        files=p.evaluate("performance.getEntriesByType('resource').map(e=>new URL(e.name).pathname.split('/').pop())")
        # Metrology shows the measured solid in the shared viewport, without
        # loading the design editor or other workspaces.
        assert {'tech-measure-view.js','tech-geometry-view.js'}<=set(files),files
        assert not set(files).intersection({'tech-geometry-design.js','tech-assembly-view.js',
                                            'tech-library.js','workshop.js','rapier.mjs'}),files
        result['measureFiles']=files
        # A hash-only navigation keeps the module graph. Use a new document
        # to verify the reciprocal restriction on direct design entry.
        p.goto(base+'techne.html?lang=zh#design')
        p.wait_for_selector('body[data-ready=design] [data-geo=canvas][data-view=iso]')
        files=p.evaluate("performance.getEntriesByType('resource').map(e=>new URL(e.name).pathname.split('/').pop())")
        assert {'tech-geometry-design.js','tech-geometry-view.js'}<=set(files),files
        assert not set(files).intersection({'tech-measure-view.js','tech-assembly-view.js',
                                            'tech-library.js','workshop.js','rapier.mjs'}),files
        result['designFiles']=files
    assert not errors,errors
    return result


if __name__=='__main__':
    root,output=map(Path,sys.argv[1:3])
    manifest=root/'version.json'
    revision=json.loads(manifest.read_text())['commit'] if manifest.exists() else None
    with ExitStack() as stack:
        server=stack.enter_context(Site(('127.0.0.1',0),partial(Static,directory=root)))
        threading.Thread(target=server.serve_forever,daemon=True).start()
        stack.callback(server.shutdown)
        pw=stack.enter_context(sync_playwright())
        browser=stack.enter_context(pw.chromium.launch(executable_path=os.getenv('CHROME_PATH','/usr/bin/chromium')))
        data=exercise(browser,'http://127.0.0.1:'+str(server.server_port)+'/',revision)
        output.parent.mkdir(parents=True,exist_ok=True)
        with output.open('x') as stream:print(json.dumps(data,indent=2),file=stream)
