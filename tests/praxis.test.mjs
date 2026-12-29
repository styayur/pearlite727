import {test} from 'node:test';
import assert from 'node:assert/strict';
import {experiments} from '../dist/guide-experiments.js';
import {run,defaults,direction} from '../dist/praxis-view.js';
import {transformation,crossing} from '../dist/praxis.js';
import {topics} from '../dist/guide.js';
const trial=(id,overrides)=>run(id,{...defaults(id),...overrides}).result;
test('P2 · repeatable baselines, input boundaries and guide links across all experiments',()=>{
  assert.equal(Object.keys(experiments).length,14);
  for(const [id,[,,,chapter,params]] of Object.entries(experiments)){
    assert.ok(topics.some(t=>t.id===chapter));
    const a=trial(id);
    assert.deepEqual(trial(id),a);
    for(const [key,[,min,max]] of Object.entries(params)){
      for(const v of Array.isArray(min)?min.map(p=>p[0]):[min,max]){
        const {value}=trial(id,{[key]:v});
        assert.ok(Number.isFinite(value)||(['ttt','cct'].includes(id)&&value===null));
      }
      for(const v of [NaN,Infinity,null,'__proto__'])assert.throws(()=>trial(id,{[key]:v}),RangeError);
    }
  }
});
test('P2 · real workshop trials preserve plastic shape on annealing and temper after quench',()=>{
  const a=trial('cold'),b=trial('cold',{anneal:'yes'});
  assert.deepEqual(a.scale,b.scale);
  assert.ok(a.value>0&&b.value===0&&b.grains==='anneal');
  assert.ok(trial('heat',{route:'harden'}).value>trial('heat',{route:'temper'}).value);
  assert.equal(trial('heat',{route:'temper'}).structure,'tempered');
  assert.ok(trial('freeze',{inoculate:'inoculation'}).value>trial('freeze').value);
});
test('P2 · crossing, non-attainment and measured MC-2-2 windows',()=>{
  assert.deepEqual(crossing([0,500,0,4,480,.5],3,.25),{seconds:2,temperature:490});
  assert.equal(crossing([0,0,2,.2],2,.4),null);
  assert.equal(direction(null,.1),'missing');
  assert.equal(transformation('ttt',50).filter(t=>t.seconds===null).length,2);
  assert.ok(Math.abs(transformation('cct',50)[0].seconds-53.75)<.01);
});
test('P2 · independent hand calculations and mass balances',()=>{
  assert.equal(trial('lattice').value,248);
  assert.equal(trial('alloy',{site:'insert'}).value,500/105);
  assert.equal(trial('steel',{carbon:.76}).value,100);
  assert.equal(trial('weld').value,400);
  assert.ok(Math.abs(trial('turning').value-Math.PI*19*75)<1e-9);
  assert.ok(Math.abs(trial('casting').value-2.15)<1e-9);
  assert.ok(Math.abs(trial('indent').value-105.05556)<.001);
  assert.equal(trial('tensile').value, .002*325/2+.142*825/2+.056*875/2);
});
