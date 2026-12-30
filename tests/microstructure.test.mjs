import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {lattice,indices,orientation,supercell,coordination,section,structures} from '../dist/crystal.js';
import {defects,displacement,circuit,defectScene} from '../dist/crystal-defects.js';
import {length,solve,diffusivity,diffusionChecks,audit} from '../dist/diffusion.js';
import {hallPetch,sizeMisfit,bypassResistance,forestResistance,nucleus,heatRoute,
  createGrains,grainStats,side} from '../dist/grains.js';

const close=(actual,expected,eps=1e-12)=>assert.ok(Math.abs(actual-expected)<=eps,actual+' vs '+expected);
const json=name=>JSON.parse(readFileSync(new URL('../dist/'+name+'.json',import.meta.url),'utf8'));

test('unit cell boundary weights, ideal coordination and planar dense directions',()=>{
  for(const [key,n,cn] of [['sc',1,6],['bcc',2,8],['fcc',4,12],['hcp',2,12],['alpha',2,8],['gamma',4,12],['cementite',16]]){
    const cell=lattice(key),cfg=structures[key];
    assert.equal(cell.sites.length,n);
    for(const copies of [1,2,3]){
      const atoms=supercell(cell,copies);
      assert.equal(atoms.reduce((s,a)=>s+a.weight,0),n*copies**3);
      assert.equal(new Set(atoms.map(x=>x.point.join(','))).size,atoms.length);
    }
    if(cn)for(let j=0;j<n;j++)assert.equal(coordination(cell,j).neighbours.length,cn,key);
    close(orientation(cell,cfg.plane,cfg.direction).angle,0,1e-10);
  }
  close(lattice('alpha').basis[0][0],.28676188);
  close(lattice('gamma').basis[0][0],.36498116);
  close(lattice('hcp').volume,.3**3*Math.SQRT2);
  close(lattice('fcc').density,4*55.845/(602.214076*.36**3));
});

test('Wood data block G23753_phase_1 and fixed motif under metric change',()=>{
  const c=lattice('cementite'),cube=lattice('cementite',[.5,.5,.5]);
  assert.equal(c.sites.filter(v=>v.symbol==='C').length,4);
  close(c.volume*1000,154.62,.005);
  close(c.density,7.71287,.00001);
  const atoms=new Set(c.sites.map(x=>x.f.join(',')));
  for(const [i,s] of c.sites.entries()){
    assert.ok(atoms.has(s.f.map(v=>+(1-v).toFixed(5)).join(',')));
    if(s.symbol==='C')assert.equal(coordination(c,i).neighbours.length,6);
  }
  assert.deepEqual(c.sites,cube.sites);
  close(cube.density/c.density,c.volume/.125);
  assert.ok(!atoms.has([.05714,.18406,.33293].join(',')));
  assert.throws(()=>lattice('fcc',[.5,.6,.5]),RangeError);
  assert.throws(()=>lattice('cementite',[NaN,.3,.4]),RangeError);
  assert.throws(()=>supercell(c,4),RangeError);
});

test('reciprocal metric and signed clipping work for hexagonal and orthorhombic cells',()=>{
  assert.deepEqual(indices('−1，0,+2'),[-1,0,2]);
  for(const x of ['0 0 0','0 2','0 1 7','foo','1.1 0 0','1 0 -1 0'])assert.throws(()=>indices(x));
  const h=lattice('hcp',[.4,.4,.5]);
  close(orientation(h,[2,-1,1],[1,2,0]).spacing,1/Math.sqrt(4/.4**2+1/.5**2));
  close(orientation(h,[1,0,0],[1,0,0]).angle,60);
  close(orientation(lattice('sc'),[1,1,1],[0,0,1]).spacing,.3/Math.sqrt(3));
  for(const name of Object.keys(structures)){
    const c=lattice(name);
    for(const [h,k,l] of [[1,-2,1],[-1,-1,-1],[0,0,1]]){
      for(const cut of [0,.1,.5,1]){
        const result=section(c,[h,k,l],3,cut);
        for(const [x,y,z] of result.points){
          close(x*h+y*k+z*l,result.q);
          assert.ok([x,y,z].every(v=>v>=0&&v<=3));
        }
      }
    }
    assert.equal(section(c,[1,1,1],1,.5).points.length,6);
    assert.equal(section(c,[1,0,0],1,1).points.length,4);
    assert.equal(section(c,[1,1,1],1,0).points.length,1);
  }
});

