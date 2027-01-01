import {test} from 'node:test';
import assert from 'node:assert/strict';
import {beam,beamAt,beamK,beamM} from '../dist/t-mech-beam.js';
import {run} from '../dist/t-mech-solve.js';
import {triangle,planeD} from '../dist/t-mech-fields.js';
import {sparse,solve,assemble,zeros,eigen,times,dot,mul} from '../dist/t-mech-linear.js';
import {tensor,fromReport,frame,rotate,section} from '../dist/t-mech-tensor.js';
import {lessons,sources,ratings} from '../dist/t-mech-book.js';
import {analyze,demoRows,setupFor} from '../dist/personal-model.js';
import {partInputs} from '../dist/t-mech-ui.js';

function near(a,b,tol=1e-8){
  assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=tol*Math.max(1,Math.abs(b)),a+' ≠ '+b);
}
const max=v=>Math.max(...v.map(Math.abs));
test('stress transformation preserves trace, normal traction, shear and eigenvectors',()=>{
  for(let i=0;i<50;i++){
    const theta=7*i-160,phi=i*3-75;
    const r=tensor({case:'spatial',theta,phi,xx:17*i-300,yy:340-10*i,xy:19,xz:-22,yz:20});
    near(dot(r.triad[0],r.traction),r.outputs.normal);
    near(r.local[0][0]+r.local[1][1]+r.local[2][2],r.outputs.trace);
    near(Math.hypot(...r.traction)**2,r.outputs.shear**2+r.outputs.normal**2);
    near(r.outputs.values.reduce((a,b)=>a+b),r.outputs.trace);
    for(const {v,value} of r.principal){
      near(dot(v,v),1);times(r.S,v).forEach((z,j)=>near(z,value*v[j]));
    }
  }
});
test('hydrostatic pressure, pure shear and repeated principal directions',()=>{
  const r=tensor({case:'spatial',xx:-50,yy:-50,zz:-50,xy:0,xz:0,yz:0});
  assert.ok(r.outputs.repeated);near(r.outputs.vm,0);near(r.outputs.shear,0);
  const s=tensor({xx:0,yy:0,xy:100});
  near(s.outputs.vm,Math.sqrt(3)*100);near(s.outputs.tresca,200);
  assert.throws(()=>tensor({nu:.5}));assert.throws(()=>tensor({xx:Infinity}));
});
test('thermal strain and engineering shear obey three dimensional elasticity',()=>{
  const r=tensor({case:'thermal',E:200000,dT:50});
  near(r.S[0][0],-120);near(r.strain[0][0],0);
  near(tensor({case:'strain',dT:33}).strain[2][2],0);
  const s=tensor({case:'prescribed',ax:123,gxy:85,dT:23});
  near(s.strain[0][0],123);near(s.strain[0][1],42.5);near(s.strain[2][2],0);
  const q=tensor({case:'prescribed',ax:120,ay:120,az:120,gxy:0,dT:10});
  near(q.outputs.vm,0);near(q.outputs.trace,0);
});
test('compensated gauge rosette round-trip through real Research tables',()=>{
  for(const key of ['rosette','bending','torsion']){
    const [names,...rows]=demoRows(key),settings=setupFor(key,names);
    const result=analyze({names,rows:rows.map((cells,i)=>({id:i+1,cells})),settings});
    const {inputs}=fromReport({settings,result},2),r=tensor(inputs);
    if(key==='rosette'){
      near(r.gauges.gxy,270);near(r.outputs.values[0],result.points[2].mohr.s1);
      assert.deepEqual(tensor({...inputs,dT:50}).strain,r.strain);
    }else near(r.S[0][key==='torsion'?1:0],result.points[2].y);
  }
  assert.throws(()=>fromReport({}));
  assert.throws(()=>tensor({case:'rosette',angleB:0}));
});
test('actual round and rectangular sections retain units and refuse unrepresented features',()=>{
  const part={actual:{length:80,sections:[{d0:40,d1:40,b0:20,b1:20}]},material:{density:7.85,alpha:1.2e-5}};
  near(partInputs(part,'mode').rho,7850);
  const p=partInputs(part,'stress');
  const s=tensor({...p,F:0,N:0,T:80});
  near(s.outputs.shear,Math.hypot(...s.local[0].slice(1)));
  near(s.outputs.tresca,2*80000*20/section(p).J);
  assert.throws(()=>partInputs({...part,actual:{...part.actual,keyway:{}}},'beam'));
  assert.throws(()=>tensor({case:'shaft',section:'rectangle',T:1}));
});
test('bar extension, reactions and work with two materials and temperature',()=>{
  const a=run('bar');
  near(a.u.at(-1),25000*600/(210000*250));
  near(a.outputs.energy,25000*a.u.at(-1)/2);near(a.outputs.balance,0);
  for(const support of ['left','both']){
    const r=run('bar',{E2:70000,A2:120,alpha2:22e-6,dT:20,dT2:80,F:-500,middle:700,support});
    near(r.outputs.expected,r.outputs.end);
    near(r.outputs.left,r.outputs.exactLeft);
    for(const f of r.field)near(f.stress,f.exact);
  }
  const fixed=run('bar',{E:200000,E2:200000,F:0,dT:50,dT2:50,support:'both'});
  near(fixed.outputs.stress,-120);
  assert.throws(()=>run('bar',{support:'free'}),/singular/);
});
test('Hermite interpolation, free modes, mass conservation and supported beam reactions',()=>{
  const k=beamK(3,200),m=beamM(3,2),one=[1,0,1,0];
  near(max(times(k,one)),0);near(max(times(k,[0,1,3,1])),0);
  near(dot(times(m,one),one),6);
  for(const support of ['simple','cantilever','continuous','shaft']){
    const q=run('beam',{support,q:-1,F:500,M:100});
    near(q.outputs.balance,0,1e-5);near(q.outputs.balanceMoment,0,1e-3);
    if(q.outputs.expected!==null)near(q.outputs.deflection,q.outputs.expected);
  }
  const r=beam({x:[0,1000],EI:1e10,q:-.5,supports:[{i:0},{i:1}]});
  const mid=beamAt(r,0,500,1e10,-.5);
  near(mid.y,-5*.5*1000**4/(384e10));near(mid.moment,.5e6/8);
});
test('shaft model with two free ends, three elastic supports and prescribed offset',()=>{
  const x=[0,25,45,62,90],f=[-12,0,0,0,-7];
  const r=beam({x,F:f,EI:[2e8,3e8,2e8,1e8],supports:[{i:1,k:1e4},{i:2,k:1e4,y:.005},{i:3,k:2e4}]});
  near(r.reaction.reduce((a,b)=>a+b),19);near(dot(x,r.reaction),630);
  near(r.reaction[2],1e4*(.005-r.y[2]));
  assert.throws(()=>beam({x,EI:10,supports:[{i:0}]}),/singular/);
});
test('CST rigid motion, exact affine patch and energy in plane stress and strain',()=>{
  for(const state of ['stress','strain']){
    const z=triangle([[0,0],[3,0],[0,2]],planeD(210000,.3,state),2);
    near(max(times(z.B,[.5,.3,.5,.9,.1,.3])),0);
    near(z.area,3);
    const r=run('plate',{shape:'plain',state,n:4});
    for(const e of r.field){
      near(e.sx,20);near(e.sy,0);near(e.txy,0);near(e.sz,state==='strain'?6:0);
    }
    near(r.outputs.energyGap,0);near(r.outputs.reactionNorm,0);
  }
});
test('counterclockwise orientation and triangle quality are mandatory',()=>{
  for(const p of [[[0,0],[0,1],[1,0]],[[0,0],[1,0],[1,0]],[[0,0],[1,0],[1,1e-10]]])
    assert.throws(()=>triangle(p,planeD(200000,.3,'stress'),1),/triangle/);
});
test('finite plate mesh sequence, notch and sparse versus direct agreement',()=>{
  const a=run('plate',{n:4}),b=run('plate',{n:8}),z=run('plate',{n:8,method:'band'});
  near(b.outputs.peak,z.outputs.peak,1e-7);near(b.outputs.energy,z.outputs.energy,1e-7);
  assert.ok(b.outputs.coeff>a.outputs.coeff&&b.outputs.coeff>2.7&&b.outputs.coeff<3.5);
  assert.ok(b.stats.iterations>0&&z.stats.pivot>0);
  assert.ok(run('plate',{n:4,shape:'notch'}).outputs.coeff>2);
  assert.throws(()=>run('plate',{shape:'notch',n:5}),/notch/);
  assert.throws(()=>run('plate',{n:22,method:'band'}),/budget/);
});
test('Lamé cylinder quadratic convergence, signed external pressure and thermal fitting',()=>{
  for(const state of ['stress','strain']){
    const a=run('tube',{state,n:8,po:12,pi:0,dT:35}),b=run('tube',{state,n:16,po:12,pi:0,dT:35});
    assert.ok(a.outputs.maxError/b.outputs.maxError>3.8);
    const h=run('tube',{state,pi:30,po:30});
    near(h.field[0].sr,-30);near(h.field[0].st,-30);
  }
  assert.ok(run('tube',{fit:true}).outputs.pi>0);
  near(run('tube',{fit:true,dT:200}).outputs.pi,0);
  near(run('tube',{fit:true,interference:-.06}).outputs.clearance,.03);
  assert.throws(()=>run('tube',{fit:true,state:'strain'}),/fit/);
});
test('two-region conduction, convection, imposed heat flux and transient balance',()=>{
  for(const boundary of ['temperature','flux','convection']){
    const s=run('heat',{boundary});near(s.outputs.leftHeat,s.outputs.steady);
    for(const f of s.field)near(f.flux,s.outputs.steady/.001);
    const b=run('heat',{boundary,transient:true,steps:25});near(b.outputs.balance,0,1e-7);
  }
  near(run('heat',{transient:true,left:25,initial:25,right:25}).outputs.end,25);
  for(const transient of [true,false])assert.throws(()=>run('heat',{boundary:'flux',flux:-1e6,transient}),/temperature/);
  near(run('heat',{boundary:'temperature',left:-273.15,right:-273.15}).outputs.end,-273.15);
});
test('mass-whitened eigenmodes, free rigid pair, refinement and scaling',()=>{
  for(const support of ['cantilever','simple','free','clamped']){
    const a=run('mode',{support,n:4}),b=run('mode',{support,n:12});
    assert.ok(Math.abs(b.outputs.relative)<Math.abs(a.outputs.relative));
    near(b.outputs.freq,b.outputs.exact,2e-5);near(b.outputs.modalMass,1);
    near(b.outputs.rayleigh,b.outputs.omega2,5e-7);
    assert.equal(b.outputs.rigid,support==='free'?2:0);
  }
  near(run('mode',{L:2000}).outputs.freq,run('mode').outputs.freq/4,2e-7);
  assert.throws(()=>run('mode',{n:2,support:'simple',mode:2}),/resolution/);
});
test('bounded models diagnose malformed and ill-conditioned data',()=>{
  for(const [k,p] of [['bar',{A2:0}],['bar',{E:NaN}],['plate',{nu:.5}],['plate',{r:70}],['tube',{a:40}],
    ['mode',{rho:Infinity}],['heat',{n:1e8}],['heat',{steps:800}],['beam',{I:-1}],['beam',{support:'free'}]])
    assert.throws(()=>run(k,p),RangeError);
  const K=sparse(2);
  assemble(K,[0,1],[[1,-1],[-1,1]]);
  assert.throws(()=>solve(K,zeros(2)),/singular/);
  K[1].set(0,-2);assert.throws(()=>solve(K,[0,1]),/asymmetric/);
});
test('mechanics course links resolve, ratings and worked examples are scoped',()=>{
  assert.equal(lessons.length,24);
  for(const l of lessons){
    assert.ok(l.example.steps.length>=2&&l.sections[0].formula);
    assert.ok(l.refs.every(id=>sources.some(s=>s.id===id&&s.url.startsWith('https:'))));
    assert.ok(l.related.every(id=>lessons.some(o=>o.id===id)));
    for(const p of [l.title,l.lead,l.example.answer,l.task.solution,l.boundary,l.mistake]){
      assert.equal(p.length,2);assert.ok(/[a-z]/i.test(p[1]));
    }
  }
  assert.equal(ratings.length,7);assert.ok(ratings.every(r=>r.level==='L2'));
});

test('FEM dispatch accepts only exact supported family names',()=>{
  for(const kind of ['unknown','bar ',null,0,['bar'],{},'constructor','toString','__proto__']){
    assert.throws(()=>run(kind),/fem\/domain/);
  }
});
