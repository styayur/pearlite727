import {hallPetch,forestResistance,bypassResistance,sizeMisfit,heatRoute} from './grains.js';
import {fmt,confidence} from './lab-ui.js';
import {el,tr,button,range,choice,evidence,next} from './microstructure-ui.js';

import books from './textbook-sources.json' with {type:'json'};
import atlas from './guide-atlas-references.json' with {type:'json'};

export const strengthDefaults={mechanism:'hall',grainD:25,lengthScale:1,rhoLog:14,spacing:250,solute:142,
  carbon:.45,heat:900,cooling:'slow'};
const mechanisms={
  hall:['grainD',1,100,.01,'µm','yield',hallPetch,'MPa','σᵧ = 100 + 600 / √d'],
  forest:['rhoLog',10,16,.1,'m⁻²','shear',v=>forestResistance(10**v),'MPa','τ = α G b √ρ'],
  misfit:['solute',75,200,1,'pm','strain',v=>100*sizeMisfit(v),'%','δ = (rₛ − r₀) / r₀'],
  particle:['spacing',10,1000,1,'nm','shear',bypassResistance,'MPa','τ = 2Γ / (b λ)']
};

export function properties(parent,s,diameter){
  const wrap=el(parent,'section','','ms-mechanism');
  el(wrap,'h3',tr('strength',false));
  const head=el(wrap,'div','','ms-bar');
  const body=el(wrap,'div');
  let updateTrial;
  choice(head,'mechanism',[...Object.keys(mechanisms),'thermalPath'],s.mechanism,id=>{
    s.mechanism=id;draw();
  });
  function draw(){
    body.replaceChildren();
    updateTrial=null;
    const panel=el(body,'div','','ms-pair');
    const inputs=el(panel,'div'),response=el(panel,'div');
    const answer=el(response,'div','','ms-info');
    answer.dataset.value='strength';
    if(s.mechanism==='thermalPath'){
      const note=el(response,'p','','ms-guide');
      const warning=el(response,'p','','ms-warning');
      const proof=evidence(body,'heat',tr('treatment'),tr('slowNote',false),atlas);
      function update(){
        const result=heatRoute(s.carbon,s.heat);
        proof.current(s.carbon+' wt% C · '+s.heat+' °C · '+tr(s.cooling));
        const phases=result.state.phases.map(a=>a.symbol+(a.fraction==null?'':' '+fmt(100*a.fraction,1)+'%'));
        answer.textContent=tr('equilibrium')+' · '+phases.join(' + ');
        if(s.cooling==='slow')answer.textContent+='\n'+tr('pearlite')+' · '+fmt(result.pearlite*100,1)+'%';
        note.textContent=tr(s.cooling+'Note',false);
        warning.textContent=result.gamma==null?tr('invariant',false):
          s.cooling==='slow'||result.gamma===1?'':tr(result.gamma===0?'noGamma':'steelNote',false);
      }
      choice(inputs,'cooling',['slow','fast','tempered'],s.cooling,v=>{s.cooling=v;update()});
      range(inputs,'carbon',s.carbon,.05,1.2,.01,'wt% C',v=>{s.carbon=v;update()});
      range(inputs,'heat',s.heat,700,1000,1,'°C',v=>{s.heat=v;update()});
      update();
      response.append(confidence(1));
      next(body,'phase-diagram','thermodynamics');
    }else{
      const id=s.mechanism;
      const [key,min,max,step,unit,name,calc,out,formula]=mechanisms[id];
      const proof=evidence(body,id,tr(id+'Note',false),formula,books);
      const update=()=>{
        proof.current(tr(key)+' '+s[key]+' '+unit);
        answer.textContent=tr(name)+' · '+fmt(calc(s[key]),3)+' '+out+'\n'+formula;
        if(id==='forest')answer.textContent+='\nρ = '+(10**s[key]).toExponential(2)+' m⁻²';
      };
      const knob=range(inputs,key,s[key],min,max,step,unit,value=>{s[key]=value;update()});
      if(id==='hall'){
        range(inputs,'lengthScale',s.lengthScale,.05,5,.05,'µm',v=>{s.lengthScale=v;updateTrial()});
        const apply=button(inputs,'adopt',()=>{
          const d=trial();
          if(d>=min&&d<=max){s.grainD=d;knob.set(d);update()}
        });
        const trial=()=>+((diameter()||0)*s.lengthScale).toFixed(2);
        const v=el(inputs,'div','','ms-mono');
        updateTrial=()=>{
          const d=trial();apply.disabled=d<min||d>max;
          v.textContent=tr('trial')+' · '+d+' µm'+(apply.disabled?' · '+tr('unknown'):'');
        };
        updateTrial();
        el(inputs,'p',tr('stereo',false),'ms-guide');
      }
      update();
      el(response,'p',tr(id+'Note',false),'ms-guide');
      response.append(confidence(id==='hall'?1:2));
      next(body,'atlas-2/topic-8','crystal');
    }
    el(body,'p',tr('noSum',false),'ms-guide');
  }
  draw();
  return ()=>updateTrial?.();
}
