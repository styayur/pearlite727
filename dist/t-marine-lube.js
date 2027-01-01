import {diameter,validateGeometry} from './tech-geometry.js';
import {pi,sin,cos,hypot,sqrt,abs,clamp,number,requireValue,inputs,series,increasingRoot} from './t-marine-math.js';

export const bearingDefaults={diameter:80,clearance:.12,rpm:900,load:8000,viscosity:.045,temp:50,
  ratio:.45,ecc:.65,mode:'balance',roughness:.8,oilFlow:2,beta:.025,hardness:900,wearFactor:1e-7,sectors:128,axial:16};
const limits={diameter:[.1,6000],clearance:[.00001,50],rpm:[0,50000],load:[0,1e9],viscosity:[.0001,10],
  temp:[-20,180],ratio:[.005,20],ecc:[0,.95],roughness:[.001,200],oilFlow:[.001,5000],beta:[0,.1],
  hardness:[1,20000],wearFactor:[0,.01],sectors:[16,2048],axial:[2,128]};

// Composite Simpson integration on the loaded semicircle. Solve -u''=1 in -1/2..1/2
// with vented ends, in dimensionless axial coordinates. The same tridiagonal
// factor applies to each station of a plain, aligned short journal.
export function axialProfile(n){
  requireValue(Number.isInteger(n)&&n>=2&&n<=128&&n%2===0,'axial');
  const d=Array(n+1).fill(0),u=d.slice(),h=1/n;
  for(let i=1;i<n;i++){
    d[i]=1/(2-d[i-1]);u[i]=(h*h+u[i-1])*d[i];
  }
  for(let i=n-2;i>0;i--)u[i]+=d[i]*u[i+1];
  let integral=0;
  for(let i=1;i<n;i++)integral+=(i%2?4:2)*u[i];
  return {u,integral:integral*h/3};
}
function conditions(raw){
  const x=inputs(bearingDefaults,raw,limits);
  requireValue(['given','balance','dry'].includes(x.mode),'mode');
  requireValue(x.clearance<x.diameter,'clearance');
  requireValue(Number.isInteger(x.sectors)&&x.sectors%4===0,'sectors');
  const radius=x.diameter/2000,c=x.clearance/2000,L=x.ratio*radius*2,omega=x.rpm*pi/30;
  const mu=x.viscosity*Math.exp(-x.beta*(x.temp-40)),U=omega*radius;
  return {x,radius,c,L,omega,mu,U};
}
function magnitude(e,K){
  const k=1-e*e;
  return K*e*hypot(2*e/(k*k),pi/(2*k*sqrt(k)));
}
function operate(e,w){
  const {x,radius,c,L,mu,U,omega}=w;
  const dry=x.mode==='dry';
  const hMin=dry?0:c*(1-e)*1e6,lambda=hMin/x.roughness;
  const fraction=dry||!omega?1:clamp((3-lambda)/2,0,1);
  const contact=x.load*fraction;
  const drag=dry?0:2*pi*radius*L*mu*U/(c*sqrt(1-e*e));
  const force=drag+contact*(dry?.25:.1);
  const power=U*force;
  // A single-pass heat balance for a prescribed flow. No viscosity iteration.
  const rise=dry?null:power/(850*x.oilFlow/60000*2000);
  const wear=1e9*x.wearFactor*contact*U*3600/(x.hardness*1e6);
  return {hMin,lambda,contact,drag,power,rise,wear,friction:x.load?force/x.load:null,
    regime:dry?'dry':!omega||lambda<=1?'boundary':lambda<3?'mixed':'film',
    sommerfeld:x.load?mu*(x.rpm/60)*2*radius*L/x.load*(radius/c)**2:null};
}
function operatingPoint(w){
  const {x,radius,c,L,mu,omega}=w;
  const K=x.mode==='dry'?0:mu*omega*radius*L**3/(2*c*c);
  const limit=magnitude(.95,K);
  let e=x.ecc;
  if(x.mode==='dry')e=1;
  else if(x.mode==='balance')e=!x.load?0:x.load>=limit?.95:increasingRoot(v=>magnitude(v,K)-x.load,0,.95);
  return {e,limit,reference:K?magnitude(e,K):0};
}
export function bearing(raw={}){
  const w=conditions(raw),{x,radius,c,L,mu,omega,U}=w;
  const {e,limit,reference}=operatingPoint(w);
  const {u,integral}=axialProfile(x.axial);
  const dry=x.mode==='dry',delta=2*pi/x.sectors;
  const C=dry?0:6*mu*omega*c*e*L**2;
  let fx=0,fy=0,gridMax=0;
  const field=series(x.sectors,i=>{
    const a=i*delta,h=c*(1+e*cos(a));
    // Gauge pressure is clipped in the diverging half. This is not a
    // mass-conserving cavitation or mixed-contact Reynolds solution.
    const scale=i>0&&i<x.sectors/2?C*sin(a)/h**3:0;
    const dF=-scale*integral*radius*delta*L*(i%2?4:2)/3;
    fx+=dF*cos(a);fy+=dF*sin(a);
    const pressure=scale*u[x.axial/2]*1e-6;
    gridMax=Math.max(gridMax,pressure);
    return {angle:a,film:h*1e6,pressure};
  });
  // Maximise sin θ / (1 + ε cos θ)³ between nodes. The physical root
  // of 2ε cos² θ − cos θ − 3ε = 0 is written without cancellation.
  const peakCos=-6*e/(1+sqrt(1+24*e*e));
  const peak=C?Math.acos(peakCos):0;
  const pMax=C?C*sin(peak)*u[x.axial/2]*1e-6/(c*(1+e*peakCos))**3:0;
  const capacity=hypot(fx,fy);
  return {...operate(e,w),ecc:e,field,axial:u.map(v=>v/u[x.axial/2]),capacity,fx,fy,pMax,peak,gridMax,reference,
    residual:capacity-x.load,quadratureError:capacity-reference,limit,mu,U,length:L*1000,
    converged:x.mode==='balance'&&x.load<=limit,
    short:x.ratio<=.5,thin:x.clearance/x.diameter<=.01};
}
export function stribeck(raw={},n=48){
  requireValue(Number.isInteger(n)&&n>=2&&n<=512);
  const w=conditions({...raw,mode:'balance'});
  const first=Math.max(.1,Math.min(20000,w.x.rpm||900)/200);
  const last=Math.min(50000,first*2000);
  return series(n,i=>{
    const rpm=first*(last/first)**(i/(n-1));
    const b=conditions({...w.x,rpm}),{e,limit}=operatingPoint(b);
    return {rpm,ecc:e,converged:w.x.load<=limit,...operate(e,b)};
  });
}
export function journal(part,location=.5,inner=false){
  const g=part?.actual;
  requireValue(g&&!g.block&&!g.gear&&!g.holes&&!g.keyway,'round');
  validateGeometry(g);number(location,0,1,'station');
  const x=g.length*location,s=g.sections.find(t=>x<t.x1)??g.sections.at(-1);
  const d=diameter(g,x,inner);
  requireValue(d>0,inner?'bore':'round');
  return {id:part.id,revision:part.revision,x,d,length:s.x1-s.x0,
    tapered:abs(inner?s.b1-s.b0:s.d1-s.d0)>1e-7};
}
export function bearingFrom(part,sleeve,opts={}){
  const a=journal(part,opts.station??.5),b=sleeve?journal(sleeve,opts.boreStation??.5,true):null;
  requireValue(!b||b.id!==a.id,'distinct');
  const clearance=b?b.d-a.d:opts.clearance??bearingDefaults.clearance;
  requireValue(clearance>0,'interference');
  return {...opts,diameter:a.d,clearance,ratio:b?Math.min(a.length,b.length)/a.d:opts.ratio??bearingDefaults.ratio};
}