test('defect inventory, branch jump and obstacle controls',()=>{
  for(const id of defects)for(const step of [0,8,20]){
    const scene=defectScene(id,step),count=scene.atoms.filter(a=>a.kind!=='vacant').length;
    if(id==='vacancy')assert.equal(count,80);
    if(id==='interstitial')assert.equal(count,82);
    if(id==='substitution')assert.equal(count,81);
    if(id==='boundary')close(scene.angle,8+step*1.4);
    for(const a of scene.atoms)assert.ok(a.p.every(Number.isFinite));
  }
  for(const screw of [false,true]){
    const loop=circuit([0,0,0],screw);
    assert.equal(loop.row.length,21);
    assert.deepEqual(loop.closure,screw?[0,0,1]:[1,0,0]);
    assert.deepEqual(circuit([2,1,0],screw,false).closure,[0,0,0]);
  }
  assert.equal(defectScene('circuit',19).closure,null);
  assert.equal(defectScene('barrier',20).core[0],.5);
  assert.equal(defectScene('barrier',20,{remove:true}).core[0],2.5);
  assert.throws(()=>displacement(0,0,false));
  assert.throws(()=>defectScene('screw',21));
});

test('conservative finite volumes including half-cell fixed faces at r ≤ 1/3',()=>{
  for(const boundary of ['surface','closed','cosine','reservoirs']){
    for(const ratio of [.05,.25,1/3])for(const initial of [0,.4,1]){
      const run=solve({boundary,initial,surface:1-initial,right:.5,cells:20,hours:3,ratio});
      assert.ok(run.r<=ratio+1e-14);
      assert.ok(run.minimum>=-1e-14&&run.maximum<=1+1e-14);
      close(run.t,run.steps*run.dt,1e-9);
      close(run.residual,0);
      if(boundary!=='reservoirs'){
        close(run.rightMass,0);close(run.faces.at(-1).flux,0);
      }
      if(['closed','cosine'].includes(boundary)){
        close(run.initialMass,run.finalMass);
        close(run.leftMass,0);close(run.faces[0].flux,0);
      }
    }
  }
  const run=solve({boundary:'reservoirs',initial:.5,right:.1});
  assert.ok(run.leftMass>0&&run.rightMass<0);
  close(run.leftMass,-run.rightMass);
  const uniform=solve({initial:.55,surface:.55,right:.55,boundary:'reservoirs'});
  for(const f of uniform.faces){close(f.wt,.55);close(f.flux,0)}
});

test('zero time, flux sign, invalid threshold, through-wall case, invalid data',()=>{
  const zero=solve({hours:0});
  assert.deepEqual(zero.u,zero.first);
  assert.equal(zero.dt,0);
  close(zero.depth.metres,0);
  close(zero.faces[0].gradient,7600*(.002-.009)/(zero.dx/2),1e-8);
  assert.ok(zero.faces[0].flux>0);
  assert.equal(solve({boundary:'cosine'}).depth,null);
  assert.equal(solve({threshold:.2}).depth.reason,'noThreshold');
  assert.equal(solve({threshold:.9}).depth.reason,'noThreshold');
  const deep=solve({mode:'manual',manual:150,hours:12,threshold:.25});
  assert.equal(deep.depth.reason,'pastWall');
  close(deep.depth.metres,length);
  for(const bad of [{hours:-1},{cells:19},{initial:-.01},{ratio:.334},{temperature:0},
    {surface:2},{boundary:'x'},{mode:'manual',manual:0},{representative:NaN}])assert.throws(()=>solve(bad));
});

