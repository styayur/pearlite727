import test from 'node:test';
import assert from 'node:assert/strict';
import { CONST, coexistence, coolingPath, equilibrium, reactions } from '../dist/science.js';
import { projection, transform, ticks, views, fullView } from '../dist/phase-view.js';
import { specimenFor } from '../dist/phase-workbench.js';
import { recipe, startThermal, stepThermal, constituents } from '../dist/materials.js';
import { Workshop, byId } from '../dist/workshop.js';
import { encodeScene, decodeScene } from '../dist/storage.js';
import { sampleMaterial } from '../dist/metallogenesis.js';

const near=(x,y,tol=1e-9)=>assert.ok(Math.abs(x-y)<tol,`${x} vs ${y}`);
test('all five single phases, seven two-phase fields and the estimated CD endpoint',()=>{
  for (const [c,t,id] of [[.005,300,'alpha'],[.42,970,'gamma'],[.035,1470,'delta'],
    [6.67,1251,'cementite'],[6.67,1253,'liquid'],[.4,760,'alpha+gamma'],
    [.04,300,'alpha+cementite'],[.07,1450,'delta+gamma'],[.15,1510,'delta+liquid'],
    [2.8,1250,'gamma+liquid'],[2,840,'gamma+cementite'],[6,1200,'liquid+cementite']]) {
    assert.equal(equilibrium(c,t).regionId,id,`${c} wt% at ${t} °C`);
  }
  const endpoint=equilibrium(6.67,1252);
  assert.equal(endpoint.regionId,'cementite-melting');
  assert.deepEqual(endpoint.phases.map(p=>p.fraction),[null,null]);
  assert.ok(endpoint.sourceUrls.includes('https://doi.org/10.1007/BF02665767'));
  assert.equal(equilibrium(0,770).regionId,'alpha');
});

test('one degree above, on and below invariant points, including inner and outer compositions',()=>{
  for (const [c,t,above,on,below] of [
    [.76,727,'gamma','eutectoid','alpha+cementite'],
    [.4,727,'alpha+gamma','eutectoid','alpha+cementite'],
    [1.2,727,'gamma+cementite','eutectoid','alpha+cementite'],
    [4.3,1147,'liquid','eutectic','gamma+cementite'],
    [3,1147,'gamma+liquid','eutectic','gamma+cementite'],
    [5,1147,'liquid+cementite','eutectic','gamma+cementite'],
    [.16,1493,'delta+liquid','peritectic','gamma'],
    [.11,1493,'delta+liquid','peritectic','delta+gamma'],
    [.3,1493,'delta+liquid','peritectic','gamma+liquid'],
  ]) {
    assert.equal(equilibrium(c,t+1).regionId,above);
    assert.equal(equilibrium(c,t-1).regionId,below);
    const state=equilibrium(c,t);
    assert.equal(state.regionId,on+'-invariant');
    assert.equal(state.tieLine,undefined);
    assert.ok(state.phases.every(p=>p.fraction===null));
    assert.ok(reactions.some(r=>r.id===on && r.temperature===t));
  }
  for (const [c,t,id] of [[.022,727,'alpha'],[.09,1493,'delta'],[.53,1493,'liquid'],
    [2.14,1147,'gamma'],[6.67,1147,'cementite'],[6.67,727,'cementite']])
    assert.equal(equilibrium(c,t).regionId,id);
});

test('every drawn pair of edges brackets its classified field at every interior degree',()=>{
  assert.equal(coexistence.length,7);
  for (const {low,high,edges:[a,b]} of coexistence) for(let t=low+1;t<high;t++) {
    const left=a.at(t), right=b.at(t);
    assert.equal(equilibrium(left,t).regionId,a.phase);
    assert.equal(equilibrium(right,t).regionId,b.phase);
    const c=left*.25+right*.75;
    const state=equilibrium(c,t);
    assert.equal(state.regionId,a.phase+'+'+b.phase);
    assert.deepEqual(state.tieLine,{left,right,bulk:c});
    near(state.phases[1].fraction,.75);
  }
});

test('whole diagram has no holes and conserves mass and carbon across the high-carbon arm',()=>{
  for (let i=0;i<=667;i++) for(let t=20;t<=1600;t+=10) {
    const c=i/100, state=equilibrium(c,t);
    assert.ok(state.supported && !state.invariant);
    assert.ok(state.phases.every(p=>p.fraction>=0 && p.fraction<=1));
    near(state.phases.reduce((s,p)=>s+p.fraction,0),1);
    near(state.phases.reduce((s,p)=>s+p.carbon*p.fraction,0),c);
  }
});

