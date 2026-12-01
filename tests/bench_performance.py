"""Measure the shipped solver and software renderer together in installed Chrome.
Usage: python tests/bench_performance.py http://127.0.0.1:8000/
Fixtures use one held workpiece and a populated, visible bench. No reduced viewport.
"""
import json
import sys
from playwright.sync_api import sync_playwright

MEASURE = """async count => {
  const {Workshop,activeLimit} = await import('./workshop.js');
  const {createPhysics} = await import('./physics.js');
  const {createBench} = await import('./bench-view.js');
  const w = new Workshop();
  const n = count || activeLimit - 1;
  if(n > 3) {
    w.scene.items = [];
    w.scene.held = w.scene.section = null;
    const cols=Math.ceil(Math.sqrt(n));
    for(let i=0;i<n;i++) w.run('create',{material:['medium','copper','aluminium'][i%3],
      shape:'block',size:[1.65,1,1.45],position:[(i%cols-cols/2+.5)*2.45,
      (Math.floor(i/cols)-cols/2+.5)*2.5]});
  }
  const physics=await createPhysics();
  const bench=createBench(document.querySelector('canvas'));
  let alpha=1;
  bench.setPoseSource(id=>physics.pose(id,alpha));
  physics.sync(w.scene);
  const id = w.scene.items[0].id;
  w.run('take',{id});
  physics.sync(w.scene);
  const origin=physics.pose(id,1).position;
  physics.target([origin[0],origin[1]+4,origin[2]]);
  for(let i=0;i<40;i++)physics.step(1/60);
  let previous,acc=0;
  const frames=[],steps=[],renders=[];
  for(let i=0;i<210;i++) {
    const now=await new Promise(requestAnimationFrame);
    const dt=previous===undefined?16.667:now-previous;
    previous=now;
    if(i>=30)frames.push(dt);
    acc+=Math.min(80,dt);
    physics.target([origin[0]+1.3*Math.sin(i*.08),origin[1]+3.5,origin[2]+Math.cos(i*.075)*.45]);
    while(acc>=1000/60) {
      const t=performance.now();physics.step(1/60);
      if(i>=30)steps.push(performance.now()-t);
      acc-=1000/60;
    }
    alpha=acc*.06;
    const t=performance.now();bench.draw(w.scene);
    if(i>=30)renders.push(performance.now()-t);
  }
  if(w.scene.held!==id)throw Error('Fixture lost held '+id+' at '+JSON.stringify(w.scene.items[0].motion)+' initial '+origin);
  function stats(a) {
    a.sort((x,y)=>x-y);
    const q=f=>+a[Math.floor(f*(a.length-1))].toFixed(2);
    return {n:a.length,mean:+(a.reduce((s,x)=>s+x,0)/a.length).toFixed(3),p50:q(.5),p95:q(.95),p99:q(.99)};
  }
  const frame=stats(frames);
  const result={objects:n,fps:+(1000/frame.mean).toFixed(1),frames:frame,physics:stats(steps),render:stats(renders),
      over25ms:frames.filter(x=>x>25).length,over50ms:frames.filter(x=>x>50).length};
  bench.destroy();physics.dispose();
  return result;
}"""

with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="chrome")
    page = browser.new_page(viewport={"width": 1100, "height": 730}, device_scale_factor=1)
    # Supply only a canvas so the measuring loop owns the two production engines.
    page.route("**/app.js", lambda route: route.fulfill(content_type="text/javascript",body=""))
    page.goto(sys.argv[1], wait_until="networkidle")
    for count in (3, 16, 0):
        print(json.dumps({"chrome": browser.version, **page.evaluate(MEASURE,count)}),flush=True)
    browser.close()
