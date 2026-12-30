// Three strictly convex *fictitious* phases, per mole at fixed pressure.
// SI throughout, except x (mole fraction). No steel database parameters.
import {R,freeEnergy} from './thermodynamics.js';

export const phaseSets={
  eutectic:{parent:'L',temperatures:[1420,1570]},
  eutectoid:{parent:'γ',temperatures:[1070,1220]}
};
export const equilibriumDefaults={mode:'eutectic',T:1120,x:.3,omega:0,asym:1100};
function range(v,min,max,key){
  if(!Number.isFinite(v)||v<min||v>max)throw new RangeError(key);
}
export function potentials({mode,T,omega,asym}){
  if(!Object.hasOwn(phaseSets,mode))throw new RangeError('mode');
  range(T,600,1700,'T');range(omega,-4000,4000,'Ω');range(asym,-1400,1400,'Λ');
  const {parent,temperatures:[ta,tb]}=phaseSets[mode];
  return [
    {name:'α',T,A:0,B:18000,omega:0,asym:0},
    {name:parent,T,A:13000*(1-T/ta),B:16500*(1-T/tb),omega,asym},
    {name:'β',T,A:20000,B:0,omega:0,asym:0}
  ];
}
export function gibbs(p,x){
  return p.A*(1-x)+p.B*x+freeEnergy(x,p.T,p.omega)+p.asym*x*(1-x)*(1-2*x);
}
const correction=(p,x)=>p.omega*(1-2*x)+p.asym*(1-6*x*(1-x));
export function slope(p,x){
  range(x,0,1,'x');
  return p.B-p.A+R*p.T*(Math.log(x)-Math.log1p(-x))+correction(p,x);
}

// Minimise G(x)-mx in logit space. G'' >= 4RT-2|Ω|-6|Λ| > 0.
// Bracketed Newton prevents a dilute endpoint from sticking at zero.
// At the minimum use the tangent intercept, avoiding cancellation in G-mx.
function minimum(p,m){
  const rt=R*p.T,z0=(m-p.B+p.A)/rt;
  let l=z0-2,h=z0+2,z=z0,x;
  for(let i=0;i<52;i++){
    x=1/(1+Math.exp(-z));
    const e=z-z0+correction(p,x)/rt;
    if(Math.abs(e)<1e-14)break;
    if(e>0)h=z;else l=z;
    const next=z-e/(1+x*(1-x)*(-2*p.omega+p.asym*(12*x-6))/rt);
    z=next>l&&next<h?next:(l+h)/2;
  }
  const intercept=p.A-rt*Math.log1p(Math.exp(z))+x*x*(p.omega+p.asym*(3-4*x));
  return {phase:p.name,x,intercept};
}
// For any m the three minimisers are ordered α, parent, β. Hence the
// difference of each pair of intercepts is strictly increasing in m.
function crossing(left,right){
  let lo=-500000,hi=500000;
  for(let i=0;i<60;i++){
    const m=(lo+hi)/2;
    if(minimum(left,m).intercept<minimum(right,m).intercept)lo=m;else hi=m;
  }
  const m=(lo+hi)/2;
  return {m,contacts:[minimum(left,m),minimum(right,m)]};
}
function reaction(phases){
  const [a,p,b]=phases;
  const ab=crossing(a,b);
  const mid=minimum(p,ab.m);
  return {ab,mid,gap:mid.intercept-ab.contacts[0].intercept};
}
export function invariant(input){
  let lo=600,hi=1700;
  const gap=T=>reaction(potentials({...input,T})).gap;
  if(gap(lo)<0||gap(hi)>0)throw new RangeError('Triple point out of bounds');
  for(let i=0;i<48;i++){
    const t=(lo+hi)/2;
    if(gap(t)>0)lo=t;else hi=t;
  }
  const T=(lo+hi)/2,{ab,mid}=reaction(potentials({...input,T}));
  return {T,contacts:[ab.contacts[0],mid,ab.contacts[1]],m:ab.m};
}
export function envelope(input){
  const phases=potentials(input),[a,p,b]=phases;
  const {ab,mid,gap}=reaction(phases);
  const ties=[];
  if(Math.abs(gap)<1e-8)ties.push({m:ab.m,contacts:[ab.contacts[0],mid,ab.contacts[1]]});
  else if(gap>0)ties.push(ab);
  else {
    if(p.A>1e-9)ties.push(crossing(a,p));
    if(p.B>1e-9)ties.push(crossing(p,b));
  }
  for(const {m,contacts} of ties){
    const intercepts=phases.map(phase=>minimum(phase,m).intercept);
    for(const c of contacts){
      if(c.intercept-Math.min(...intercepts)>2e-8)throw new Error('No global support');
    }
  }
  return {phases,ties};
}
export function equilibriumAt({phases,ties},x){
  range(x,0,1,'x');
  for(const {m,contacts} of ties){
    const left=contacts[0],right=contacts.at(-1);
    if(x<=left.x||x>=right.x)continue;
    const f=(x-left.x)/(right.x-left.x);
    return {G:left.intercept+m*x,contacts,fractions:contacts.length===3?null:[1-f,f]};
  }
  const values=phases.map(p=>gibbs(p,x)),G=Math.min(...values);
  // At a pure component melting point either phase may fill the system.
  const contacts=phases.filter((_,i)=>values[i]-G<1e-9).map(p=>({phase:p.name,x}));
  return {G,contacts,fractions:contacts.length===1?[1]:null};
}

// External precomputed binary results remain inert and isolated from the model.
// Whitelist numeric fields, named phases and provenance. Never execute TDB.
export function externalTable(data){
  const token=s=>typeof s==='string'&&/^[\w.+/-]{1,64}$/.test(s);
  if(data?.format!=='binary-equilibrium-1'||![data.engine,data.version].every(token)||
    !/^[0-9a-f]{64}$/.test(data.sha256)||!token(data.license)||
    !Array.isArray(data.components)||data.components.length!==2||
    !data.components.every(token)||new Set(data.components).size!==2||
    !Array.isArray(data.rows)||!data.rows.length||data.rows.length>5000)
    throw new TypeError('Invalid provenance or table');
  const rows=data.rows.map(({T_K,xB,G_J_mol,phase})=>{
    range(T_K,1,6000,'T_K');range(xB,0,1,'xB');range(G_J_mol,-1e9,1e9,'G_J_mol');
    if(!token(phase))throw new TypeError('Invalid phase');
    return {T_K,xB,G_J_mol,phase};
  });
  const {engine,version,sha256,license,components}=data;
  return {engine,version,sha256,license,components:[...components],rows};
}
