"""v0.4.0 full application workloads. The instrumented code runs its normal RAF loop."""
import json
import sys
from playwright.sync_api import sync_playwright
from bench_app import instrument

MEASURE="""async ({continuous,frameCount=240})=>{
  const {deform}=await import('./plasticity.js');
  const {stockMass}=await import('./contact.js');
  const {world:w,physics:p,readings,rebuild,redraw,act}=probe;
  w.scene.items=[];w.scene.held=w.scene.section=null;
  const targets=[];
  for(let i=0;i<16;i++){
    const id=w.run('supply',{material:'copper',shape:'rod',size:[4,.65,1.5],hold:false,
      position:[(i%4-1.5)*5,0]});
    const item=w.scene.items.find(p=>p.id===id);
    targets.push(id);
    deform(item,{mode:'bend',amount:.015,span:.38});
    item.motion.position[1]=.5+Math.floor(i/4)*1.1;
    item.motion.sleeping=false;
  }
  const target=w.scene.items[0].id;
  const id=w.run('supply',{kind:'press',position:[-12,6]});
  w.run('section',{id:target});w.run('heat',{id:target,options:{target:450}});
  rebuild();redraw();
  const raf=()=>new Promise(requestAnimationFrame);
  for(let i=0;i<90;i++)await raf();
  const origin=p.pose(id).position,frames=[];
  const mass=w.scene.items.reduce((sum,item)=>sum+stockMass(item),0);
  let last=await raf(),commits=0;
  readings.step.length=readings.draw.length=0;
  for(let i=0;i<frameCount;i++){
    p.target([origin[0]+Math.sin(i*.08)*.5,origin[1]+2,origin[2]]);
    if(continuous && i%30===0){
      // Eight passes per specimen stay within the supported deformation
      // range while a long run keeps processing the existing stack.
      const specimen=targets[Math.floor(commits/8)%targets.length];
      if(!act('strike',{id:specimen,u:.5,v:.5}))throw Error('processing rejected');
      commits++;
    }
    const now=await raf();frames.push(now-last);last=now;
  }
  if(Math.abs(w.scene.items.reduce((sum,item)=>sum+stockMass(item),0)-mass)>1e-8)throw Error('mass changed');
  const stats=a=>{
    const s=[...a].sort((a,b)=>a-b),q=f=>s[Math.floor(f*(s.length-1))];
    return {n:a.length,mean:a.reduce((x,y)=>x+y,0)/a.length,p50:q(.5),p95:q(.95),p99:q(.99)};
  };
  const frame=stats(frames);
  return {scenario:continuous?'deformed-stack-processing':'deformed-stack',commits,ms:frames.reduce((a,b)=>a+b),
    fps:1000/frame.mean,frame,step:stats(readings.step),draw:stats(readings.draw),
    over25:frames.filter(v=>v>25).length,over50:frames.filter(v=>v>50).length,resources:probe.resources()};
}"""

CHURN="""async()=>{
  const {deform}=await import('./plasticity.js'),counts=[];
  const {world:w,physics:p,act,redraw}=probe;
  for(let i=0;i<64;i++){
    if(!act('supply',{kind:'punch',hold:false}))throw Error('supply');
    const item=w.scene.items.at(-1);
    deform(item,{mode:'contact',axis:1,amount:.12});
    p.sync(w.scene);redraw();
    if(!act('recycle',{id:item.id}))throw Error('recycle');
    await new Promise(requestAnimationFrame);
    if([0,15,31,63].includes(i))counts.push(probe.resources());
  }
  return counts;
}"""

if __name__ == '__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(channel='chrome')
        page=browser.new_page(viewport={'width':1100,'height':730},device_scale_factor=1)
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        for name in ('app.js','physics.js','bench-view.js'):
            page.route('**/'+name,instrument)
        for continuous in (False,True):
            page.goto(sys.argv[1],wait_until='networkidle')
            page.wait_for_function('window.probe !== undefined')
            print(json.dumps({'chrome':browser.version,**page.evaluate(MEASURE,{'continuous':continuous})}),flush=True)
        page.reload(wait_until='networkidle')
        page.wait_for_function('window.probe !== undefined')
        counts=page.evaluate(CHURN)
        assert all(count==counts[0] for count in counts),counts
        assert counts[0]['handles']==4 and counts[0]['meshes']==3,counts
        assert not errors,errors
        print(json.dumps({'cycles':64,'counts':counts,'errors':errors}),flush=True)
        browser.close()
