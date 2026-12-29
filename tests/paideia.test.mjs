import test from 'node:test';
import assert from 'node:assert/strict';
import {learningMode,modes} from '../dist/learning.js';
import {glossary,termMatches} from '../dist/knowledge.js';
import {topics,searchTopics} from '../dist/guide.js';
import {equilibrium,reactions,reactionEnds,coexistence} from '../dist/science.js';
import {fields,lines,landmarks,nearest,reactionFrame,fieldNote} from '../dist/phase-map.js';
import {projection,fullView} from '../dist/phase-view.js';

test('P0 · modes default safely, terms resolve across both languages and follow a link',()=>{
  for(const key of Object.keys(modes))assert.equal(learningMode(key),key);
  for(const key of ['constructor','__proto__',null,'experiment'])assert.equal(learningMode(key),'discovery');
  for(const t of glossary){
    assert.ok(topics.some(x=>x.id===t.chapter));
    assert.ok(glossary.some(x=>x.id===t.related));
    assert.ok(termMatches(t,[t.name.toLowerCase()]));
    assert.ok(searchTopics(t.name).some(x=>x.id==='discover'));
  }
  assert.ok(searchTopics('nucleation').some(x=>x.id==='discover'));
});
test('P0 · search includes bilingual lab controls and not just chapter prose',()=>{
  for(const [name,id] of [['千分尺','measurement'],['CMM','measurement'],['圆柱度','geometry'],['welding','praxis'],['vickers','praxis'],['TTT','praxis'],['A₁','phase-diagram']])
    assert.ok(searchTopics(name).some(x=>x.id===id),name);
});
test('P1 · precise integer-pixel picks favour adjacent landmarks over boundary segments',()=>{
  for(const width of [300,788]){
    const p=projection(fullView,width,300);
    for(const [c,t] of [[0,1538],[.16,1493],[.76,727],[4.3,1147],[0,770]]){
      const hit=nearest(p,[Math.round(p.x(c)),Math.round(p.y(t))]);
      assert.deepEqual(hit.at,[c,t]);
    }
  }
});
test('P1 · every boundary, endpoint and supported phase field has a selectable teaching node',()=>{
  assert.equal(new Set(fields.map(f=>f.id)).size,12);
  assert.equal(lines.length,2*coexistence.length+3);
  const p=projection(fullView,9000,5000);
  for(const item of [...lines,...landmarks,...fields]){
    const [c,t]=item.at;
    assert.ok(fieldNote(equilibrium(c,t)));
    if(item.start){
      assert.ok(item.note,item.id);
      assert.equal(nearest(p,[p.x(c),p.y(t)]).item,item);
    }
    if(item.notes)assert.ok(item.notes.every(Boolean));
  }
});
test('P1 · at the three isotherms any assumed extent conserves carbon and both sides match the phase path',()=>{
  for(const r of reactions) {
    const [a,b,d]=reactionEnds(r);
    for(const c of [a.carbon,(a.carbon+b.carbon)/2,r.carbon,(b.carbon+d.carbon)/2,d.carbon]){
      for(const extent of [0,.15,.5,.95,1]){
        const phases=reactionFrame(r,c,extent);
        assert.ok(phases.every(p=>p.fraction>=0&&p.fraction<=1+1e-12));
        assert.ok(Math.abs(phases.reduce((v,p)=>v+p.fraction,0)-1)<1e-12);
        assert.ok(Math.abs(phases.reduce((v,p)=>v+p.fraction*p.carbon,0)-c)<1e-12);
        if(c>a.carbon&&c<d.carbon&&(extent===1||extent===0)){
          const side=equilibrium(c,r.temperature+(extent===1?-1:1)*.000001);
          for(const p of phases)assert.ok(Math.abs(p.fraction-(side.phases.find(q=>q.id===p.id)?.fraction??0))<1e-6);
        }
      }
    }
    for(const invalid of [NaN,Infinity,-1,2])assert.throws(()=>reactionFrame(r,r.carbon,invalid),RangeError);
  }
});
