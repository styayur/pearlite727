"""Alternating complete-app benchmark: old-site new-site [--quick] [--foundry-only]."""
import json
import sys
from playwright.sync_api import sync_playwright
from bench_app import instrument, PROBE, FIXTURE
from bench_plasticity import MEASURE, CHURN
from bench_metallogenesis import STATS, EMPTY, MICRO

FOUNDRY = """async ({scenario,frameCount})=>{
  """ + STATS + """
  const {world:w,physics:p,readings,rebuild,redraw,pouring}=probe;
  const {stockMass}=await import('./contact.js');
  const {batchOf}=await import('./material-flow.js');
  const {microViewResources}=await import('./micro-view.js');
  const {microResources}=await import('./metallogenesis.js');
  const raf=()=>new Promise(requestAnimationFrame);
  w.scene.items=[];w.scene.held=w.scene.section=null;
  const sources=[],targets=[];
  const pairs=scenario==='liquid-surfaces'?4:scenario==='container-solidification'?1:3;
  for(let i=0;i<pairs;i++) {
    const source=w.run('supply',{kind:'container',container:'crucible',hold:false,position:[-7,(i-1)*8]});
    const target=w.run('supply',{kind:'container',container:'block',hold:false,position:[7,(i-1)*8]});
    const size=scenario==='multi-container-pour'?[3,1,2]:[6,4,4];
    const stock=w.run('supply',{material:'iron',temperature:1600,size,hold:false});
    w.run('load',{id:source,other:stock});
    sources.push(source);targets.push(target);
    if(scenario==='liquid-surfaces')w.run('transfer',{id:source,other:target,mass:350});
  }
  const mass=()=>w.scene.items.reduce((s,item)=>s+stockMass(item),0),initialMass=mass();
  probe.bench.setCamera({zoom:.55,target:[0,3,2]});
  rebuild();redraw();
  for(let i=0;i<90;i++)await raf();
  let current=0;
  if(scenario==='container-solidification') {
    w.run('slow',{id:sources[0],options:{target:20,cooling:.25}});
    rebuild();probe.observeMicro(sources[0]);
  } else {
    w.run('take',{id:sources[0]});rebuild();
    if(scenario==='multi-container-pour')pouring.start(sources[0],targets[0]);
  }
  const origin=p.pose(sources[0]).position;
  const frames=[],samples=[],buildTimes=[],microDraw=[];
  readings.step.length=readings.draw.length=readings.flow.length=0;
  let last=await raf(),previousBuild=-1,previousDraw=-1;
  for(let i=0;i<frameCount;i++) {
    if(scenario==='multi-container-pour' && !pouring.active && current+1<sources.length &&
      !batchOf(w.scene.items.find(x=>x.id===sources[current]))) {
      current++;
      w.run('take',{id:sources[current]});rebuild();
      pouring.start(sources[current],targets[current]);
    }
    if(scenario==='liquid-surfaces') {
      p.target([origin[0]+Math.sin(i*.03),origin[1]+5,origin[2]]);
      if(i%30===0)p.turn('x',i%60===0?.12:-.12);
    }
    const now=await raf();frames.push(now-last);last=now;
    const view=microViewResources();
    if(view.builds!==previousBuild){buildTimes.push(view.buildMs);previousBuild=view.builds}
    if(view.draws!==previousDraw){microDraw.push(view.drawMs);previousDraw=view.draws}
    if(i%120===0) {
      const remaining=mass();
      if(Math.abs(remaining-initialMass)>1e-7)throw Error('material mass changed');
      samples.push({mass:remaining,...probe.resources(),...view,...microResources()});
    }
  }
  const frame=stats(frames);
  const received=targets.reduce((s,id)=>s+(batchOf(w.scene.items.find(p=>p.id===id))?.flow.mass??0),0);
  if(scenario==='multi-container-pour' && received<=0)throw Error('pouring never committed');
  if(Math.abs(mass()-initialMass)>1e-7)throw Error('final material mass changed');
  pouring.stop();
  return {scenario,ms:frames.reduce((a,b)=>a+b),fps:1000/frame.mean,frame,
    step:stats(readings.step),draw:stats(readings.draw),flow:stats(readings.flow),
    microBuild:stats(buildTimes.filter(Number.isFinite)),microDraw:stats(microDraw.filter(Number.isFinite)),
    over25:frames.filter(v=>v>25).length,over50:frames.filter(v=>v>50).length,
    initialMass,finalMass:mass(),received,samples,resources:probe.resources()};
}"""

