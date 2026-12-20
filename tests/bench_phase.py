"""Measure the real guide under automated redraws and repeated chapter exits."""
import json
import sys
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(channel='chrome')
    page = browser.new_page(viewport={'width':1100,'height':730},device_scale_factor=1)
    errors = []
    page.on('pageerror', lambda exc: errors.append(str(exc)))
    page.on('crash', lambda _: errors.append('crash'))
    page.goto(sys.argv[1].rstrip('/')+'/#guide/phase-diagram', wait_until='networkidle')
    result = page.evaluate("""async () => {
      const svg=document.querySelector('.pd-plot svg'), box=svg.getBoundingClientRect();
      const temp=document.querySelectorAll('.pd-sliders input[type=range]')[1];
      const raf=()=>new Promise(requestAnimationFrame);
      const frames=[], costs=[];
      let last=await raf();
      for(let i=0;i<330;i++){
        const start=performance.now();
        svg.dispatchEvent(new WheelEvent('wheel',{clientX:box.left+.37*box.width,
          clientY:box.top+.5*box.height,deltaY:i%60<30?-32:32,cancelable:true}));
        temp.value=1600-(i*7)%1579;
        temp.dispatchEvent(new Event('input'));
        const end=performance.now(), now=await raf();
        if(i>=30){frames.push(now-last);costs.push(end-start)}
        last=now;
      }
      const stats=arr=>{
        arr.sort((a,b)=>a-b);
        return [.5,.95,.99].map(q=>arr[Math.floor(q*(arr.length-1))]);
      };
      const ms=frames.reduce((a,b)=>a+b);
      return {frames:frames.length,ms,fps:1000*frames.length/ms,interval:stats(frames),handler:stats(costs),
        over25:frames.filter(n=>n>25).length,over50:frames.filter(n=>n>50).length};
    }""")
    session = page.context.new_cdp_session(page)
    counts = []
    for i in range(21):
        page.locator('.pd-actions button').last.click()
        page.locator('.pg-phase footer a').first.click()
        assert page.locator('.pd-plot svg').count() == 0
        if i in (0,10,20):
            session.send('HeapProfiler.collectGarbage')
            counts.append(session.send('Memory.getDOMCounters'))
        page.locator('.pg-list a[data-chapter="phase-diagram"]').click()
    assert not errors, errors
    print(json.dumps(dict(chrome=browser.version,**result,exit_counts=counts,errors=errors)))
    browser.close()
