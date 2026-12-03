import test from 'node:test';
import assert from 'node:assert/strict';
import { Workshop, byId, tick } from '../dist/workshop.js';
import { decodeScene, encodeScene } from '../dist/storage.js';
import { deform, deformPoint } from '../dist/plasticity.js';
import { sectionAtlas, sectionHeight } from '../dist/bench-mesh.js';
import { constituents, applyColdWork } from '../dist/materials.js';
import { createSampler, sampleLocal, fieldIdentity, fieldSignature, materialField, nearestGrain,
  microFeatures, strengtheningState, clearMicroCache, microResources } from '../dist/metallogenesis.js';
import { geometryCells, proxyTolerance } from '../dist/shape-geometry.js';

const get=(w,id)=>byId(w.scene,id);
function heat(w,id,mode,target,extra={}) {
  w.run(mode,{id,options:{target,...extra}});
  for(let n=0;get(w,id).thermal.process && n<2000;n++)tick(w.scene);
  assert.equal(get(w,id).thermal.process,null);
  return get(w,id);
}
const point=[.333,.571,.619];

test('one spatial field supplies exact section labels, phase, grain and orientation at every supported plane',()=>{
  const w=new Workshop(),item=get(w,'p1'),field=materialField(item);
  const sampler=createSampler(item);
  for(const axis of ['x','y','z','diagonal']) {
    const atlas=sectionAtlas(item,microFeatures(item),.63,axis);
    for(const [i,j] of [[15,12],[39,48],[110,64]]) {
      const coordinate=[(i+.5)/atlas.width,.5+sectionHeight((i+.5)/atlas.width,(j+.5)/atlas.height,.63,axis),(j+.5)/atlas.height];
      const sampled=sampler(coordinate),pixel=j*atlas.width+i;
      assert.equal(atlas.grains[pixel],sampled.grainIndex);
      assert.equal(atlas.features[atlas.labels[pixel]].id,sampled.phase);
      assert.equal(nearestGrain(field,coordinate).site.id,sampled.grainIndex);
      assert.ok(Math.abs(Math.hypot(...sampled.orientation)-1)<1e-12);
    }
  }
  const signature=fieldSignature(item);
  item.motion.rotation=[0,Math.SQRT1_2,0,Math.SQRT1_2];
  assert.equal(fieldSignature(item),signature);
  assert.deepEqual(createSampler(item)(point),sampler(point));
});

test('deformation, repeated cuts, collection, recycle and reload retain the same ancestral material point',()=>{
  const w=new Workshop(),item=get(w,'p2'),original=createSampler(item)(point);
  deform(item,{mode:'contact',axis:2,amount:.16,point});
  const local=deformPoint(item,point.map((v,i)=>(v-.5)*item.size[i]));
  assert.deepEqual(sampleLocal(item,local),original);
  const first=w.run('cut',{id:'p2',fraction:.6});
  const second=w.run('cut',{id:first,fraction:.7}),child=get(w,second);
  assert.equal(fieldIdentity(child),original.field);
  assert.deepEqual(createSampler(child)(point),original);
  w.run('store',{id:second});w.run('recycle',{id:second});w.run('undoRecycle');
  assert.deepEqual(createSampler(get(w,second))(point),original);
  assert.deepEqual(createSampler(byId(decodeScene(encodeScene(w.scene)),second))(point),original);
});

test('independent copies fork identity and keep a reproducible snapshot including cut domains',()=>{
  const w=new Workshop(),first=w.run('cut',{id:'p1',fraction:.6}),source=get(w,first);
  const id=w.run('copy',{id:first}),copy=get(w,id);
  assert.notEqual(fieldIdentity(copy),fieldIdentity(source));
  assert.equal(copy.micro.copiedFrom,fieldIdentity(source));
  assert.deepEqual(copy.domain,source.domain);
  const a=createSampler(source)(point),b=createSampler(copy)(point);
  assert.equal(a.grainIndex,b.grainIndex);assert.equal(a.phase,b.phase);
  assert.deepEqual(a.orientation,b.orientation);
  deform(copy,{mode:'press',amount:.1});
  assert.equal(source.plastic,undefined);
  assert.deepEqual(decodeScene(encodeScene(w.scene)),w.scene);
});

