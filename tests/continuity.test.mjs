import test from 'node:test';
import assert from 'node:assert/strict';
import {Workshop,byId,tick} from '../dist/workshop.js';
import {stockMass} from '../dist/contact.js';
import {buildMesh} from '../dist/bench-mesh.js';
import {decodeScene,encodeScene} from '../dist/storage.js';
import {shapes,bores,drawing,stationAt} from '../dist/continuity-geometry.js';
import {statusOf,stillFits,version,maxSteps} from '../dist/continuity-model.js';
import {serviceDefaults,inspectionDefaults} from '../dist/continuity-readings.js';
import {formats,exportPart} from '../dist/continuity-report.js';
import {stationFrom} from '../dist/continuity-section.js';
import research from '../dist/continuity-research.json' with {type:'json'};

const near=(a,b,tol=1e-9)=>assert.ok(Math.abs(a-b)<=tol*Math.max(1,Math.abs(b)),a+' ≠ '+b);
const reload=w=>decodeScene(encodeScene(w.scene));
function experiment(world=new Workshop(),id='p1'){
  const part=()=>byId(world.scene,id), read=()=>statusOf(part());
  const doStep=(op,fields={})=>world.run('fabricate',{id,command:{op,...fields}});
  const form=(kind='shaft',plan={})=>doStep('form',{plan:{...drawing(kind),...plan}});
  const finish=(offset=-10,taper=0)=>doStep('finish',{offset,taper});
  const measure=(params={})=>doStep('measure',{...inspectionDefaults,...params});
  const serve=(params={})=>doStep('service',{...serviceDefaults,...params});
  const bearing=()=>world.run('makeBearing',{basic:read().plan.basic});
  const branch=at=>experiment(world,world.run('forkPart',{id,at}));
  return {world,id,part,read,doStep,form,finish,measure,serve,bearing,branch};
}
function shaft(){
  const x=experiment();
  x.form();x.doStep('harden');x.doStep('temper');x.doStep('rough',{allowance:.3});
  return x;
}
function assembled(){
  const x=shaft();x.finish();x.measure();
  x.mate=x.bearing();x.doStep('assemble',{other:x.mate});
  return x;
}
function reject(world,fn){
  const saved=encodeScene(world.scene),prior=world.previous;
  assert.throws(fn);
  assert.equal(encodeScene(world.scene),saved);
  assert.equal(world.previous,prior);
}
// Simpson's rule is exact for the quadratic cross-section of a linear taper.
function referenceVolume(plan,a,b){
  const area=d=>Math.PI*(d/2)**2;
  const meanArea=(area(a)+4*area((a+b)/2)+area(b))/6;
  const L=plan.length;
  switch(plan.kind){
    case 'base':return L*plan.width*(a+b)/2;
    case 'hole':return L*(plan.height*plan.width-meanArea);
    case 'bearing':case 'sleeve':return L*(area(plan.outer)-meanArea);
    case 'gear':return L*(area(plan.module*plan.teeth)-meanArea);
    case 'stepped':return plan.land*area(plan.shoulder)+(L-plan.land)*meanArea;
    default:return L*meanArea;
  }
}
// Signed tetrahedra give a mesh-only volume estimate in cm³ including voids.
function meshVolume(mesh){
  return mesh.reduce((v,{points:[[x,y,z],[u,b,c],[p,q,r]]})=>
    v+(x*(b*r-c*q)-y*(u*r-c*p)+z*(u*q-b*p))/6,0);
}
for(const kind of shapes)test('Volume, chips, Fe and C, section mesh and restoration · '+kind,()=>{
  const x=experiment(),initial=5*2.8*3.4*7.8;
  x.form(kind);
  near(stockMass(x.part()),initial);
  x.doStep('rough',{allowance:.3});
  x.finish(bores.includes(kind)?10:-10,8);
  x.measure({station:25});
  const {geometry:g,plan,chips,inspection:r}=x.read();
  const mid=bores.includes(kind)?20.01:19.99;
  const v=referenceVolume(plan,mid-.004,mid+.004);
  near(g.volume,v);near(stockMass(x.part()),v*.0078);
  near(r.reference,mid-.002);near(stationAt(g,100),mid+.004);
  near(chips.reduce((n,c)=>n+c.grams,stockMass(x.part())),initial);
  for(const [key,amount] of [['carbon',.0045],['iron',.9955]])
    near(chips.reduce((n,c)=>n+c.elements[key],stockMass(x.part())*amount),initial*amount);
  near(meshVolume(buildMesh(x.part(),false)),v/1000,.0031);
  for(const axis of ['x','z','-x','-z']){
    const section=buildMesh(x.part(),true,112,axis);
    assert.ok(section.some(f=>f.side==='section'));
    assert.ok(section.every(f=>f.points.flat().every(Number.isFinite)));
    assert.ok(meshVolume(section)>0&&meshVolume(section)<v/1000);
  }
  assert.deepEqual(reload(x.world),x.world.scene);
  assert.equal(stationFrom(g,0),0);assert.equal(stationFrom(g,1),100);
});
test('S5: one real shaft survives quench, temper, machining, inspection, fitting and service',()=>{
  const x=assembled(),p=x.part();
  assert.equal(p.id,'p1');assert.equal(p.recipe.carbon,.45);
  assert.equal(p.thermal.structure,'tempered');
  assert.equal(p.fabrication.version,version);
  assert.deepEqual(x.read().frames.slice(1,3).map(r=>r.peak),[900,500]);
  assert.equal(x.read().fit.mate.id,x.mate);
  assert.equal(x.read().fit.pass,true);
  x.serve();
  const r=x.read().service;
  const shaft=19.99*(1+12e-6*30),bore=20.01*(1+17e-6*20);
  near(r.coldGap,20);near(r.hotGap,(bore-shaft)*1000);
  near(r.pressure,500/(bore*24*(1+17e-6*20)));
  const R=shaft/2,J=Math.PI*R**4/2;
  near(r.tau,60000*R/J);
  near(r.power,.005*500*2*Math.PI*R/1000*750/60);
  assert.equal(r.pass,true);
  assert.deepEqual(reload(x.world),x.world.scene);
});
test('S6: rejected fit, branch before the bad cut, undo, redo and remanufacture preserve the parent',()=>{
  const x=shaft();
  x.finish(45);x.measure();
  const mate=x.bearing();
  x.doStep('assemble',{other:mate});x.doStep('diagnose');
  assert.deepEqual(x.read().fit.problems,['shaftReject','interference']);
  near(x.read().fit.coldGap,-35);
  reject(x.world,()=>x.serve());
  reject(x.world,()=>x.finish(50));
  const parent=structuredClone(x.part()),y=x.branch(4);
  assert.equal(y.part().origin,x.id);assert.deepEqual(y.part().lineage,[x.id]);
  assert.deepEqual(y.part().fabrication.branch,{id:x.id,step:4});
  assert.equal(y.part().thermal.structure,'tempered');near(y.read().geometry.d0,20.3);
  const initial=structuredClone(y.part());
  y.finish();y.world.undo();assert.deepEqual(y.part(),initial);
  y.world.redo();near(y.read().geometry.d0,19.99);
  y.measure();y.doStep('assemble',{other:mate});y.serve();
  assert.equal(y.read().service.pass,true);
  assert.deepEqual(x.part(),parent);
  assert.deepEqual(reload(y.world),y.world.scene);
  const fresh=y.branch(0);
  assert.deepEqual(fresh.part().lineage,[x.id,y.id]);assert.ok(!fresh.part().fabrication);
  near(stockMass(fresh.part()),371.28);
  fresh.world.run('cut',{id:fresh.id,fraction:.5});
  assert.deepEqual(reload(x.world),x.world.scene);
});
test('S7: independent temperature, speed, load, lubrication and torque changes separate mechanisms',()=>{
  const x=assembled();
  x.serve({shaftTemp:170});assert.deepEqual(x.read().service.problems,['seizure']);
  for(const key of ['power','friction','velocity','pressure'])assert.equal(x.read().service[key],null);
  x.serve({shaftTemp:20,boreTemp:20,torque:400});
  near(x.read().service.hotGap,20);assert.deepEqual(x.read().service.problems,['overload']);
  x.serve({mu:.3});assert.deepEqual(x.read().service.problems,['wear']);
  x.serve({rpm:0});assert.equal(x.read().service.power,0);assert.equal(x.read().service.friction,null);
  x.serve({load:0});assert.equal(x.read().service.power,0);assert.equal(x.read().service.pressure,0);
  x.serve({boreTemp:200,shaftTemp:0});assert.deepEqual(x.read().service.problems,['loose']);
  x.serve({torque:0});assert.equal(x.read().service.pass,true);assert.equal(x.read().service.tau,0);
  assert.equal(x.read().frames.filter(f=>f.service).length,7);
});
test('Caliper, micrometer, dial, CMM and GO/NO-GO use local geometry, not a drawing substitute',()=>{
  const x=shaft();
  x.finish(0,40);
  for(const [tool,step] of [['caliper',.05],['micrometer',.01],['dial',.01],['cmm',.001]]){
    x.measure({station:0,repeat:0,tool});
    const r=x.read().inspection;
    near(r.reference,19.98);near(r.indicated,tool==='caliper'?20:19.98);near(r.step,step);
    near(r.uA,0);near(r.uB,step*1000/Math.sqrt(12));
    near(r.uc,Math.hypot(r.uB,r.indicated*.006));
    if(tool==='dial')near(r.indications[0],-.02);
  }
  x.measure({station:100,temperature:100,repeat:0,zero:10,samples:1});
  const r=x.read().inspection;
  near(r.actual,20.02*(1+80*12e-6));
  near(r.indicated,20.049);near(r.corrected,20.049/(1+80*12e-6));
  near(r.error,1000*(20.049-r.actual));assert.equal(r.uc,null);
  x.doStep('measure',{tool:'ring',station:50,temperature:20});
  assert.equal(x.read().inspection.pass,true);assert.equal(x.read().inspection.indicated,undefined);
  reject(x.world,()=>x.doStep('measure',{tool:'plug',station:50,temperature:20}));
  const y=experiment(x.world,x.bearing());
  y.doStep('measure',{tool:'plug',station:50,temperature:20});
  assert.equal(y.read().inspection.go,true);assert.equal(y.read().inspection.noGo,false);
});
test('Traceability survives stale measurements, reordered heat and an altered mating part',()=>{
  const x=assembled(),mate=experiment(x.world,x.mate);
  x.serve();assert.equal(stillFits(x.world.scene,x.read().fit),true);
  mate.finish(17);assert.equal(stillFits(x.world.scene,x.read().fit),false);
  assert.equal(mate.read().measurements[0].invalidatedAt,5);
  reject(x.world,()=>x.serve());mate.measure();x.doStep('assemble',{other:x.mate});
  near(x.read().fit.coldGap,27);
  x.doStep('normalize');assert.equal(x.read().fit,null);assert.equal(x.read().inspection,null);
  assert.ok(x.read().measurements[0].invalidatedAt);
  reject(x.world,()=>x.doStep('temper'));
  x.doStep('assemble',{other:x.mate});assert.ok(x.read().fit.problems.includes('unmeasured'));
  assert.deepEqual(reload(x.world),x.world.scene);
});
test('Unchanged part, changed operations: stale generic edits and tampered replay inputs are refused atomically',()=>{
  const x=assembled(),w=x.world;
  for(const op of ['craft','shape','cut','heat','quench','punch','cast','strike'])
    reject(w,()=>w.run(op,{id:x.id,op:'forge'}));
  reject(w,()=>w.run('assemble',{id:'p2',other:x.id}));
  for(const change of [{samples:0},{temperature:110},{station:NaN},{tool:'unsupported'},{repeat:Infinity},{samples:1.1},{foreign:1}])
    reject(w,()=>x.measure(change));
  for(const change of [{mu:-1},{torque:401},{shaftTemp:null},{load:Infinity},{rpm:10.5}])
    reject(w,()=>x.serve(change));
  const stored=encodeScene(w.scene);
  for(const change of [
    p=>p.size[0]+=1,p=>p.fabrication.geometry.volume++,p=>p.fabrication.steps[2].op='anneal',
    p=>p.fabrication.steps[4].offset=0,p=>p.fabrication.source.id='p2',p=>p.fabrication.source.fabrication={},
    p=>p.fabrication.steps[1].spoof=true,p=>p.fabrication.steps.at(-1).mate.alpha=99,
    p=>p.fabrication.steps.at(-1).mate.id=p.id,p=>p.fabrication.version='old',
    p=>p.fabrication.source.recipe.density=.1,p=>p.fabrication.steps.length=maxSteps+1
  ]){
    const bad=JSON.parse(stored);change(bad.scene.items[0]);
    assert.throws(()=>decodeScene(JSON.stringify(bad)));
    assert.equal(encodeScene(w.scene),stored);
  }
  w.run('checkpoint',{id:x.id});w.run('store',{id:x.id});
  assert.deepEqual(reload(w),w.scene);
  w.run('retrieve',{id:x.id,hold:false});
  const child=w.run('copy',{id:x.id});
  assert.equal(byId(w.scene,child).origin,x.id);
  assert.deepEqual(reload(w),w.scene);
});
test('Malformed drawings cannot inject dimensions, bypass limits, add metal or alter unsuited stock',()=>{
  const x=experiment();
  for(const [kind,args] of [['shaft',{basic:0}],['shaft',{length:'80'}],['shaft',{basic:Infinity}],
    ['gear',{teeth:18,module:1}],['hole',{height:21}],['stepped',{land:80}],['sleeve',{outer:20}],
    ['bearing',{length:150,outer:55}],['base',{extra:1}],['other',{}]])
    reject(x.world,()=>x.form(kind,args));
  x.form('bearing');reject(x.world,()=>x.measure());
  x.finish(10);reject(x.world,()=>x.finish(-10));reject(x.world,()=>x.finish(10));
  const y=experiment(x.world,'p3');
  y.world.run('heat',{id:y.id,options:{target:200}});
  reject(y.world,()=>y.form());
});
test('Legacy 8 keeps in-progress thermal playback and rejects a fabricated payload hidden under its version',()=>{
  const x=experiment();
  x.world.run('craft',{id:'p1',op:'harden'});
  for(let i=0;i<5;i++)tick(x.world.scene);
  const legacy=w=>{
    const doc=JSON.parse(encodeScene(w.scene));
    doc.version=doc.scene.version=8;doc.model=doc.scene.modelVersion='workshop-7';
    return JSON.stringify(doc);
  };
  const fromOld=decodeScene(legacy(x.world));
  assert.deepEqual(fromOld.items[0].thermal,x.part().thermal);
  let n=0;while(fromOld.items[0].thermal.process&&n++<100)tick(fromOld);
  assert.equal(fromOld.items[0].thermal.structure,'martensite');
  const y=experiment(new Workshop(fromOld));y.form();y.doStep('temper');
  assert.throws(()=>decodeScene(legacy(y.world)));
  assert.deepEqual(reload(y.world),y.world.scene);
});
test('Exported history, limits, input provenance and both outcomes survive five independent formats',()=>{
  const x=assembled();
  x.serve();x.serve({torque:300});x.doStep('diagnose');
  for(const f of Object.keys(formats)){
    const file=exportPart(x.part(),x.world.scene,f);
    for(const bit of ['continuity-1','p1',x.mate,'ct-shear','ct-metrology','https://','300','扭转过载'])
      assert.ok(file.includes(bit),f+' lacks '+bit);
    assert.doesNotMatch(file,/NaN|Infinity|undefined|<script/i);
  }
  const doc=JSON.parse(exportPart(x.part(),x.world.scene,'json'));
  assert.deepEqual(doc.log,x.part().fabrication);
  assert.deepEqual(doc.state.measurements,x.read().measurements);
  assert.deepEqual(doc.state.frames.filter(r=>r.service).map(r=>r.pass),[true,false]);
  const ids=new Set(research.sources.map(s=>s.id));
  for(const out of research.outputs){
    assert.ok(out.refs.length&&out.refs.every(id=>ids.has(id)));
    assert.match(out.name[0],/\p{Script=Han}/u);assert.doesNotMatch(out.name[1],/\p{Script=Han}/u);
    assert.ok(out.level<=2);
  }
});
