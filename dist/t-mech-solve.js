import {value,ensure,integer,sparse,zeros,assemble,inspect,solve,eigen,dot,mul} from './t-mech-linear.js';
import {beam,beamAt,beamK,beamM,beamDofs} from './t-mech-beam.js';
import {plate,tube} from './t-mech-fields.js';

export const defaults={
  bar:{L:600,n:8,E:210000,A:250,E2:210000,A2:250,F:25000,middle:0,alpha:.000012,
    alpha2:.000012,dT:0,dT2:0,support:'left'},
  beam:{L:1200,n:12,E:210000,I:160000,support:'simple',F:-1000,q:0,M:0},
  plate:{L:200,H:120,t:5,r:10,n:8,E:210000,nu:.3,state:'stress',traction:20,shape:'hole',method:'auto'},
  tube:{a:20,b:40,n:16,E:210000,nu:.3,state:'stress',pi:20,po:0,alpha:.000012,dT:0,
    fit:false,interference:.03,coreT:0,shaftE:210000,shaftNu:.3,coreAlpha:.000012},
  heat:{L:100,A:1000,n:16,k:40,k2:15,rho:7850,rho2:7800,cp:480,cp2:500,
    left:100,right:20,initial:20,flux:2000,h:50,boundary:'convection',duration:60,steps:30,transient:false},
  mode:{L:1000,A:400,I:13333.3333333,n:12,E:210000,rho:7850,support:'cantilever',mode:1}
};
const grid=(n,L)=>Array.from({length:n+1},(_,i)=>L*i/n);
const maxAbs=v=>Math.max(...v.map(Math.abs));
const checked=(n,L,max)=>{integer(n,2,max);ensure(n%2===0,'even');value(L,.01,1e6)};
function bar(p){
  const {L,n,E,A,E2,A2,F,middle,alpha,alpha2,dT,dT2,support}=p;
  checked(n,L,256);
  for(const x of [E,E2,A,A2])value(x,1e-4,1e9);
  for(const x of [dT,dT2])value(x,-2000,3000);
  for(const x of [alpha,alpha2])value(x,0,.001);
  ensure(['left','both','free'].includes(support));
  const x=grid(n,L),K=sparse(n+1),rhs=zeros(n+1),fixed=new Map(),field=[];
  const id=integer(p.element??0,0,n-1);
  if(support!=='free')fixed.set(0,0);
  if(support==='both')fixed.set(n,0);
  rhs[n]=value(F,-1e10,1e10);rhs[n/2]=value(middle,-1e10,1e10);
  let info;
  const h=L/n;
  for(let i=0;i<n;i++){
    const e=i<n/2?E:E2,a=i<n/2?A:A2,thermal=i<n/2?alpha*dT:alpha2*dT2;
    const c=e*a/h,k=[[c,-c],[-c,c]],g=e*a*thermal;
    assemble(K,[i,i+1],k);rhs[i]-=g;rhs[i+1]+=g;
    field.push({E:e,A:a,thermal});
    if(i===id)info={k,g:[-g,g],dofs:[i,i+1]};
  }
  const s=solve(K,rhs,fixed),{u,reaction,stats}=s;
  const compliance=L/2*(1/(E*A)+1/(E2*A2)),free=L/2*(alpha*dT+alpha2*dT2);
  const force=support==='both'?-(free+middle*L/(2*E*A))/compliance:F;
  const expected=free+force*compliance+middle*L/(2*E*A);
  let energy=0;
  field.forEach((z,i)=>{
    z.strain=(u[i+1]-u[i])/h;
    z.stress=z.E*(z.strain-z.thermal);
    z.force=z.A*z.stress;
    z.exact=(force+(i<n/2?middle:0))/z.A;
    energy+=z.stress**2*h*z.A/(2*z.E);
  });
  const {dofs}=info;
  return {kind:'bar',x,u,field,reaction,stats,
    trace:{...info,global:inspect(K,dofs),rhs:dofs.map(i=>rhs[i]),solution:dofs.map(i=>u[i]),fixed:[...fixed]},
    outputs:{end:u[n],expected,stress:field[0].stress,stress2:field.at(-1).stress,exactStress:(force+middle)/A,
      left:reaction[0],right:reaction[n],exactLeft:-force-middle,energy,
      balance:reaction[0]+reaction[n]+F+middle,error:s.error,count:n}};
}