test('composition paths intersect liquidus, solidus, solvus and reactions without temperature stepping',()=>{
  assert.deepEqual(coolingPath(0).map(p=>p.temperature),[1600,1538,1394,912,20]);
  assert.deepEqual(coolingPath(6.67).map(p=>p.temperature),[1600,1252,20]);
  assert.deepEqual(coolingPath(5).map(p=>p.below),['liquid','liquid+cementite','gamma+cementite','alpha+cementite',null]);
  assert.deepEqual(coolingPath(.16).map(p=>p.below),['liquid','delta+liquid','gamma','alpha+gamma','alpha+cementite',null]);
  assert.deepEqual(coolingPath(.015).map(p=>p.below).slice(-3),['alpha','alpha+cementite',null]);
  assert.deepEqual(coolingPath(-1),[]);
  for(const c of [.001,.1,.159,1.02,4.301,6.669]) {
    const levels=coolingPath(c);
    for(let i=1;i<levels.length;i++) {
      const {temperature:t,below}=levels[i-1], d=t-levels[i].temperature;
      assert.ok(d>0);
      for(const w of [.01,.3,.9,.99]) assert.equal(equilibrium(c,t-w*d).regionId,below);
    }
  }
});

test('CSS pixel mapping, cursor anchored zoom, moving pinch centre and bounds on desktop and mobile',()=>{
  for(const [w,h] of [[284,248],[342,296],[808,380]]) {
    const p=projection(fullView,w,h);
    for(const [c,t] of [[0,20],[6.67,1600],[.76,727],[.09,1493]]) {
      const [a,b]=p.point([p.x(c),p.y(t)]);near(a,c);near(b,t);
    }
    const center=[2.8,920], v=transform(fullView,center,center,3);
    const q=projection(v,w,h);
    near(p.x(center[0]),q.x(center[0]));near(p.y(center[1]),q.y(center[1]));
    const to=[q.x(2.8)+14,q.y(920)-16];
    for(const factor of [1,1.4]) {
      const r=projection(transform(v,center,q.point(to),factor),w,h);
      near(r.x(2.8),to[0]);near(r.y(920),to[1]);
    }
    const extreme=transform(transform(v,center,center,1e5),center,[-8,3000]);
    near(extreme[1],6.67);near(extreme[2],20);
    assert.deepEqual(transform(v,center,center,.001),fullView);
    for(const [a,b,l,u] of [...Object.values(views),extreme]) {
      for(const [min,max] of [[a,b],[l,u]]) {
        const labels=ticks(min,max,w,52);
        assert.ok(labels.length>0 && labels.length<=w/52+1);
        assert.ok(labels.every((n,i)=>n>=min-1e-8 && n<=max+1e-8 && (!i||n>labels[i-1])));
      }
    }
  }
});

test('v1 high-carbon unknown survives reload, then v2 drives melt fraction and section phases',()=>{
  const w=new Workshop(),id=w.run('supply',{material:'high',carbon:6,temperature:1200,hold:false});
  const item=byId(w.scene,id), s=item.thermal;
  assert.ok(s.solidFraction>0 && s.solidFraction<1);
  const old={solidFraction:null,structure:'unresolved'};
  Object.assign(s,old);Object.assign(s.history.at(-1),old);
  const text=encodeScene(w.scene), scene=decodeScene(text);
  assert.equal(encodeScene(scene),text);
  const restored=byId(scene,id);
  startThermal(restored,'heat',{target:1201});
  stepThermal(restored);
  near(restored.thermal.solidFraction,equilibrium(6,1201).phases[1].fraction);
  assert.deepEqual(constituents(restored).map(p=>p.id),['liquid','cementite']);
  assert.ok(decodeScene(encodeScene(scene)));
});

test('probe uses Fe-C specimen or batch only and never converts a quenched grain to equilibrium',()=>{
  const w=new Workshop(), item=byId(w.scene,'p1');
  for(const [mode,target] of [['heat',850],['quench',20]]) {
    startThermal(item,mode,{target});while(item.thermal.process)stepThermal(item);
  }
  const before=encodeScene(w.scene);
  const point=sampleMaterial(specimenFor(item),[.5,.5,.5]);
  assert.equal(point.phase,'martensite');
  assert.equal(equilibrium(item.recipe.carbon,20).regionId,'alpha+cementite');
  assert.equal(encodeScene(w.scene),before);
  assert.equal(specimenFor(byId(w.scene,'p2')),null);
  assert.equal(specimenFor({container:{batches:[]}}),null);
  const batch={recipe:recipe('alloy',4.8),thermal:{temperature:1250}};
  assert.equal(specimenFor({container:{batches:[batch]}}),batch);
  assert.equal(CONST.DATASET,'fe-fe3c-teaching-v2');
});
