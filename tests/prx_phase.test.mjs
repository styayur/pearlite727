import test from 'node:test';
import assert from 'node:assert/strict';
import {catalog,knowledge,knowledgeAt,crossing,sideFields,lineById,references} from '../dist/phase-knowledge.js';
import {fields,lines,landmarks,candidates,nearest,reactionFrame} from '../dist/phase-map.js';
import {projection,transform,fullView} from '../dist/phase-view.js';
import {reactions,equilibrium} from '../dist/science.js';
import {chartHit} from '../dist/chart-probe.js';
import {concepts,labels} from '../dist/phase-dictionary.js';

const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' ≠ '+b);
test('Praxis · every map ID is unique, bilingual and traceable including all three compound segments',()=>{
  assert.deepEqual([fields.length,lines.length,landmarks.length],[12,17,16]);
  const nodes=catalog.map(knowledge);
  assert.equal(new Set(nodes.map(n=>n.id)).size,45);
  assert.deepEqual(nodes.filter(n=>n.concept==='theta'&&n.kind==='boundary').map(n=>n.id),
    ['line/theta-base-K','line/theta-K-F','line/theta-F-D']);
  for(const n of nodes){
    for(const key of ['name','meaning','application','thermodynamics','kinetics','heating','cooling','scope','mistake']){
      const [zh,en]=n[key];
      assert.ok(zh.length&&en.length,n.id+' · '+key);
      assert.doesNotMatch(en,/\p{Script=Han}/u);
    }
    assert.ok(n.adjacent.length&&n.references.length&&n.aliases.length&&n.formula.length);
    for(const id of n.adjacent)assert.ok(fields.some(f=>f.id===id),n.id+' · '+id);
    for(const id of n.references)assert.match(references[id][1],/^https:\/\//);
    for(const id of n.lines??[])assert.ok(lineById(id));
    for(const [c,t] of n.geometry)assert.ok(c>=0&&c<=6.67&&t>=20&&t<=1600);
    assert.ok(n.experiment.at.every(Number.isFinite));
  }
  for(const [zh,en] of [...Object.values(labels),...Object.values(concepts).flat()]){
    assert.ok(zh.trim()&&en.trim());
    assert.doesNotMatch(en,/\p{Script=Han}/u);
  }
});

test('Praxis · mass balance fixes one phase at the outer ends of each reaction isotherm',()=>{
  const modes={P:'alpha',K:'cementite',E:'gamma',F:'cementite',H:'delta',B:'liquid'};
  for(const [key,region] of Object.entries(modes)){
    const p=landmarks.find(x=>knowledge(x).id==='point/'+key);
    const line=lineById('line/'+knowledge(p).concept);
    assert.equal(equilibrium(...p.at).regionId,region);
    assert.equal(equilibrium(...p.at).phases[0].fraction,1);
    for(const n of [knowledge(p),knowledgeAt(line,p.at)]){
      assert.equal(n.formula,'w = 1');
      assert.equal(n.thermodynamics,labels.endpoint);
      assert.equal(n.reaction,undefined);
    }
    assert.equal(knowledgeAt(line,line.at).thermodynamics,labels.reaction);
  }
});

test('Praxis · independent limiting fields above and below every teaching segment',()=>{
  const expected={
    PQ:['alpha','alpha+cementite'],GP:['alpha+gamma','alpha'],GS:['gamma','alpha+gamma'],
    ES:['gamma','gamma+cementite'],JN:['delta+gamma','gamma'],HN:['delta','delta+gamma'],
    JE:['gamma+liquid','gamma'],BC:['liquid','gamma+liquid'],AH:['delta+liquid','delta'],
    AB:['liquid','delta+liquid'],CD:['liquid','liquid+cementite'],
    eutectic:['liquid+cementite','gamma+cementite'],eutectoid:['gamma+cementite','alpha+cementite'],
    peritectic:['delta+liquid','gamma+liquid'],
    'theta-base-K':['alpha+cementite','out-of-range'],
    'theta-K-F':['gamma+cementite','out-of-range'],
    'theta-F-D':['liquid+cementite','out-of-range']
  };
  assert.equal(Object.keys(expected).length,17);
  for(const [id,regions] of Object.entries(expected)){
    const line=lineById('line/'+id);
    assert.deepEqual(sideFields(line,line.at).map(([,s])=>s.regionId),regions,id);
  }
  const gs=lineById('line/GS');
  close(crossing(gs,.38),819.5);
  close(crossing(gs,0),912);
  close(crossing(gs,.76),727);
  assert.equal(crossing(gs,.761),null);
  assert.equal(crossing(gs,NaN),null);
  assert.equal(crossing(lineById('line/theta-K-F'),6.67),null);
});

test('Praxis · S, C, J and K expose every coincident line after zoom and pan',()=>{
  for(const [c,t,key,edges] of [
    [.76,727,'S',['ES','GS','eutectoid']],[4.3,1147,'C',['BC','CD','eutectic']],
    [.16,1493,'J',['JE','JN','peritectic']],[6.67,727,'K',['eutectoid','theta-K-F','theta-base-K']]
  ]){
    for(const scale of [1,8,36]){
      const at=[c,t],view=transform(fullView,at,[c-.01,t+1],scale);
      const p=projection(view,540,300);
      const pt=[Math.round(p.x(c)),Math.round(p.y(t))];
      // The default 7 px menu includes neighbouring (non-intersecting)
      // boundaries at J in the full view. One CSS pixel admits only
      // coincidence here plus rounding to the nearest integer pixel.
      const list=candidates(p,pt,1);
      assert.equal(knowledge(list[0].item).id,'point/'+key);
      assert.deepEqual(list.filter(x=>x.item.start).map(x=>knowledge(x.item).id.slice(5)).sort(),edges);
      const menu=candidates(p,pt);
      assert.ok(list.every(hit=>menu.some(x=>x.item===hit.item)));
      assert.deepEqual(nearest(p,pt).at,at);
    }
  }
});

test('Praxis · assumed reaction progress matches independent mass balances at the three parent compositions',()=>{
  // Fractions derived from the frozen teaching numbers, not from reactionEnds.
  const reference={
    eutectoid:[.76,[.5*5.91/6.648,.5,.5*.738/6.648]],
    eutectic:[4.3,[.5*2.37/4.53,.5,.5*2.16/4.53]],
    peritectic:[.16,[.5*.37/.44,.5,.5*.07/.44]]
  };
  for(const r of reactions){
    const [c,f]=reference[r.id];
    const sample=reactionFrame(r,c,.5);
    sample.forEach((s,i)=>close(s.fraction,f[i]));
    close(sample.reduce((v,p)=>v+p.fraction*p.carbon,0),c);
  }
});

test('Praxis · CSS-pixel curve probe respects nonuniform scaling and discrete sample semantics',()=>{
  const seq={points:[[0,0,'first'],[10,5,'second']],interpolate:(_,u)=>u*100};
  const hit=chartHit([seq],2.5,1.25,3,2,1);
  assert.deepEqual(hit.point,[2.5,1.25,25]);
  assert.equal(chartHit([{...seq,scatter:true}],2.5,1.25,3,2,1),undefined);
  assert.equal(chartHit([{points:seq.points}],6,3,4,3,1).index,1);
  assert.equal(chartHit([seq],2.5,1.8,10,10,4),undefined);
  const discrete={points:[[1,3,'1 second'],[8,9,'8 seconds']]};
  assert.equal(chartHit([discrete],1,3).index,0);
  assert.equal(chartHit([discrete],8,9).point,undefined);
});
