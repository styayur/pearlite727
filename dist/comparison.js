import {deformPoint} from './plasticity.js';
import {eligible,events} from './ledger.js';
import {stockMass} from './contact.js';
import {batchOf,elementMasses} from './material-flow.js';
import {equilibrium} from './science.js';
import {isIronCarbon} from './material-recipes.js';
import {isReference,referenceInfo,displaySeconds,fractionOf} from './kinetics.js';
import {constituents,resistance} from './materials.js';
import {fieldIdentity} from './metallogenesis.js';
import {formingState} from './processing.js';
import {frontsOf} from './solid-state.js';
import {MATERIALS} from './data.js';
import {encodeScene,maxSaveBytes} from './storage.js';

// A shared centimetre scale preserves the difference between a rolled bar and
// its checkpoint. Each column samples the same material coordinate as the 3D field.
export function sectionProfile(item,n=420) {
  const [length,height]=item.size;
  const columns=Array.from({length:n+1},(_,i)=>{
    const x=length*(i/n-.5);
    const [u,top]=deformPoint(item,[x,height/2,0]);
    return {u,top,bottom:deformPoint(item,[x,-height/2,0])[1]};
  });
  const upper=Math.max(...columns.map(x=>x.top)),lower=Math.min(...columns.map(x=>x.bottom));
  return {columns,width:columns.at(-1).u-columns[0].u,height:upper-lower,mid:(upper+lower)/2};
}
export function specimens(scene) {
  const entry=(p,key,index)=>({key,index,root:p,item:batchOf(p)??p});
  return [...scene.items.filter(eligible).map(p=>entry(p,p.id,null)),
    ...(scene.milestones??[]).map((p,i)=>entry(p,'m'+i,i))];
}
export function describe({key,item:p,root}) {
  const mass=stockMass(p),t=p.thermal;
  const base={key,root:root.id,id:p.id,field:fieldIdentity(p),mass,operations:events(p),
    size:p.size.map((v,i)=>v*(p.plastic?.scale[i]??1)),domain:p.domain??[0,1]};
  if(isReference(p))return {...base,evidence:'measured',densityEvidence:'illustrative',
    source:referenceInfo,seconds:displaySeconds(p),bainite:fractionOf(p),hold:p.kinetics.holdT,history:[]};
  const eq=isIronCarbon(p.recipe)?equilibrium(p.recipe.carbon,t.temperature):null;
  const fractions=eq?.supported?eq.phases.map(({symbol,fraction})=>({symbol,fraction})):null;
  const H=t.solidFraction==null?null:p.flow?.enthalpy??mass*(t.temperature+100*(1-t.solidFraction));
  return {...base,evidence:'illustrative',recipe:p.recipe,temperature:t.temperature,structure:t.structure,
    solid:t.solidFraction,equilibrium:fractions,front:frontsOf(p)??null,history:t.history,
    constituents:constituents(p).map(({name,evidence,referenceMassFraction})=>({name,evidence,referenceMassFraction})),
    work:formingState(p),coldWork:t.coldWork,process:t.process,normalizedH:H,elements:elementMasses(p.recipe,mass),
    sources:(p.flow??p.provenance)?.sources.map(x=>({id:x.item,field:x.field,grams:x.mass,recipe:x.recipe}))??
      [{id:p.origin??p.id,field:fieldIdentity(p),grams:mass,recipe:p.recipe}]};
}
export function compareResistance(a,b) {
  if([a,b].some(p=>p.thermal?.solidFraction!==1 || p.thermal.structure==='unresolved' || p.recipe.carbon>2.14))return null;
  const delta=resistance(a)-resistance(b);
  return Math.abs(delta)<1e-8?'A ≈ B':delta>0?'A > B':'A < B';
}
export function report(scene,pair) {
  const data=JSON.parse(encodeScene({...scene,comparison:pair.map(x=>x.key)}));
  data.experiment={schema:'pearlite-comparison-1',axis:'retained model steps',massUnit:'g',
    temperatureUnit:'degC',carbonUnit:'wt%',clock:{paused:scene.paused,speed:scene.speed},
    samples:pair.map(describe),references:MATERIALS};
  const result=JSON.stringify(data);
  if(new Blob([result]).size>maxSaveBytes)throw Error('实验记录过大，请减少关键状态');
  return result;
}
export function csv(samples) {
  const rows=['slot,item,step,T_C,solid_fraction,structure,g,wt_pct_C,measured_seconds,measured_bainite_fraction'];
  samples.forEach((s,i)=>{
    const prefix=[i?'B':'A',s.id];
    if(s.evidence==='measured')rows.push([...prefix,'',s.hold,'','',s.mass,'',s.seconds,s.bainite].join(','));
    else for(const h of s.history)rows.push([...prefix,h.t,h.T,h.solidFraction,h.structure,s.mass,s.recipe.carbon,'',''].join(','));
  });
  return rows.join('\r\n')+'\r\n';
}
