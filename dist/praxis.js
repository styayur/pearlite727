import {Workshop,byId,tick} from './workshop.js';
import {resistance} from './materials.js';
import {simulateCooling} from './thermal.js';
import {slowCooled} from './science.js';
import {holdCurves,cctReferenceCurves} from './kinetics.js';

// Numerical models have no DOM state. A run owns its specimen and its record.
export function workshopTrial(operations,effort,material='medium'){
  const w=new Workshop();
  const id=w.run('supply',{material,temperature:20,hold:false,shape:'rod',size:[6,1,1]});
  const item=()=>byId(w.scene,id);
  const trace=[[0,20]];
  for(const op of operations){
    w.run('craft',{id,op,effort});
    let n=0;
    do {
      if(item().thermal.process)tick(w.scene);
      trace.push([trace.length,item().thermal.temperature]);
      if(++n>400)throw Error('Thermal cycle did not finish');
    }while(item().thermal.process);
  }
  return {trace,cold:item().thermal.coldWork,scale:item().plastic?.scale??[1,1,1],
    resistance:resistance(item()),structure:item().thermal.structure,grains:item().thermal.grains?.route};
}

// First upward threshold crossing, interpolated only between adjacent observations.
export function crossing(points,stride,fraction) {
  if(![2,3].includes(stride)||!Number.isFinite(fraction)||fraction<=0||fraction>1||points.length%stride)throw RangeError('threshold');
  for(let i=stride;i<points.length;i+=stride){
    const left=points[i-1],right=points[i+stride-1];
    if(left>=fraction||right<fraction)continue;
    const w=(fraction-left)/(right-left);
    const val=k=>points[i-stride+k]+w*(points[i+k]-points[i-stride+k]);
    return {seconds:val(0),temperature:stride===3?val(1):null};
  }
  return null;
}
export function transformation(kind,percent){
  const hold=kind==='ttt';
  return (hold?holdCurves:cctReferenceCurves).map(curve=>{
    const observed=crossing(curve.points,hold?2:3,percent/100);
    return {condition:hold?curve.temperature:curve.rate,seconds:observed?.seconds??null,
      temperature:hold?curve.temperature:observed?.temperature??null};
  });
}

export const simulations={
  lattice:({packing,empty})=>{
    const sites=(packing==='bcc'?2:4)*125;
    return {value:sites-empty,sites,empty,packing};
  },
  freeze:({rate,inoculate})=>{
    const {stats,samples}=simulateCooling({cooling:rate,treatment:inoculate,seed:727});
    return {value:stats.finalNuclei,size:stats.characteristicGrainSize,under:stats.undercooling,
      trace:samples.map(p=>[p.t,p.solidFraction*100])};
  },
  alloy:({solute,site})=>{
    const total=site==='replace'?100:100+solute;
    return {value:100*solute/total,site,solute,total};
  },
  steel:({carbon})=>{
    const s=slowCooled(carbon);
    if(!s.supported)throw RangeError('steel');
    return {value:100*s.pearliteFraction,carbon,trace:s.constituents.map(p=>[p.id,100*p.fraction]),
      carbide:100*(s.phases.find(p=>p.id==='cementite')?.fraction??0)};
  },
  cold:({effort,passes,anneal})=>{
    const ops=Array(passes).fill('roll');
    if(anneal==='yes')ops.push('anneal');
    const state=workshopTrial(ops,effort,'copper');
    return {...state,value:state.cold};
  },
  heat:({route,effort})=>{
    const ops=['roll',...(route==='temper'?['harden','temper']:[route])];
    const state=workshopTrial(ops,effort);
    return {...state,value:state.resistance};
  },
  ttt:({percent,condition})=>kineticRun('ttt',percent,condition),
  cct:({percent,condition})=>kineticRun('cct',percent,condition),
  tensile:({peak,ductility})=>{
    // A specified idealized stress-strain polyline, no empirical constitutive law.
    const end=ductility/100;
    const trace=[[0,0],[.002,peak*.65],[end*.72,peak],[end,peak*.75]];
    const value=trace.slice(1).reduce((sum,[x,y],i)=>sum+(x-trace[i][0])*(y+trace[i][1])/2,0);
    return {value,peak,ductility,trace};
  },
  indent:({force,diagonal})=>({value:.1891*force/diagonal**2,force,diagonal}),
  casting:({cavity,shrink,feed})=>{
    const need=cavity/(1-shrink/100)-cavity;
    return {value:Math.max(0,cavity-(cavity+feed)*(1-shrink/100)),need,cavity,feed};
  },
  forge:({effort,passes})=>{
    const state=workshopTrial(Array(passes).fill('compress'),effort);
    return {...state,value:6*state.scale[0]};
  },
  weld:({current,speed,voltage})=>({value:voltage*current/speed,speed,current,voltage}),
  turning:({rpm,feed,depth})=>{
    const area=Math.PI*(20**2-(20-2*depth)**2)/4;
    return {value:area*feed*rpm,area,depth};
  }
};
function kineticRun(kind,percent,condition){
  const rows=transformation(kind,percent),record=rows.find(r=>r.condition===Number(condition));
  if(!record)throw RangeError('condition');
  return {value:record.seconds,temperature:record.temperature,rows,kind,percent};
}
