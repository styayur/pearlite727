"""Measure both sides sequentially with identical workload and rendering settings."""
import json, math, platform,sys,statistics
from pathlib import Path
from playwright.sync_api import sync_playwright

def stats(values):
    return dict(n=len(values),median=round(statistics.median(values),2),
                p95=round(sorted(values)[math.ceil(.95*len(values))-1],2),peak=max(values),samples=values)

def check(browser,base,edition):
    timings={k:[] for k in ['ready','guide','reopen','chapter','hoverFrame','zoom','atlas','report']}
    errors=[]
    viewport=dict(width=1280,height=720)
    for i in range(5):
        page=browser.new_page(viewport=viewport,device_scale_factor=1)
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.goto(base,wait_until='domcontentloaded')
        page.wait_for_selector('#bench[data-ready=true]',timeout=50000)
        timings['ready'].append(round(page.evaluate('performance.now()'),1))
        timings['guide'].append(page.evaluate("""async()=>{
          let start=performance.now();document.querySelector('#learn-go').click();
          while(!document.querySelector('.lexicon')||getComputedStyle(document.querySelector('.pg-guide')).position!=='fixed')
            await new Promise(r=>requestAnimationFrame(r));
          return Math.round(performance.now()-start)}"""))
        timings['reopen']+=page.evaluate("""async()=>{
          const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve)),out=[];
          for(let n=0;n<4;n++){
            document.querySelector('.pg-head [data-close]').click();
            await frame();
            const start=performance.now();
            document.querySelector('#learn-go').click();
            while(!document.querySelector('.lexicon')||getComputedStyle(document.querySelector('.pg-guide')).position!=='fixed')await frame();
            out.push(+(performance.now()-start).toFixed(2));
          }
          return out}""")
        if i<4:page.close()
    cdp=page.context.new_cdp_session(page)
    mem=[]
    counters=[]
    for cycle in range(6):
        samples=page.evaluate("""async()=>{
          const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
          const out=[];
          for(let n=0;n<8;n++)for(let ch of ['phase-diagram','pearlite','discover']){
            let t=performance.now();document.querySelector('.pg-list [data-chapter="'+ch+'"]').click();
            document.querySelector('article').getBoundingClientRect();out.push(+(performance.now()-t).toFixed(2));
            await frame();
            while(document.querySelector('figure[aria-busy=true]'))await frame();
            if(document.querySelector('figure [role=alert]'))throw Error('Failed to load figure');
          }return out}""")
        timings['chapter']+=samples
        cdp.send('HeapProfiler.collectGarbage')
        counters.append(cdp.send('Memory.getDOMCounters'))
        mem.append(cdp.send('Runtime.getHeapUsage')['usedSize'])
    page.locator('.pg-list [data-chapter=phase-diagram]').click()
    perf=page.evaluate("""async()=>{
      const svg=document.querySelector('.pd-plot svg'), r=svg.querySelector('rect').getBoundingClientRect();
      const hoverFrame=[],zoom=[];
      for(let i=0;i<40;i++){
        await new Promise(resolve=>requestAnimationFrame(resolve));
        const t=performance.now();
        svg.dispatchEvent(new PointerEvent('pointermove',{bubbles:true,pointerType:'mouse',
            clientX:r.left+r.width*(.04+i/1000),clientY:r.top+r.height*.48}));
        await new Promise(resolve=>requestAnimationFrame(resolve));
        hoverFrame.push(+(performance.now()-t).toFixed(2));
      }
      for(let i=0;i<20;i++){
        const t=performance.now();
        svg.dispatchEvent(new WheelEvent('wheel',{bubbles:true,cancelable:true,deltaY:i%2?100:-100,
          clientX:r.left+r.width/2,clientY:r.top+r.height/2}));
        svg.getBoundingClientRect();zoom.push(+(performance.now()-t).toFixed(2));
        await new Promise(resolve=>requestAnimationFrame(resolve));
      }
      return {zoom,hoverFrame};
    }""")
    timings.update(perf)
    if edition=='after' or page.evaluate("!!document.querySelector('[data-chapter=atlas-1]')"):
        timings['atlas']=page.evaluate("""async()=>{
          const out=[];
          for(let i=1;i<=12;i++){
            const t=performance.now();document.querySelector('.pg-list [data-chapter="atlas-'+i+'"]').click();
            while(!document.querySelector('.at-topic'))await new Promise(r=>requestAnimationFrame(r));
            document.querySelector('article').getBoundingClientRect();out.push(+(performance.now()-t).toFixed(2))
          }
          return out}""")
        timings['report']=page.evaluate("""async()=>{
          const {Workshop}=await import('./workshop.js');
          const {defaults}=await import('./engineering-input.js');
          const {exportReport}=await import('./dossier-report.js');
          const w=new Workshop(),id='shaft';
          w.run('archive',{id,params:defaults(id),time:new Date().toISOString()});
          return Array.from({length:20},()=>{let t=performance.now();
            exportReport(w.scene.casebook.runs[0],'html');return +(performance.now()-t).toFixed(3)})
        }""")
    page.close()
    assert not errors,errors
    return dict(browser=browser.version,os=platform.platform(),url=base,viewport=viewport,dpr=1,
        notes='Milliseconds. Fresh profiles for ready and first guide. Chapter includes synchronous layout. Hover to next frame is not input-to-paint. Heap in bytes after GC every 24 switches.',
        heap=mem,counters=counters,errors=errors,**{k:stats(values) for k,values in timings.items() if values})

if __name__=='__main__':
    folder=Path(sys.argv[3]);folder.mkdir(exist_ok=True,parents=True)
    with sync_playwright() as pw:
        with pw.chromium.launch(channel='chrome') as browser:
            for name,url in [('before',sys.argv[1]),('after',sys.argv[2])]:
                result=check(browser,url.rstrip('/')+'/',name)
                (folder/(name+'-reader.json')).write_text(json.dumps(result,indent=2),encoding='utf8')
                print(name,{k:v['median'] for k,v in result.items() if isinstance(v,dict) and 'median' in v},result['heap'],flush=True)
