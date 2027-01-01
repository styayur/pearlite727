import {beam,beamAt} from './t-mech-beam.js';
import {validateGeometry} from './tech-geometry.js';
import {bearing,journal} from './t-marine-lube.js';
import {propeller} from './t-marine-network.js';
import {pi,sqrt,abs,number,requireValue,inputs,series} from './t-marine-math.js';

// E in MPa, density in kg/m³, expansion in 1/K. Teaching values for
// homogeneous isotropic shafts. Imported parts override density and alpha.
export const shaftMaterials={
  steel:{E:206000,nu:.30,density:7850,alpha:12e-6},bronze:{E:110000,nu:.34,density:8800,alpha:18e-6},
  aluminium:{E:70000,nu:.33,density:2700,alpha:23.1e-6},castIron:{E:135000,nu:.26,density:7200,alpha:11e-6}
};
export const shaftDefaults={diameter:100,tailDiameter:110,length:1800,tailLength:1200,clearance:.15,gap:2,
  rpm:360,torque:2200,load:1500,temp:55,sleeveTemp:35,offset:.04,stiffness:90000,bearingPosition:.46,
  front:.08,rear:.9,material:'steel',propMass:90,driver:3.8,driven:5.6,order:4,damping:.035,
  oil:.045,roughness:.8,ratio:.4,blade:1.25,depth:3,speed:4,intervals:18,profile:null,density:null,alpha:null,bushAlpha:18e-6};
const bounds={diameter:[.1,6000],tailDiameter:[.1,6000],length:[1,100000],tailLength:[1,100000],clearance:[-50,50],gap:[0,500],
  rpm:[0,30000],torque:[-1e8,1e8],load:[-1e8,1e8],temp:[-20,180],sleeveTemp:[-20,180],offset:[-50,50],
  stiffness:[1,1e10],front:[0,.35],bearingPosition:[.025,.975],rear:[.65,1],propMass:[.1,1e6],driver:[.0001,1e7],
  driven:[.0001,1e7],order:[.1,200],damping:[.0001,1],oil:[.0001,10],roughness:[.001,200],ratio:[.005,20],
  blade:[.005,20],depth:[0,100],speed:[0,100],intervals:[2,80],bushAlpha:[0,.001]};