test('analytical Neumann cosine and mixed-boundary slab, spatial and time refinement',()=>{
  const {grids,times}=audit();
  for(const key of ['error','slab'])for(let i=1;i<grids.length;i++)
    close(grids[i-1][key]/grids[i][key],4,.1);
  for(const g of grids){assert.ok(g.min>=0);close(g.massError,0);close(g.openResidual,0)}
  for(let i=1;i<times.length;i++)close(times[i-1].timeError/times[i].timeError,2,.01);
  assert.ok(times.at(-1).error>times[1].error); // cancellation of space/time errors
});

test('large integer powers agree with direct ghost-cell recurrence at low and high r',()=>{
  // Independent tridiagonal recurrence with exterior ghost values.
  for(const boundary of ['closed','cosine','surface','reservoirs']){
    for(const ratio of [.05,.33]){
      const n=160,s=.9,t=.1,dx=.003/n,dt=ratio*dx**2/1.5e-10;
      const steps=Math.ceil(43200/dt),r=43200*1.5e-10/(steps*dx**2);
      const request={boundary,ratio,cells:n,hours:12,mode:'manual',manual:150};
      const run=solve(request);
      const direct=solve(request,{allowPowers:false});
      assert.equal(direct.powered,false);
      direct.u.forEach((val,i)=>close(run.u[i],val,1e-11));
      close(run.leftMass,direct.leftMass,1e-11);close(run.rightMass,direct.rightMass,1e-11);
      assert.equal(run.powered,true,boundary);
      const left=['surface','reservoirs'].includes(boundary),right=boundary==='reservoirs';
      let v=run.first.slice(),w=new Float64Array(n),lm=0,rm=0;
      for(let k=0;k<steps;k++){
        const a=left?2*s-v[0]:v[0],b=right?2*t-v[n-1]:v[n-1];
        lm+=r*(a-v[0]);rm+=r*(b-v[n-1]);
        w[0]=v[0]+r*(a+v[1]-2*v[0]);
        for(let i=1;i<n-1;i++)w[i]=v[i]+r*(v[i-1]+v[i+1]-2*v[i]);
        w[n-1]=v[n-1]+r*(v[n-2]+b-2*v[n-1]);
        const tmp=w;w=v;v=tmp;
      }
      close(run.leftMass,76*dx*lm,1e-11);
      close(run.rightMass,76*dx*rm,1e-11);
      close(run.residual,0);
      v.forEach((val,i)=>close(run.u[i],val,1e-11));
    }
  }
  const uniform=solve({ratio:.05,cells:160,hours:12,mode:'manual',manual:150,surface:.2});
  close(uniform.residual,0);
  assert.ok(uniform.u.every(v=>v===.2));
});

test('A1 uses representative wt% and SI. Preserve the adverse Table 2 comparison.',()=>{
  const {rows,fit,fixed}=diffusionChecks();
  close(diffusivity(1248,.7)*1e11,1.12e6/Math.exp(32000/(1248*1.99)),1e-10);
  assert.ok(rows.every(r=>r.residual>0));
  close(fit.mae*1e11,1.5945,.001);close(fit.relative,.4038,.001);
  assert.ok(fixed.mae<fit.mae&&fixed.rmse<fit.rmse);
  assert.ok(solve({temperature:1300}).depth.metres>solve().depth.metres);
  assert.ok(solve({hours:8}).depth.metres>solve().depth.metres);
  assert.equal(solve({mode:'manual',temperature:1400}).D,solve({mode:'manual',temperature:1183}).D);
});

test('homogeneous spherical nucleus critical point, scaling and zero driving force',()=>{
  const a=nucleus(100),b=nucleus(200);
  close(a.critical*1e9,3.81263158,1e-7);
  close(a.critical/b.critical,2);close(a.barrier/b.barrier,4);
  close(a.energy(a.critical)*1e18,a.barrier*1e18);
  for(const f of [.99,1.01])assert.ok(a.energy(f*a.critical)<a.barrier);
  assert.ok(a.energy(2*a.critical)<0);
  assert.equal(nucleus(0).barrier,null);
  assert.equal(nucleus(0).critical,null);
  assert.ok(nucleus(0).energy(1e-8)>0);
  assert.throws(()=>nucleus(-1));
});

