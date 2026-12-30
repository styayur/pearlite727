// Input/output vectors for scripts/fields_reference.py. This program exports
// the implementation under test. No scientific acceptance logic lives here.
import {initial,createField,advance,checkpoint} from '../dist/fields-transport.js';
import {envelope,equilibriumAt} from '../dist/fields-equilibrium.js';

const vectors=[],convergence=[];
for(const mode of ['eutectic','eutectoid'])for(const T of [650,855,1020,1190,1450,1620]){
  for(const [omega,asym] of [[-2400,500],[0,-700],[3700,1200]]){
    const p={T,mode,omega,asym},model=envelope(p);
    for(const x of [.07,.22,.44,.62,.85,.97])
      vectors.push({kind:'equilibrium',parameters:{...p,x},output:equilibriumAt(model,x)});
  }
}
for(const [kind,options] of [
  ['diffusion',{boundary:'fixed',ratio:.1}],['diffusion',{boundary:'periodic',ratio:5,shape:'wave'}],
  ['diffusion',{boundary:'sealed',ratio:3,shape:'couple'}],
  ['heat',{dimension:1,boundary:'film',ratio:3}],['heat',{dimension:2,boundary:'film',ratio:.5}],
  ['heat',{boundary:'periodic',shape:'noise',ratio:.4}],['heat',{boundary:'fixed',shape:'disk'}],
  ['phase',{boundary:'periodic'}],['phase',{boundary:'sealed',shape:'couple'}]
]){
  const s=createField(kind,{...initial[kind],n:17,...options});
  advance(s,75);
  vectors.push({kind,checkpoint:checkpoint(s)});
}
for(const kind of ['diffusion','heat','phase'])for(const n of [32,64,128]){
  const p={...initial[kind],n,cfl:.2};
  if(kind==='heat'){
    p.ratio=1;
    const mu=.7;p.h=2*p.k*mu*Math.tan(mu)/(.001*p.length);
  }else if(kind==='diffusion')Object.assign(p,{ratio:1,shape:'wave',boundary:'periodic'});
  else p.boundary='sealed';
  const start=kind==='diffusion'?null:Array.from({length:n*n},(_,i)=>{
    const x=(i%n+.5)/n,y=(Math.floor(i/n)+.5)/n;
    return kind==='heat'?p.reservoir+600*Math.cos(1.4*(x-.5))*Math.cos(1.4*(y-.5)):
      Math.tanh((x-.5)/Math.sqrt(2*p.kappa/p.W));
  });
  const s=createField(kind,p,start);
  let count=n*n/8;
  if(kind==='phase'){
    count=Math.ceil(.15/s.dt);
    s.p.cfl*=.15/(count*s.dt);
  }
  const run=createField(kind,s.p,start);
  advance(run,count);
  convergence.push({kind,p:run.p,time:run.time,dt:run.dt,steps:run.steps,line:[...run.u.slice(n*n/2,n*n/2+n)]});
}
for(const kind of ['diffusion','heat','phase'])for(const nsteps of [12,24,48,96]){
  const p={...initial[kind],n:16,cfl:6/nsteps};
  if(kind==='phase')Object.assign(p,{shape:'uniform',high:.25});
  else Object.assign(p,{shape:'wave',ratio:1,boundary:'periodic'});
  const run=createField(kind,p);
  advance(run,nsteps);
  convergence.push({kind,temporal:true,p,time:run.time,dt:run.dt,steps:nsteps,line:[...run.u.slice(128,144)]});
}
console.log(JSON.stringify({vectors,convergence}));
