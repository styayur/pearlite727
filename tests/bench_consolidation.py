"""Compare release packages in the complete app, including second-stage limits.

Usage: python tests/bench_consolidation.py baseline-url candidate-url [--quick]
       python tests/bench_consolidation.py baseline-url candidate-url --soak
       python tests/bench_consolidation.py baseline-url candidate-url --focus

Each soak lasts at least ten minutes. Run benchmarks without another browser
workload; the only setup mutations are the documented pressure fixtures.
"""
import json
import sys
import time
from playwright.sync_api import sync_playwright
from bench_app import FIXTURE
from bench_plasticity import MEASURE, CHURN
from bench_metallogenesis import STATS, EMPTY, MICRO
from bench_foundry import instrument_foundry, FOUNDRY, CYCLES

STRESS = """async ({scenario,frameCount})=>{
  """ + STATS + """
  const {world:w,physics:p,readings,rebuild,redraw}=probe;
  const {deform}=await import('./plasticity.js');
  const {stockMass}=await import('./contact.js');
  const {batchOf}=await import('./material-flow.js');
  const {encodeScene,decodeScene}=await import('./storage.js');
  w.scene.items=[];w.scene.held=w.scene.section=null;
  const full=scenario==='full-containers-64',count=full?64:63;
  let first;
  if(full) {
    first=w.run('supply',{kind:'container',container:'crucible',hold:false});
    const stock=w.run('supply',{material:'iron',temperature:1600,size:[6,5,5],hold:false});
    w.run('load',{id:first,other:stock});
  }
  for(let i=0;i<count;i++) {
    const id=full?(i?w.run('copy',{id:first}):first):
      w.run('supply',{material:'copper',shape:'rod',size:[4,.65,1.5],hold:false});
    const item=w.scene.items.find(p=>p.id===id),cols=full?8:9;
    if(!full) {
      deform(item,{mode:'bend',amount:.025,span:.38});
      deform(item,{mode:'contact',axis:1,amount:.08,point:[.3,.5,.5]});
    }
    item.motion.position=[(i%cols-(cols-1)/2)*(full?7.2:4.8),
      item.size[1]/2+(i%3)*.8,(Math.floor(i/cols)-3)*(full?6.2:2.2)];
    item.motion.sleeping=false;
  }
  w.restore(decodeScene(encodeScene(w.scene)));
  const id=w.scene.items[0].id;
  w.run('take',{id});probe.bench.setCamera({zoom:full?.22:.34,target:[0,1,0]});
  rebuild();redraw();
  const mass=()=>w.scene.items.reduce((s,item)=>s+stockMass(item),0),initialMass=mass();
  const raf=()=>new Promise(requestAnimationFrame);
  for(let i=0;i<90;i++)await raf();
  const origin=p.pose(id).position,frames=[];
  readings.step.length=readings.draw.length=readings.flow.length=0;
  let last=await raf();
  for(let i=0;i<frameCount;i++) {
    p.target([origin[0]+Math.sin(i*.025),origin[1]+3,origin[2]]);
    if(i%40===0)p.turn('x',i%80===0?.06:-.06);
    const now=await raf();frames.push(now-last);last=now;
  }
  if(Math.abs(mass()-initialMass)>1e-6)throw Error('stress mass changed');
  if(full && w.scene.items.some(item=>!batchOf(item)))throw Error('unloaded container');
  decodeScene(encodeScene(w.scene));
  const frame=stats(frames);
  return {scenario,ms:frames.reduce((a,b)=>a+b),fps:1000/frame.mean,frame,
    step:stats(readings.step),draw:stats(readings.draw),
    over25:frames.filter(v=>v>25).length,over50:frames.filter(v=>v>50).length,
    initialMass,finalMass:mass(),resources:probe.resources()};
}"""


def main():
    quick, soak, focus = '--quick' in sys.argv, '--soak' in sys.argv, '--focus' in sys.argv
    urls = [arg for arg in sys.argv[1:] if not arg.startswith('--')]
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel='chrome')
        page = browser.new_page(viewport={'width':1100, 'height':730}, device_scale_factor=1)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('requestfailed', lambda r: errors.append(f'{r.url} {r.failure}'))
        for name in ('app.js', 'physics.js', 'bench-view.js'):
            page.route('**/' + name, instrument_foundry)

        def load(url):
            page.goto(url, wait_until='networkidle')
            page.wait_for_function('window.probe !== undefined')

        def emit(result, **context):
            print(json.dumps({'chrome':browser.version, **context, **result}), flush=True)

        if soak:
            cdp = page.context.new_cdp_session(page)
            for version, url in zip(['0.6.0', '0.6.1'] if len(urls)>1 else ['candidate'], urls):
                load(url)
                started, cycle = time.monotonic(), 0
                while time.monotonic()-started < 600:
                    heat = page.evaluate(MICRO, {'scenario':'parallel-heat', 'frameCount':1800})
                    containers = page.evaluate(CYCLES)
                    plastic = page.evaluate(CHURN)
                    assert all(c == containers[0] for c in containers)
                    assert all(c == plastic[0] for c in plastic)
                    # Counters belong to the probe, so do not count their
                    # accumulated timings as retained application resources.
                    page.evaluate("""()=>{
                      for(const values of Object.values(probe.readings))values.length=0;
                    }""")
                    cdp.send('HeapProfiler.collectGarbage')
                    cycle += 1
                    emit({'scenario':'soak', 'cycle':cycle, 'elapsed':time.monotonic()-started,
                          'heap':cdp.send('Runtime.getHeapUsage'), 'heat':heat,
                          'containers':containers[-1], 'plastic':plastic[-1]}, version=version)
                    page.evaluate("""async()=>{
                      const {freshScene}=await import('./workshop.js');
                      probe.world.restore(freshScene());probe.rebuild();probe.redraw();
                    }""")
        else:
            for round in range(1, 2 if quick else 4):
                order = list(zip(['0.6.0', '0.6.1'], urls))
                if round % 2 == 0:
                    order.reverse()
                for version, url in order:
                    frames = 300 if quick else 900
                    page.set_viewport_size({'width':1100, 'height':730})
                    page.goto('about:blank')
                    emit(page.evaluate(EMPTY, frames), round=round, version=version)
                    workloads = [(STRESS, {'scenario':s}) for s in
                                 ['complex-plastic-63', 'full-containers-64']]
                    if not quick:
                        workloads += [(FIXTURE, {'n':n, 'mixed':False, 'churn':False})
                                      for n in (3,16,63)]
                        workloads += [(MEASURE, {'continuous':c}) for c in (False,True)]
                        workloads += [(MICRO, {'scenario':'parallel-heat'}),
                                      (FOUNDRY, {'scenario':'multi-container-pour'}),
                                      (FOUNDRY, {'scenario':'liquid-surfaces'})]
                    if focus:
                        workloads = [(MICRO, {'scenario':'parallel-heat'}),
                                     (FOUNDRY, {'scenario':'multi-container-pour'})]
                    for script, args in workloads:
                        load(url)
                        emit(page.evaluate(script, {**args, 'frameCount':frames}),
                             round=round, version=version, viewport=[1100,730])
                    if not quick and not focus:
                        page.set_viewport_size({'width':2560, 'height':1440})
                        for script, scenario in [(MICRO,'parallel-heat'),(FOUNDRY,'multi-container-pour'),
                                                 (STRESS,'full-containers-64')]:
                            load(url)
                            emit(page.evaluate(script, {'scenario':scenario, 'frameCount':frames}),
                                 round=round, version=version, viewport=[2560,1440])
        assert not errors, errors
        browser.close()


if __name__ == '__main__':
    main()
