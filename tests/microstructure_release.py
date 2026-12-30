"""Measure the three labs' own listener, timer and surface disposal in Chrome.
Usage: python tests/microstructure_release.py URL OUTPUT.json [rounds]
"""
import json
from pathlib import Path
import sys

from playwright.sync_api import sync_playwright

url=sys.argv[1].rstrip('/')+'/'
output=Path(sys.argv[2])
cycles=int(sys.argv[3]) if len(sys.argv)>3 else 20

tracer=r"""
(() => {
 const own=()=>/\/microstructure-(?:ui|plot)\.js:/.test(new Error().stack);
 const observers=new Set(),timers=new Set(),handlers=new Set();
 const add=EventTarget.prototype.addEventListener,remove=EventTarget.prototype.removeEventListener;
 EventTarget.prototype.addEventListener=function(name,f,...args){
   if(this===document&&own())handlers.add(f);
   return add.call(this,name,f,...args);
 };
 EventTarget.prototype.removeEventListener=function(name,f,...args){
   if(this===document)handlers.delete(f);
   return remove.call(this,name,f,...args);
 };
 const start=window.setInterval,end=window.clearInterval;
 window.setInterval=(f,t,...args)=>{
   const id=start(f,t,...args);
   if(own())timers.add(id);
   return id;
 };
 window.clearInterval=id=>{timers.delete(id);end(id)};
 const Original=window.ResizeObserver;
 window.ResizeObserver=class extends Original{
   constructor(...args){super(...args);if(own())observers.add(this)}
   disconnect(){observers.delete(this);super.disconnect()}
 };
 window.meter=()=>({handlers:handlers.size,timers:timers.size,observers:observers.size,
   canvases:document.querySelectorAll('.ms-canvas').length});
})();
"""

with sync_playwright() as pw,pw.chromium.launch(channel='chrome') as browser:
    p=browser.new_page(viewport={'width':1366,'height':820},reduced_motion='reduce')
    p.add_init_script(tracer)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto(url+'?lang=zh#guide/crystal')
    p.locator('.ms-canvas').first.wait_for()
    samples=p.evaluate("""async rounds=>{
      const frame=()=>new Promise(requestAnimationFrame);
      const find=selector=>document.querySelector(selector);
      const rows=[];
      async function nav(id){
        find('.pg-list [data-chapter="'+id+'"]').click();
        const start=performance.now();
        while(!find('article[data-topic="'+id+'"] .ms-canvas')){
          if(performance.now()-start>12000)throw Error(id);
          await frame();
        }
        await frame();
      }
      const change=(key,value)=>{
        const node=find('[data-choice='+key+']');
        node.value=value;
        node.dispatchEvent(new Event('change',{bubbles:true}));
      };
      for(let k=0;k<rounds;k++){
        const row={};
        change('mode','defects');
        change('defect','screw');
        find('.ms-lab [data-action=play]').click();
        await frame();
        row.crystal=meter();
        await nav('grains');
        change('kind','coarsen');
        find('.ms-lab [data-action=play]').click();
        await frame();
        row.grains=meter();
        await nav('diffusion');
        change('quantity',k%2?'wt':'flux');
        row.diffusion=meter();
        await nav('crystal');
        change('mode','cell');
        row.returned=meter();
        rows.push(row);
      }
      find('.pg-head [data-close]').click();
      await frame();await frame();
      return {rows,closed:meter()};
    }""",cycles)
    timings=p.evaluate("""async ()=>{
      const {solve}=await import('./diffusion.js');
      const cases={normal:{},max:{mode:'manual',manual:150,cells:160,hours:12,ratio:.05}};
      const result={};
      for(const [name,config] of Object.entries(cases)){
        const times=[];
        let run;
        for(let i=0;i<9;i++){
          const start=performance.now();
          run=solve(config);
          times.push(performance.now()-start);
        }
        result[name]={steps:run.steps,residual:run.residual,ms:times};
      }
      result.direct=[];
      for(const boundary of ['surface','closed','cosine','reservoirs']){
        for(const ratio of [.05,.33]){
          const input={...cases.max,boundary,ratio};
          const direct=solve(input,{allowPowers:false}),powered=solve(input);
          const maxC=Math.max(...direct.u.map((v,i)=>Math.abs(v-powered.u[i])));
          const maxM=Math.max(Math.abs(direct.leftMass-powered.leftMass),Math.abs(direct.rightMass-powered.rightMass));
          if(!powered.powered||direct.powered||maxC>1e-11||maxM>1e-11)throw Error(boundary);
          result.direct.push({boundary,ratio,steps:direct.steps,maxC,maxM});
        }
      }
      return result;
    }""")
    output.parent.mkdir(exist_ok=True,parents=True)
    output.write_text(json.dumps(dict(version=browser.version,cycles=cycles,errors=errors,
                                     timings=timings,**samples),indent=2)+'\n',encoding='utf8')
    assert not errors,errors
    for row in samples['rows']:
        for key in ('crystal','grains'):
            assert row[key]['timers']==1 and row[key]['canvases']==1,row
        assert row['diffusion']['timers']==row['returned']['timers']==0
        assert all(stage['observers']==1 for stage in row.values())
        assert row==samples['rows'][0]
    assert not any(samples['closed'].values())
    print(browser.version,cycles,samples['rows'][0],samples['closed'],timings)
