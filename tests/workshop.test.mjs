import test from 'node:test';
import assert from 'node:assert/strict';
import {Workshop, byId, tick} from '../dist/workshop.js';
import {mass,surfaceOffset} from '../dist/contact.js';
import {encodeScene,decodeScene,decodeRecipe,encodeRecipe} from '../dist/storage.js';
import {presets,recipe} from '../dist/materials.js';

const get=(w,id)=>byId(w.scene,id);
const snapshot=w=>decodeScene(encodeScene(w.scene));
const nearly=(a,b)=>assert.ok(Math.abs(a-b)<1e-8, a+' ≠ '+b);
function build() {
  const w=new Workshop(), id=w.run('assemble',{id:'p1',other:'p3'});
  w.run('take',{id});
  w.run('strike',{id:'p2',u:.045,v:.14});
  return [w,id];
}
test('same contact is reproducible, bounded and reversible with both parts attached',()=>{
  const [w,id]=build(),[other]=build();
  assert.deepEqual(snapshot(w),other.scene);
  const tool=get(w,id),target=get(w,'p2');
  nearly(mass(w.scene,tool),tool.parts.reduce((sum,p)=>sum+mass(w.scene,get(w,p)),0));
  assert.ok(surfaceOffset(target,.045,.14)<0);
  assert.ok(target.thermal.coldWork>0);
  assert.equal(get(w,'p1').history.at(-1).action,'工具接触');
  const saved=structuredClone(w.scene);
  assert.throws(()=>w.run('strike',{id:'p2',u:NaN,v:.5}));
  assert.deepEqual(w.scene,saved);
  w.undo();assert.equal(get(w,'p2').marks.length,0);assert.equal(w.scene.held,id);
});
test('section leaves physical state intact; cutting through a dent partitions its surface and mass',()=>{
  const [w]=build(),before=structuredClone(get(w,'p2')),m=mass(w.scene,before);
  w.run('section',{id:'p2'});assert.deepEqual(get(w,'p2'),before);
  w.run('cut',{id:'p2',fraction:.12});
  const parts=w.scene.items.filter(p=>p.origin==='p2');
  assert.equal(parts.length,2);assert.notEqual(parts[0].id,parts[1].id);
  nearly(parts.reduce((sum,p)=>sum+mass(w.scene,p),0),m);
  for(const [i,part] of parts.entries()) for(const u of [0,.1,.5,1]) {
    const src=i?.12+.88*u:.12*u;
    nearly(surfaceOffset(part,u,.14),surfaceOffset(before,src,.14));
  }
  assert.deepEqual(snapshot(w),w.scene);
  w.undo();assert.deepEqual(get(w,'p2'),before);
});
test('assembly copy, part replacement, storage and disassembly keep independent records',()=>{
  const [w,tool]=build(),copy=w.run('copy',{id:tool});
  const parts=get(w,copy).parts;
  assert.ok(!parts.some(id=>get(w,tool).parts.includes(id)));
  w.run('replace',{id:tool,index:0,other:'p2'});assert.equal(get(w,'p1').parent,null);
  w.run('store',{id:copy}); w.run('retrieve',{id:copy,position:[1,2]});
  w.run('disassemble',{id:copy});
  for(const id of parts)assert.equal(get(w,id).parent,null);
  assert.deepEqual(snapshot(w),w.scene);
  const bad=structuredClone(w.scene);get({scene:bad},tool).parts[0]=tool;
  assert.throws(()=>decodeScene(encodeScene(bad)));
  assert.throws(()=>decodeScene('{"application":"PearLite727","version":"0.1.0"}'),/v0.1/);
});
test('all material recipes round trip; pause and a saved active thermal process resume deterministically',()=>{
  for(const p of presets) {
    const mix=recipe(p.id);assert.deepEqual(decodeRecipe(encodeRecipe(mix)),mix);
  }
  const w=new Workshop();
  w.run('heat',{id:'p1',options:{target:850}});tick(w.scene);
  w.run('time',{paused:true});const pause=structuredClone(w.scene);
  tick(w.scene);assert.deepEqual(w.scene,pause);w.run('time',{paused:false});
  const loaded=snapshot(w);
  for(let t=0;t<50;t++){tick(w.scene);tick(loaded)}
  assert.deepEqual(loaded,w.scene);assert.equal(get(w,'p1').thermal.temperature,850);
});
