// All mutation is staged. The caller owns revisions, invalidation and the ledger.
import {diameter,properties,validateGeometry} from './tech-geometry.js';
import {cuts,lathe,mills,mill,number,requireStep} from './tech-process-cut.js';
import {forming,deform,cast,deposit,weld} from './tech-process-form.js';
import {initialStructure,heat,coolingTrace} from './tech-structure.js';
export {compareRoutes} from './tech-process-form.js';
export {renderMicrograph,micrographRows,sampleStructure} from './tech-structure.js';
export {cuts,mills,forming};

function present(part){
  return {actual:part.actual,design:part.design,mass:part.mass,stockMass:part.stockMass,
    material:part.material,chips:part.chips,temperature:part.temperature,strain:part.strain,
    structure:{...initialStructure(part),...structuredClone(part.structure)},
    defects:part.defects.slice(),thermal:part.thermal.slice(),surface:structuredClone(part.surface)};
}
export function validateState(part){
  const s=part.structure;
  const bounded=(n,a,b)=>Number.isFinite(n)&&n>=a&&n<=b;
  requireStep(s&&part.surface&&typeof s==='object'&&!Array.isArray(s)&&
    bounded(s.porosity??0,0,.95)&&bounded(s.caseDepth??0,0,1e5)&&
    bounded(s.coldWork??0,0,1e4)&&bounded(s.hardness??1,0,1e4)&&
    Number.isInteger(s.grainCount??62)&&bounded(s.grainCount??62,1,180)&&
    bounded(s.pearlite??0,0,1)&&bounded(part.strain,0,1e4),'process-state');
  const span=z=>z&&bounded(z.x0,0,1e5)&&bounded(z.x1,z.x0,1e5);
  const zones=(a,test)=>Array.isArray(a)&&a.length<=2048&&a.every(z=>span(z)&&test(z));
  const cold=z=>typeof z.inner==='boolean'&&bounded(z.strain,0,1);
  requireStep(s.caseCuts==null||zones(s.caseCuts,z=>bounded(z.bite,0,1e5)&&
    (z.bite1===undefined||bounded(z.bite1,0,1e5))),'process-state');
  requireStep((s.local==null||span(s.local)&&cold(s.local)&&(!s.local.zones||zones(s.local.zones,cold)))&&
    (s.deformed==null||span(s.deformed))&&
    (s.weld==null||bounded(s.weld.seam,0,1e5)&&bounded(s.weld.haz,1e-8,2e5)&&
      bounded(s.weld.temperature,100,2000)),'process-state');
  const mass=properties(part.actual).volume*part.material.density*(1-(part.structure.porosity??0))/1000;
  requireStep(Number.isFinite(mass)&&mass>0&&Math.abs(mass-part.mass)<1e-7*Math.max(1,mass)&&
    part.chips>=0&&Math.abs(part.mass+part.chips-part.stockMass)<1e-7*Math.max(1,part.stockMass),'process-balance');
  requireStep(Array.isArray(part.defects)&&part.defects.every(x=>typeof x==='string')&&
    Array.isArray(part.thermal)&&part.thermal.length<=256&&part.thermal.every(t=>
      bounded(t.temperature,0,2500)&&Array.isArray(t.trace)&&t.trace.length<=13&&
      t.trace.every(row=>Array.isArray(row)&&row.length===4&&row.every(Number.isFinite))),'process-state');
  if(part.surface.zones)requireStep(zones(part.surface.zones,z=>typeof z.method==='string'&&
    typeof z.inner==='boolean'&&(z.ra===null||bounded(z.ra,0,1e5))),'process-state');
  return true;
}
function temperatureRecord(p,type,r){
  p.thermal.push({type,temperature:r.temperature,cooling:r.cooling??'air',trace:r.trace??[],
    equilibrium:r.equilibrium??null,phase:p.structure.phase});
  if(p.thermal.length>256)p.thermal.shift();
  p.temperature=20;
}
// Transport a hardened skin with the affine parcels used by deform().
// Store the largest depth as reference and the local deficits as cuts.
function coldSkin(p,op,r){
  const s=p.structure;
  if(!s.caseDepth)return;
  const {type}=op;
  requireStep(type!=='die','process-case');
  const L=p.actual.length,a=r.zone?.x0??0,b=r.zone?op.x1??L:L;
  const k=['forge','upset'].includes(type)?1-r.reduction:1/(1-r.reduction);
  const q=type==='roll'?1/k:1/Math.sqrt(k);
  const scale=r.zone?Math.max(1,q):q,cuts=[];
  for(const [u,v,t] of [[0,a,1],[a,b,q],[b,L,1]]){
    if(v<=u)continue;
    const map=x=>x===L?r.geometry.length:type==='forge'?x+(k-1)*Math.max(0,Math.min(x,b)-a):x*k;
    if(scale>t)cuts.push({x0:map(u),x1:map(v),bite:(scale-t)*s.caseDepth});
    for(const z of s.caseCuts??[]){
      const x0=Math.max(u,z.x0),x1=Math.min(v,z.x1);
      if(x1<=x0)continue;
      // Convex weights preserve an exact zero at a taper's contact limit.
      const loss=x=>{
        const u=(x-z.x0)/(z.x1-z.x0);
        return t*((1-u)*z.bite+u*(z.bite1??z.bite));
      };
      cuts.push({x0:map(x0),x1:map(x1),bite:loss(x0),bite1:loss(x1)});
    }
  }
  s.caseDepth*=scale;s.caseCuts=cuts;
}
function machine(p,op,r){
  const {type}=op,g=p.actual,s=p.structure;
  const V0=properties(g).volume,V=properties(r.geometry).volume;
  const removedVolume=V0-V;
  requireStep(removedVolume>Math.max(1e-10,V0*1e-13),'process-empty');
  const chipMass=p.mass*removedVolume/V0;
  p.mass-=chipMass;p.chips+=chipMass;
  const offcutVolume=r.offcutVolume??0;
  const offcutMass=offcutVolume*chipMass/removedVolume;
  Object.assign(r,{removedVolume,removedMass:chipMass,chipMass:chipMass-offcutMass,offcutMass,
    swarfVolume:removedVolume-offcutVolume});
  // The material section through a plate is at y=0. A cut away from that
  // plane changes the solid and its mass, but cannot remove this section.
  const paths=r.centerCuts??(r.contacts?.length?r.contacts:[r]);
  const surfaces=paths.map(({x0,x1,inner})=>({x0,x1,inner,method:type,ra:r.ra}));
  const zones=[...(p.surface.zones??[]),...surfaces];
  if(paths.length)p.surface={method:type,ra:r.ra,zones};
  if(s.caseDepth>0)for(const {inner,x0,x1,bite,bite1} of r.centerCuts??r.contacts??[]){
    if(!inner)(s.caseCuts??=[]).push({x0,x1,bite,bite1});
  }
  // Keep older surface traces in untouched gaps. No nested history copies.
  const cold=s.local?.zones??(s.local?[s.local]:[]);
  for(const {x0,x1,inner} of paths)cold.push({x0,x1,inner,strain:Math.min(.2,.02*r.feed)});
  if(cold.length)s.local=cold.length===1?cold[0]:{...cold.at(-1),zones:cold};
  if(!g.block&&!['face','part'].includes(type)&&r.diameter!=null&&r.station<=p.design.length){
    const design=diameter(p.design,r.station,r.inner);
    r.allowance=(r.inner?design-r.diameter:r.diameter-design)/2;
    r.outOfTolerance=Math.abs(r.allowance)*2>number(op.tolerance??.02,0,1000)+1e-9;
  }
}
export function processPart(part,op){
  requireStep(part&&op&&typeof op.type==='string','process-input');
  const {type}=op;
  const p=present(part),beforeMass=p.mass;
  let r;
  if(cuts.includes(type)||mills.includes(type)){
    requireStep(!p.actual.holes&&!p.actual.keyway,'process-simple');
    r=cuts.includes(type)?lathe(p,op):mill(p,op);
    machine(p,op,r);
  }else if(forming.includes(type)){
    r=deform(p,op);
    const hot=r.temperature>=({copper:420,aluminium:260}[p.material.family]??650);
    p.strain+=r.strain;
    const s=p.structure;
    if(hot)Object.assign(s,initialStructure(p),{porosity:s.porosity,caseCuts:[]});
    else coldSkin(p,op,r);
    s.coldWork=(hot?0:s.coldWork)+r.strain*(hot?.15:1);
    s.hardness=(hot?1:s.hardness)+Math.min(.6,r.strain*(hot?.08:.4));
    s.grainCount=hot?96:s.grainCount;
    s.local=null;s.deformed=r.zone;
    p.surface={method:type,ra:null,zones:[]};
    temperatureRecord(p,type,r);
  }else if(type==='cast'||type==='additive'){
    r=type==='cast'?cast(p,op):deposit(p,op);
    p.structure={...initialStructure(p),porosity:r.porosity,grainCount:type==='cast'?38:84};
    p.defects=r.defects.slice();p.strain=0;
    p.surface={method:type,ra:null,zones:[]};
    p.mass=properties(r.geometry).volume*p.material.density*(1-r.porosity)/1000;
    p.stockMass=p.mass+p.chips;
    r.charge=p.mass-beforeMass;
    r.temperature={copper:1100,aluminium:710,castIron:1350}[p.material.family]??1580;
    temperatureRecord(p,type,r);
  }else if(type==='weld'){
    r=weld(p,op);
    Object.assign(r,coolingTrace(p,r.temperature,'air'));
    p.mass+=r.addedVolume*p.material.density*(1-p.structure.porosity)/1000;
    p.stockMass=p.mass+p.chips;
    p.structure.weld={seam:r.seam,haz:r.haz,temperature:r.temperature,joint:r.joint};
    p.defects=[...new Set([...p.defects,...r.defects])];
    temperatureRecord(p,type,r);
  }else if(type==='heat'||type==='harden'){
    r=heat(p,op);temperatureRecord(p,type,r);
  }else throw new RangeError('process-input');
  if(r.geometry){
    p.actual=validateGeometry(r.geometry);delete r.geometry;
  }
  validateState(p);
  Object.assign(part,p);
  return {...r,type,beforeMass,mass:p.mass,stockMass:p.stockMass,chips:p.chips,phase:p.structure.phase,
    hardness:p.structure.hardness,porosity:p.structure.porosity};
}
