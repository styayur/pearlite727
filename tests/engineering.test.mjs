import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Workshop} from '../dist/workshop.js';
import {plans,defaults,controls,simulate,validate,sourceEligible,objectives} from '../dist/engineering.js';
import {pendulum,expansion,heat,inspect,miner,sliding,thermalGap,tensile,torsion} from '../dist/engineering-models.js';
import {words} from '../dist/engineering-terms.js';
import {local,reportRun} from '../dist/engineering-report.js';
import {plotData,probePoint} from '../dist/engineering-figures.js';
import {engineeringReferences} from '../dist/engineering-references.js';

const trial=(id,override={})=>simulate(id,{...defaults(id),...override});
const near=(value,target,tolerance=1e-8)=>assert.ok(Math.abs(value-target)<=tolerance,value+' versus '+target);
const keys=Object.keys(plans);

test('engineering · independent torsion, thermal gap, power and quantisation checks',()=>{
  // J = πr⁴/2, T = 100 N·m. A 10 mm surface radius gives 63.661977 MPa.
  const r=torsion(100,20,1.75);
  near(r.tau,63.6619772368);
  near(r.localTau,111.4084601643);
  const g=thermalGap(20.02,20,18,12,25,50);
  near(g.coldGap,20);
  near(g.hotGap,17.009);
  const f=sliding(20,600,500,.05);
  near(f.velocity,.628318530718);
  near(f.friction,25);
  near(f.power,15.707963268);
  assert.equal(inspect(19.985,'micrometer',0).reading,19.99);
  assert.equal(inspect(19.985,'caliper',0).reading,20);
  near(inspect(19.985,'cmm',0).uncertainty,.28867513459);
  for(const fn of [()=>torsion(100,0,1),()=>torsion(1,20,.9),()=>thermalGap(20,20,18,12,10,Infinity),
    ()=>sliding(19,0,-25,.2),()=>inspect(20,'constructor',0)])assert.throws(fn,RangeError);
});

test('engineering · separate tensile, Vickers, pendulum, fatigue and fully restrained tests',()=>{
  const a=tensile(200,300,200,20);
  near(a.yieldStrain,.0015);near(a.peak,500);near(a.work,81.875);
  assert.deepEqual(a.trace.at(-1),[.2,375]);
  const r=trial('shaft',{force:50,diagonal:.30});
  // Direct ideal indenter geometry, with the classroom rounding of 0.1891.
  near(r.results.hardness,2*Math.sin(68*Math.PI/180)*50/(9.80665*.3*.3),.02);
  near(pendulum(10,1.5,.6),88.25985);
  near(miner(20000,100000,50000,200000),.45);
  near(expansion(100,12,50,200).freeExtension,.06);
  near(expansion(100,12,50,200).restrainedStress,-120);
  near(expansion(100,12,-50,200).restrainedStress,120);
  assert.deepEqual(trial('shaft',{material:'low'}).trace,r.trace);
  for(const fn of [()=>miner(1,0,1,1),()=>pendulum(5,.3,1),()=>tensile(10,1,1,1),
    ()=>expansion(15,32,5,200)])assert.throws(fn,RangeError);
});

test('engineering · equilibrium, hold, quench, temper, recovery and transformation limits',()=>{
  const stock=trial('shaft').initial;
  const cold={...stock,cold:.27};
  const cycle=(overrides={})=>heat(cold,{...defaults('shaft'),...overrides});
  assert.equal(cycle({peakT:727}).next.peakGamma,null);
  assert.equal(cycle({peakT:600}).next.peakGamma,0);
  const mix=cycle({peakT:800}).next;
  assert.ok(mix.peakGamma>0&&mix.peakGamma<1);
  assert.notEqual(mix.structure,'martensite');
  assert.equal(cycle({hold:0}).next.cold,.27);
  assert.equal(cycle({peakT:600}).next.cold,.135);
  assert.equal(cycle({peakT:680}).next.grains,'renewed');
  assert.equal(cycle({peakT:1000,hold:8}).next.grains,'grown');
  assert.equal(cycle({cycle:'normalize'}).next.grains,'refined');
  assert.equal(cycle({cycle:'austemper'}).next.structure,'bainite');
  assert.ok(cycle({cycle:'austemper'}).facts.includes('retained'));
  near(cycle({cycle:'anneal'}).next.pearlite,.57994579946);
  assert.equal(cycle().next.structure,'martensite');
  assert.ok(cycle().facts.includes('trapped'));
  assert.equal(trial('shaft').state.structure,'tempered');
  assert.equal(cycle({cycle:'induction'}).next.surface,'hardCase');
  assert.equal(cycle({cycle:'induction'}).next.cold,.27);
  assert.equal(cycle({cycle:'induction'}).next.structure,cold.structure);
});

