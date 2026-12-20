import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Workshop,byId,tick} from '../dist/workshop.js';
import {batchOf,elementMasses} from '../dist/material-flow.js';
import {fieldIdentity,sampleMaterial} from '../dist/metallogenesis.js';
import {encodeScene,decodeScene} from '../dist/storage.js';
import {stockMass} from '../dist/contact.js';

test('whole charge, casting, four forming operations, trim, remelt and recycle with round trips',()=>{
  const w=new Workshop(),get=id=>byId(w.scene,id),batch=id=>batchOf(get(id)),roundtrip=()=>w.scene=decodeScene(encodeScene(w.scene));
  const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8);
  function trace(id,stage) {
    const p=batch(id)??get(id),s=p.thermal, mass=p.flow?.mass??stockMass(p);
    const row={id,stage,field:fieldIdentity(p),structure:s.structure,mass,c:p.recipe.carbon,elements:elementMasses(p.recipe,mass),
      H:mass*(s.temperature+100*(1-s.solidFraction)),grain:sampleMaterial(p,[.49,.3,.44]).grain,scale:p.plastic?.scale};
    assert.ok(Number.isFinite(row.H));
    roundtrip();
    return row;
  }
  function finish(id) {
    for(let i=0;i<3000&&(batch(id)??get(id)).thermal.process;i++)tick(w.scene);
    assert.equal((batch(id)??get(id)).thermal.process,null);
  }
  const mix=w.run('supply',{kind:'container',container:'crucible',hold:false}),mold=w.run('supply',{kind:'container',container:'block',hold:false});
  let H=0;
  for(const [material,mass] of [['low',150],['high',90]]) {
    const other=w.run('supply',{material,mass,hold:false});
    trace(other,'stock');
    w.run('heat',{id:other,options:{target:1600}});finish(other);
    H+=trace(other,'remelt').H;
    const id=w.run('supply',{kind:'container',container:'crucible',hold:false});
    w.run('load',{id,other});
    w.run('transfer',{id,other:mix,mass:batch(id).flow.mass});
    close(H,trace(mix,'liquid-mix').H);
  }
  const total=batch(mix).flow.mass;
  w.run('transfer',{id:mix,other:mold,mass:total});
  const poured=trace(mold,'poured');
  close(poured.mass,240);close(poured.c,.45);close(poured.H,H);
  w.run('slow',{id:mold});finish(mold);
  const cast=w.run('demold',{id:mold});
  const demold=trace(cast,'demold');close(demold.mass,240);
  for(const op of ['normalize','harden','temper','roll','draw','forge','compress']) {
    w.run('craft',{id:cast,op});finish(cast);
    const row=trace(cast,op);
    close(row.mass,240);close(row.c,.45);assert.equal(row.field,demold.field);
    if(op==='harden')assert.equal(row.structure,'martensite');
    if(op==='temper')assert.equal(row.structure,'tempered');
  }
  w.run('craft',{id:cast,op:'trim',station:.35});
  const ids=w.scene.items.filter(x=>x.origin===cast).map(x=>x.id);
  assert.equal(ids.length,2);
  const [a,b]=ids.map(id=>trace(id,'trim'));
  close(a.mass+b.mass,240);close(a.elements.carbon+b.elements.carbon,1.08);
  w.run('heat',{id:ids[0],options:{target:1600}});finish(ids[0]);
  assert.notEqual(trace(ids[0],'remelt').field,a.field);
  w.run('recycle',{id:ids[1]});assert.equal(get(ids[1]),undefined);
  w.run('undoRecycle');close(trace(ids[1],'restored').mass,b.mass);
});
