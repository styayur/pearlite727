import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Workshop,tick,byId} from '../dist/workshop.js';
import {events,pinLimit} from '../dist/ledger.js';
import {sectionProfile,specimens,report,csv,compareResistance,describe} from '../dist/comparison.js';
import {encodeScene,decodeScene} from '../dist/storage.js';
import {sampleMaterial} from '../dist/metallogenesis.js';

const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8);
test('immutable checkpoints, no extra stock, comparison import and archived process order',()=>{
  const w=new Workshop(),id='p1',before=structuredClone(w.scene);
  const pick=k=>specimens(w.scene).find(x=>x.key===k);
  w.run('checkpoint',{id});
  assert.deepEqual(before.items,w.scene.items);
  for(let i=0;i<56;i++)w.run('craft',{id,op:i%2?'draw':'compress',effort:.1});
  const a=pick(id),b=pick('m0');
  assert.equal(a.item.history.length,48);assert.equal(events(a.item).length,57);
  assert.deepEqual(events(a.item)[0],events(b.item)[0]);
  const saved=structuredClone(w.scene);
  const payload=report(w.scene,[a,b]),data=JSON.parse(payload);
  assert.deepEqual(saved,w.scene);
  assert.deepEqual(data.experiment.samples.map(x=>x.evidence),['illustrative','illustrative']);
  assert.equal(compareResistance(a.item,b.item),'A > B');
  assert.equal(describe(a).field,describe(b).field);
  near(describe(a).mass,describe(b).mass);
  const restored=decodeScene(payload);
  assert.deepEqual(restored.comparison,['p1','m0']);
  assert.deepEqual(events(byId(restored,id)),events(a.item));
  assert.deepEqual(restored.milestones[0],b.item);
  w.run('recycle',{id});assert.ok(pick('m0'));
  w.run('unpin',{index:0});assert.equal(pick('m0'),undefined);
  w.undo();assert.deepEqual(pick('m0').item,b.item);
});
test('resuming an exported cycle reproduces temperature, identity, grain and equilibrium fractions',()=>{
  const w=new Workshop(),id='p1';
  w.run('craft',{id,op:'normalize'});
  for(let i=0;i<15;i++)tick(w.scene);
  w.run('checkpoint',{id});
  const restored=new Workshop(decodeScene(report(w.scene,[specimens(w.scene)[0],specimens(w.scene).at(-1)])));
  for(let i=0;i<90;i++) {
    tick(w.scene);tick(restored.scene);
    const a=specimens(w.scene)[0],b=specimens(restored.scene)[0],row=describe(a);
    assert.deepEqual(row,describe(b));
    assert.deepEqual(sampleMaterial(a.item,[.24,.5,.39]),sampleMaterial(b.item,[.24,.5,.39]));
    if(row.equilibrium?.every(x=>x.fraction!==null))near(row.equilibrium.reduce((s,p)=>s+p.fraction,0),1);
  }
  const [a,b]=[specimens(w.scene)[0],specimens(w.scene).at(-1)].map(describe);
  assert.equal(a.temperature,20);assert.equal(b.temperature,470);
  assert.equal(csv([a,b]).trim().split('\n').length,a.history.length+b.history.length+1);
});
test('loaded melts and measured curves use their own mass, source and time basis',()=>{
  const w=new Workshop(),id=w.run('supply',{kind:'container',container:'crucible',hold:false});
  const other=w.run('supply',{material:'high',mass:30,temperature:1600,hold:false});
  for(let i=0;i<52;i++){w.run('heat',{id:other,options:{target:1600}});tick(w.scene)}
  w.run('load',{id,other});
  const mold=w.run('supply',{kind:'container',container:'rod',hold:false});
  w.run('transfer',{id,other:mold,mass:30});
  w.run('checkpoint',{id:mold});
  const ref=w.run('supply',{kind:'reference',hold:false});
  w.run('kinetics',{op:'hold',id:ref,temperature:450});
  tick(w.scene);
  w.run('checkpoint',{id:ref});
  const pair=specimens(w.scene).slice(-2);
  const [a,b]=pair.map(describe);
  assert.equal(a.operations[0].action,'取材');assert.ok(a.operations.length>52);
  near(a.mass,30);near(a.elements.carbon,.27);near(a.normalizedH,30*1700);
  assert.equal(a.sources[0].id,other);assert.equal(b.evidence,'measured');
  assert.ok(b.seconds>0);assert.equal(compareResistance(...pair.map(x=>x.item)),null);
  assert.deepEqual(specimens(decodeScene(report(w.scene,pair))).slice(-2).map(describe),[a,b]);
});
test('checkpoints and event archives reject invalid data even when the live object is valid',()=>{
  const w=new Workshop();
  for(let i=0;i<pinLimit;i++)w.run('checkpoint',{id:'p1'});
  assert.throws(()=>w.run('checkpoint',{id:'p1'}));
  for(const mutate of [p=>p.size[0]=-1,p=>p.thermal.temperature=1601,p=>p.priorOperations=[{action:1}],p=>p.micro.seed=-1]){
    const broken=structuredClone(w.scene);mutate(broken.milestones[0]);
    assert.throws(()=>decodeScene(encodeScene(broken)));
  }
});
test('material midplanes change length and thickness on the shared physical scale',()=>{
  const w=new Workshop(),profile=()=>sectionProfile(byId(w.scene,'p1'));
  const before=profile();
  w.run('craft',{id:'p1',op:'roll'});
  const rolled=profile();
  assert.ok(rolled.width>before.width&&rolled.height<before.height);
  w.run('craft',{id:'p1',op:'forge',station:.3});
  const {columns}=profile();
  const thickness=i=>columns[i].top-columns[i].bottom;
  assert.ok(thickness(126)<thickness(372));
});
