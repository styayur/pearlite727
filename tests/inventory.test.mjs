import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Workshop, applyCommand, freshScene, byId, shapes, activeLimit, collectionLimit,
  inventoryUsage, tick, sceneVersion, modelVersion} from '../dist/workshop.js';
import {encodeScene, decodeScene, encodeRecipe, decodeRecipe} from '../dist/storage.js';
import {presets} from '../dist/materials.js';
import {stockMass} from '../dist/contact.js';

const load=s=>decodeScene(encodeScene(s));
const supply=(scene,p)=>byId(scene,applyCommand(scene,'supply',p));

test('each catalog pickup has fresh state, a clear footprint and a single held root',()=>{
  const s=freshScene();
  for(const preset of presets) {
    const a=supply(s,{material:preset.id}),b=supply(s,{material:preset.id});
    assert.equal(s.held,b.id);assert.notEqual(a.id,b.id);assert.notEqual(a.seed,b.seed);
    assert.notEqual(a.recipe,b.recipe);assert.notEqual(a.thermal.history,b.thermal.history);
    assert.notEqual(a.history,b.history);assert.deepEqual(a.marks,[]);
    assert.ok(Math.abs(a.position[0]-b.position[0])>a.size[0] || Math.abs(a.position[1]-b.position[1])>a.size[2]);
  }
  for(const [shape,size] of Object.entries(shapes)) assert.deepEqual(supply(s,{shape}).size,size);
  const hammer=supply(s,{kind:'hammer'});
  assert.equal(hammer.parts.length,2);
  for(const id of hammer.parts) assert.equal(byId(s,id).parent,hammer.id);
  applyCommand(s,'strike',{id:'p2',u:.5,v:.5});
  assert.equal(byId(s,'p2').marks[0].tool,'hammer');
  supply(s,{kind:'punch'});applyCommand(s,'strike',{id:'p2',u:.1,v:.1});
  assert.equal(byId(s,'p2').marks[1].tool,'punch');
  assert.deepEqual(load(s),s);
});

test('a configured recipe survives export and preheats each independent piece through the model',()=>{
  const s=freshScene(), spec={material:'medium',carbon:.51,shape:'sheet',size:[5,.5,3],temperature:700,remember:true};
  const a=supply(s,spec);assert.equal(s.recipes.length,1);
  const restored=load(s),b=supply(restored,{...restored.recipes[0],remember:true});
  assert.equal(restored.recipes.length,1);
  assert.equal(a.thermal.temperature,700);assert.equal(b.recipe.carbon,.51);
  assert.deepEqual(b.size,spec.size);assert.deepEqual(b.thermal.history,a.thermal.history);
  assert.equal(b.thermal.history[0].T,20);assert.equal(b.thermal.process,null);
  const snapshot=structuredClone(restored);
  for(const bad of [{carbon:NaN},{size:[1,2,0]},{temperature:1601},{position:[Infinity,0]}]) {
    assert.throws(()=>supply(restored,{...spec,...bad}));assert.deepEqual(restored,snapshot);
  }
  applyCommand(restored,'forgetRecipe',{recipe:restored.recipes[0]});
  assert.deepEqual(restored.recipes,[]);assert.equal(byId(restored,b.id).thermal.temperature,700);
});

test('stored parts retain active treatment, identity and history; a collected copy has independent descendants',()=>{
  const w=new Workshop(),run=(a,p)=>w.run(a,p),get=id=>byId(w.scene,id);
  const id=run('supply',{kind:'hammer'}),[head,handle]=get(id).parts;
  run('strike',{id:'p2',u:.4,v:.4});run('heat',{id:head,options:{target:550}});
  tick(w.scene);run('store',{id});
  const original=[id,head,handle].map(key=>structuredClone(get(key)));
  const copy=run('copy',{id,hold:true});
  assert.equal(w.scene.held,copy);assert.equal(get(id).stored,true);assert.equal(get(copy).stored,false);
  const [h,g]=get(copy).parts;
  for(const [o,c] of [[head,h],[handle,g]]) {
    assert.notEqual(o,c);assert.equal(get(c).origin,o);assert.equal(get(c).parent,copy);
    assert.deepEqual(get(o).thermal,get(c).thermal);assert.notEqual(get(o).thermal,get(c).thermal);
    assert.deepEqual(get(c).history.slice(0,-1),get(o).history);
  }
  tick(w.scene);assert.ok(get(h).thermal.temperature>get(head).thermal.temperature);
  assert.deepEqual([id,head,handle].map(get),original);
  assert.equal(run('retrieve',{id,hold:true}),id);assert.equal(w.scene.held,id);
  assert.deepEqual(get(head),original[1]);assert.deepEqual(get(handle),original[2]);
  assert.deepEqual(load(w.scene),w.scene);
});

