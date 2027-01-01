"""Check in-browser redraw cadence, pause, teardown and JS retention on a local Technē server.

python tests/tech-assembly-perf.py http://127.0.0.1:8419/ DEST.json [12]
"""
from datetime import datetime,timezone
import json,math,os,platform,statistics,sys
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright,expect

def info(path):
    f=Path(path)
    return f.read_text().strip() if f.exists() else None

base=sys.argv[1].rstrip('/')
assert urlsplit(base).hostname in ('127.0.0.1','localhost','::1')
out=Path(sys.argv[2]);out.parent.mkdir(exist_ok=True,parents=True)
cycles=int(sys.argv[3]) if len(sys.argv)>3 else 12
assert 3<=cycles<=300
cpu=next((x.split(':',1)[1].strip() for x in (info('/proc/cpuinfo') or '').splitlines() if x.startswith('model name')),None)
report=dict(startUTC=datetime.now(timezone.utc).isoformat(),base=base,cycles=cycles,platform=platform.platform(),
            cpu=cpu,cgroupCPU=info('/sys/fs/cgroup/cpu.max'),cgroupMemory=info('/sys/fs/cgroup/memory.max'),
            method='Headless local HTTP, 1366x768 CSS pixels. Observe angle text mutation after canvas draws. JS heap and DOM from CDP at rest in Library after forced GC. Not a GPU/compositor or process RSS measurement.',
            actions=[],errors=[])
def save():
    out.write_text(json.dumps(report,indent=2,allow_nan=False)+'\n',encoding='utf8')

def percentile(v,p):return sorted(v)[math.ceil(p*len(v))-1]

with sync_playwright() as pw, pw.chromium.launch(executable_path=os.getenv('TECH_CHROME')) as browser:
    report['browser']=browser.version
    page=browser.new_page(viewport={'width':1366,'height':768})
    page.on('pageerror',lambda e:report['errors'].append(str(e)))
    page.on('dialog',lambda d:d.accept())
    page.set_default_timeout(40000)
    cdp=page.context.new_cdp_session(page)
    cdp.send('Performance.enable')
    ta=lambda k:page.locator('[data-ta="'+k+'"]')
    def tab(k):
        page.locator('[data-tab="'+k+'"]').click()
        page.locator('body[data-ready="'+k+'"]').wait_for()
    def mem():
        metrics=cdp.send('Performance.getMetrics')['metrics']
        return {**cdp.send('Runtime.getHeapUsage'),**cdp.send('Memory.getDOMCounters'),
                **{e['name']:e['value'] for e in metrics if e['name'] in ['TaskDuration','ScriptDuration','LayoutDuration']}}
    page.goto(base+'/techne.html?lang=en#missions',wait_until='domcontentloaded')
    page.locator('#mission').select_option('1')
    page.locator('[data-action=make]').click()
    expect(page.locator('[data-outcome]')).to_have_attribute('data-outcome','pass')
    tab('assembly');ta('type').select_option('reducer');ta('assemble').click()
    expect(ta('type')).to_have_value('reducer')
    report['device']=page.evaluate("""()=>({dpr:devicePixelRatio,deviceMemory:navigator.deviceMemory,threads:navigator.hardwareConcurrency,ua:navigator.userAgent})""")
    page.evaluate('window.priorViews=[]')
    tab('store')
    for i in range(cycles):
        tab('assembly')
        ta('rpm').fill(str(600 if i%2==0 else -1200))
        page.evaluate("""()=>{
          const c=document.querySelector('[data-ta=drawing]'),label=document.querySelector('[data-ta=angle]');
          priorViews.push(new WeakRef(c));
          window.ticks=[];
          window.observer=new MutationObserver(()=>ticks.push(performance.now()));
          observer.observe(label,{childList:true,subtree:true,characterData:true});
        }""")
        ta('start').click()
        page.wait_for_timeout(1300)
        ta('pause').click()
        times=page.evaluate('ticks.slice()')
        assert len(times)>=2
        page.wait_for_timeout(230)
        assert len(times)==page.evaluate('ticks.length'), 'drawing continued after pause'
        ta('step').click()
        assert len(times)+1==page.evaluate('ticks.length'), 'step did not update exactly once'
        ta('start').click()
        page.wait_for_timeout(260)
        tab('store')
        after=page.evaluate('ticks.length')
        assert after>len(times)+1
        page.wait_for_timeout(180)
        assert after==page.evaluate('ticks.length'), 'drawing continued after leaving assembly'
        page.evaluate('observer.disconnect();window.observer=null')
        delta=[b-a for a,b in zip(times,times[1:])]
        sample={'cycle':i+1,'rpm':600 if i%2==0 else -1200,'draws':len(times),'medianMs':statistics.median(delta),
                'p95Ms':percentile(delta,.95),'fps':1000*len(delta)/(times[-1]-times[0]),'intervalsMs':delta,
                'pause':True,'step':True,'stoppedAfterUnmount':True,'beforeGC':mem(),'loadAvg':os.getloadavg()}
        cdp.send('HeapProfiler.collectGarbage')
        page.wait_for_timeout(100)
        cdp.send('HeapProfiler.collectGarbage')
        sample.update(afterGC=mem(),retainedCanvases=page.evaluate('priorViews.filter(r=>!!r.deref()).length'))
        report['actions'].append(sample)
        print(i+1,round(sample['fps'],1),sample['afterGC']['usedSize'],sample['retainedCanvases'],flush=True)
        save()
    assert not report['errors']
    settled=report['actions'][1:]
    intervals=[t for sample in settled for t in sample['intervalsMs']]
    report['summary']=dict(medianFPS=statistics.median(s['fps'] for s in settled),p50ms=statistics.median(intervals),
        p95ms=percentile(intervals,.95),slow50ms=sum(1 for t in intervals if t>50),
        heapAfterGCRange=[min(s['afterGC']['usedSize'] for s in settled),max(s['afterGC']['usedSize'] for s in settled)],
        maxRetained=max(s['retainedCanvases'] for s in settled),excludedFirstCycle=True)
    report['endUTC']=datetime.now(timezone.utc).isoformat()
    save()
