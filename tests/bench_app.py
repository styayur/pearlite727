"""Compare complete production loops. Run once per served release with the same Chrome/viewport."""
import json
import sys
from urllib.request import urlopen
from playwright.sync_api import sync_playwright

# Only this browser context exposes counters. Both versions run their original app.js RAF.
PROBE = """
const readings={step:[],draw:[]};
for(const [owner,key] of [[physics,'step'],[bench,'draw']]) {
  const original=owner[key];
  owner[key]=(...args)=>{
    const t=performance.now();
    const value=original(...args);
    readings[key].push(performance.now()-t);
    return value;
  };
}
window.probe={world,physics,bench,readings,act,rebuild,redraw,resources:()=>({
  ...physics.resources(),...bench.resources(),entities:world.scene.items.length,
  undoEntities:world.previous?.items.length??0, recycleEntities:world.recycled?.length??0
})};
"""
FIXTURE = """async ({n,mixed,churn,frameCount=600})=>{
  const {world:w,physics:p,bench,readings,redraw,rebuild}=probe;
  const scene=w.scene;
  if(n!==3) {
    scene.items=[];scene.held=scene.section=null;
    const cols=Math.ceil(Math.sqrt(n));
    for(let i=0;i<n;i++)w.run('create',{material:['medium','copper','aluminium'][i%3],
      shape:'block',size:[1.65,1,1.45],position:[(i%cols-cols/2+.5)*2.45,(Math.floor(i/cols)-cols/2+.5)*2.5]});
  }
  const id=w.scene.items[0].id;
  w.run('take',{id});
  if(mixed) {
    const item=w.scene.items[1];
    w.run('section',{id:item.id});w.run('heat',{id:item.id,options:{target:1050}});
  }
  rebuild();redraw();
  const [x,y,z]=p.pose(id).position;
  const raf=()=>new Promise(requestAnimationFrame);
  p.target([x,y+4,z]);
  for(let i=0;i<90;i++)await raf();
  if(mixed){
    for(const [i,o] of w.scene.items.entries())if(i>=2){
      o.motion.position[1]+=4+i*.55;o.motion.linear=[i%2?2:-2,3,0];o.motion.sleeping=false;
    }
    rebuild();redraw();
  }
  let last=await raf();
  const frames=[];readings.step.length=readings.draw.length=0;
  let maxMoving=0;
  for(let i=0;i<frameCount;i++) {
    if(churn && i%12===0) {
      if(!probe.act('supply',{kind:'hammer',hold:false}))throw Error('mixed supply');
      const tool=w.scene.items.at(-1);
      if(!probe.act('recycle',{id:tool.id}))throw Error('mixed recycle');
    }
    p.target([x+Math.sin(i*.08),y+4,z+Math.cos(i*.075)*.45]);
    const now=await raf();frames.push(now-last);last=now;
    maxMoving=Math.max(maxMoving,w.scene.items.filter(o=>!o.motion.sleeping).length);
  }
  function stats(a) {
    const sorted=[...a].sort((a,b)=>a-b);
    const q=f=>sorted[Math.floor(f*(a.length-1))];
    return {n:a.length,mean:a.reduce((x,y)=>x+y,0)/a.length,p50:q(.5),p95:q(.95),p99:q(.99)};
  }
  if(w.scene.held!==id || (mixed && w.scene.items[1].thermal.temperature<=20))throw Error('fixture stopped');
  const frame=stats(frames);
  return {n,mixed,churn,maxMoving,ms:frames.reduce((a,b)=>a+b),fps:1000/frame.mean,frame,
    step:stats(readings.step),draw:stats(readings.draw),over25:frames.filter(v=>v>25).length,
    over50:frames.filter(v=>v>50).length,resources:probe.resources()};
}"""
CHURN = """async ()=>{
  const {act,resources}=probe,counts=[];
  for(let i=0;i<64;i++){
    if(!act('supply',{kind:'hammer'}) || !act('recycle',{id:probe.world.scene.held}))throw Error('churn');
    await new Promise(requestAnimationFrame);
    if([0,15,31,63].includes(i))counts.push(resources());
  }
  return counts;
}"""

def instrument(route):
    with urlopen(route.request.url,timeout=30) as response:
        source=response.read().decode('utf8')
    key=route.request.url.rsplit('/',1)[-1]
    if key=='app.js':
        source+=PROBE
    else:
        hook,counters={
            'physics.js':('return {sync,step,pose,target','resources:()=>({bodies:entries.size,handles:handles.size,soundPairs:lastSound.size})'),
            'bench-view.js':('return {draw,pick,ground,orbit','resources:()=>({meshes:cache.size,departures:departures.size})'),
        }[key]
        assert source.count(hook)==1
        source=source.replace(hook,hook.replace('return {','return {'+counters+','))
    route.fulfill(status=200,content_type='text/javascript',body=source)

if __name__ == '__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(channel='chrome')
        page=browser.new_page(viewport={'width':1100,'height':730},device_scale_factor=1)
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.on('requestfailed',lambda r:errors.append(f'{r.url} {r.failure}'))
        for name in ('app.js','physics.js','bench-view.js'):
            page.route('**/'+name,instrument)
        scenarios=[] if '--stress-only' in sys.argv else [(3,False,False),(16,False,False),(63,False,False),(16,True,False)]
        if '--churn' in sys.argv or '--stress-only' in sys.argv:scenarios.append((16,True,True))
        for n,mixed,churn in scenarios:
            page.goto(sys.argv[1],wait_until='networkidle')
            try:
                page.wait_for_function("window.probe !== undefined")
            except Exception:
                print(json.dumps({'startupErrors':errors,'body':page.locator('body').inner_text()}),file=sys.stderr)
                raise
            print(json.dumps({'chrome':browser.version,**page.evaluate(FIXTURE,{'n':n,'mixed':mixed,'churn':churn})}),flush=True)
        if '--churn' in sys.argv:
            page.reload(wait_until='networkidle')
            page.wait_for_function("window.probe !== undefined")
            counts=page.evaluate(CHURN)
            assert all(c==counts[0] for c in counts),counts
            assert (counts[0]['bodies'],counts[0]['handles'],counts[0]['entities'],counts[0]['recycleEntities'])==(3,4,3,3)
            print(json.dumps({'cycles':64,'counts':counts}),flush=True)
        assert not errors,errors
        browser.close()