test('active root and stored entity budgets are independent and failures leave direct commands intact',()=>{
  const s=freshScene(),stock=byId(s,'p1'),tool=supply(s,{kind:'hammer'});
  const saved=supply(s,{kind:'hammer'});applyCommand(s,'store',{id:saved.id});
  while(inventoryUsage(s).active<activeLimit) supply(s,{position:[30,30],hold:false});
  const before=structuredClone(s);
  for(const [cmd,p] of [['create',{material:'iron',shape:'block',position:[0,0]}],
    ['supply',{kind:'hammer'}],['cut',{id:stock.id,fraction:.5}],['copy',{id:saved.id}],
    ['retrieve',{id:saved.id}],['disassemble',{id:tool.id}]]) {
    assert.throws(()=>applyCommand(s,cmd,p),/收起/);assert.deepEqual(s,before);
  }
  applyCommand(s,'store',{id:stock.id});
  assert.equal(applyCommand(s,'retrieve',{id:saved.id}),saved.id);
  assert.deepEqual(inventoryUsage(s),{active:activeLimit,stored:1});
  const invalid=structuredClone(s);byId(invalid,stock.id).stored=false;
  assert.throws(()=>load(invalid));
  const c=freshScene();
  while(inventoryUsage(c).stored<collectionLimit-1) {
    const p=supply(c,{});applyCommand(c,'store',{id:p.id});
  }
  const big=supply(c,{kind:'hammer'}),full=structuredClone(c);
  assert.throws(()=>applyCommand(c,'store',{id:big.id}),/收藏空间/);
  assert.deepEqual(c,full);
  applyCommand(c,'store',{id:'p1'});assert.equal(inventoryUsage(c).stored,collectionLimit);
  assert.deepEqual(load(c),c);
});

// Generated with Workshop, tick, encodeRecipe and encodeScene from git archive v0.2.1.
// Baseline actions: assemble p1/p3, take, strike p2, cut 60%, store left piece,
// heat head to 850, quench to 20, temper to 500 for 22 ticks.
test('genuine v0.2.1 save preserves every prior item field and resumes held and stored state',()=>{
  const fixture=JSON.parse(readFileSync(new URL('./workshop-v021-fixture.json',import.meta.url),'utf8'));
  assert.equal(fixture.commit,'000102cd61d1bc174a7ace42f4203679fcbd096a');
  const s=decodeScene(JSON.stringify(fixture.scene)), old=fixture.scene.scene;
  assert.equal(s.version,sceneVersion);assert.equal(s.modelVersion,modelVersion);
  assert.equal(s.held,old.held);assert.equal(s.next,old.next);
  assert.deepEqual(decodeRecipe(encodeRecipe(decodeRecipe(JSON.stringify(fixture.recipe)))),fixture.recipe.recipe);
  for(const original of old.items) {
    const {motion,micro,...rest}=byId(s,original.id);assert.deepEqual(rest,original);
    if(original.thermal)assert.equal(micro.initialization,'legacy-unknown');
    assert.deepEqual([motion.position[0],motion.position[2]],original.position);
    assert.deepEqual(motion.rotation,[0,0,0,1]);assert.deepEqual(motion.linear,[0,0,0]);
    assert.deepEqual(motion.angular,[0,0,0]);assert.equal(motion.sleeping,original.id!==s.held);
  }
  assert.ok(s.items.some(p=>p.stored && p.marks.length && p.origin==='p2'));
  assert.ok(byId(s,'p1').thermal.temperProgress>0);
  const other=load(s);tick(s);tick(other);assert.deepEqual(s,other);
});

