import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Workshop, byId, tick} from '../dist/workshop.js';
import {mass,surfaceOffset} from '../dist/contact.js';
import {encodeScene,decodeScene,decodeRecipe,encodeRecipe,saveKey} from '../dist/storage.js';
import {presets,recipe,resistance,constituents,materialVersion} from '../dist/materials.js';

const get=(w,id)=>byId(w.scene,id);
const snapshot=w=>decodeScene(encodeScene(w.scene));
const nearly=(a,b)=>assert.ok(Math.abs(a-b)<1e-8, a+' ≠ '+b);

// Captured from git archive v0.2.0, running its Workshop, tick, encodeScene,
// encodeRecipe, mass and surfaceOffset. The truncated copies used 193 active
// room-temperature steps to roll the original 192-sample history buffer.
const v020=JSON.parse(readFileSync(new URL('./workshop-v020-fixture.json',import.meta.url),'utf8'));
const loadOld = doc => decodeScene(JSON.stringify(doc));
function finishHeat(w,id,mode,target) {
  w.run(mode,{id,options:{target}});
  while(get(w,id).thermal.process) tick(w.scene);
}

test('tagged v0.2.0 hammer, imprint, recipe and active hold survive migration and current round trip',()=>{
  assert.equal(saveKey,'pearlite727.workshop.v2');
  assert.equal(v020.commit,'d232bc2d7af3effa367729e8a952f4b31e882ea5');
  const scene=loadOld(v020.scene), w=new Workshop(scene);
  assert.deepEqual(decodeRecipe(JSON.stringify(v020.recipe)),recipe('medium'));
  const old=v020.scene.scene;
  assert.equal(scene.held,old.held);
  for(const src of old.items) {
    const dst=get(w,src.id);
    const {thermal,recipe:mix,motion,micro,...geometry}=dst;
    const {thermal:prior,recipe:oldMix,...oldGeometry}=src;
    assert.deepEqual(geometry,oldGeometry);
    const height=src.size?.[1]??Math.max(...src.parts.map(id=>old.items.find(p=>p.id===id).size[1]));
    assert.deepEqual(motion,{position:[src.position[0],height/2,src.position[1]],rotation:[0,0,0,1],
      linear:[0,0,0],angular:[0,0,0],sleeping:src.id!==old.held});
    if(prior) {
      assert.equal(micro.initialization,'legacy-unknown');
      assert.deepEqual(mix,{...oldMix,version:materialVersion});
      assert.deepEqual(thermal,{...prior,version:materialVersion,temperProgress:thermal.temperProgress,
        legacyTemperProgress:thermal.legacyTemperProgress});
    }
  }
  nearly(mass(scene,get(w,scene.held)),v020.hammerMass);
  nearly(mass(scene,get(w,'p2')),v020.targetMass);
  nearly(surfaceOffset(get(w,'p2'),.45,.55),v020.offset);
  assert.deepEqual(snapshot(w),scene);
  const head=get(w,'p1'), copy=get(w,'p4');
  assert.equal(head.thermal.legacyTemperProgress,null);
  assert.ok(head.thermal.temperProgress>0 && head.thermal.temperProgress<1);
  assert.equal(copy.thermal.legacyTemperProgress,1);
  assert.equal(copy.thermal.temperProgress,0);
  nearly(resistance(copy),1.70);
  assert.match(constituents(copy)[0].name,/旧版进度/);
  const control=new Workshop();
  finishHeat(control,'p1','heat',850);finishHeat(control,'p1','quench',20);
  finishHeat(control,'p1','temper',500);
  finishHeat(control,'p1','temper',350);
  while(head.thermal.process) tick(scene);
  nearly(head.thermal.temperProgress,get(control,'p1').thermal.temperProgress);
  w.run('strike',{id:'p2',u:.8,v:.25});
  assert.equal(get(w,'p2').marks.length,2);
  finishHeat(w,'p4','temper',650);
  assert.ok(resistance(get(w,'p4'))<1.70);
  finishHeat(w,'p4','heat',850);
  assert.equal(get(w,'p4').thermal.legacyTemperProgress,null);
  assert.deepEqual(snapshot(w),w.scene);
});

test('old partial tempering still named martensite preserves history and has a matching section and contact response',()=>{
  for (const [doc,truncated] of [[v020.partial,false],[v020.partialTruncated,true]]) {
    const old=doc.scene.items[0].thermal;
    assert.equal(old.structure,'martensite');
    assert.ok(old.temperProgress>0 && old.temperProgress<1);
    const w=new Workshop(loadOld(doc)), item=get(w,'p1');
    assert.deepEqual(item.thermal.history,old.history);
    assert.equal(item.thermal.structure,old.structure);
    assert.equal(item.thermal.legacyTemperProgress,truncated ? old.temperProgress : null);
    const reduction=truncated ? .8*old.temperProgress : .005; // one step at 350°C
    nearly(resistance(item),2.5-reduction);
    const shown=constituents(item)[0];
    assert.equal(shown.id,'tempered');
    assert.equal(shown.temperBand,Math.max(1,Math.round(reduction*16)));
    assert.equal(shown.name.includes('旧版进度'),truncated);
    assert.deepEqual(snapshot(w),w.scene);
    finishHeat(w,'p1','temper',350);
    assert.ok(resistance(get(w,'p1'))<2.5-reduction);
    assert.deepEqual(snapshot(w),w.scene);
  }
});

test('archive versions, reconstructed treatment and hold coordinates are checked before restore',()=>{
  const good=encodeScene(loadOld(v020.scene));
  for(const edit of [
    d=>{d.scene.modelVersion='workshop-1'}, d=>{d.scene.version=2},
    d=>{d.scene.items[0].recipe.version='reforge-materials-1'},
    d=>{d.scene.items[0].thermal.version='reforge-materials-1'},
    d=>{d.scene.items[0].thermal.temperProgress=.02},
    d=>{d.scene.items[0].thermal.process.hold=24},
    d=>{d.scene.items[1].thermal.legacyTemperProgress=.5},
  ]) {
    const bad=JSON.parse(good);edit(bad);
    assert.throws(()=>decodeScene(JSON.stringify(bad)));
  }
  const mixed=structuredClone(v020.recipe);mixed.recipe.version=materialVersion;
  assert.throws(()=>decodeRecipe(JSON.stringify(mixed)));
  const wrong=structuredClone(v020.scene);wrong.scene.items[0].thermal.version=materialVersion;
  assert.throws(()=>loadOld(wrong));
});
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