test('front radius, periodic image, same labels in disconnected grains and complete coverage',()=>{
  const g=createGrains({seeds:1});
  for(const cells of [1,5,13,29,49]){close(g.stats().filled*side**2,cells);g.advance()}
  const inactive=createGrains({active:false});inactive.advance();
  assert.equal(inactive.stats().number,0);
  const s=new Int16Array(side**2);
  s[0]=s[side-1]=s.at(0)+1;s[side*4]=1;
  const split=grainStats(s);
  assert.equal(split.number,2);assert.deepEqual(split.areas,[0,2,1]);
  const many=createGrains({seeds:120,seed:99});
  for(let i=0;i<68;i++)many.advance();
  assert.equal(many.stats().filled,1);
  assert.equal(many.stats().areas.reduce((a,b)=>a+b),side**2);
});

test('single crystal stays put, repeatable Monte Carlo and recrystallization monotonicity',()=>{
  const fixed=createGrains({kind:'coarsen',seeds:1});
  fixed.advance();assert.equal(fixed.stats().energy,0);assert.equal(fixed.stats().moves,0);
  for(const kind of ['coarsen','recrystallize'])for(const seed of [1,727,9999]){
    const a=createGrains({kind,seed}),b=createGrains({kind,seed});
    let last=a.stats();
    if(kind==='recrystallize')close(last.renewed*side**2,8*13);
    for(let i=0;i<30;i++){
      a.advance();b.advance();
      const s=a.stats();
      assert.ok(s.energy<=last.energy);
      assert.ok(s.renewed>=last.renewed);
      assert.equal(s.filled,1);last=s;
    }
    assert.deepEqual(a.labels,b.labels);
  }
});

test('mechanisms have separate quantities, empirical range, and conditional heat route',()=>{
  close(hallPetch(25),220);close(hallPetch(100),160);
  for(const v of [0,101,NaN])assert.throws(()=>hallPetch(v));
  close(forestResistance(0),0);
  close(forestResistance(1e14),59.52);
  close(forestResistance(4e14)/forestResistance(1e14),2);
  close(sizeMisfit(124),0);assert.ok(sizeMisfit(120)<0&&sizeMisfit(125)>0);
  close(bypassResistance(250),79.36);close(bypassResistance(100)/bypassResistance(200),2);
  close(heatRoute(.45,700).gamma,0);close(heatRoute(.45,900).gamma,1);
  assert.equal(heatRoute(.45,727).gamma,null);
  close(heatRoute(.45,900).pearlite,(.45-.022)/(.76-.022));
  assert.throws(()=>heatRoute(2,800));
});

test('bilingual traceability, stable external references and source permissions',()=>{
  const {outputs,sources}=json('microstructure-research');
  const refs=[...sources,...json('textbook-sources'),...json('guide-atlas-references')];
  for(const x of [...sources,...outputs]){
    assert.match(x.id,/^ms-[a-z0-9-]+$/);
    assert.equal([...sources,...outputs].filter(y=>x.id===y.id).length,1);
  }
  for(const x of sources){
    assert.match(x.url,/^https:\/\//);
    assert.ok(x.authors.length&&x.accessed&&x.license);assert.equal(x.redistribute,false);
  }
  for(const x of outputs){
    assert.ok([1,2].includes(x.level)&&x.formula&&x.unit);
    for(const row of [x.name,x.scope,x.validation])assert.ok(row.length===2&&row.every(Boolean));
    for(const id of x.refs)assert.equal(refs.filter(r=>r.id===id).length,1,id);
  }
  for(const [key,[zh,en]] of Object.entries(json('microstructure-labels'))){
    assert.ok(zh&&en,key);assert.doesNotMatch(en,/\p{Script=Han}/u,key);
  }
});
