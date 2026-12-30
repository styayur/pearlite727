import {scale,seeded,summarize,gauge} from './metrology.js';
import {thermalGap,torsion,sliding} from './engineering-models.js';
import {accepts,exact,range,limits,bores,shafts,activeLength,stationAt,good,onDrawing} from './continuity-geometry.js';

// Coefficients are declared classroom inputs, µm/(m·K), not inferred properties.
export const expansionFor=recipe=>({aluminium:25,copper:17}[recipe.id]??12);
export const expansionFactor=(alpha,temperature)=>1+alpha*(temperature-20)*1e-6;
export const inspectionDefaults={tool:'cmm',station:50,temperature:20,samples:5,zero:0,repeat:1};
export const serviceDefaults={shaftTemp:50,boreTemp:40,load:500,rpm:750,torque:60,mu:.005,tauLimit:100,powerLimit:50,maxGap:60};
export const toolsFor=kind=>['cmm','micrometer','caliper','dial',...(kind==='base'?[]:[bores.includes(kind)?'plug':'ring'])];
function validateInputs(command,fields){
  accepts(exact(command,['op',...Object.keys(fields)]));
  for(const key of Object.keys(fields))if(key!=='tool')range(command[key],...limits[key]);
}
export function inspectCurrent(g,plan,alpha,op,seed){
  const {tool,temperature,station,zero,samples,repeat}=op;
  accepts(toolsFor(plan.kind).includes(tool),'tool');
  const limit=['plug','ring'].includes(tool);
  validateInputs(op,limit?{tool,temperature,station}:inspectionDefaults);
  const reference=stationAt(g,station),factor=expansionFactor(alpha,temperature),actual=reference*factor;
  const base={station,reference,actual,temperature,tool};
  if(limit){
    const result=gauge(tool,actual,plan.basic-plan.limit/1000,plan.basic+plan.limit/1000);
    // Two ideal limits at 20 °C, applied locally. No numeric reading is implied.
    return {...base,...result};
  }
  const random=seeded(seed);
  const instrument=x=>tool==='dial'?scale(tool,x-plan.basic):scale(tool,x);
  const step=instrument(actual).step;
  const indications=Array.from({length:samples},()=>instrument(actual+(zero+repeat*(2*random()-1))/1000).reading);
  const {mean,uA,uB,uc}=summarize(indications,step);
  const indicated=mean+(tool==='dial'?plan.basic:0);
  const corrected=indicated/factor;
  // The simulated zero shift is deliberately left uncorrected as a systematic error.
  // Independent inputs, assumed 0.5 K temperature standard uncertainty, fixed alpha.
  const uT=Math.abs(corrected*alpha*1e-6/factor)*.5;
  return {...base,seed,indications,indicated,corrected,step,error:(indicated-actual)*1000,
    uA:uA===null?null:uA*1000/factor,uB:uB*1000/factor,uT:uT*1000,
    uc:uc===null?null:1000*Math.hypot(uc/factor,uT),pass:good(corrected,plan)};
}
export function counterpart(item,state){
  const {plan,geometry:g,rev,inspection}=state;
  accepts(bores.includes(plan.kind)&&g.d0>0,'bore');
  return {id:item.id,kind:plan.kind,rev,length:g.length,d0:g.d0,d1:g.d1,basic:plan.basic,
    limit:plan.limit,alpha:expansionFor(item.recipe),inspection:inspection?.pass??null};
}
function validBore(b){
  accepts(exact(b,['id','kind','rev','length','d0','d1','basic','limit','alpha','inspection']));
  accepts(typeof b.id==='string'&&/^p[1-9]\d{0,8}$/.test(b.id)&&bores.includes(b.kind)&&
    [12,17,25].includes(b.alpha)&&[true,false,null].includes(b.inspection));
  range(b.rev,1,128,1);range(b.length,...limits.length);
  range(b.basic,...limits.basic);range(b.limit,...limits.limit);
  for(const x of [b.d0,b.d1])range(x,b.basic-1-1e-8,b.basic+.12+1e-8);
  accepts(Math.abs(b.d1-b.d0)<=.04000001);
}
export function assemble(state,mate){
  validBore(mate);
  const {plan,geometry:g,inspection}=state;
  accepts(shafts.includes(g.kind),'shaft');
  const diameter=Math.max(g.d0,g.d1),bore=Math.min(mate.d0,mate.d1);
  const {coldGap}=thermalGap(bore,diameter,mate.alpha,state.alpha,0,0);
  const problems=[];
  if(mate.basic!==plan.basic)problems.push('nominal');
  if(mate.length>activeLength(g))problems.push('short');
  if(!inspection||mate.inspection===null)problems.push('unmeasured');
  if(!onDrawing(g,plan)||inspection?.pass===false)problems.push('shaftReject');
  if(!onDrawing(mate,mate)||mate.inspection===false)problems.push('boreReject');
  if(coldGap<=0)problems.push('interference');
  return {mate,diameter,bore,coldGap,problems,pass:problems.length===0};
}
export function service(state,op){
  validateInputs(op,serviceDefaults);
  const {fit,geometry:g,alpha}=state;
  accepts(fit?.pass,'assemble');
  const {mate,diameter,bore}=fit;
  const {shaftTemp,boreTemp,load,rpm,torque,mu,powerLimit,tauLimit,maxGap}=op;
  const {coldGap,hotGap}=thermalGap(bore,diameter,mate.alpha,alpha,boreTemp-20,shaftTemp-20);
  const shaftHot=diameter*expansionFactor(alpha,shaftTemp),boreHot=bore*expansionFactor(mate.alpha,boreTemp);
  const minD=Math.min(g.d0,g.d1)*expansionFactor(alpha,shaftTemp);
  const {tau}=torsion(torque,minD,1);
  const contact=hotGap<=0?'blocked':!load?'unloaded':!rpm?'stationary':'sliding';
  const pressure=hotGap<=0?null:load/(boreHot*mate.length*expansionFactor(mate.alpha,boreTemp)); // projected, N/mm²
  const drag=hotGap<=0?{velocity:null,friction:null,power:null}:sliding(shaftHot,rpm,load,mu);
  if(contact==='stationary')drag.friction=null; // no tangential demand specified
  const problems=[];
  if(hotGap<=0)problems.push('seizure');
  if(hotGap>maxGap)problems.push('loose');
  if(tau>tauLimit)problems.push('overload');
  if(drag.power!==null&&drag.power>powerLimit)problems.push('wear');
  return {coldGap,hotGap,shaftHot,boreHot,minD,pressure,contact,tau,...drag,problems,pass:problems.length===0};
}