test('engineering · marine shaft sizing, failed assemblies and rework',()=>{
  const good=trial('shaft');
  assert.ok(good.pass&&good.state.indicated&&good.state.conforming);
  assert.ok(trial('shaft',{torque:400}).failures.includes('concentration'));
  assert.ok(trial('shaft',{torque:400,basic:30,kt:1}).pass);
  assert.ok(trial('shaft',{countA:90000}).failures.includes('fatigue'));
  assert.ok(trial('shaft',{protection:'exposed'}).failures.includes('corrosion'));
  assert.ok(trial('shaft',{material:'high'}).failures.includes('crack'));
  assert.ok(trial('shaft',{bias:10,boreBias:-10}).failures.includes('interference'));
  assert.ok(trial('shaft',{bias:10,boreBias:-10,gapAim:-20}).pass);
  const tooLarge=trial('shaft',{bias:24,tool:'caliper'});
  assert.ok(!tooLarge.state.conforming&&tooLarge.state.indicated);
  assert.ok(tooLarge.failures.includes('tolerance'));
  const noTemper=trial('shaft',{route:plans.shaft.route.filter(x=>x!=='temper')});
  assert.ok(noTemper.failures.includes('brittle')&&noTemper.failures.includes('crack'));
});

test('engineering · gear uses actual tooth count, core assignment and remaining case',()=>{
  const r=trial('gear');
  assert.ok(r.pass);
  near(r.results.pitch,72);
  near(r.results.toothForce,1666.66666667);
  near(r.results.caseLeft,.5);
  near(r.initial.carbon,.18);
  near(r.results.carbonSkin,.8);
  assert.equal(r.state.structure,'lowCore');
  assert.equal(r.state.surface,'temperedCase');
  const miss=trial('gear',{trim:.6});
  assert.equal(miss.results.caseLeft,0);
  assert.ok(miss.failures.includes('wear'));
  assert.ok(trial('gear',{lubrication:'dry'}).problems.includes('scuff'));
  assert.ok(trial('gear',{torque:100}).problems.includes('pitting'));
  assert.ok(trial('gear',{torque:100,teeth:40}).pass);
  assert.ok(!trial('gear',{cycle:'harden'}).pass);
  const wrongOrder=trial('gear',{route:['forge','rough','heat','hob','temper','finish','inspect','assemble','service']});
  assert.ok(wrongOrder.observations.includes('cutThrough')&&!wrongOrder.pass);
});

test('engineering · bearing seizure withholds fictitious sliding and identifies heat risk',()=>{
  const r=trial('bearing');
  assert.ok(r.pass&&r.results.hotGap>r.results.coldGap&&r.results.power>0);
  const seized=trial('bearing',{riseShaft:150});
  assert.ok(seized.results.hotGap<0&&!Object.hasOwn(seized.results,'power'));
  assert.ok(seized.failures.includes('interference'));
  const dry=trial('bearing',{lubrication:'dry'});
  near(dry.results.power/r.results.power,50);
  assert.ok(dry.problems.includes('hot')&&dry.problems.includes('starved'));
  assert.ok(trial('bearing',{rpm:0}).results.power===0);
  assert.ok(trial('bearing',{bias:15,boreBias:-15,gapAim:-30}).problems.includes('seized'));
});

test('engineering · base volume, ageing order and independent flatness check',()=>{
  const r=trial('base');
  assert.ok(r.pass);
  near(r.results.cavity,100);
  near(r.results.need,3.09278350515);
  near(r.results.voidVolume,0);
  near(r.results.flatness,2.6);
  near(r.results.drift,3.56);
  const starved=trial('base',{feed:0});
  near(starved.results.voidVolume,3);
  assert.ok(starved.failures.includes('casting'));
  assert.ok(trial('base',{gradient:10}).problems.includes('segregation'));
  const route=['cast','age','rough','finish','inspect','assemble','service'];
  assert.ok(trial('base',{route}).results.drift>r.results.drift);
  assert.ok(trial('base',{route:route.filter(k=>k!=='age'),flatLimit:5}).problems.includes('warped'));
  assert.ok(trial('base',{flatLimit:5}).pass);
});

test('engineering · arbitrary routes, rejection atomicity, invalidated readings and replay',()=>{
  for(const id of keys){
    const vars=defaults(id), original=structuredClone(vars);
    const r=simulate(id,vars);
    assert.ok(r.pass&&r.state.served,id);
    assert.deepEqual(vars,original);
    assert.deepEqual(simulate(id,vars),r);
    for(let i=0;i<vars.route.length;i++){
      const prefix=trial(id,{route:vars.route.slice(0,i+1)});
      assert.deepEqual(prefix.state,r.steps[i].state);
    }
    const rejected=trial(id,{route:['service',...vars.route]});
    assert.ok(!rejected.pass&&rejected.steps[0].reason&&!rejected.steps[0].state.served);
    assert.deepEqual(rejected.steps[0].state,rejected.initial);
    assert.deepEqual(rejected.state,r.state);
    assert.ok(!trial(id,{route:[]}).pass);
    assert.notEqual(trial(id,{seed:900}).state.offset,r.state.offset);
  }
  const invalidated=trial('shaft',{route:[...plans.shaft.route,'heat']});
  assert.ok(!invalidated.state.inspected&&!invalidated.state.assembled&&!invalidated.state.served);
  assert.ok(!Object.hasOwn(invalidated.results,'reading')&&!Object.hasOwn(invalidated.results,'localTau'));
  assert.ok(invalidated.failures.includes('distortion'));
  near(objectives(25,15,0),15);near(objectives(25,15,100),25);
});

