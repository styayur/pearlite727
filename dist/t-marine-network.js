import {pi,hypot,sqrt,clamp,number,requireValue,inputs,series,increasingRoot} from './t-marine-math.js';

const g=9.80665;
export function water(temp=20){
  number(temp,0,90,'temp');
  // Stull's pressure correlation as tabulated by NIST, 255.9–373 K.
  const vapor=1e5*10**(4.6543-1435.264/(temp+273.15-64.848));
  const viscosity=2.414e-5*10**(247.8/(temp+133.15));
  return {vapor,viscosity};
}
// Darcy, not Fanning, friction factor. Colebrook in the turbulent interval.
// A smooth interpolation bridges the region where neither law is reliable.
export function frictionFactor(re,rough=0){
  number(re,0,1e13,'re');number(rough,0,.1,'roughness');
  if(!re)return 0;
  if(re<=2300)return 64/re;
  const R=Math.max(4000,re);
  let x=-1.8*Math.log10((rough/3.7)**1.11+6.9/R);
  for(let i=0;i<3;i++){
    const a=rough/3.7+2.51*x/R;
    x-=(x+2*Math.log10(a))/(1+5.02/(Math.LN10*R*a));
  }
  const t=clamp((re-2300)/1700,0,1),s=t*t*(3-2*t);
  return (1-s)*64/re+s/(x*x);
}
function pipe(Q,D,L,K,p){
  const v=4*Q/(pi*D*D),head=v*v/(2*g),re=p.rho*v*D/p.viscosity;
  const f=frictionFactor(re,p.roughness/1000/D);
  const major=f*L/D*head,minor=K*head;
  return {flow:Q*1000,v,head,re,f,major,minor,loss:major+minor};
}
export const networkDefaults={rpm:1450,valve:.9,diameter:90,length:65,height:10,temp:20,rho:998,
  lift:3,suction:6,roughness:.045,bends:4,branch:'parallel',branchLength:40,branchDiameter:65,
  shutoff:32,rated:12,peak:.78,inlet:101.325,outlet:101.325,npshRated:3};
const bounds={rpm:[0,5000],valve:[0,1],diameter:[10,1000],length:[.05,20000],height:[-100,500],
  temp:[0,90],rho:[500,1800],lift:[-40,80],suction:[.05,1000],roughness:[0,1],bends:[0,100],
  branchLength:[.05,20000],branchDiameter:[10,1000],shutoff:[.1,500],rated:[.01,500],peak:[.05,.98],
  inlet:[5,1000],outlet:[5,1000],npshRated:[.1,50]};
