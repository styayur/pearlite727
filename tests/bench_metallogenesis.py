"""Alternating full-app benchmark. Usage: old-site new-site [--quick | --micro-only]."""
import json
import sys
from playwright.sync_api import sync_playwright
from bench_app import instrument, FIXTURE
from bench_plasticity import MEASURE, CHURN

STATS = """const stats=a=>{
  if(!a.length)return {n:0,mean:0,p50:0,p95:0,p99:0};
  const s=[...a].sort((a,b)=>a-b),q=f=>s[Math.floor(f*(s.length-1))];
  return {n:a.length,mean:a.reduce((x,y)=>x+y,0)/a.length,p50:q(.5),p95:q(.95),p99:q(.99)};
};"""
EMPTY = """async frames=>{
  """ + STATS + """
  const raf=()=>new Promise(requestAnimationFrame),values=[];
  let last=await raf();
  for(let i=0;i<frames;i++){const now=await raf();values.push(now-last);last=now}
  const frame=stats(values);
  return {scenario:'empty-raf',ms:values.reduce((a,b)=>a+b),fps:1000/frame.mean,frame,
    over25:values.filter(v=>v>25).length,over50:values.filter(v=>v>50).length};
}"""
MICRO = """async ({scenario,frameCount})=>{
  """ + STATS + """
  const {world:w,rebuild,redraw,readings}=probe,raf=()=>new Promise(requestAnimationFrame);
  const {microViewResources}=await import('./micro-view.js');
  const {microResources}=await import('./metallogenesis.js');
  let id='p1',control=null;
  if(scenario==='solidification') {
    id=w.run('supply',{material:'iron',temperature:1600,hold:false});
    w.run('slow',{id,options:{target:20,cooling:1,nucleation:'heterogeneous',treatment:'none'}});
  }
  if(scenario==='parallel-heat') {
    for(let i=0;i<13;i++){
      const added=w.run('supply',{material:i%2?'medium':'iron',temperature:850,hold:false});
      w.run('slow',{id:added,options:{target:20,cooling:1}});
    }
    w.run('section',{id});
  }
  rebuild();redraw();
  if(scenario!=='parallel-heat')probe.observeMicro(id);
  for(let i=0;i<30;i++)await raf();
  if(scenario==='sections')control=document.querySelector('.micro-controls input[type=range]');
  const before=microViewResources(),frames=[],buildTimes=[],drawTimes=[],counts=[];
  readings.step.length=readings.draw.length=0;
  let last=await raf(),previous=before.builds,previousDraws=before.draws,thermalRestarts=0;
  for(let i=0;i<frameCount;i++){
    if(scenario==='parallel-heat') {
      for(const item of w.scene.items.filter(item=>item.id!==id && item.thermal && !item.thermal.process)) {
        const heating=item.thermal.temperature<100;
        w.run(heating?'heat':'slow',{id:item.id,options:{target:heating?850:20,cooling:1}});
        thermalRestarts++;
      }
    }
    if(control && i%8===0){
      control.value=15+(Math.floor(i/8)*7)%80;control.dispatchEvent(new Event('input'));
    }
    const now=await raf();frames.push(now-last);last=now;
    const resources=microViewResources();
    if(resources.builds!==previous){buildTimes.push(resources.buildMs);previous=resources.builds}
    if(resources.draws!==previousDraws){drawTimes.push(resources.drawMs);previousDraws=resources.draws}
    if(i%120===0)counts.push({...resources,...microResources()});
  }
  const after=microViewResources(),frame=stats(frames),thermal=w.scene.items.find(p=>p.id===id).thermal;
  if(scenario==='static-micro' && after.builds!==before.builds)throw Error('static field recalculated');
  const result={scenario,ms:frames.reduce((a,b)=>a+b),fps:1000/frame.mean,frame,
    step:stats(readings.step),draw:stats(readings.draw),microBuild:stats(buildTimes),microDraw:stats(drawTimes),
    over25:frames.filter(v=>v>25).length,over50:frames.filter(v=>v>50).length,
    counts,resources:probe.resources(),solidFraction:thermal.solidFraction,thermalRestarts};
  return result;
}"""

def micro_instrument(route):
    if route.request.url.endswith('/app.js'):
        response=route.fetch()
        # Reuse the production-loop counter hook and expose the observer for workloads.
        from bench_app import PROBE
        route.fulfill(response=response,body=response.text()+PROBE+
            "\nif(typeof observeMicro==='function')probe.observeMicro=observeMicro;")
    else:
        instrument(route)

if __name__ == '__main__':
    quick='--quick' in sys.argv
    micro_only='--micro-only' in sys.argv
    frames=240 if quick else 1800
    rounds=1 if quick else 3
    with sync_playwright() as pw:
        browser=pw.chromium.launch(channel='chrome')
        page=browser.new_page(viewport={'width':1100,'height':730},device_scale_factor=1)
        errors=[]
        page.on('pageerror',lambda error:errors.append(str(error)))
        page.on('requestfailed',lambda request:errors.append(f'{request.url} {request.failure}'))
        def emit(result,round,version):
            print(json.dumps({'chrome':browser.version,'round':round,'version':version,**result}),flush=True)
        def load(base):
            page.goto(base,wait_until='networkidle')
            try:
                page.wait_for_function("window.probe !== undefined")
            except Exception:
                print(json.dumps({'startupErrors':errors,'body':page.locator('body').inner_text()}),file=sys.stderr)
                raise
        for name in ('app.js','physics.js','bench-view.js'):
            page.route('**/'+name,micro_instrument)
        for round in range(1,rounds+1):
            order=[('0.4.0',sys.argv[1]),('0.5.0',sys.argv[2])]
            if round%2==0:
                order.reverse()
            for version,base in order:
                if micro_only and version=='0.4.0':
                    continue
                page.goto('about:blank')
                emit(page.evaluate(EMPTY,frames),round,version)
                if not micro_only:
                    for n,mixed,churn in [(3,False,False),(16,False,False),(63,False,False),(16,True,False),(16,True,True)]:
                        load(base)
                        emit(page.evaluate(FIXTURE,{'n':n,'mixed':mixed,'churn':churn,'frameCount':frames}),round,version)
                    for continuous in (False,True):
                        load(base)
                        emit(page.evaluate(MEASURE,{'continuous':continuous,'frameCount':frames}),round,version)
                    load(base)
                    counts=page.evaluate(CHURN)
                    assert all(count==counts[0] for count in counts),counts
                    emit({'scenario':'plastic-resource-cycles','cycles':64,'counts':counts},round,version)
                if version=='0.5.0':
                    for scenario in ('static-micro','sections','solidification','parallel-heat'):
                        load(base)
                        emit(page.evaluate(MICRO,{'scenario':scenario,'frameCount':frames}),round,version)
        assert not errors,errors
        browser.close()