CYCLES = """async()=>{
  const {world:w,act,rebuild,redraw}=probe,counts=[];
  const {microResources}=await import('./metallogenesis.js');
  const {microViewResources}=await import('./micro-view.js');
  const {encodeScene,decodeScene}=await import('./storage.js');
  for(let i=0;i<64;i++){
    const source=w.run('supply',{kind:'container',container:'crucible',hold:false});
    const target=w.run('supply',{kind:'container',container:'rod',hold:false});
    const stock=w.run('supply',{material:'copper',temperature:1200,hold:false});
    w.run('load',{id:source,other:stock});
    w.run('transfer',{id:source,other:target,mass:100});
    w.restore(decodeScene(encodeScene(w.scene)));rebuild();redraw();
    probe.observeMicro(target);
    if(!act('recycle',{id:target}) || !act('recycle',{id:source}))throw Error('container recycle');
    await new Promise(requestAnimationFrame);
    if([0,15,31,63].includes(i)) {
      const {fields,sites}=microResources(),{views,voxels,faces}=microViewResources();
      if(fields || sites || views || voxels || faces)throw Error('micro resources retained after recycling');
      counts.push({...probe.resources(),fields,sites,views,voxels,faces});
    }
  }
  return counts;
}"""

def instrument_foundry(route):
    if route.request.url.endswith('/app.js'):
        response = route.fetch()
        source = response.text() + PROBE + """
if(typeof observeMicro==='function')probe.observeMicro=observeMicro;
if(typeof pouring!=='undefined'){
  probe.pouring=pouring;probe.readings.flow=[];
  const originalFlowStep=pouring.step;
  pouring.step=(dt)=>{
    const started=performance.now(),result=originalFlowStep(dt);
    probe.readings.flow.push(performance.now()-started);
    return result;
  };
}
"""
        route.fulfill(response=response, body=source)
    else:
        instrument(route)

if __name__ == '__main__':
    quick = '--quick' in sys.argv
    foundry_only = '--foundry-only' in sys.argv
    frames, rounds = (240, 1) if quick else (900, 3)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel='chrome')
        page = browser.new_page(viewport={'width':1100, 'height':730}, device_scale_factor=1)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('requestfailed', lambda r: errors.append(f'{r.url} {r.failure}'))
        for name in ('app.js', 'physics.js', 'bench-view.js'):
            page.route('**/' + name, instrument_foundry)
        def load(base):
            page.goto(base, wait_until='networkidle')
            try:
                page.wait_for_function("window.probe !== undefined")
            except Exception:
                print(json.dumps({'startupErrors':errors, 'url':base,
                                  'body':page.locator('body').inner_text()}), file=sys.stderr)
                raise
        def emit(result, round, version):
            print(json.dumps({'chrome':browser.version, 'round':round, 'version':version, **result}), flush=True)
        for round in range(1, rounds + 1):
            order = [('0.5.0', sys.argv[1]), ('0.6.0', sys.argv[2])]
            if round % 2 == 0:
                order.reverse()
            for version, base in order:
                if foundry_only and version == '0.5.0':
                    continue
                page.goto('about:blank')
                emit(page.evaluate(EMPTY, frames), round, version)
                if not foundry_only:
                    for n, mixed, churn in [(3, False, False), (16, False, False),
                                             (63, False, False), (16, True, False),
                                             (16, True, True)]:
                        load(base)
                        emit(page.evaluate(FIXTURE, {'n':n, 'mixed':mixed, 'churn':churn,
                                                    'frameCount':frames}), round, version)
                    for continuous in (False, True):
                        load(base)
                        emit(page.evaluate(MEASURE, {'continuous':continuous, 'frameCount':frames}), round, version)
                    load(base)
                    emit(page.evaluate(MICRO, {'scenario':'parallel-heat', 'frameCount':frames}), round, version)
                if version == '0.6.0':
                    for scenario in ('multi-container-pour', 'liquid-surfaces', 'container-solidification'):
                        load(base)
                        emit(page.evaluate(FOUNDRY, {'scenario':scenario, 'frameCount':frames}), round, version)
                    load(base)
                    counts = page.evaluate(CYCLES)
                    assert all(count == counts[0] for count in counts), counts
                    emit({'scenario':'container-resource-cycles', 'cycles':64, 'counts':counts}, round, version)
                    load(base)
                    counts = page.evaluate(CHURN)
                    assert all(count == counts[0] for count in counts), counts
                    emit({'scenario':'plastic-resource-cycles', 'cycles':64, 'counts':counts}, round, version)
        assert not errors, errors
        browser.close()
