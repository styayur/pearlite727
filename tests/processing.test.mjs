import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Workshop,byId,tick} from '../dist/workshop.js';
import {materialField,fieldIdentity,sampleMaterial} from '../dist/metallogenesis.js';
import {deform} from '../dist/plasticity.js';
import {encodeScene,decodeScene} from '../dist/storage.js';
import {stockMass} from '../dist/contact.js';
import {studies} from '../dist/processing.js';

function sample(material='medium',temperature=20) {
  const w=new Workshop();
  const id=w.run('supply',{material,temperature,hold:false,shape:'rod',size:[6,1,1]});
  const read=()=>byId(w.scene,id);
  const process=(op,p)=>w.run('craft',{id,op,...p});
  const resume=()=>{w.scene=decodeScene(encodeScene(w.scene))};
  function complete() {
    for(let n=0;read().thermal.process&&n<300;n++) {
      tick(w.scene);
      if(n%17===0)resume();
    }
    assert.equal(read().thermal.process,null);
    return read();
  }
  return {w,read,id,process,complete,resume};
}
test('equal effort, different materials, persistent work, deformation and mass',()=>{
  const lengths=[];
  for(const metal of ['aluminium','copper','iron','low','medium','high']) {
    const {read,process,resume}=sample(metal);
    const mass=stockMass(read()),grain=sampleMaterial(read(),[.3,.5,.2]).grain;
    process('draw');lengths.push(read().plastic.scale[0]);
    process('compress');process('forge',{station:.7});process('roll');
    deform(read(),{mode:'bend',amount:.025});
    const bent=read().plastic.nodes[8].y;
    process('straighten');resume();
    assert.ok(Math.abs(read().plastic.nodes[8].y)<Math.abs(bent));
    assert.ok(Math.abs(read().plastic.scale.reduce((a,b)=>a*b)-1)<1e-10);
    assert.equal(stockMass(read()),mass);
    assert.equal(sampleMaterial(read(),[.3,.5,.2]).grain,grain);
    assert.equal(read().plastic.revision,6);
  }
  assert.deepEqual(lengths,[...lengths].sort((a,b)=>b-a));
  assert.equal(new Set(lengths).size,6);
});
test('annealing removes work without erasing plastic strain, normalized grains are finer',()=>{
  for(const metal of ['medium','copper','aluminium','iron']) {
    const {w,process,read,complete,resume}=sample(metal);
    const initial=fieldIdentity(read());
    process('roll');process('roll');const shape=structuredClone(read().plastic);
    const hot=sample(metal,metal==='aluminium'?360:750);
    hot.process('roll');assert.ok(hot.read().thermal.coldWork<read().thermal.coldWork/2);
    process('anneal');
    w.run('time',{paused:true});resume();const t=read().thermal.tick;
    tick(w.scene);assert.equal(t,read().thermal.tick);w.run('time',{paused:false});
    const p=complete();
    assert.equal(p.thermal.coldWork,0);
    assert.deepEqual(p.plastic,shape);assert.equal(fieldIdentity(p),initial);
    assert.match(sampleMaterial(p,[.3,.5,.2]).grain,/\/r1\/g/);
    if(metal==='medium'){
      process('normalize');assert.ok(materialField(complete()).sites.length>materialField(p).sites.length);
    }
    process('trim',{station:.35});resume();
    const slices=w.scene.items.filter(x=>x.origin===p.id);
    assert.equal(slices.length,2);
    assert.ok(Math.abs(slices.reduce((sum,x)=>sum+stockMass(x),0)-stockMass(p))<1e-8);
    assert.equal(fieldIdentity(slices[0]),fieldIdentity(slices[1]));
  }
});
test('cycles resume, stop on manual override and reject unsupported states atomically',()=>{
  const {w,process,id,read,complete,resume}=sample();
  assert.throws(()=>process('temper'));
  process('harden');assert.throws(()=>process('roll'));
  const saved=encodeScene(w.scene);
  read().thermal.process.cycle.index=1;
  assert.throws(resume);w.scene=decodeScene(saved);
  assert.equal(complete().thermal.structure,'martensite');
  process('temper');assert.equal(complete().thermal.structure,'tempered');
  process('normalize');tick(w.scene);w.run('slow',{id});
  assert.equal(complete().thermal.grains,undefined);
  assert.throws(()=>sample('high').process('harden'));
  assert.throws(()=>sample('iron',1600).process('roll'));
  assert.throws(()=>process('forge',{effort:NaN}));
});
test('open studies add real editable specimens without replacing the bench',()=>{
  for(const [key,[,materials]] of Object.entries(studies)){
    const w=new Workshop(),initial=structuredClone(w.scene);
    w.run('study',{key});
    assert.deepEqual(w.scene.items.slice(initial.items.length).map(p=>p.recipe.id),materials);
    assert.deepEqual(w.scene.items.slice(0,initial.items.length),initial.items);
    w.undo();assert.deepEqual(w.scene,initial);
  }
});
