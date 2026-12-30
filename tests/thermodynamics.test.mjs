import test from 'node:test';
import assert from 'node:assert/strict';
import {freeEnergy,homogeneous,coexistence,boundaries,equilibrium,R,lowerHull} from '../dist/thermodynamics.js';
import {unit,comparison} from '../dist/lab-ui.js';

test('regular solution: limit values, ideal entropy and singular absent component',()=>{
  for(const T of [350,900,2000]){
    assert.equal(freeEnergy(.5,T,0),-R*T*Math.LN2);
    for(const x of [0,1]){
      const e=equilibrium({T,x,omega:32000});
      assert.equal(e.G,0);
      assert.equal(e.phases.length,1);
      assert.equal(x?e.muA:e.muB,-Infinity);
      assert.equal(e.curve.curvature,Infinity);
    }
  }
  assert.equal(coexistence(1000,-200).tc,null);
  for(const [T,x,omega] of [[300,0,0],[2001,.5,0],[350,NaN,0],[900,1.01,10],[400,.1,Infinity],[450,-.2,0]])
    assert.throws(()=>equilibrium({x,T,omega}),RangeError);
});
test('global support, chemical potentials, critical degeneracy and two compositions',()=>{
  const tc=24000/(2*R);
  assert.equal(equilibrium({x:.5,T:tc,omega:24000}).regime,'critical');
  assert.equal(coexistence(tc,24000).contacts,null);
  for(const T of [350,900,tc-1,tc-1e-5,tc-1e-10,tc*(1-Number.EPSILON)]){
    const {contacts:[a,b],spinodal:[s,t],G}=coexistence(T,24000);
    assert.ok(0<a&&a<s&&s<t&&t<b&&b<1);
    assert.ok(Math.abs(boundaries(a,24000).binodal-T)<1e-8);
    assert.ok(Math.abs(boundaries(t,24000).spinodal-T)<1e-8);
    for(const x of [a,b])for(const mu of ['muA','muB'])
      assert.ok(Math.abs(homogeneous(x,T,24000)[mu]-G)<1e-7);
    for(let j=0;j<=500;j++)assert.ok(freeEnergy(j/500,T,24000)>=G-1e-9);
  }
  for(const [x,regime] of [[0,'stable'],[.1,'metastable'],[.3,'unstable'],[.97,'stable']])
    assert.equal(equilibrium({x,T:900,omega:24000}).regime,regime);
});
test('phase balance in both bases and discrete global hull with competing chords',()=>{
  assert.deepEqual(lowerHull([[0,0],[1,3],[2,-1],[3,2],[4,0]]),[0,2,4]);
  assert.throws(()=>lowerHull([[0,1],[0,2]]));
  for(const omega of [-12000,0,9500,24000,32000])for(let T=350;T<=2000;T+=55)
    for(let i=0;i<=100;i++){
      const x=i/100,r=equilibrium({x,T,omega});
      const sum=f=>r.phases.reduce((n,p)=>n+f(p),0);
      assert.ok(Math.abs(sum(p=>p.weight)-1)<1e-12);
      assert.ok(Math.abs(sum(p=>p.mole*p.x)-x)<1e-12);
      assert.ok(Math.abs(sum(p=>p.weight*p.wB)-r.wB)<1e-12);
      assert.ok(r.G<=r.curve.G+1e-9);
    }
});
test('dilute branches retain small fractions and pure limits',()=>{
  for(const [x,t] of [[0,0],[1,0],[1e-17,98.3221084622],[10**-13.75,121.56187955]]){
    assert.ok(Math.abs(boundaries(x,32000).binodal-t)<1e-8);
  }
  assert.ok(boundaries(Number.MIN_VALUE,32000).binodal>0);
});
test('unit dimensions and value-only comparison history',()=>{
  assert.equal(unit(0,'°C','K'),273.15);
  assert.equal(unit(.5,'mol/mol','mol%'),50);
  assert.equal(unit(1,'GPa','MPa'),1000);
  for(const args of [[0,'K','J/mol'],[1,'wt%','mol%'],[-274,'°C','K'],[NaN,'s','h']])
    assert.throws(()=>unit(...args));
  const state={x:[.3]},c=comparison(state);
  state.x.pop();c.read().x.pop();
  assert.deepEqual(c.read(),{x:[.3]});
  c.clear();assert.equal(c.read(),null);
});
