import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Workshop,freshScene,byId} from '../dist/workshop.js';
import {recipe} from '../dist/material-recipes.js';
import {drawing} from '../dist/continuity-geometry.js';
import {stockMass} from '../dist/contact.js';
import {buildMesh} from '../dist/bench-mesh.js';
import {decodeScene,encodeScene} from '../dist/storage.js';
import {activePart,engineering,material,apply,fromBench,validateProject,validateTransferredPart} from '../dist/tech-project.js';
import {packProject,unpackProject} from '../dist/tech-archive.js';
import {sampleStructure} from '../dist/tech-structure.js';
import {properties,cylinder,gear,base} from '../dist/tech-geometry.js';
import {partPacket,checkTransfer,benchEnvelope,benchCarrier,transferVersion} from '../dist/geometry-transfer.js';
const near=(a,b,tol=1e-8)=>assert.ok(Math.abs(a-b)<=tol*Math.max(1,Math.abs(b)),[a,b]);
const get=(w,id='p1')=>byId(w.scene,id);
function worked(kind){
  const w=new Workshop(),id='p1';
  const action=(op,other={})=>w.run('fabricate',{id,command:{op,...other}});
  action('form',{plan:drawing(kind)});
  action('rough',{allowance:.3});action('finish',{offset:4,taper:24});
  return get(w);
}
function transferPart(w){
  const a=activePart(w.scene),packet=partPacket(w.scene,a);
  const b=new Workshop(),id=b.run('receivePart',{transfer:packet});
  const raw=encodeScene(b.scene),fresh=decodeScene(raw),m=byId(fresh,id);
  assert.equal(m.transfer.version,transferVersion);
  assert.equal(m.transfer.part.id,a.id);
  near(stockMass(m),a.mass);
  assert.deepEqual(m.transfer.part.actual,a.actual);
  assert.deepEqual(m.transfer.part.material,a.material);
  const y=engineering();y.run('create',fromBench(m));validateProject(y.scene);
  const q=activePart(y.scene);
  assert.notEqual(q.id,a.id);assert.equal(q.revision,a.revision);
  assert.equal(q.parent.id,a.id);assert.equal(q.source.id,id);assert.equal(q.source.projectId,w.scene.id);
  assert.equal(q.source.partId,a.id);assert.equal(q.source.revision,a.revision);
  assert.deepEqual(q.actual,a.actual);assert.deepEqual(q.design,a.design);
  assert.deepEqual(q.material,a.material);assert.deepEqual(q.surface,a.surface);assert.deepEqual(q.structure,a.structure);
  near(q.mass,a.mass);near(q.chips,a.chips);near(q.stockMass,a.stockMass);
  return y;
}
test('ordinary stock retains all three actual rectangular extents and exact bench composition',()=>{
  const w=new Workshop();
  for(const item of w.scene.items){
    const before=structuredClone(item);
    const spec=fromBench(item);
    assert.equal(spec.source.method,'prism');
    assert.deepEqual(benchEnvelope(spec.actual),item.size);
    near(spec.source.mass,stockMass(item));near(properties(spec.actual).volume,item.size.reduce((v,x)=>v*x,1000));
    assert.deepEqual(before,item);
  }
  const pure=w.run('supply',{material:'medium',carbon:0,hold:false});
  const p=get(w,pure),b=fromBench(p);
  near(b.material.density,7.87);near(b.material.composition.Fe,100);near(b.source.mass,stockMass(p));
});
test('returned stepped stock preserves angles, steps, measurements, local layers and earlier room-temperature states',async()=>{
  const item=worked('stepped'),spec=fromBench(item),g=item.fabrication.geometry;
  assert.equal(spec.actual.sections[0].d0,g.shoulder);near(spec.actual.sections[1].d1,g.d1);
  const w=engineering();w.run('create',spec);
  w.run('process',{type:'harden',temperature:900,depth:1});
  w.run('process',{type:'finish',x1:30,diameter:23.5,feed:.1});
  w.run('measure',{type:'outer',x:12,nominal:23.5});
  const p=activePart(w.scene),phase=sampleStructure(p,.1,.02);
  near(phase.caseDepth,.75);
  const resumed=transferPart(w);
  const q=activePart(resumed.scene);
  assert.deepEqual(phase,sampleStructure(q,.1,.02));
  assert.equal(q.measurements[0].partId,q.id);
  assert.equal(q.history.length,p.history.length+1);
  assert.deepEqual(q.source.origin.snapshot.fabrication,item.fabrication);
  const copy=await unpackProject(await packProject(resumed.scene));
  assert.equal(activePart(copy).measurements[0].truth,23.5);
  resumed.run('process',{type:'grind',x1:30,diameter:23.4});
  assert.ok(activePart(resumed.scene).measurements[0].stale);
  assert.equal(activePart(w.scene).actual.sections[0].d0,23.5);
  resumed.undo();near(activePart(resumed.scene).actual.sections[0].d0,23.5);
});
test('turned tubes and the pitch annulus preserve bores. A rectangular through-bore requires explicit conversion',()=>{
  for(const kind of ['shaft','stepped','bearing','sleeve','gear']){
    const item=worked(kind),spec=fromBench(item);
    near(properties(spec.actual).volume,item.fabrication.geometry.volume);
    if(kind==='gear')assert.equal(spec.source.method,'pitchRing');
    near(spec.source.mass,stockMass(item));
  }
  const hole=worked('hole');
  assert.throws(()=>fromBench(hole),/consent/);
  const spec=fromBench(hole,{allowApproximation:true});
  assert.equal(spec.source.method,'annulus');
  near(spec.actual.sections[0].b0,hole.fabrication.geometry.d0);
  near(properties(spec.actual).volume,hole.fabrication.geometry.volume);
  const taper=worked('base');assert.throws(()=>fromBench(taper),/consent/);
  const plate=fromBench(taper,{allowApproximation:true});
  assert.equal(plate.actual.relief.depths.length,64);
  near(plate.source.errors.height,.024/128);
});
test('mixed Fe-C and custom-carbon recipes retain ID, name, state and exact chemical composition',()=>{
  for(const [id,carbon] of [['alloy',1.274],['medium',.8123]]){
    const w=new Workshop(),item=get(w);
    item.recipe=recipe(id,carbon);
    const spec=fromBench(item);
    assert.equal(spec.material.id,id);assert.equal(spec.material.name,item.recipe.name);
    near(spec.material.composition.C,carbon);near(spec.material.composition.Fe,100-carbon);
    const p=engineering();p.run('create',spec);transferPart(p);
  }
});
test('homogeneous pressing keeps exact scale along each of the three axes',()=>{
  const b=new Workshop(),id=b.run('supply',{kind:'punch',material:'medium'});
  b.run('workMode',{id,mode:'press'});b.run('strike',{id:'p1',u:.35,v:.52});
  const p=get(b),spec=fromBench(p);
  assert.equal(spec.source.approximate,false);
  benchEnvelope(spec.actual).forEach((v,k)=>near(v,p.size[k]*p.plastic.scale[k]));
  near(properties(spec.actual).volume*spec.material.density/1000,stockMass(p));
});
test('a contact impression and a local side displacement require consent and can be milled and returned',()=>{
  for(const contact of [{},{axis:2,sign:-1,point:[.35,.4,0]}]){
    const b=new Workshop(),id=b.run('supply',{kind:'punch',material:'medium'});
    b.run('workMode',{id,mode:'contact'});b.run('strike',{id:'p1',u:.35,v:.52,...contact});
    const p=get(b),copy=structuredClone(p);
    assert.throws(()=>fromBench(p),/consent/);
    const spec=fromBench(p,{allowApproximation:true});
    assert.deepEqual(copy,p);assert.equal(spec.source.approximate,true);
    assert.ok(spec.source.errors.sampledSurface>0);
    if(contact.axis===2)near(spec.source.errors.sampledSurface,13.419174,1e-5);
    assert.ok(spec.actual.relief.depths.some(n=>Math.abs(n)>1e-6));
    near(properties(spec.actual).volume*spec.material.density/1000,stockMass(p));
    const w=engineering();w.run('create',spec);
    w.run('process',{type:'slot',depth:3,tool:6});
    assert.ok(activePart(w.scene).chips>0);
    transferPart(w);
  }
});
test('engineering feature and envelope branches retain aluminium, steel and copper alloy compositions and porous mass',()=>{
  for(const [actual,id] of [[gear(2,20,20,12,8),'medium'],[{...cylinder(20,42),keyway:{x0:2,x1:32,width:6,depth:3}},'brass'],
    [{...cylinder(50,22),holes:[0,1,2,3].map(i=>({y:16*Math.cos(Math.PI*i/2),z:16*Math.sin(Math.PI*i/2),r:2}))},'bronze'],
    [base(40,26,6),'aluminium'],[cylinder(50,55,30),'castIron']]){
    const w=engineering();
    w.run('create',{actual,design:actual,material:material(id)});
    if(id==='castIron')w.run('process',{type:'cast',allowance:1,porosity:.035});
    const before=structuredClone(activePart(w.scene));
    transferPart(w);
    const packet=partPacket(w.scene,activePart(w.scene));
    const b=new Workshop(),key=b.run('receivePart',{transfer:packet});
    const tri=buildMesh(get(b,key),false);
    assert.ok(tri.length>=12);
    const pts=tri.flatMap(t=>t.points);
    for(const [i,size] of get(b,key).size.entries()){
      const coords=pts.map(a=>a[i]);const extent=Math.max(...coords)-Math.min(...coords);
      assert.ok(extent<=size+1e-6);
    }
    assert.deepEqual(before,activePart(w.scene));
  }
});
test('corrupt carriers, obsolete writes, impossible dimensions and prism-only tools fail atomically',()=>{
  const w=engineering(),p=activePart(w.scene),packet=partPacket(w.scene,p);
  for(const edit of [t=>t.version='old',t=>t.part.mass*=2,t=>t.revision++,t=>t.part.material.composition.C=88,
    t=>t.part.history.at(-1).state.actual.length=99]){
    const t=structuredClone(packet);edit(t);assert.throws(()=>checkTransfer(t));
  }
  const x=engineering();x.run('create',{actual:cylinder(22,321)});
  assert.throws(()=>benchCarrier(partPacket(x.scene,activePart(x.scene))),/bounds/);
  const b=new Workshop(),id=b.run('receivePart',{transfer:packet}),original=b.scene;
  for(const [action,op] of [['heat',{}],['cut',{fraction:.35}],['shape',{shape:'rod'}],['fabricate',{command:{op:'form',plan:drawing('shaft')}}]]){
    assert.throws(()=>b.run(action,{id,...op}),/managed/);assert.equal(b.scene,original);
  }
  const q=structuredClone(p);
  apply({parts:[q],active:q.id,assemblies:[]},'process',{type:'turn',diameter:28});
  const updated={...packet,part:q,revision:q.revision};
  validateTransferredPart(q);
  const payload={id,transfer:updated,expected:0};
  b.run('receivePart',payload);
  const revised=b.scene;
  assert.throws(()=>b.run('receivePart',payload),/conflict/);assert.equal(b.scene,revised);
  const corrupt=structuredClone(revised);byId(corrupt,id).size[0]+=1;
  assert.throws(()=>decodeScene(encodeScene(corrupt)),/carrier/);
  b.undo();assert.equal(get(b,id).transfer.revision,0);
  b.redo();assert.equal(get(b,id).transfer.revision,1);
});
test('legacy individual scene with unsupported states never creates a new part',()=>{
  const p=freshScene().items[0],origin=structuredClone(p);
  for(const patch of [{parent:'p17'},{fixture:'support'},{thermal:{solidFraction:.7}},{thermal:{solidFraction:1,process:{active:true}}}]){
    assert.throws(()=>fromBench({...p,...patch}),/stock/);
  }
  assert.deepEqual(origin,p);
});