export function shaftFrom(part,sleeve,opts={}){
  const a=journal(part,opts.station??.5),b=sleeve?journal(sleeve,opts.boreStation??.5,true):null;
  requireValue(!b||a.id!==b.id,'distinct');
  const m=part.material;
  const material=Object.hasOwn(shaftMaterials,m.id)?m.id:m.family==='copper'?'bronze':'steel';
  const values={...opts,profile:structuredClone(part.actual),length:part.actual.length,diameter:a.d,tailDiameter:a.d,material,
    density:m.density*1000,alpha:m.alpha};
  if(b)Object.assign(values,{clearance:b.d-a.d,bushAlpha:sleeve.material.alpha,ratio:b.length/a.d});
  return values;
}
function segments(p){
  if(p.profile){
    const g=p.profile;validateGeometry(g);
    requireValue(!g.block&&!g.gear&&!g.keyway&&!g.holes,'round');
    p.length=number(g.length,1,100000,'length');
    requireValue(g.sections.length<=96,'stations');
  }
  const A=p.length,B=A+p.tailLength;
  const source=p.profile?.sections??[{x0:0,x1:A,d0:p.diameter,d1:p.diameter,b0:0,b1:0}];
  return source.concat({x0:A,x1:B,d0:p.tailDiameter,d1:p.tailDiameter,b0:0,b1:0});
}
function stations(parts,S,L,n){
  const fixed=Array.from(new Set([0,...parts.map(s=>s.x1),...S])).sort((a,b)=>a-b);
  for(let i=1;i<fixed.length;i++)requireValue(fixed[i]-fixed[i-1]>1e-7*L,'stations');
  const xs=[0];
  for(let i=1;i<fixed.length;i++){
    const last=fixed[i-1],size=fixed[i]-last,count=Math.max(1,Math.round(n*size/L));
    for(let j=1;j<count;j++)xs.push(last+size*j/count);
    xs.push(fixed[i]);
  }
  return xs;
}
export function shaft(raw={}){
  const p=inputs(shaftDefaults,raw,bounds);
  requireValue(typeof p.material==='string'&&Object.hasOwn(shaftMaterials,p.material),'material');
  requireValue(Number.isInteger(p.intervals),'intervals');
  requireValue(p.front+.02<=p.bearingPosition&&p.bearingPosition+.02<=p.rear,'supports');
  const {E,nu,density,alpha}=shaftMaterials[p.material],G=E/(2*(1+nu));
  const rho=number(p.density??density,100,24000,'density'),expansion=number(p.alpha??alpha,0,.001,'alpha');
  const parts=segments(p),L=p.length+p.tailLength;
  const positions=[p.front,p.bearingPosition,p.rear].map(v=>v*L);
  const x=stations(parts,positions,L,p.intervals),n=x.length;
  const supports=positions.map((a,j)=>({i:x.indexOf(a),k:p.stiffness,y:j===1?p.offset:0}));
  const EI=[],q=[],elems=[],weights=Array(n).fill(0);
  let compliance=0,shaftMass=0;
  const g=9.80665;
  for(let i=0;i<n-1;i++){
    const m=(x[i+1]+x[i])/2,dx=x[i+1]-x[i],s=parts.find(v=>m<v.x1);
    const t=(m-s.x0)/(s.x1-s.x0),d=s.d0+(s.d1-s.d0)*t,b=s.b0+(s.b1-s.b0)*t;
    const I=pi*(d**4-b**4)/64,J=2*I,A=pi*(d*d-b*b)/4;
    const line=-g*rho*A*1e-9;
    EI.push(E*I);q.push(line);elems.push({d,b,I,J,dx});
    shaftMass+=-line*dx/g;
    weights[i]-=line*dx/2;weights[i+1]-=line*dx/2;
    compliance+=dx/(G*J);
  }
  weights[n-1]+=p.propMass*g;
  const F=Array(n).fill(0);F[n-1]=-p.load-p.propMass*g;
  const stat=beam({x,EI,q,F,supports});
  const reactions=supports.map(s=>stat.reaction[s.i]);
  const balance=reactions.reduce((a,b)=>a+b,0)-p.load-g*(shaftMass+p.propMass);
  const momentResidual=reactions.reduce((a,b,i)=>a+b*positions[i],0)-p.load*L-
    weights.reduce((a,b,i)=>a+b*x[i],0);
  requireValue(abs(balance)<1e-5*(1+abs(p.load)+g*(shaftMass+p.propMass))&&
    abs(momentResidual)<1e-5*L*(1+abs(p.load)+g*(shaftMass+p.propMass)),'conditioning');
  // Rayleigh trial shape: gravity deflection about unshifted supports.
  // External radial force and alignment offsets do not become lumped masses.
  F[n-1]=-p.propMass*g;
  const natural=beam({x,EI,q,F,supports:supports.map(s=>({...s,y:0}))});
  // Beam strain energy alone misses bearing springs. For a gravity-only
  // shape with zero seat offsets, total 2U equals gravity work. Five Gauss
  // points integrate the squared quartic beam field exactly on each span.
  let work=-p.propMass*g*natural.y.at(-1),inertia=p.propMass*natural.y.at(-1)**2;
  const weights5=[.2369268850561891,.4786286704993665,.5688888888888889,.4786286704993665,.2369268850561891];
  const roots=[-.906179845938664,-.5384693101056831,0,.5384693101056831,.906179845938664];
  for(let i=0;i<n-1;i++){
    const half=elems[i].dx/2;
    for(let j=0;j<5;j++){
      const y=beamAt(natural,i,half*(roots[j]+1),EI[i],q[i]).y;
      const force=q[i]*half*weights5[j];
      work+=force*y;inertia-=force*y*y/g;
    }
  }
  requireValue(work>0&&inertia>0,'conditioning');
  const critical=sqrt(1000*work/inertia)*30/pi;
  const omega=pi*p.rpm/30,T=p.torque*1000;
  const kt=1/(1000*compliance);
  const torsional=sqrt(kt*(1/p.driver+1/p.driven))/(2*pi);
  const freq=p.order*p.rpm/60,r=freq/torsional;
  const amplification=1/Math.hypot(1-r*r,2*r*p.damping);
  let stress=0,deflection=0,maxMoment=0,twist=0,shearStress=0;
  const field=[];
  for(let i=0;i<n-1;i++){
    const {dx,d,b,I,J}=elems[i];
    for(let k=0;k<=4;k++){
      const z=dx*k/4,a=beamAt(stat,i,z,EI[i],q[i]);
      const normal=a.moment*d/(2*I),tau=T*d/(2*J),vm=Math.hypot(normal,sqrt(3)*tau);
      const angle=twist+T*z/(G*J);
      field.push({x:x[i]+z,d,b,angle:angle*180/pi,y:a.y,shear:a.shear,moment:a.moment/1000,stress:vm});
      stress=Math.max(stress,vm);shearStress=Math.max(shearStress,abs(tau));
      deflection=Math.max(deflection,abs(a.y));maxMoment=Math.max(maxMoment,abs(a.moment/1000));
    }
    twist+=T*dx/(G*J);
  }
  const aft=parts.find(s=>positions[2]<s.x1)??parts.at(-1);
  const journalD=aft.d0+(aft.d1-aft.d0)*(positions[2]-aft.x0)/(aft.x1-aft.x0);
  const factor=1+expansion*(p.temp-20),extension=L*(factor-1),hotD=journalD*factor;
  // The bore is defined against the cold tail diameter even if the support
  // moves onto a different journal. The local diameter sets the actual gap.
  const hotClearance=(p.tailDiameter+p.clearance)*(1+p.bushAlpha*(p.sleeveTemp-20))-hotD;
  const unloaded=reactions.some(v=>v<0);
  const film=hotClearance>=.00001&&hotClearance<hotD&&hotClearance<=50&&hotD<=6000&&hotD>=.1&&
    reactions[2]>0&&reactions[2]<=1e9?
    bearing({diameter:hotD,clearance:hotClearance,rpm:p.rpm,load:reactions[2],viscosity:p.oil,temp:p.sleeveTemp,
      ratio:p.ratio,roughness:p.roughness}):null;
  const prop=propeller({diameter:p.blade,rpm:p.rpm,speed:p.speed,depth:p.depth});
  return {L,E,G,rho,expansion,journalD,shaftMass,parts,positions,reactions,unloaded,balance,momentResidual,stress,deflection,
    shearStress,maxMoment,twist:twist*180/pi,power:omega*p.torque/1000,critical,torsional,kt,freq,amplification,extension,
    hotClearance,reserve:p.gap-extension,bearing:film,prop,field,intervals:n-1,energy:stat.energy/1000,
    bendingRatio:p.rpm/critical,torqueMargin:prop.physical&&prop.submerged?p.torque-prop.torque:null};
}