test('v4 restores a moving body and rejects malformed common motion even on a mounted or stored part',()=>{
  const s=freshScene(),tool=supply(s,{kind:'hammer'}),part=byId(s,tool.parts[1]);
  applyCommand(s,'store',{id:tool.id});
  const moving=byId(s,'p1');
  moving.motion={position:[4,7,-2],rotation:[0,Math.SQRT1_2,0,Math.SQRT1_2],
    linear:[2,-3,4],angular:[1,.25,-1],sleeping:false};
  const loaded=load(s);assert.deepEqual(byId(loaded,'p1').motion,moving.motion);
  assert.deepEqual(byId(loaded,'p1').position,[4,-2]);assert.deepEqual(load(loaded),loaded);
  for(const [key,value] of [['rotation',[0,0,0,0]],['rotation',[0,0,.9,1]],['position',[1,2]],['position',[1e10,0,0]],
    ['linear',[1,2,'3']],['angular',[0,null,0]],['sleeping',0]]) {
    const bad=structuredClone(s);byId(bad,part.id).motion[key]=value;assert.throws(()=>load(bad));
  }
  const bad=structuredClone(s);delete byId(bad,part.id).motion;assert.throws(()=>load(bad));
});

test('casting a configured molten batch keeps its ID, conserved mass and reloadable cooling process',()=>{
  const w=new Workshop(),id=w.run('supply',{material:'copper',size:[4,2,3],temperature:1200});
  const get=()=>byId(w.scene,id), mass=stockMass(get());
  assert.equal(w.run('cast',{id,mold:'sheet'}),id);assert.equal(w.scene.held,null);
  assert.ok(Math.abs(stockMass(get())-mass)<1e-9);assert.deepEqual(get().size,[8,.5,6]);
  assert.deepEqual(get().motion.position,[get().position[0],.25,get().position[1]]);
  assert.equal(get().thermal.process.mode,'slow');assert.equal(get().history.at(-1).action,'浇铸');
  const restored=load(w.scene);
  while(get().thermal.process) {tick(w.scene);tick(restored)}
  assert.equal(get().thermal.solidFraction,1);assert.deepEqual(load(restored),w.scene);
});

test('recycle restores the original tree across intervening actions without rewinding other work',()=>{
  const w=new Workshop(),hammer=w.run('supply',{kind:'hammer'});
  const [head,handle]=byId(w.scene,hammer).parts;
  w.run('heat',{id:head,options:{target:640}});tick(w.scene);
  w.run('strike',{id:'p2',u:.4,v:.5});w.run('section',{id:handle});
  const original=structuredClone(w.scene.items.filter(p=>p.parent===hammer || p.id===hammer));
  assert.throws(()=>w.run('recycle',{id:head}));
  w.run('recycle',{id:hammer});assert.equal(w.scene.section,null);assert.equal(w.scene.held,null);
  const other=w.run('supply',{shape:'sheet'});
  assert.equal(w.run('undoRecycle'),hammer);assert.equal(w.scene.held,other);
  for(const item of original) assert.deepEqual(byId(w.scene,item.id),item);
  assert.equal(byId(w.scene,'p2').marks.length,1);assert.deepEqual(load(w.scene),w.scene);
  w.run('store',{id:hammer});w.run('recycle',{id:hammer});
  w.run('undoRecycle');assert.equal(inventoryUsage(w.scene).stored,3);
  assert.throws(()=>w.run('undoRecycle'));
  w.run('recycle',{id:hammer});w.restore(freshScene());assert.throws(()=>w.run('undoRecycle'));
});

test('full bench can recycle and supply, and failed recovery keeps the last recycled original',()=>{
  const w=new Workshop();
  while(inventoryUsage(w.scene).active<activeLimit) supply(w.scene,{position:[24,24],hold:false});
  w.run('recycle',{id:'p1'});const next=w.run('supply',{position:[24,24]});
  const before=w.scene;assert.throws(()=>w.run('undoRecycle'),/回收/);assert.equal(w.scene,before);
  w.run('store',{id:next});w.run('undoRecycle');assert.ok(byId(w.scene,'p1'));
  assert.deepEqual(inventoryUsage(w.scene),{active:64,stored:1});
});
