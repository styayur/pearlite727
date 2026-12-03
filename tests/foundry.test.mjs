import test from 'node:test';
import assert from 'node:assert/strict';
import { Workshop, byId, tick } from '../dist/workshop.js';
import { containerSpec, containerKinds, containerBoxes, liquidMesh, liquidPlane } from '../dist/containers.js';
import { batchOf, transfer, pourGeometry } from '../dist/material-flow.js';
import { stockMass } from '../dist/contact.js';
import { createPhysics } from '../dist/physics.js';
import { createPouring } from '../dist/pouring.js';
import { encodeScene, decodeScene } from '../dist/storage.js';
import { fieldIdentity } from '../dist/metallogenesis.js';
import { density } from '../dist/materials.js';
import { partsOf } from '../dist/physics-geometry.js';
import { deform, materialCoordinate } from '../dist/plasticity.js';

const near=(a,b,tol=1e-7)=>assert.ok(Math.abs(a-b)<tol,`${a} != ${b}`);
function setup(material='iron',temperature=1600,carbon) {
  const w=new Workshop();
  w.scene.items=[];
  const add=kind=>w.run('supply',{kind:'container',container:kind,hold:false});
  const source=add('crucible'),a=add('block'),b=add('rod');
  const id=w.run('supply',{material,temperature,carbon,hold:false});
  const mass=stockMass(byId(w.scene,id)),field=fieldIdentity(byId(w.scene,id));
  w.run('load',{id:source,other:id});
  return {w,source,a,b,mass,id,field};
}
function process(w,id,mode,target=20,options={}) {
  w.run(mode,{id,options:{target,...options}});
  const subject=()=>batchOf(byId(w.scene,id))??byId(w.scene,id);
  for(let i=0;i<3000 && subject().thermal.process;i++)tick(w.scene);
  assert.equal(subject().thermal.process,null);
}
test('five container cavities stay open and mass equals wall and base volume',()=>{
  for(const kind of Object.keys(containerKinds)) {
    const w=new Workshop(),id=w.run('supply',{kind:'container',container:kind,hold:false});
    const item=byId(w.scene,id),spec=containerSpec(kind),boxes=containerBoxes(item);
    assert.equal(boxes.length,5);
    near(boxes.reduce((sum,b)=>sum+b.size.reduce((a,c)=>a*c,1),0)*3,spec.ownMass);
    assert.ok(boxes.every(b=>b.offset.some((v,i)=>Math.abs(v)>b.size[i]/2)));
    near(partsOf(item,new Map()).reduce((sum,p)=>sum+p.mass,0)*1000,spec.ownMass);
    assert.deepEqual(decodeScene(encodeScene(w.scene)),w.scene);
  }
});
test('solid loading melts away old local state and retains its actual provenance',()=>{
  const {w,source,id,field,mass}=setup('copper',20);
  assert.equal(batchOf(byId(w.scene,source)).micro.owner,id);
  process(w,source,'heat',1150);
  const batch=batchOf(byId(w.scene,source));
  assert.equal(batch.thermal.solidFraction,0);
  assert.equal(batch.thermal.coldWork,0);
  assert.equal(batch.plastic,undefined);
  assert.equal(batch.micro.owner,batch.id);
  assert.equal(batch.micro.generation,1);
  assert.equal(batch.flow.sources[0].field,field);
  near(batch.flow.mass,mass);
  decodeScene(encodeScene(w.scene));
});
test('split transfers conserve every source mass and establish independent receiving domains',()=>{
  const {w,source,a,b,mass}=setup();
  w.run('transfer',{id:source,other:a,mass:mass*.31});
  const identity=fieldIdentity(batchOf(byId(w.scene,a)));
  w.run('transfer',{id:source,other:a,mass:mass*.19});
  assert.equal(fieldIdentity(batchOf(byId(w.scene,a))),identity);
  w.run('transfer',{id:source,other:b,mass:mass*.23});
  const batches=[source,a,b].map(id=>batchOf(byId(w.scene,id)));
  near(batches.reduce((s,p)=>s+p.flow.mass,0),mass);
  near(batches.flatMap(p=>p.flow.sources).reduce((s,p)=>s+p.mass,0),mass);
  assert.equal(new Set(batches.map(fieldIdentity)).size,3);
  assert.equal(encodeScene(decodeScene(encodeScene(w.scene))),encodeScene(w.scene));
});
test('same-composition liquid mixing conserves normalized enthalpy and rejects unsupported mixes atomically',()=>{
  const {w,source,a,mass}=setup('copper',1150);
  w.run('transfer',{id:source,other:a,mass:mass/2});
  process(w,source,'heat',1400);
  const initial=[source,a].map(id=>batchOf(byId(w.scene,id))).reduce((s,b)=>s+b.flow.enthalpy,0);
  w.run('transfer',{id:source,other:a,mass:mass/2});
  const target=batchOf(byId(w.scene,a));
  near(target.thermal.temperature,1275);
  near(target.flow.enthalpy,initial);
  const other=w.run('supply',{material:'aluminium',temperature:850,hold:false});
  w.run('load',{id:source,other});
  const before=encodeScene(w.scene);
  assert.throws(()=>w.run('transfer',{id:source,other:a,mass:10}),/相同成分/);
  assert.equal(encodeScene(w.scene),before);
  decodeScene(before);
});
test('full molds bound transfers exactly and retain all unreceived material',()=>{
  const {w,source,a,mass}=setup();
  const target=byId(w.scene,a);
  const id=w.run('supply',{material:'iron',temperature:1600,size:[5,5,4],hold:false});
  w.run('load',{id:a,other:id});
  const before=encodeScene(w.scene);
  assert.throws(()=>w.run('transfer',{id:source,other:a,mass}),/已满/);
  assert.equal(encodeScene(w.scene),before);
  assert.equal(target.container.batches.length,0); // old command snapshot is untouched
  const b=w.run('supply',{kind:'container',container:'tray',hold:false});
  const empty=encodeScene(w.scene);
  assert.throws(()=>w.run('transfer',{id:a,other:b,mass:1000}),/超过/);
  assert.equal(encodeScene(w.scene),empty);
  assert.throws(()=>w.run('transfer',{id:source,other:b,mass:mass+1}),/超过/);
  assert.equal(encodeScene(w.scene),empty);
  w.run('transfer',{id:a,other:b,mass:containerSpec('tray').capacity*density(byId(w.scene,a).container.batches[0].recipe)});
  near(batchOf(byId(w.scene,b)).flow.mass,containerSpec('tray').capacity*density(batchOf(byId(w.scene,b)).recipe));
  near(batchOf(byId(w.scene,a)).flow.mass+batchOf(byId(w.scene,b)).flow.mass,100*density(batchOf(byId(w.scene,b)).recipe));
});
test('many small transfers at the thermal boundary preserve valid history through cooling and reload',()=>{
  const {w,source,a,mass}=setup('iron',1600);
  for(let i=0;i<300;i++) {
    w.run('transfer',{id:source,other:a,mass:mass/600});
    assert.equal(batchOf(byId(w.scene,a)).thermal.temperature,1600);
  }
  near(batchOf(byId(w.scene,a)).flow.mass,mass/2);
  w.restore(decodeScene(encodeScene(w.scene)));
  process(w,a,'slow');
  w.restore(decodeScene(encodeScene(w.scene)));
  near(batchOf(byId(w.scene,a)).flow.mass,mass/2);
});
test('pure iron, copper, aluminium and supported Fe-C recipes complete casting and reload',()=>{
  for(const [material,carbon] of [['iron'],['copper'],['aluminium'],['low'],['medium'],['high'],['medium',4.3]]) {
    // Presets define the supported Fe-C endpoints, including equilibrium-only regions.
    const {w,source,a,b,mass}=setup(material,1600,carbon);
    w.run('transfer',{id:source,other:a,mass:mass*.45});
    w.run('transfer',{id:source,other:b,mass:batchOf(byId(w.scene,source)).flow.mass});
    const fields=[a,b].map(id=>fieldIdentity(batchOf(byId(w.scene,id))));
    process(w,a,'slow');
    process(w,b,'slow',20,{cooling:4});
    const ids=[a,b].map(id=>w.run('demold',{id}));
    const casts=ids.map(id=>byId(w.scene,id));
    near(casts.reduce((s,p)=>s+stockMass(p),0),mass);
    assert.deepEqual(casts.map(fieldIdentity),fields);
    assert.notEqual(casts[0].provenance.batch,casts[1].provenance.batch);
    const first=casts[0];
    w.run('cut',{id:first.id,fraction:.4});
    decodeScene(encodeScene(w.scene));
  }
});
test('partial solids, live heating, unsupported temperatures and premature demold are rejected',()=>{
  const {w,source,a}=setup('iron',20);
  assert.throws(()=>w.run('transfer',{id:source,other:a,mass:20}),/熔清/);
  w.run('heat',{id:source,options:{target:1600}});
  assert.throws(()=>w.run('transfer',{id:source,other:a,mass:20}),/熔清/);
  assert.throws(()=>w.run('heat',{id:source,options:{target:1800}}));
  assert.throws(()=>w.run('demold',{id:source}));
});
test('recasting retains the intervening cutting and heat history in the receiving batch and source ledger',()=>{
  const {w,source,a,b,mass,id}=setup('copper',1150);
  w.run('transfer',{id:source,other:a,mass});
  process(w,a,'slow');
  const cast=w.run('demold',{id:a});
  const child=w.run('cut',{id:cast,fraction:.5});
  process(w,child,'heat',1150);
  w.run('load',{id:source,other:child});
  const grams=batchOf(byId(w.scene,source)).flow.mass;
  w.run('transfer',{id:source,other:b,mass:grams});
  const received=batchOf(byId(w.scene,b));
  assert.equal(received.flow.sources[0].item,id);
  near(received.flow.sources[0].mass,mass/2);
  for(const action of ['切开','加热','缓冷']) {
    assert.ok(received.history.some(event=>event.action===action));
    assert.ok(received.flow.sources[0].history.some(event=>event.action===action));
  }
  decodeScene(encodeScene(w.scene));
});
test('received solid survives copy, collection and recycle with distinct copy identity',()=>{
  const {w,source,a,mass}=setup();
  w.run('transfer',{id:source,other:a,mass:mass/2});
  const field=fieldIdentity(batchOf(byId(w.scene,a)));
  w.run('store',{id:a});
  const clone=w.run('copy',{id:a,hold:false});
  assert.notEqual(fieldIdentity(batchOf(byId(w.scene,clone))),field);
  w.run('recycle',{id:a});
  w.run('undoRecycle');
  assert.equal(fieldIdentity(batchOf(byId(w.scene,a))),field);
  decodeScene(encodeScene(w.scene));
});
test('save commits only material transactions and rejects forged mass or fields',()=>{
  const {w,source,a,mass}=setup();
  w.run('transfer',{id:source,other:a,mass:mass*.35});
  w.scene.pourStream={start:[0,0,0],end:[0,1,0]};
  const saved=encodeScene(w.scene);
  assert.ok(!saved.includes('pourStream'));
  w.restore(decodeScene(saved));
  w.run('transfer',{id:source,other:a,mass:mass*.1});
  near(batchOf(byId(w.scene,a)).flow.mass,mass*.45);
  const broken=JSON.parse(saved);
  broken.scene.items[0].container.batches[0].flow.mass+=10;
  assert.throws(()=>decodeScene(JSON.stringify(broken)));
  const invalid=JSON.parse(saved);
  invalid.scene.items[0].container.batches[0].micro.seed++;
  assert.throws(()=>decodeScene(JSON.stringify(invalid)));
});
test('gravity clipping preserves fill volume and an upward cap for arbitrary tilts',()=>{
  const size=[6,5,5],normal=[0,Math.cos(.9),-Math.sin(.9)];
  near(liquidPlane(size,[0,1,0],.3),-1);
  for(const fraction of [.02,.3,.75,1]) {
    const mesh=liquidMesh(size,normal,fraction);
    let volume=0;
    for(const {points:[a,b,c]} of mesh)
      volume+=(a[0]*(b[1]*c[2]-b[2]*c[1])+a[1]*(b[2]*c[0]-b[0]*c[2])+a[2]*(b[0]*c[1]-b[1]*c[0]))/6;
    near(volume,150*fraction,1e-5);
  }
});
test('actual swept holding aligns and pours, cancel and drop cannot replay transfers',async t=>{
  const {w,source,a,mass}=setup();
  const physics=await createPhysics();
  const pouring=createPouring({getScene:()=>w.scene,physics});
  t.after(()=>physics.dispose());
  w.run('take',{id:source});physics.sync(w.scene);
  pouring.start(source,a);
  for(let i=0;i<240;i++){physics.step(1/60);pouring.step(1/60)}
  const received=batchOf(byId(w.scene,a))?.flow.mass;
  assert.ok(received>1,JSON.stringify(w.scene.items.map(p=>[p.id,p.motion])));
  near(batchOf(byId(w.scene,source)).flow.mass+received,mass);
  assert.ok(pourGeometry(byId(w.scene,source),byId(w.scene,a)));
  pouring.stop();
  for(let i=0;i<30;i++){physics.step(1/60);pouring.step(1/60)}
  near(batchOf(byId(w.scene,a)).flow.mass,received);
  pouring.start(source,a);
  w.run('drop',{id:source});physics.sync(w.scene);
  pouring.step(1/60);
  assert.equal(pouring.active,false);
  near(batchOf(byId(w.scene,a)).flow.mass,received);
});
test('a body falls through the open cavity to its base and load changes preserve wall handles',async t=>{
  const w=new Workshop();w.scene.items=[];
  const id=w.run('supply',{kind:'container',container:'crucible',position:[0,0],hold:false});
  const stock=w.run('supply',{material:'iron',size:[1,1,1],position:[0,0],hold:false});
  byId(w.scene,stock).motion.position[1]=10;
  byId(w.scene,stock).motion.sleeping=false;
  const physics=await createPhysics();t.after(()=>physics.dispose());
  physics.sync(w.scene);
  for(let i=0;i<240;i++)physics.step(1/60);
  near(byId(w.scene,stock).motion.position[1],1.1,.04);
  w.run('load',{id,other:stock});physics.sync(w.scene);
  for(let i=0;i<120;i++)physics.step(1/60);
  near(byId(w.scene,id).motion.position[1],containerSpec('crucible').outer[1]/2,.04);
  assert.ok(byId(w.scene,id).motion.linear.every(Number.isFinite));
});