test('engineering · workshop isolation, one permitted route and malformed copies',()=>{
  const w=new Workshop(),stock=w.scene.items[0],before=structuredClone(stock);
  assert.ok(sourceEligible(stock));
  assert.ok(!sourceEligible(w.scene.items[1]));
  for(const altered of [{size:null},{marks:null},{seed:'NaN'},{stored:true},{thermal:{...stock.thermal,solidFraction:.2}}])
    assert.ok(!sourceEligible({...stock,...altered}));
  const p=defaults('shaft',stock);
  const r=simulate('shaft',p,stock);
  assert.deepEqual(stock,before);
  assert.equal(r.initial.source,stock.id);
  // 5 × 2.8 × 3.4 cm³ at 7.8 g/cm³. Only IEEE-754 rounding is admissible.
  near(r.initial.massG,371.28,371.28*Number.EPSILON);
  assert.deepEqual(r.operations.map(x=>x.op),['forge','harden','temper']);
  assert.throws(()=>validate('shaft',p,null),RangeError);
  assert.deepEqual(simulate('shaft',{...p,torque:400},stock).operations,[]);
});

test('engineering · validate every control, enum, edge case and units',()=>{
  for(const id of keys){
    const p=defaults(id);
    for(const entries of Object.values(controls(id)))for(const [key,spec] of Object.entries(entries)){
      for(const v of spec.options??[spec.min,spec.max]){
        const r=reportRun(trial(id,{[key]:v}));
        for(const [k,n] of Object.entries(r.results)){
          assert.ok(Number.isFinite(n),[id,key,k]);
          assert.ok(r.labels[k]&&r.units[k],[id,key,k]);
        }
      }
      for(const v of [null,'__proto__',Infinity,NaN,{},false,undefined])
        assert.throws(()=>validate(id,{...p,[key]:v}),RangeError);
    }
    for(const invalid of [{...p,route:['constructor']},{...p,route:Array(21).fill('inspect')},
      {...p,rawHtml:'<svg>'},{...p,seed:2.5},{...p,route:['inspect',null]}])
      assert.throws(()=>validate(id,invalid),RangeError);
  }
  assert.throws(()=>defaults('__proto__'),RangeError);
});

test('engineering · plots, localized reports, reference integrity',()=>{
  for(const [key,[zh,en]] of Object.entries(words)){
    assert.ok(zh&&en&&!/\p{Script=Han}/u.test(en),key);
    assert.equal(local(key),zh);
  }
  const urls=new Set();
  for(const r of engineeringReferences){
    assert.ok(!urls.has(r.url));
    urls.add(r.url);
    assert.equal(new URL(r.url).protocol,'https:');
    for(const k of ['title','authors','publisher','accessed','license','chapter','supportedClaims','dataScope','limitations'])
      assert.ok(r[k]?.length,k);
  }
  for(const id of keys){
    const r=reportRun({...trial(id),time:'2026-12-29T00:00:00.000Z'});
    assert.equal(r.time,'2026-12-29T00:00:00.000Z');
    assert.equal(reportRun({...trial(id),serial:2}).workpieceId,'trial-'+id+'-727-r2');
    for(const [k,value] of Object.entries(r.initial)){
      assert.ok(Object.hasOwn(words,k),k);
      assert.notEqual(typeof value,'boolean',k);
    }
    if(['shaft','gear'].includes(id)){
      assert.match(r.limitations.join(' '),/20 °C 起点/);
      assert.match(r.limitations.join(' '),/公差为 2a/);
    }
    assert.ok(r.sources.every(url=>urls.has(url)));
    assert.match(r.svg,/^<svg /);
    assert.doesNotMatch(r.svg,/NaN|Infinity|undefined|<script|onload|href=/);
    const graph=plotData(r,'curve');
    near(probePoint(graph,.0075).y,300);
    near(probePoint(graph,.7).y,500);
    near(probePoint(graph,1).y,375);
    near(probePoint(plotData(r,'sn'),1).y,.45);
  }
  const zero=trial('shaft',{countA:0,countB:0});
  near(probePoint(plotData(zero,'sn'),1).y,0);
});
