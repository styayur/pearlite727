import {equilibrium,slowCooled} from './science.js';
import {indent} from './lab-formulas.js';
import {scale} from './metrology.js';

// All lengths in mm except pendulum heights (m). Distinguish assumed quantities
// from transformations of those inputs. No fitting or property inference here.
function bound(x,low,high,name){
  if(!Number.isFinite(x)||x<low||x>high)throw RangeError(name);
  return x;
}
export function torsion(torque,d,kt){
  bound(torque,0,400,'torque');
  bound(d,18,32,'diameter');
  bound(kt,1,4,'Kt');
  const tau=16*torque*1000/(Math.PI*d**3);
  return {tau,localTau:tau*kt};
}
export function thermalGap(bore,shaft,alphaBore,alphaShaft,riseBore,riseShaft){
  for(const x of [bore,shaft])bound(x,18,32,'diameter');
  for(const x of [alphaBore,alphaShaft])bound(x,0,30,'expansion');
  for(const x of [riseBore,riseShaft])bound(x,-100,200,'temperature');
  const cold=(bore-shaft)*1000;
  const change=(bore*alphaBore*riseBore-shaft*alphaShaft*riseShaft)/1000;
  return {coldGap:cold,hotGap:cold+change};
}
export function inspect(d,tool,zero){
  if(!['caliper','micrometer','cmm'].includes(tool))throw RangeError('tool');
  bound(zero,-25,25,'zero');
  const {reading,step}=scale(tool,bound(d,18,32,'diameter')+zero/1000);
  return {reading,uncertainty:step*1000/Math.sqrt(12)};
}
export function sliding(d,rpm,normal,mu){
  bound(d,18,32,'diameter');bound(rpm,0,3000,'rpm');
  bound(normal,0,5000,'force');bound(mu,0,1,'coefficient');
  const velocity=Math.PI*d*rpm/60000;
  const friction=normal*mu;
  return {velocity,friction,power:velocity*friction};
}
export function miner(n1,N1,n2,N2){
  for (const n of [n1,n2])bound(n,0,1e7,'cycles');
  for (const n of [N1,N2])bound(n,1,1e8,'reference');
  return n1/N1+n2/N2;
}
// The shape is specified by a student, independent of any alloy label.
// Piecewise linear engineering curve through yield, peak and rupture.
export function tensile(E,yieldMPa,rise,elongation){
  bound(E,50,250,'E');bound(yieldMPa,50,1000,'yield');
  bound(rise,0,500,'hardening');bound(elongation,5,60,'elongation');
  const end=elongation/100;
  const yieldStrain=yieldMPa/(1000*E);
  const peak=yieldMPa+rise;
  const trace=[[0,0],[yieldStrain,yieldMPa],[.7*end,peak],[end,.75*peak]];
  const work=trace.slice(1).reduce((sum,[x,y],i)=>sum+(x-trace[i][0])*(y+trace[i][1])/2,0);
  return {trace,work,peak,yieldStrain};
}
export function pendulum(m,start,end){
  bound(m,1,30,'mass');bound(start,.1,2,'drop');bound(end,0,start,'return');
  return m*9.80665*(start-end);
}
export function expansion(length,alpha,delta,E){
  bound(length,10,250,'length');bound(alpha,0,30,'alpha');
  bound(delta,-100,200,'temperature');bound(E,50,250,'E');
  const freeStrain=alpha*delta*1e-6;
  return {freeExtension:length*freeStrain,restrainedStress:-1000*E*freeStrain};
}
export function coupon(p){
  bound(p.force,1,100,'force');bound(p.diagonal,.1,1,'diagonal');
  const {trace,...results}=tensile(p.modulus,p.yieldMPa,p.hardening,p.elongation);
  return {trace,results:{...results,
    hardness:indent(p).value,
    impact:pendulum(p.pendulumMass,p.drop,p.returnHeight),
    damage:miner(p.countA,p.lifeA,p.countB,p.lifeB),
    ...expansion(p.length,p.alpha,p.rise,p.modulus)}};
}

// Qualitative state transitions, not a CCT map. A hold index is a classroom
// control. No given index implies a real dwell time or grain diameter.
export function heat(state,p){
  const carbon=bound(state.carbon,.08,1,'carbon');
  const T=bound(p.peakT,500,1050,'peak temperature');
  const hold=bound(p.hold,0,10,'hold index');
  const eq=equilibrium(carbon,T);
  const gamma=eq.phases.find(x=>x.id==='gamma')?.fraction;
  const peakGamma=eq.fractionsIndeterminate?null:gamma??0;
  const facts=[];
  const structure={anneal:'coarsePearlite',normalize:'finePearlite',
    harden:'martensite',austemper:'bainite',carburise:'hardCase',induction:'hardCase'};
  if(!Object.hasOwn(structure,p.cycle))throw RangeError('cycle');
  const next={...state,peakGamma};
  const {cycle}=p;
  if(!hold)return {next,facts:['shortHold']};
  const skin=cycle==='induction';
  if(!skin&&state.cold>0&&T>=500){
    const renew=hold>=3&&state.cold>=.04&&T>=650;
    next.cold=renew?0:state.cold*.5;
    facts.push(renew?'recrystallized':'recovery');
    if(renew)next.grains='renewed';
  }
  if(peakGamma!==1){
    facts.push(peakGamma===null?'indeterminate':peakGamma>0?'partialGamma':'belowGamma');
    // A subcritical hold can temper an initially martensitic specimen.
    if(peakGamma===0&&!skin&&state.structure==='martensite'){
      next.structure='tempered';facts.push('precipitation');
    }
    return {next,facts};
  }
  if(hold<2)return {next,facts:[...facts,'shortHold']};
  facts.push('solution');
  next.temperT=null;
  const large=T>=980&&hold>=6;
  if(!skin){
    next.pearlite=null;
    next.grains=large?'grown':cycle==='normalize'?'refined':'renewed';
    next.cold=0;
    next.caseLeft=0;
    next.carbonSkin=null;
    next.surface='plain';
  }
  if(large)facts.push('grainGrowth');
  if(cycle==='carburise'&&carbon>.30)return {next:{...next,structure:'unresolved'},facts:[...facts,'wrongCaseSteel']};
  if(cycle==='induction'&&carbon<.35)return {next,facts:[...facts,'softSkin']};
  if(cycle==='carburise'||skin){
    // This is an assumed two-zone section. No carbon uptake is entered in a
    // workshop material ledger, and the core retains its own carbon basis.
    next.caseLeft=bound(p.depth,.05,1.5,'case depth');
    next.carbonSkin=skin?carbon:.8;
    next.surface='hardCase';
    if(!skin)next.structure='lowCore';
    facts.push(skin?'localHeat':'carbonGradient','retained');
  }else{
    next.structure=structure[cycle];
    if(cycle==='anneal'||cycle==='normalize'){
      next.pearlite=slowCooled(carbon).pearliteFraction;
      facts.push(cycle==='anneal'?'wideLamella':'closeLamella');
    }else if(cycle==='austemper')facts.push('bath','retained');
    else facts.push('trapped','retained');
  }
  return {next,facts};
}

export function temper(state,T){
  bound(T,150,650,'temper temperature');
  if(!['martensite','tempered'].includes(state.structure)&&!['hardCase','temperedCase'].includes(state.surface))return null;
  const next={...state,temperT:Math.max(state.temperT??0,T)};
  if(['martensite','tempered'].includes(state.structure))next.structure='tempered';
  if(['hardCase','temperedCase'].includes(state.surface))next.surface='temperedCase';
  return next;
}