test('multiple cuts, an independent copy and recasting retain both original source shares across reload',()=>{
  const {w,source,a,b,mass,id}=setup('copper',1150);
  const second=w.run('supply',{material:'copper',temperature:1300,hold:false});
  w.run('load',{id:b,other:second});
  w.run('transfer',{id:source,other:a,mass});
  w.run('transfer',{id:b,other:a,mass:mass/2});
  process(w,a,'slow');
  const cast=w.run('demold',{id:a}),original=byId(w.scene,cast);
  deform(original,{mode:'contact',amount:.08,point:[.4,.5,.5]});
  const field=fieldIdentity(original);
  const first=w.run('cut',{id:cast,fraction:.6});
  const child=w.run('cut',{id:first,fraction:.5});
  const piece=byId(w.scene,child),grams=stockMass(piece);
  assert.equal(fieldIdentity(piece),field);
  assert.deepEqual(piece.domain,[0,.3]);
  assert.equal(materialCoordinate(piece,[0,0,0]).ancestor,materialCoordinate(original,[0,0,0]).ancestor);
  for(const p of w.scene.items.filter(p=>p.provenance)) {
    near(p.provenance.sources[0].mass,stockMass(p)*2/3);
    near(p.provenance.sources[1].mass,stockMass(p)/3);
  }
  w.run('store',{id:child});
  const clone=w.run('copy',{id:child,hold:false});
  assert.notEqual(fieldIdentity(byId(w.scene,clone)),field);
  w.run('recycle',{id:child});w.run('undoRecycle');
  w.restore(decodeScene(encodeScene(w.scene)));
  assert.equal(fieldIdentity(byId(w.scene,child)),field);
  process(w,clone,'heat',1200);
  const remelt=byId(w.scene,clone);
  assert.equal(remelt.micro.generation,1);
  assert.equal(remelt.plastic,undefined);
  w.run('load',{id:source,other:clone});
  w.run('transfer',{id:source,other:a,mass:grams*.4});
  w.restore(decodeScene(encodeScene(w.scene)));
  w.run('transfer',{id:source,other:a,mass:batchOf(byId(w.scene,source)).flow.mass});
  const received=batchOf(byId(w.scene,a));
  assert.notEqual(fieldIdentity(received),field);
  near(received.flow.mass,grams);
  assert.deepEqual(received.flow.sources.map(p=>p.item),[id,second]);
  near(received.flow.sources[0].mass,grams*2/3);
  near(received.flow.sources[1].mass,grams/3);
  decodeScene(encodeScene(w.scene));
});
