import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Workshop, byId, tick } from '../dist/workshop.js';
import { batchOf, transfer, elementMasses, available } from '../dist/material-flow.js';
import { density, recipe } from '../dist/materials.js';
import { stockMass } from '../dist/contact.js';
import { fieldIdentity } from '../dist/metallogenesis.js';
import { encodeScene, decodeScene } from '../dist/storage.js';
import { deform } from '../dist/plasticity.js';

const data=JSON.parse(readFileSync(new URL('./fixtures/alloying.json',import.meta.url)));
const near=(a,b,t=1e-7)=>assert.ok(Math.abs(a-b)<t,`${a} != ${b}`);
function setup() {
  const w=new Workshop();w.scene.items=[];
  const container=kind=>w.run('supply',{kind:'container',container:kind??'crucible',hold:false});
  const batch=id=>batchOf(byId(w.scene,id));
  function stock(id,c,m,T=1600) {
    const vessel=container();
    const item=w.run('supply',{material:id,carbon:c,mass:m,temperature:T,hold:false});
    w.run('load',{id:vessel,other:item});
    return vessel;
  }
  return {w,container,batch,stock};
}
function process(w,id,mode,target=20) {
  w.run(mode,{id,options:{target}});
  const subject=()=>batchOf(byId(w.scene,id))??byId(w.scene,id);
  for(let i=0;i<3000&&subject().thermal.process;i++)tick(w.scene);
  assert.equal(subject().thermal.process,null);
}
for(const row of data.cases)test('analytical Fe-C dataset '+row.name,()=>{
  const {w,stock,batch,container}=setup(),target=container();
  const ids=row.inputs.map(input=>stock(...input));
  for(const id of ids)w.run('transfer',{id,other:target,mass:batch(id).flow.mass});
  const mixed=batch(target),elements=elementMasses(mixed.recipe,mixed.flow.mass);
  near(mixed.flow.mass,row.mass);near(mixed.recipe.carbon,row.carbon,1e-10);
  near(elements.carbon,row.carbonMass);near(elements.iron,row.ironMass);
  near(mixed.flow.enthalpy,row.enthalpy,1e-6);near(mixed.thermal.temperature,row.temperature);
  near(mixed.size.reduce((a,b)=>a*b,1)*density(mixed.recipe),row.mass);
  assert.equal(mixed.recipe.id,'alloy');
  assert.equal(mixed.flow.alloy.version,'alloying-1');
  assert.equal(mixed.flow.sources.length,2);
  assert.ok(mixed.flow.sources.every(p=>p.thermalHistory.at(-1).solidFraction===0));
  assert.equal(encodeScene(decodeScene(encodeScene(w.scene))),encodeScene(w.scene));
});
test('continuous injection keeps receiving identity and conserves each source through split and reload',()=>{
  const {w,stock,batch,container}=setup(),a=stock('low',.18,150),b=stock('high',.9,90),target=container();
  w.run('transfer',{id:a,other:target,mass:batch(a).flow.mass});
  const identity=fieldIdentity(batch(target));
  for(let i=0;i<180;i++) {
    w.run('transfer',{id:b,other:target,mass:Math.min(.5,batch(b).flow.mass)});
    assert.equal(fieldIdentity(batch(target)),identity);
  }
  near(batch(target).recipe.carbon,.45,1e-10);
  const mold=container('rod'),second=container('block');
  w.run('transfer',{id:target,other:mold,mass:100});
  w.run('transfer',{id:target,other:second,mass:batch(target).flow.mass});
  assert.notEqual(fieldIdentity(batch(mold)),fieldIdentity(batch(second)));
  for(const id of [mold,second]) {
    const b=batch(id);near(b.flow.sources[0].mass/b.flow.mass,150/240);
    near(b.flow.sources[1].mass/b.flow.mass,90/240);
  }
  assert.equal(encodeScene(decodeScene(encodeScene(w.scene))),encodeScene(w.scene));
});
test('new alloy retains the supported quench route, cutting, copying, recycling and remelting provenance',()=>{
  const {w,stock,batch,container}=setup(),a=stock('low',.18,150),b=stock('high',.9,90),mold=container('block');
  for(const id of [a,b])w.run('transfer',{id,other:mold,mass:batch(id).flow.mass});
  process(w,mold,'slow');
  const cast=w.run('demold',{id:mold});
  process(w,cast,'heat',850);assert.equal(byId(w.scene,cast).thermal.structure,'austenite');
  process(w,cast,'quench');assert.equal(byId(w.scene,cast).thermal.structure,'martensite');
  process(w,cast,'temper',500);assert.equal(byId(w.scene,cast).thermal.structure,'tempered');
  deform(byId(w.scene,cast),{mode:'press',amount:.12});
  const cut=w.run('cut',{id:cast,fraction:.4});
  const sibling=w.scene.items.find(p=>p.origin===cast && p.id!==cut).id;
  const clone=w.run('copy',{id:cut});
  assert.notEqual(fieldIdentity(byId(w.scene,cut)),fieldIdentity(byId(w.scene,clone)));
  w.run('recycle',{id:clone});w.run('undoRecycle',{});
  w.restore(decodeScene(encodeScene(w.scene)));
  for(const id of [sibling,cut]) {
    process(w,id,'heat',1600);
    w.run('load',{id:a,other:id});
    w.run('transfer',{id:a,other:mold,mass:batch(a).flow.mass});
  }
  near(batch(mold).flow.mass,240);
  near(batch(mold).recipe.carbon,.45);
  assert.equal(batch(mold).thermal.coldWork,0);
  assert.equal(batch(mold).thermal.temperProgress,0);
  assert.equal(batch(mold).plastic,undefined);
  assert.equal(encodeScene(decodeScene(encodeScene(w.scene))),encodeScene(w.scene));
});
test('null carbon cannot enter Fe-C and density expansion or unsupported liquid states reject atomically',()=>{
  const {w,stock,batch}=setup();
  const iron=stock('iron',0,1175),high=stock('high',.9,30);
  assert.ok(available(byId(w.scene,iron),batch(high).recipe)<0);
  let before=encodeScene(w.scene);
  assert.throws(()=>transfer(w.scene,byId(w.scene,high),byId(w.scene,iron),1),/已满/);
  assert.equal(encodeScene(w.scene),before);
  for(const material of ['copper','aluminium']) {
    const id=stock(material,null,30);
    before=encodeScene(w.scene);
    assert.throws(()=>transfer(w.scene,byId(w.scene,id),byId(w.scene,high),1),/相同成分/);
    assert.equal(encodeScene(w.scene),before);
    assert.equal(elementMasses(recipe(material),30),null);
  }
  const eutectic=stock('medium',4.3,100,1200);
  const carbonRich=stock('medium',6.67,100);
  before=encodeScene(w.scene);
  // A mixture above the new CD liquidus is transferable.
  transfer(w.scene,byId(w.scene,carbonRich),byId(w.scene,eutectic),10);
  assert.equal(batch(eutectic).thermal.solidFraction,0);
  assert.equal(encodeScene(decodeScene(encodeScene(w.scene))),encodeScene(w.scene));
  // Two liquid charges spanning the eutectic can still mix below the
  // left liquidus at the low-carbon end (AB and BC have different slopes).
  const lean=stock('iron',0,100,1540), rich=stock('high',4.3,100,1148);
  before=encodeScene(w.scene);
  assert.throws(()=>transfer(w.scene,byId(w.scene,rich),byId(w.scene,lean),15),/相区/);
  assert.equal(encodeScene(w.scene),before);
});
test('old ledgers retain unknown mixing metadata and forged composition cannot survive a reload',()=>{
  const {w,stock,batch}=setup(),id=stock('low',.18,150);
  delete batch(id).flow.sources[0].thermalHistory;
  const restored=decodeScene(encodeScene(w.scene));
  assert.equal(batchOf(byId(restored,id)).flow.alloy,undefined);
  assert.equal(batchOf(byId(restored,id)).flow.sources[0].thermalHistory,undefined);
  batch(id).flow.sources[0].recipe=recipe('high');
  assert.throws(()=>decodeScene(encodeScene(w.scene)),/成分/);
});
test('mixing preserves distinct original thermal histories and records receiving stages without inventing legacy history',()=>{
  const {w,stock,batch,container}=setup();
  const a=stock('low',.18,150,1600),b=stock('high',.9,90,1550),target=container();
  const original=batch(b).flow.sources[0].thermalHistory;
  const originalField=fieldIdentity(batch(b));
  delete batch(a).flow.sources[0].thermalHistory;
  w.run('transfer',{id:a,other:target,mass:150});
  for(let i=0;i<90;i++)w.run('transfer',{id:b,other:target,mass:1});
  const sources=batch(target).flow.sources;
  assert.equal(sources[0].thermalHistory,undefined);
  assert.deepEqual(sources[1].thermalHistory,original);
  assert.equal(sources[1].thermalHistory.at(-1).T,1550);
  assert.equal(sources[1].thermalStages.find(stage=>stage.field===originalField).history.at(-1).T,1550);
  assert.ok(sources.every(p=>p.thermalStages.length<=2));
  // Two branches from the same original contributions must retain both
  // receiving histories when their masses are recombined under one source key.
  w.run('transfer',{id:target,other:a,mass:100});
  w.run('transfer',{id:target,other:b,mass:batch(target).flow.mass});
  const branchFields=[fieldIdentity(batch(a)),fieldIdentity(batch(b))];
  for(const id of [a,b])w.run('transfer',{id,other:target,mass:batch(id).flow.mass});
  near(batch(target).flow.mass,240);
  for(const contribution of batch(target).flow.sources) {
    assert.ok(branchFields.every(field=>contribution.thermalStages.some(stage=>stage.field===field)));
  }
  assert.deepEqual(batch(target).flow.sources[1].thermalHistory,original);
  assert.equal(encodeScene(decodeScene(encodeScene(w.scene))),encodeScene(w.scene));
});
test('mass-based supply is authoritative and invalid dimensions do not consume identities',()=>{
  const {w}=setup();
  for(const id of ['iron','low','copper','aluminium']) {
    const item=w.run('supply',{material:id,mass:150,hold:false});
    near(stockMass(byId(w.scene,item)),150);
  }
  const before=encodeScene(w.scene);
  assert.throws(()=>w.run('supply',{material:'iron',mass:.0001}));
  assert.equal(encodeScene(w.scene),before);
});