function beamCase(p){
  const {L,n,E,I,F,q,M,support}=p;
  checked(n,L,128);value(I,1e-5,1e16);value(E,.01,1e8);
  for(const z of [F,q,M])value(z,-1e12,1e12);
  const x=grid(n,L),EI=E*I;
  ensure(['simple','cantilever','continuous','shaft','free'].includes(support));
  const simple=support==='simple',cant=support==='cantilever',cont=support==='continuous';
  if(cont||support==='shaft')ensure(n%4===0,'four');
  const at=simple?n/2:cont?n/4:n;
  const loads=x.map((_,i)=>i===at?F:0),moments=x.map((_,i)=>i===at?M:0);
  const supports=cant?[{i:0,theta:0}]:simple?[{i:0},{i:n}]:cont?[{i:0},{i:n/2},{i:n}]:
    support==='shaft'?[{i:n/4},{i:3*n/4}]:[];
  const s=beam({x,EI,F:loads,M:moments,q,supports,element:p.element});
  const h=L/n;
  const field=s.force.map((_,i)=>({a:beamAt(s,i,0,EI,q),b:beamAt(s,i,h,EI,q),mid:beamAt(s,i,h/2,EI,q)}));
  const peak=Math.max(...field.map(z=>Math.max(Math.abs(z.a.moment),Math.abs(z.b.moment))));
  const expected=cant?(F*L**3/3+M*L*L/2+q*L**4/8)/EI:simple?(F*L**3/48+5*q*L**4/384)/EI:null;
  const balance=s.reaction.reduce((a,v)=>a+v,F+q*L);
  const balanceMoment=s.reaction.reduce((a,v,i)=>a+v*x[i]+s.reactionM[i],M+F*x[at]+q*L**2/2);
  return {kind:'beam',x,u:s.y,rotation:s.theta,reaction:s.reaction,reactionM:s.reactionM,
    at,supports,field,force:s.force,stats:s.stats,trace:s.trace,
    outputs:{deflection:s.y[at],expected,rotation:s.theta[at],left:s.reaction[supports[0].i],
      right:s.reaction[supports.at(-1).i],rootMoment:s.reactionM[0],maxNodalMoment:peak,energy:s.energy,
      balance,balanceMoment,error:s.error,count:n}};
}

function heat(p){
  const {L,A,n,k,k2,rho,rho2,cp,cp2,initial,left,right,h,flux,steps,duration,boundary,transient}=p;
  checked(n,L,160);
  for(const a of [A,k,k2,rho,cp,rho2,cp2,h])value(a,1e-6,1e9);
  for(const a of [initial,left,right])value(a,-273.15,1e5);
  value(flux,-1e9,1e9);integer(steps,1,500);value(duration,1e-5,1e10);
  ensure(['temperature','flux','convection'].includes(boundary)&&typeof transient==='boolean');
  const area=A*1e-6,len=L*.001,dx=len/n,dt=duration/steps;
  const fixed=new Map([[0,left]]),K=sparse(n+1),C=sparse(n+1);
  const rhs=zeros(n+1),x=grid(n,L),c=boundary==='convection'?h*area:0;
  const id=integer(p.element??0,0,n-1);
  let info;
  for(let i=0;i<n;i++){
    const d=(i<n/2?k:k2)*area/dx,m=(i<n/2?rho*cp:rho2*cp2)*area*dx/6;
    const conductivity=[[d,-d],[-d,d]],capacity=[[2*m,m],[m,2*m]],dofs=[i,i+1];
    const matrix=conductivity.map((row,j)=>row.map((v,l)=>v+(transient?capacity[j][l]/dt:0)));
    assemble(K,dofs,matrix);assemble(C,dofs,capacity);
    if(i===id)info={k:matrix,mass:capacity,conductivity,dofs};
  }
  if(boundary==='temperature')fixed.set(n,right);
  else if(c){K[n].set(n,K[n].get(n)+c);rhs[n]=c*right}
  else rhs[n]=flux*area;
  let u=x.map(()=>initial),s,f,before;
  // Prescribed boundary temperatures are applied at t=0.
  for(const [i,v] of fixed)u[i]=v;
  const history=[[0,u[n/2],u[n]]];
  for(let step=0;step<(transient?steps:1);step++){
    before=u;
    f=transient?mul(C,before).map((z,i)=>z/dt+rhs[i]):Array.from(rhs);
    s=solve(K,f,fixed);u=s.u;
    // Reject impossible temperatures at every step, including interior nodes.
    ensure(u.every(T=>T>=-273.15-1e-9),'temperature');
    if(transient)history.push([dt*(step+1),u[n/2],u[n]]);
  }
  const rate=transient?mul(C,u.map((v,i)=>(v-before[i])/dt)).reduce((s,z)=>s+z,0):0;
  const applied=boundary==='flux'?flux*area:c*(right-u[n]);
  const heatRate=s.reaction[0]+s.reaction[n]+applied;
  const resistance=len/(2*area)*(1/k+1/k2);
  const steady=boundary==='flux'?-flux*area:(left-right)/(resistance+(c?1/c:0));
  const field=x.slice(0,n).map((v,i)=>({flux:-(i<n/2?k:k2)*(u[i+1]-u[i])/dx,
    mean:(u[i]+u[i+1])/2}));
  const {dofs}=info;
  return {kind:'heat',x,u,field,history,stats:s.stats,
    trace:{...info,global:inspect(K,dofs),rhs:dofs.map(i=>f[i]),solution:dofs.map(i=>u[i]),fixed:[...fixed]},
    outputs:{leftHeat:s.reaction[0],steady,mid:u[n/2],end:u[n],storage:rate,
      balance:heatRate-rate,error:s.error,count:n}};
}

