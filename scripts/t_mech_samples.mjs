// Black-box samples for scripts/t_mech_validate.py. No analytical outputs
// from the application are used by the independent reference.
import {defaults,run} from '../dist/t-mech-solve.js';
import {tensor} from '../dist/t-mech-tensor.js';
import {writeFileSync} from 'node:fs';
import os from 'node:os';

const rows=[],bench=[],failures=[];
function sample(model,data={}){
  const p={...defaults[model],...data};
  const start=performance.now(),r=run(model,p);
  let o;
  if(model==='plate')o={nodes:r.nodes,cells:r.cells,u:r.u,energy:r.outputs.energy,peak:r.outputs.peak,
    maxDisplacement:r.outputs.maxDisplacement,quality:r.outputs.quality};
  if(model==='bar')o={u:r.u,R:r.reaction,stress:r.field.map(f=>f.stress)};
  if(model==='beam')o={u:r.u,theta:r.rotation,R:r.reaction,RM:r.reactionM,energy:r.outputs.energy};
  if(model==='tube')o={u:r.u,s:r.field.map(q=>[q.sr,q.st,q.sz]),pi:r.outputs.pi};
  if(model==='heat')o={T:r.u,rate:r.outputs.leftHeat,balance:r.outputs.balance};
  if(model==='mode')o={freq:r.outputs.freq,residual:r.outputs.residual};
  rows.push({model,p,o,ms:performance.now()-start,stats:r.stats});
}
for(const z of [
  {xx:82,yy:-24,zz:-12,xy:42,xz:27,yz:9},
  {xx:80,yy:20,zz:0,xy:40,xz:0,yz:0},
  {xx:55,yy:55,zz:55,xy:0,xz:0,yz:0},
  {xx:-155,yy:86,zz:7,xy:100,xz:-22,yz:11}
]){
  for(const theta of [-90,0,27,111]){
    const p={...z,theta,phi:35,case:'spatial',E:203000,nu:.28,dT:35,alpha:1.18e-5};
    const r=tensor(p);
    rows.push({model:'stress',p,o:{s:r.outputs.values,normal:r.outputs.normal,shear:r.outputs.shear,
      e:r.strain,vm:r.outputs.vm,tresca:r.outputs.tresca}});
  }
}
for(const support of ['left','both'])for(const E2 of [70000,210000])for(const middle of [0,12000])
  sample('bar',{support,E2,middle,dT:30,dT2:45,alpha2:2.2e-5,A2:140,F:-15000});
for(const support of ['simple','cantilever','continuous','shaft'])for(const n of [4,12,24])
  sample('beam',{support,n,q:-.8,F:-1200,M:60000});
for(const shape of ['plain','notch','hole'])for(const state of ['stress','strain'])
  for(const n of shape==='hole'?[4,8,12,16]:shape==='plain'?[4]:[4,8])
    sample('plate',{shape,state,n});
for(const state of ['stress','strain'])for(const n of [4,8,16,32,64])sample('tube',{state,n,dT:45,pi:35,po:7});
for(const dT of [0,120,200])sample('tube',{fit:true,dT});
for(const boundary of ['temperature','convection','flux'])sample('heat',{boundary});
for(const steps of [8,16,32,64,128])sample('heat',{transient:true,steps,n:64,k2:40,rho2:7850,cp2:480,boundary:'temperature'});
for(const support of ['cantilever','free','simple','clamped'])for(const mode of [1,2,3])for(const n of [4,8,16,24])
  sample('mode',{support,mode,n});
for(const n of [4,8,10])for(let i=0;i<5;i++)for(const method of (i%2?['cg','band']:['band','cg'])){
  const t=performance.now(),z=run('plate',{method,n});
  bench.push({n,method,trial:i,ms:performance.now()-t,solverArrayBytes:z.stats.bytes,
    iterations:z.stats.iterations,nnz:z.stats.nnz,error:z.outputs.error,peak:z.outputs.peak,energy:z.outputs.energy});
}
for(const [model,p] of [
  ['bar',{support:'free'}],['beam',{support:'free'}],['mode',{rho:0}],['plate',{r:65}],['plate',{method:'band',n:12}],['plate',{method:'band',n:22}],
  ['plate',{n:100000}],['plate',{H:.01,L:1e6,shape:'plain'}],['plate',{nu:.5}],
  ['heat',{k2:-10}],['tube',{a:50}],['tube',{fit:true,state:'strain'}],['bar',{E:NaN}],['beam',{I:Infinity}]
]){
  let error;
  try{run(model,p)}catch(e){error=e.message}
  if(!error)throw Error('Unexpected success '+model);
  failures.push({model,p,error});
}
const data={environment:{time:new Date().toISOString(),node:process.version,cpu:os.cpus()[0].model,platform:os.platform()},rows,bench,failures};
writeFileSync(process.argv[2]??'mechanics.json',JSON.stringify(data,(_,v)=>typeof v==='number'&&!Number.isFinite(v)?String(v):v));
