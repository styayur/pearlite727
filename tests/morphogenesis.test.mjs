import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Workshop,tick,byId} from '../dist/workshop.js';
import {frontsOf,replayRows,snapshot} from '../dist/solid-state.js';
import {createSampler,fieldIdentity,nearestGrain,materialField} from '../dist/metallogenesis.js';
import {encodeScene,decodeScene} from '../dist/storage.js';
import {stockMass} from '../dist/contact.js';

function finish(w,id) {
  for(let n=0;n<800&&byId(w.scene,id).thermal.process;n++)tick(w.scene);
  const p=byId(w.scene,id);
  assert.equal(p.thermal.process,null);
  return p;
}
const sites=Array.from({length:800},(_,i)=>[(i%40+.5)/40,(Math.floor(i/40)+.5)/20,.58]);
const read=p=>{const s=createSampler(p);return sites.map(x=>s(x))};

for(const [c,product] of [[.18,'proeutectoid-ferrite'],[.9,'proeutectoid-cementite'],[.76,null]]) {
  test('persistent boundary growth, interrupted cooling and read-only snapshots at '+c,()=>{
    const w=new Workshop(),id=w.run('supply',{material:'medium',carbon:c,hold:false});
    const get=()=>byId(w.scene,id);
    const original=read(get()),mass=stockMass(get());
    w.run('heat',{id,options:{target:950}});
    const hot=finish(w,id);
    const heating=replayRows(hot).filter(r=>r.fronts?.a>0&&r.fronts.a<1);
    assert.ok(heating.length>=2);
    assert.ok(read(hot).every(v=>v.phase==='gamma'));
    const field=materialField(hot);
    const partial=read(snapshot(hot,heating[0]));
    const gaps=sites.map(x=>{const d=nearestGrain(field,x,true);return Math.sqrt(d.second)-Math.sqrt(d.distance)});
    const avg=group=>group.reduce((s,v)=>s+v,0)/group.length;
    assert.ok(avg(gaps.filter((_,i)=>partial[i].phase==='gamma'))<avg(gaps.filter((_,i)=>partial[i].phase!=='gamma')));
    w.run('slow',{id,options:{target:20}});
    while(get().thermal.temperature>670)tick(w.scene);
    const f=frontsOf(get());
    assert.ok(f.colony>0&&f.colony<1);
    w.run('time',{paused:true});
    const save=encodeScene(w.scene);
    tick(w.scene);
    assert.equal(encodeScene(w.scene),save);
    const clone=new Workshop(decodeScene(save));
    for(const bench of [w,clone]){bench.run('time',{paused:false});finish(bench,id)}
    assert.equal(encodeScene(clone.scene),encodeScene(w.scene));
    const before=encodeScene(w.scene),rows=replayRows(get());
    const frames=rows.filter(r=>r.fronts?.colony>0&&r.fronts.colony<1);
    const sizes=frames.map(row=>read(snapshot(get(),row)).filter(v=>v.structure==='pearlite').length);
    assert.ok(new Set(sizes).size>=4);
    assert.deepEqual(sizes,sizes.toSorted((a,b)=>a-b));
    const end=read(get());
    assert.deepEqual(end.map(v=>v.grain),original.map(v=>v.grain));
    if(product)assert.ok(end.some(v=>v.structure===product));
    assert.ok(end.some(v=>v.structure==='pearlite'&&v.phase==='cementite'));
    assert.ok(end.every(v=>v.phase!=='gamma'));
    assert.equal(encodeScene(w.scene),before);
    const forged=JSON.parse(before);
    byId(forged.scene,id).thermal.history.at(-1).fronts.a=2;
    assert.throws(()=>decodeScene(JSON.stringify(forged)));
    const fieldId=fieldIdentity(get());
    w.run('cut',{id,fraction:.5});
    const pieces=w.scene.items.filter(p=>p.origin===id);
    assert.equal(pieces.length,2);
    assert.ok(Math.abs(pieces.reduce((a,p)=>a+stockMass(p),0)-mass)<1e-7);
    for(const piece of pieces){
      assert.equal(fieldIdentity(piece),fieldId);
      const i=piece.domain[0]===0?2:35;
      assert.deepEqual(createSampler(piece)(sites[i]),end[i]);
    }
  });
}
test('remelting discards solid fronts and does not replay a prior generation as the new field',()=>{
  const w=new Workshop(),id=w.scene.items[0].id;
  w.run('heat',{id,options:{target:900}});
  const old=finish(w,id),field=fieldIdentity(old),row=old.thermal.history.at(-1);
  w.run('heat',{id,options:{target:1600}});
  const melt=finish(w,id);
  assert.notEqual(fieldIdentity(melt),field);
  assert.equal(frontsOf(melt),undefined);
  assert.equal(replayRows(melt).length,1);
  assert.throws(()=>snapshot(melt,row));
});
