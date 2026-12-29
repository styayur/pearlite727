import test from 'node:test';
import assert from 'node:assert/strict';
import {Workshop,byId} from '../dist/workshop.js';
import {stockMass} from '../dist/contact.js';
import {encodeScene,decodeScene} from '../dist/storage.js';
import {defaults,simulate} from '../dist/engineering.js';
import {checkBook,notes,recordLimit} from '../dist/dossier.js';
import {mechanisms,reference,replay,exportReport,makeReport} from '../dist/dossier-report.js';
import dictionary from '../dist/dossier-text.json' with {type:'json'};

const time='2026-12-29T00:00:00.000Z';
function design(world,id='shaft',detached=false){
  const source=detached?null:structuredClone(world.scene.items[0]);
  const params=defaults(id,source);
  return {time,id,source,params,operations:simulate(id,params,source).operations};
}
const reload=scene=>decodeScene(encodeScene(scene));
test('isolated workpiece route commits as one reversible action without heating another specimen',()=>{
  const world=new Workshop();
  world.run('heat',{id:'p2',target:500});
  const before=structuredClone(world.scene),route=design(world);
  assert.deepEqual(route.operations.map(x=>x.op),['forge','harden','temper']);
  assert.deepEqual(world.scene,before);
  world.run('applyRoute',route);
  const after=structuredClone(world.scene);
  assert.equal(after.items[0].thermal.structure,'tempered');
  assert.deepEqual(after.items[1],before.items[1]);
  assert.equal(stockMass(after.items[0]),stockMass(before.items[0]));
  assert.deepEqual(after.casebook.runs[0].source,before.items[0]);
  assert.deepEqual(reload(after),after);
  world.undo();assert.deepEqual(world.scene,before);
  world.redo();assert.deepEqual(world.scene,after);
  assert.throws(()=>world.run('applyRoute',route));
  assert.deepEqual(world.scene,after);
  world.undo();world.run('checkpoint',{id:'p1'});
  assert.throws(()=>world.redo());
});
test('a rejected late operation and a stale specimen leave all earlier steps uncommitted',()=>{
  const w=new Workshop(),run=design(w);
  const original=encodeScene(w.scene);
  assert.throws(()=>w.run('applyRoute',{...run,operations:[...run.operations,{op:'trim',effort:.6}]}));
  assert.equal(encodeScene(w.scene),original);
  assert.equal(w.previous,null);
  w.run('craft',{op:'roll',id:'p1',effort:.5});
  const changed=encodeScene(w.scene);
  assert.throws(()=>w.run('applyRoute',run));
  assert.equal(encodeScene(w.scene),changed);
});
test('review R2: archived inputs cannot claim an incompatible or unexecuted route',()=>{
  const w=new Workshop(),run=design(w);
  assert.throws(()=>w.run('archive',{...run,committed:true}));
  assert.throws(()=>w.run('applyRoute',{...run,operations:[{op:'anneal',effort:.5}]}));
  assert.equal(w.scene.casebook,undefined);
  w.run('applyRoute',run);
  for(const update of [{route:[]},{torque:400}]){
    const scene=structuredClone(w.scene);
    Object.assign(scene.casebook.runs[0].params,update);
    assert.throws(()=>reload(scene));
  }
  w.scene.casebook.next=999999999;
  assert.throws(()=>w.run('archive',run));
  assert.equal(reload(w.scene).casebook.next,999999999);
});
test('two cuts preserve the entire material lineage and independently calculated g of Fe and carbon',()=>{
  const w=new Workshop(),initial=5*2.8*3.4*7.8;
  const a=w.run('cut',{id:'p1',fraction:.4});
  const b=w.run('cut',{id:a,fraction:.5});
  const restored=reload(w.scene),p=byId(restored,b);
  assert.deepEqual(p.lineage,['p1',a]);
  assert.ok(Math.abs(stockMass(p)-initial*.2)<1e-9);
  const children=restored.items.filter(x=>x.lineage?.includes('p1'));
  for(const frac of [.0045,.9955]){
    const sum=children.reduce((v,x)=>v+stockMass(x)*(frac<.5?x.recipe.carbon/100:1-x.recipe.carbon/100),0);
    assert.ok(Math.abs(sum-frac*initial)<1e-8);
  }
  p.lineage.reverse();
  assert.throws(()=>reload(restored));
});
test('optional journal migration, detached archive and invalid case inputs never trust saved results',()=>{
  const w=new Workshop();
  assert.ok(!Object.hasOwn(reload(w.scene),'casebook'));
  const route=design(w);
  w.run('archive',route);w.run('checkpoint',{id:'p1'});
  route.params.seed=1;
  const good=reload(w.scene),record=good.casebook.runs[0];
  assert.equal(record.params.seed,727);
  for(const corrupt of [
    x=>x.params.seed=0,x=>x.params.route.push('execute'),x=>x.params.unknown='x',
    x=>x.svg='<foreignObject/>',x=>x.model='older',x=>x.time='today',
    x=>x.source.size[0]=-2,x=>x.source.recipe.density=999,x=>x.source.thermal.temperature=9999,
    x=>x.source.parent='p9',x=>x.memo.name='x'.repeat(1201),x=>x.serial=8,x=>x.memo.error={}
  ]){
    const bad=structuredClone(good);corrupt(bad.casebook.runs[0]);
    assert.throws(()=>reload(bad),String(corrupt));
  }
  const copy=structuredClone(record);
  assert.deepEqual(replay(copy),replay(record));
  for(let i=1;i<recordLimit;i++) w.run('archive',design(w,'base',true));
  checkBook(w.scene.casebook);
  assert.throws(()=>w.run('archive',design(w,'gear',true)));
  assert.equal(w.scene.casebook.runs.length,recordLimit);
  w.run('removeRecord',{serial:2});w.undo();assert.equal(w.scene.casebook.runs.length,recordLimit);
  assert.equal(w.past.length,7);
});
test('archive, annotate, compare and export four independently repeatable cases with safe Unicode notes',()=>{
  const w=new Workshop();
  for(const id of ['shaft','bearing','gear','base']){
    const run=design(w,id,true);
    const serial=w.run('archive',run);
    const memo=Object.fromEntries(notes.map(key=>[key,'σ ε Ω α 20 °C 试样']));
    memo.name='=1+1';memo.error='<img src=x onerror="alert(1)">';memo.measured='12.34 ± 0.02 mm';
    w.run('annotate',{serial,memo});
    const record=reload(w.scene).casebook.runs.at(-1);
    const report=makeReport(record);
    assert.equal(report.run.pass,true);
    assert.equal(report.run.time,time);
    assert.equal(report.run.seed,727);
    assert.equal(report.run.workpieceId,'trial-'+record.id+'-727-r'+record.serial);
    assert.deepEqual(report.run.results,replay(record).results);
    for(const fmt of ['md','csv','json','html','svg']){
      const data=exportReport(record,fmt);
      for(const s of ['σ','试样',time,'727',report.run.model,'https://','12.34 ± 0.02 mm'])assert.ok(data.includes(s),fmt+' '+s);
      if(['md','html','svg'].includes(fmt))assert.ok(!data.includes('<img src=x'));
      if(fmt==='csv')assert.match(data,/"'=1\+1"/);
      if(fmt==='json')assert.deepEqual(JSON.parse(data).record,record);
    }
  }
  assert.equal(reload(w.scene).casebook.runs.length,4);
});
test('each failure presents observations, alternatives, discriminating evidence, mechanism and a retest in both languages',()=>{
  assert.equal(mechanisms.length,12);
  for(const id of mechanisms){
    assert.equal(dictionary.failures[id].length,6);
    assert.ok(reference(id).url.startsWith('https://'));
  }
  for(const [zh,en] of [...Object.values(dictionary.entries),...Object.values(dictionary.failures).flat()]){
    assert.ok(zh.trim()&&en.trim());
    assert.doesNotMatch(en,/\p{Script=Han}/u);
  }
});