test('full remelting creates one new generation, resets mapping, and keeps provenance through a second cycle',()=>{
  const w=new Workshop(),id=w.run('supply',{material:'iron',hold:false});
  let item=get(w,id);
  const identity=fieldIdentity(item),seed=item.micro.seed;
  deform(item,{mode:'press',amount:.1});
  item=heat(w,id,'heat',1600);
  assert.equal(item.micro.generation,1);assert.notEqual(item.micro.seed,seed);
  assert.deepEqual(item.micro.previous,[identity]);assert.equal(item.plastic,undefined);
  assert.equal(item.micro.initialization,'solidification');
  assert.equal(createSampler(item)(point).grain,null);
  item=heat(w,id,'heat',1600);assert.equal(item.micro.generation,1);
  item=heat(w,id,'slow',20,{cooling:4});
  assert.ok(createSampler(item)(point).grain);
  item=heat(w,id,'heat',1600);assert.equal(item.micro.generation,2);
  assert.deepEqual(decodeScene(encodeScene(w.scene)),w.scene);
});

test('thermal nucleation, growth, completion and saved mid-growth reconstruction agree',()=>{
  const results=[];
  for(const [nucleation,treatment,cooling] of [['homogeneous','none',1],['heterogeneous','none',1],['heterogeneous','inoculation',4]]) {
    const w=new Workshop(),id=w.run('supply',{material:'iron',hold:false});
    heat(w,id,'heat',1600);w.run('slow',{id,options:{target:20,cooling,nucleation,treatment}});
    const item=get(w,id);
    let growing=false,empty=false;
    for(let n=0;item.thermal.process&&n<2000;n++) {
      tick(w.scene);
      const fraction=item.thermal.solidFraction,field=materialField(item);
      if(fraction===0){assert.equal(createSampler(item)(point).grain,null);empty=true}
      if(fraction>0&&fraction<1) {
        assert.equal(field.sites.length,item.thermal.nuclei);
        assert.ok(item.thermal.front);
        if(!growing) {
          const restored=byId(decodeScene(encodeScene(w.scene)),id);
          assert.deepEqual(createSampler(restored)(point),createSampler(item)(point));
          growing=true;
        }
      }
    }
    assert.ok(empty&&growing);assert.equal(item.thermal.solidFraction,1);
    assert.equal(item.thermal.lastSolidification.nuclei,materialField(item).sites.length);
    if(nucleation==='heterogeneous'&&treatment==='none')
      assert.ok(materialField(item).sites.every(s=>[s.x,s.y,s.z].some(v=>v===.02||v===.98)));
    results.push(item.thermal.lastSolidification);
  }
  assert.notDeepEqual(results[0],results[1]);assert.notDeepEqual(results[1],results[2]);
});

test('pearlite and tempered structures expose two phases without inventing phase fractions or widening quench scope',()=>{
  const w=new Workshop(),id=w.run('supply',{material:'medium',carbon:.76,hold:false});
  let item=get(w,id);
  const sample=createSampler(item),phases=new Set();
  for(let i=0;i<180;i++)phases.add(sample([i/180,.47,.61]).phase);
  assert.deepEqual([...phases].sort(),['alpha','cementite']);
  assert.equal(constituents(item)[0].kind,'structure');
  for(const feature of microFeatures(item).filter(f=>['alpha','cementite'].includes(f.id))) {
    assert.equal(feature.kind,'phase');assert.equal(feature.fraction,null);
  }
  item=heat(w,id,'heat',850);assert.equal(createSampler(item)(point).phase,'gamma');
  item=heat(w,id,'slow',20);
  assert.equal(constituents(item)[0].id,'pearlite');
  const steel=w.run('supply',{material:'medium',carbon:.45,hold:false});
  heat(w,steel,'heat',850);
  item=heat(w,steel,'quench',20);assert.equal(createSampler(item)(point).phase,'martensite');
  item=heat(w,steel,'temper',600);
  const tempered=createSampler(item),products=new Set();
  for(let i=0;i<1500;i++)products.add(tempered([i/1500,.431,.573]).phase);
  assert.deepEqual([...products].sort(),['alpha','carbide']);
  assert.equal(constituents(item)[0].id,'tempered');
  const high=w.run('supply',{material:'high',carbon:1.2,hold:false});
  heat(w,high,'heat',850);
  const unknown=heat(w,high,'quench',20);
  assert.equal(unknown.thermal.structure,'unresolved');
  assert.equal(createSampler(unknown)(point).phase,'unresolved');
});