export function hydraulic(raw={}){
  const x=inputs(networkDefaults,raw,bounds);
  requireValue(['parallel','series'].includes(x.branch),'branch');
  requireValue(Number.isInteger(x.bends),'bends');
  requireValue(!x.valve||x.valve>=.0001,'valve');
  const p={...water(x.temp),rho:x.rho,roughness:x.roughness};
  const D=x.diameter/1000,B=x.branchDiameter/1000;
  const speed=x.rpm/1450,nom=x.rated/1000;
  const atRest=x.height+(x.outlet-x.inlet)*1000/(p.rho*g);
  const pump=Q=>x.shutoff*(speed*speed-.32*(Q/nom)**2);
  const maxFlow=nom*speed/sqrt(.32);
  const K=x.valve?(.2+3*(1/x.valve-1)**2):0;
  // Nodes: source → suction → pump → common valve and elbows → A || B
  // → sink. In series mode each diameter and length still participates.
  function solve(Q){
    number(Q,0,20,'flow');
    const suction=pipe(Q,D,x.suction,.5,p);
    const common=pipe(Q,D,0,K+.38*x.bends,p);
    const A=q=>pipe(q,D,x.length,x.branch==='parallel'?1.6:.3,p);
    const C=q=>pipe(q,B,x.branchLength,1.6,p);
    const series=x.branch==='series';
    const a=series||!Q?Q:increasingRoot(v=>A(v).loss-C(Q-v).loss,0,Q);
    const one=A(a),two=C(series?Q:Q-a);
    const line=common.loss+suction.loss+one.loss+(series?two.loss:0);
    return {system:atRest+line,pump:pump(Q),suction,common,one,two,line,
      continuity:series?two.flow-one.flow:one.flow+two.flow-1000*Q,
      splitResidual:series?0:one.loss-two.loss};
  }
  return {x,p,atRest,pump,solve,maxFlow,nom,speed};
}
export function network(raw={}){
  const h=hydraulic(raw),{x,p,atRest,pump,solve,maxFlow,nom,speed}=h;
  const issue=!x.valve?'closed':!x.rpm?'stopped':pump(0)<=atRest?'shutoff':solve(maxFlow).system<0?'gravity':null;
  const Q=issue?0:increasingRoot(q=>solve(q).system-pump(q),0,maxFlow,50);
  const r=solve(Q),flow=1000*Q,head=pump(Q),z=speed?Q/(nom*speed):0;
  const eta=x.peak*z*(2-z),useful=p.rho*g*Q*head;
  const npsh=(x.inlet*1000-p.vapor)/(p.rho*g)-x.lift-r.suction.loss;
  const required=x.npshRated*(.3*speed*speed+.7*(Q/nom)**2);
  const curve=series(49,i=>{
    const v=maxFlow*i/48;
    return {flow:1000*v,pump:pump(v),system:x.valve?solve(v).system:null};
  });
  if(!issue)curve.push({flow,pump:head,system:r.system});
  curve.sort((a,b)=>a.flow-b.flow);
  const h0=x.inlet*1000/(p.rho*g),h1=h0-r.suction.loss,h2=h1+head,h3=h2-r.common.loss;
  const branch=x.branch==='parallel',F=.5;
  const branchZ=(x.lift+x.height)*F;
  const obs=(key,z,energy,v=0)=>({key,z,energy,hgl:energy-v,pressure:(energy-v-z)*p.rho*g/1000});
  const stations=issue?[]:[
    obs('tank',0,h0),obs('suction',x.lift,h1,r.suction.head),obs('delivery',x.lift,h2,r.suction.head),
    obs('valve',x.lift,h3,r.suction.head),
    obs('pipeA',branch?branchZ:x.lift+(x.height-x.lift)*.25,h3-F*r.one.major,r.one.head),
    obs('pipeB',branch?branchZ:x.lift+(x.height-x.lift)*.75,h3-(branch?0:r.one.loss)-F*r.two.major,r.two.head),
    obs('outlet',x.height,h0+atRest)
  ];
  return {...r,curve,feasible:!issue,issue,flow,head,eta,atRest,power:eta?useful/eta:0,useful,npsh,required,
    margin:npsh-required,stations,vapor:p.vapor/1000,viscosity:p.viscosity,
    energyResidual:issue?null:head-r.system,maxFlow:1000*maxFlow};
}
export const propellerDefaults={diameter:1.25,rpm:360,speed:4,depth:3,temp:20,rho:1025,kt:.33,kq:.052,air:101.325};
export function propeller(raw={}){
  const x=inputs(propellerDefaults,raw,{diameter:[.005,20],rpm:[0,50000],speed:[0,100],depth:[0,100],temp:[0,90],
    rho:[500,1800],kt:[.02,1],kq:[.005,.3],air:[20,150]});
  const n=x.rpm/60,D=x.diameter,ratio=n?x.speed/(n*D):null;
  // Decimal inputs at J=1 can divide one ULP above the boundary.
  const advance=Math.abs(ratio-1)<=4*Number.EPSILON?1:ratio;
  requireValue(advance==null||Number.isFinite(advance),'advance');
  // Synthetic open-water coefficients. User may replace the bollard values.
  const coeff=J=>{
    const kt=x.kt*(1-.76*J-.17*J*J),kq=x.kq*(1-.48*J-.15*J*J);
    return {J,kt,kq,eta:J*kt/(2*pi*kq)};
  };
  const characteristic=series(51,i=>coeff(i/50));
  const active=advance!==null&&advance<=1?coeff(advance):null;
  const physical=!!active&&active.eta<1;
  const thrust=physical?active.kt*x.rho*n*n*D**4:null;
  const torque=physical?active.kq*x.rho*n*n*D**5:null;
  const relative=hypot(x.speed,.7*pi*n*D),{vapor}=water(x.temp);
  const sigma=relative?(x.air*1000+x.rho*g*x.depth-vapor)/(.5*x.rho*relative**2):null;
  return {advance,thrust,torque,power:physical?2*pi*n*torque:null,sigma,eta:physical?active.eta:null,
    relative,physical,submerged:x.depth>D/2,characteristic,kt:active?.kt??null,kq:active?.kq??null};
}
