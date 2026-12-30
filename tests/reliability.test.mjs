import test from 'node:test';
import assert from 'node:assert/strict';
import {cases,setup,calculate,references,evidence,transferRows,inputs,version} from '../dist/reliability-model.js';
import {defaults,simulate} from '../dist/marine.js';
import {experiments} from '../dist/evidence.js';

const trial=(id,patch={})=>calculate(id,{...setup(id),...patch});
const values=(id,patch)=>Object.fromEntries(Object.entries(trial(id,patch).metrics).map(([k,m])=>[k,m.value]));
function close(x,y,tol=1e-10){
  assert.ok(Number.isFinite(x)&&Math.abs(x-y)<=tol*Math.max(1,Math.abs(y)),x+' vs '+y);
}

test('Eight complete studies preserve old physics, source identity and explicit no-prediction result',()=>{
  assert.deepEqual(cases.map(c=>c.id),['crank','liner','ring','valve','propeller','stern','tube','pump']);
  for(const {id} of cases){
    const p=Object.freeze(setup(id)),output=calculate(id,p);
    assert.equal(output.model,version);
    assert.equal(output.servicePrediction,null);
    assert.deepEqual(output.base,simulate(id,defaults(id)));
    assert.deepEqual(output,JSON.parse(JSON.stringify(output)));
    const r=references(id);
    assert.equal(r.knowledge,'part/sea-'+id);
    assert.equal(r.source,'result/sea-'+id);
    assert.match(r.dataset.url,/^https:/);
    assert.ok(r.dataset.material&&r.dataset.license&&r.papers.length>=2);
    for(const paper of r.papers){
      assert.ok(paper.title);
      assert.match(paper.url,/^https:/);
    }
    for(const m of Object.values(output.metrics)){
      assert.ok(Number.isFinite(m.value)&&m.unit&&m.formula&&m.name.every(Boolean));
    }
  }
});

test('All controls accept both endpoints and reject absent, non-finite, extra and off-grid values',()=>{
  for(const {id} of cases){
    const defaults=setup(id);
    for(const k of Object.keys(defaults)){
      const [,,,lo=0,hi=1,step=1]=inputs[k]??[];
      for(const x of [lo,hi])trial(id,{[k]:x});
      for(const x of [lo-step,hi+step,lo+step/2,NaN,null,Infinity,String(defaults[k])]){
        assert.throws(()=>trial(id,{[k]:x}),RangeError,id+' '+k+' '+x);
      }
      const p={...defaults};
      delete p[k];
      assert.throws(()=>calculate(id,p),RangeError);
      p.extra=1;
      assert.throws(()=>calculate(id,p),RangeError);
    }
    assert.throws(()=>trial(id,{unknown:1}),RangeError);
    assert.throws(()=>calculate(id,[]),RangeError);
  }
  assert.throws(()=>calculate('ship',{}),RangeError);
});

test('Shaft solid section scales with d⁻³ and two-block Miner sum scales as load amplitude to the m',()=>{
  const a=values('stern'),b=values('stern',{diameter:120});
  close(a.bending,36.8414220120);
  close(a.shear,14.7365688048);
  close(a.amplitude,71.71123884);
  close(a.damage,.00940184177);
  for(const key of ['shear','bending','amplitude'])close(b[key]/a[key],8);
  close(b.damage/a.damage,8**4);
  const single=values('stern',{ratio:0});
  close(single.damage,2e4/1e6*(a.amplitude/100)**4);
  close(values('stern',{ratio:1}).damage/single.damage,7);
  close(values('stern',{n1:0,n2:0}).damage,0);
  close(values('stern',{moment:0,torque:0}).damage,0);
  close(values('stern',{s0:200}).damage,a.damage/16);
});

test('Material, process, seawater, pit and steel test domain cannot silently parameterize a shaft',()=>{
  const a=values('stern'),b=values('stern',{water:0,process:1,alloy:1,environment:1,depth:2,root:.5});
  close(a.ellipse,2);
  close(b.ellipse,5);
  close(a.damage,b.damage);
  close(values('stern',{depth:0}).ellipse,1);
  const {fatigue}=experiments();
  assert.equal(evidence.appliesToShaft,false);
  assert.deepEqual(evidence.domain,[220.5,256.5]);
  assert.equal(evidence.mae,fatigue.groups.shift.mae);
  assert.ok(evidence.baseline<evidence.mae);
  assert.deepEqual([evidence.miss,evidence.count],[5,7]);
  assert.deepEqual(trial('stern').detail.blocks.map(b=>b.outside),[true,true]);
  assert.deepEqual(trial('stern',{kt:5}).detail.blocks.map(b=>b.outside),[false,true]);
});

test('Bore changes, axial temperatures, two-axis spread, uncertainty and P4 provenance columns',()=>{
  const a=values('liner');
  close(a.maximum,.06);
  close(a.change,.09);
  close(a.taper,.085);
  close(a.trend,.045);
  close(a.spread,.005*Math.sqrt(2));
  close(a.hot,420.11*(1+85*11e-6));
  const b=values('liner',{x1:420.08,y1:420.14,interval:1000,origin:1,u:0});
  close(b.maximum,a.maximum);
  close(b.trend,2*a.trend);
  close(b.spread,0);
  assert.ok(values('liner',{d1:420.15}).trend<0);
  const rows=transferRows({...setup('liner'),bottom:55});
  assert.deepEqual(rows[0],['Section','D (mm)','Axis','Previous mean (mm)','ΔT (K)']);
  assert.deepEqual(rows[1],[1,420.14,'X',420.02,85]);
  assert.deepEqual(rows[4],[2,420.04,'Y',420.01,70]);
  assert.deepEqual(rows[6],[3,420.02,'Y',420.01,55]);
  assert.equal(rows.length,7);
});

test('Valve restraint and Arrhenius equivalence separate stress, dwell and thermal cycling',()=>{
  const a=values('valve');
  close(a.original,4900);
  close(a.stress,183.75);
  close(a.gradient,350/90);
  close(a.dwell,660);
  close(a.relative,1);
  close(a.exposure,a.dwell);
  close(values('valve',{constraint:0}).stress,0);
  close(values('valve',{constraint:1}).stress,735);
  close(values('valve',{hours:0}).exposure,0);
  assert.equal(trial('valve',{cycles:0}).detail.hotHoursPerCycle,null);
  const b=values('valve',{hours:600,cycles:0,alloy:1});
  close(b.exposure,a.exposure/2);
  close(b.stress,a.stress);
  assert.ok(values('valve',{hot:690}).relative>1);
  assert.ok(values('valve',{hot:580}).relative<1);
});

test('Five additional trials respond to their own physical quantities and stop at invalid domains',()=>{
  close(values('crank',{kt:2}).local,2*values('crank').nominal);
  const ring=values('ring');
  close(ring.margin,ring.original-.2);
  const {rise,alpha}=setup('ring');
  close(ring.original+(ring.cold-setup('ring').gap)*(1+alpha*rise*1e-6),.2);
  assert.equal(values('propeller',{pressure:40,dip:50}).stagnation,null);
  assert.ok(values('propeller',{pressure:40,dip:39,vapor:4}).stagnation<0);
  close(values('tube').original,91.2);
  assert.equal(values('tube',{wall:1.1,loss:.8,deposit:.3}).thinner,null);
  assert.deepEqual(values('tube',{wall:1,loss:1}),{original:null,thinner:null});
  close(values('pump',{area:3,jc:2.5}).anode,7.5);
  close(values('pump',{area:6,jc:0}).anode,0);
});