test('legacy copies and their cut descendants initialize independent spatial identities',()=>{
  const w=new Workshop(),original=w.run('cut',{id:'p1',fraction:.6});
  const copied=w.run('copy',{id:original}),child=w.run('cut',{id:copied,fraction:.5});
  const direct=w.run('copy',{id:'p2'});
  const old=JSON.parse(encodeScene(w.scene));
  old.version=old.scene.version=5;old.model=old.scene.modelVersion='workshop-4';
  for(const item of old.scene.items) {
    delete item.micro;
    if(item.origin===copied)item.materialOrigin='p1';
  }
  const migrated=decodeScene(JSON.stringify(old));
  assert.equal(fieldIdentity(byId(migrated,original)),'p1@0');
  assert.equal(fieldIdentity(byId(migrated,child)),copied+'@0');
  assert.equal(fieldIdentity(byId(migrated,direct)),direct+'@0');
  assert.ok(migrated.items.every(item=>item.micro.initialization==='legacy-unknown'));
});

test('current strengthening can recover while accumulated plastic history persists, and remelting clears both',()=>{
  const w=new Workshop();
  let item=get(w,'p1');
  deform(item,{mode:'press',amount:.2});applyColdWork(item,.2);
  const before=strengtheningState(item);
  item=heat(w,item.id,'heat',600);
  const after=strengtheningState(item);
  assert.equal(after.historyWork,before.historyWork);assert.ok(after.coldWork<before.coldWork);
  assert.equal(after.density,null);assert.equal(after.strength,null);
  item=heat(w,item.id,'heat',1600);
  assert.equal(strengtheningState(item).historyWork,0);assert.equal(strengtheningState(item).coldWork,0);
});

test('v5 micro initialization is explicit, malformed current micro data rejects atomically, and cache is bounded and releasable',()=>{
  const w=new Workshop(),old=JSON.parse(encodeScene(w.scene));
  old.version=old.scene.version=5;old.model=old.scene.modelVersion='workshop-4';
  old.scene.items.forEach(item=>delete item.micro);
  const migrated=decodeScene(JSON.stringify(old));
  assert.ok(migrated.items.every(item=>item.micro.initialization==='legacy-unknown'));
  assert.deepEqual(decodeScene(encodeScene(migrated)),migrated);
  const saved=encodeScene(w.scene),bad=JSON.parse(saved);
  bad.scene.items[0].micro.seed++;assert.throws(()=>decodeScene(JSON.stringify(bad)));
  assert.equal(encodeScene(w.scene),saved);
  for(let i=0;i<20;i++)materialField(get(w,w.run('supply',{material:'copper',hold:false})));
  assert.ok(microResources().fields<=8);
  clearMicroCache();assert.equal(microResources().fields,0);assert.equal(microResources().sites,0);
});

test('merged collision proxies preserve displaced cut endpoints and bounded local envelopes',()=>{
  const w=new Workshop(),item=get(w,'p3');
  deform(item,{mode:'bend',amount:.02});
  const child=get(w,w.run('cut',{id:item.id,fraction:.4})),cells=geometryCells(child);
  assert.ok(cells.length<16);
  for(const u of [0,.2,.5,.8,1]) {
    const point=deformPoint(child,[(u-.5)*child.size[0],child.size[1]/2,child.size[2]/2]);
    assert.ok(cells.some(cell=>point.every((v,a)=>v>=cell.offset[a]-cell.size[a]/2-proxyTolerance &&
      v<=cell.offset[a]+cell.size[a]/2+proxyTolerance)));
  }
});
