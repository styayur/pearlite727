// x increases to the right. y and forces are positive upwards. A positive
// rotation or moment is CCW. Load q is signed force per unit length.
import {ensure,integer,value,sparse,zeros,assemble,add,prescribe,inspect,times,solve} from './t-mech-linear.js';

export function beamK(L,EI){
  value(L,1e-8,1e9);value(EI,1e-16,1e25);
  const a=EI/L**3,b=6*L,c=2*L*L;
  return [[12,b,-12,b],[b,2*c,-b,c],[-12,-b,12,-b],[b,c,-b,2*c]].map(row=>row.map(v=>v*a));
}
export function beamM(L,massPerLength){
  value(massPerLength,1e-20,1e12);
  const a=massPerLength*L/420,b=22*L,c=13*L,d=L*L;
  return [[156,b,54,-c],[b,4*d,c,-3*d],[54,c,156,-b],[-c,-3*d,-b,4*d]].map(row=>row.map(v=>v*a));
}
export const beamDofs=i=>[2*i,2*i+1,2*i+2,2*i+3];
export function beam({x,EI,F=[],M=[],q=0,supports=[],element=0}){
  const n=integer(x.length,2,513);
  integer(element,0,n-2);
  ensure(Array.isArray(supports)&&supports.length<=2*n);
  function series(a,len,positive=false){
    if(typeof a==='number')a=Array(len).fill(a);
    ensure(a.length===len||(!positive&&a.length===0),'length');
    return Array.from({length:len},(_,i)=>value(a.length?a[i]:0,positive?1e-16:-1e20,1e25));
  }
  const loads=series(F,n),moments=series(M,n),line=series(q,n-1),stiff=series(EI,n-1,true);
  const K=sparse(n*2),f=zeros(n*2),fixed=new Map();
  for(let i=0;i<n;i++){
    value(x[i]);f[2*i]=loads[i];f[2*i+1]=moments[i];
  }
  const local=[];
  for(let i=0;i<n-1;i++){
    const L=x[i+1]-x[i],k=beamK(L,stiff[i]),dofs=beamDofs(i);
    const g=[L/2,L*L/12,L/2,-L*L/12].map(v=>v*line[i]);
    assemble(K,dofs,k);dofs.forEach((a,j)=>{f[a]+=g[j]});
    local.push({L,k,g,dofs});
  }
  const elastic=new Map();
  for(const support of supports){
    const {i,y=0,k,theta}=support;
    integer(i,0,n-1);value(y);
    const a=2*i;
    ensure(!fixed.has(a)&&!elastic.has(a),'conflict');
    if(k!==undefined){
      value(k,1e-16,1e22);
      elastic.set(a,{k,y});add(K,a,a,k);f[a]+=k*y;
    }else prescribe(fixed,a,y);
    if(theta!==undefined)prescribe(fixed,a+1,theta);
  }
  ensure(supports.length>1||supports[0]?.theta!==undefined,'singular');
  const ans=solve(K,f,fixed);
  const {u,reaction:r}=ans,force=[];
  let energy=0;
  for(const {k,g,dofs} of local){
    const w=dofs.map(i=>u[i]),v=times(k,w);
    energy+=v.reduce((s,z,i)=>s+z*w[i],0)/2;
    force.push(v.map((z,i)=>z-g[i]));
  }
  for(const [a,s] of elastic)r[a]=s.k*(s.y-u[a]);
  const pick=(v,p)=>v.filter((_,i)=>i%2===p);
  const {dofs,k,g}=local[element];
  return {y:pick(u,0),theta:pick(u,1),reaction:pick(r,0),reactionM:pick(r,1),
    force,energy,error:ans.error,stats:ans.stats,trace:{dofs,k,g,global:inspect(K,dofs),
      rhs:dofs.map(i=>f[i]),solution:dofs.map(i=>u[i]),fixed:[...fixed]}};
}
// Exact field inside a prismatic span under a constant distributed load.
// M = EI y'', V = M'. A positive end force on the left gives positive V.
export function beamAt(result,i,z,EI,q=0){
  const [v,m]=result.force[i],t=result.theta[i],u=result.y[i];
  return {shear:v+q*z,moment:-m+v*z+q*z*z/2,
    theta:t+(-m*z+v*z*z/2+q*z**3/6)/EI,
    y:u+t*z+(-m*z*z/2+v*z**3/6+q*z**4/24)/EI};
}
