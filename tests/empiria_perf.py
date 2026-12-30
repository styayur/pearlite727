"""Matched cache trials, no developer tools CPU throttling. Run with BASE CURRENT DIR [EARLIER]."""
from pathlib import Path
import json,sys,os,statistics
from playwright.sync_api import sync_playwright

watch="""() => {
 window.tasks=[];
 new PerformanceObserver(l=>tasks.push(...l.getEntries().map(e=>[e.startTime,e.duration]))).observe({type:'longtask'});
 new MutationObserver((_,o)=>{if(document.querySelector('#bench[data-ready]')){
    window.benchTime=performance.now();o.disconnect();
 }}).observe(document,{attributes:true,subtree:true,attributeFilter:['data-ready']});
}"""
dest=Path(sys.argv[3])
dest.mkdir(parents=True,exist_ok=True)
with sync_playwright() as p, p.chromium.launch(executable_path=os.getenv('CHROME_PATH') or '/usr/bin/chromium') as b:
    rows=[]
    sites=list(zip(['base','current'],sys.argv[1:3]))
    if len(sys.argv)>4:sites.append(('earlier',sys.argv[4]))
    for run in range(int(os.getenv('TRIALS','5'))):
        for tag,base in (sites[run%len(sites):]+sites[:run%len(sites)]):
            if base=='-':continue
            page=b.new_page(viewport={'width':1366,'height':768})
            page.add_init_script('('+watch+')()')
            c=page.context.new_cdp_session(page)
            c.send('Performance.enable')
            for repeat in (False,True):
                page.goto(base,wait_until='domcontentloaded')
                page.wait_for_function("window.benchTime>0")
                page.wait_for_timeout(250)
                r=page.evaluate("""()=>{const nav=performance.getEntriesByType('navigation')[0],rs=performance.getEntriesByType('resource');
                return {bench:benchTime,html:nav.responseEnd,dom:nav.domContentLoadedEventEnd, longTasks:tasks,
                    marks:Object.fromEntries(performance.getEntriesByType('mark').map(e=>[e.name,e.startTime])),
                    resources:rs.map(e=>[e.name.split('/').pop().split('?')[0],e.startTime,e.responseEnd,e.transferSize]),
                    transfer:nav.transferSize+rs.reduce((a,e)=>a+e.transferSize,0)}}""")
                r['cpu']={m['name']:m['value'] for m in c.send('Performance.getMetrics')['metrics'] if m['name'] in ['ScriptDuration','V8CompileDuration','TaskDuration','JSHeapUsedSize','Nodes','JSEventListeners']}
                if not repeat and not run:page.screenshot(path=dest/(tag+'-bench.png'))
                r['firstExperiment']=page.evaluate("""async tag=>{
                const s=performance.now();
                location.hash=tag==='earlier'?'guide/phase-diagram':'guide/validation';
                async function wait(q){while(!document.querySelector(q)){await new Promise(r=>requestAnimationFrame(r));if(performance.now()-s>30000)throw Error(q)}return performance.now()}
                if(tag==='earlier')return {phase:await wait('.pd-plot svg')-s};
                const t=await wait('.ev-bar select');document.querySelector('.ev-inspect summary').click();
                const u=await wait('.ev-inspect input');const after=performance.getEntriesByType('resource').filter(e=>e.startTime>=s);
                const times=after.filter(e=>/evidence-data|knowledge-map|textbook-1\\.json|guide-atlas-index/.test(e.name))
                    .map(e=>[e.name.split('/').pop().split('?')[0],e.startTime-s,e.responseEnd-s,e.transferSize]);
                return {lab:t-s,graph:u-t,data:times,guide:(performance.getEntriesByName('guide-ready')[0]?.startTime-s)||null}}""",tag)
                r.update(tag=tag,repeat=repeat,browser=b.version,run=run)
                print(tag,run,repeat,round(r['bench']),r['transfer'],r['firstExperiment'],flush=True)
                rows.append(r)
            page.close()
    (dest/'timing.json').write_text(json.dumps(rows,indent=2))