const transpose=A=>A[0].map((_,i)=>A.map(row=>row[i]));
function inverseRoot(A){
  const n=A.length,L=A.map(row=>row.map(()=>0)),R=L.map(row=>row.slice());
  for(let i=0;i<n;i++){
    for(let j=0;j<=i;j++){
      let s=A[i][j];
      for(let k=0;k<j;k++)s-=L[i][k]*L[j][k];
      if(i===j){ensure(s>0,'mass');L[i][j]=Math.sqrt(s)}
      else L[i][j]=s/L[j][j];
    }
    for(let j=0;j<=i;j++){
      let s=+(i===j);
      for(let k=j;k<i;k++)s-=L[i][k]*R[k][j];
      R[i][j]=s/L[i][i];
    }
  }
  return R;
}
function mode(p){
  const {L,A,I,E,rho,n,support,mode}=p;
  checked(n,L,32);integer(mode,1,3);
  // When every node coincides with a zero crossing, the displacement
  // amplitude cannot be normalized from nodal translations.
  ensure(n>mode,'resolution');
  for(const a of [A,I,E,rho])value(a,1e-4,1e16);
  const free=support==='free',cant=support==='cantilever',hinge=support==='simple';
  ensure(free||cant||hinge||support==='clamped');
  const locked=free?[]:cant?[0,1]:hinge?[0,2*n]:[0,1,2*n,2*n+1];
  const size=2*(n+1),K=sparse(size),M=sparse(size),h=L/n;
  // density kg/m³ × area mm² × 1e−12 = tonne/mm, with 1 N = 1 tonne·mm/s².
  const mu=rho*A*1e-12,k=beamK(h,E*I),mass=beamM(h,mu);
  for(let i=0;i<n;i++){assemble(K,beamDofs(i),k);assemble(M,beamDofs(i),mass)}
  const ids=Array.from({length:size},(_,i)=>i).filter(i=>!locked.includes(i));
  ensure(ids.length>=mode+(free?2:0),'count');
  const a=inspect(K,ids),b=inspect(M,ids),R=inverseRoot(b);
  const RK=R.map(row=>a.map(col=>dot(row,col)));
  const W=RK.map(row=>R.map(col=>dot(row,col)));
  const modes=eigen(W);
  const rigid=free?2:0;
  const chosen=modes[mode-1+rigid];
  const omega2=chosen.value;
  ensure(omega2>0,'mass');
  const v=transpose(R).map(row=>dot(row,chosen.v));
  const u=Array(size).fill(0);
  for(let i=0;i<ids.length;i++)u[ids[i]]=v[i];
  const norm=maxAbs(u.filter((_,i)=>!(i%2)));
  ensure(norm>1e-200&&Number.isFinite(norm),'mass');
  const displacement=u.map(z=>z/norm);
  const freq=Math.sqrt(omega2)/(2*Math.PI);
  const beta=hinge?Math.PI*mode:cant?[1.8751040687,4.694091133,7.854757438][mode-1]:
    [4.730040745,7.853204624,10.99560784][mode-1];
  const exact=beta**2*Math.sqrt(E*I/mu)/(2*Math.PI*L**2);
  const Ku=mul(K,u),Mu=mul(M,u);
  const residual=maxAbs(ids.map(i=>Ku[i]-omega2*Mu[i]))/maxAbs(ids.map(i=>Ku[i]));
  const dofs=beamDofs(integer(p.element??0,0,n-1));
  const x=grid(n,L),pick=r=>displacement.filter((_,i)=>i%2===r);
  return {kind:'mode',x,u:pick(0),rotation:pick(1),locked,stats:{method:'jacobi',free:ids.length},
    field:x.slice(0,n).map((_,i)=>({y:displacement[2*i],rotation:displacement[2*i+1]})),
    trace:{k,mass,dofs,global:inspect(K,dofs),globalM:inspect(M,dofs),rhs:dofs.map(i=>omega2*Mu[i]/norm),
      solution:dofs.map(i=>displacement[i]),fixed:locked.map(i=>[i,0])},
    outputs:{freq,exact,relative:(freq-exact)/exact,omega2,rigid,residual,
      modalMass:dot(Mu,u),rayleigh:dot(Ku,u)/dot(Mu,u),count:n}};
}

export function run(kind,params={}){
  // Resolve only supported families, including when invoked by a worker.
  let result;
  switch(kind){
    case 'bar':result=bar({...defaults.bar,...params});break;
    case 'beam':result=beamCase({...defaults.beam,...params});break;
    case 'plate':result=plate({...defaults.plate,...params});break;
    case 'tube':result=tube({...defaults.tube,...params});break;
    case 'heat':result=heat({...defaults.heat,...params});break;
    case 'mode':result=mode({...defaults.mode,...params});break;
    default:throw new RangeError('fem/domain');
  }
  for(const v of Object.values(result.outputs))ensure(v===null||Number.isFinite(v),'nonfinite');
  return result;
}
