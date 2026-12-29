import test from 'node:test';
import assert from 'node:assert/strict';
import {fit,fitType,chain,summarize,scale,circleThrough,gauge} from '../dist/metrology.js';
import {contactReading} from '../dist/instruments.js';
import {evaluateFeature,profileStats} from '../dist/geometry-lab.js';
import {manufacture,measure,assemble,histogram} from '../dist/precision.js';
const near=(a,b,error=1e-9)=>assert.ok(Math.abs(a-b)<error,a+' ≠ '+b);
const settings={basic:20,basis:'H',holeGrade:7,shaftGrade:6,offset:-5,holeActual:21,shaftActual:-18};
test('P3 · H and h limits, touching boundaries, signs and worst-case closure',()=>{
  const a=fit(settings);
  assert.deepEqual(a.hole,{lo:0,hi:21,min:20,max:20.021,width:21,size:20.021,pass:true});
  near(a.shaft.min,19.982);near(a.shaft.max,19.995);
  assert.equal(a.min,5);assert.equal(a.max,39);assert.equal(a.gap,39);
  const b=fit({...settings,basis:'h',offset:-25});
  assert.equal(b.shaft.hi,0);assert.equal(b.type,'transition');
  assert.equal(b.hole.pass,false);assert.equal(b.shaft.pass,false);
  assert.equal(fit({...settings,offset:40}).type,'interference');
  assert.equal(fitType(0,30),'clearance');assert.equal(fitType(-30,0),'interference');
  const stack=chain([{...a.hole,sign:1},{min:7.98,max:8.02,sign:-1},{min:6.99,max:7.01,sign:-1}]);
  near(stack.min,4.97);near(stack.max,5.051);
  for(const v of [18,30.1,NaN,Infinity])assert.throws(()=>fit({...settings,basic:v}),RangeError);
  for(const v of [5,'prototype','__proto__',null])assert.throws(()=>fit({...settings,shaftGrade:v}),RangeError);
  assert.throws(()=>chain([]),RangeError);assert.throws(()=>fitType(4,-2),RangeError);
});
test('P3 · independent size extremes and classifications over both bases',()=>{
  for(const basis of ['H','h'])for(const holeGrade of [6,7,8])for(const shaftGrade of [6,7,8])for(let offset=-40;offset<=40;offset++){
    const f=fit({...settings,basis,holeGrade,shaftGrade,offset});
    const ends=[f.hole.min,f.hole.max].flatMap(h=>[f.shaft.min,f.shaft.max].map(d=>Math.round(1000*(h-d))));
    assert.equal(f.max,Math.max(...ends));assert.equal(f.min,Math.min(...ends));
    assert.equal(f.type,ends.every(n=>n>=0)?'clearance':ends.every(n=>n<=0)?'interference':'transition');
  }
});
test('P3 · scales carry to the next main division, zero bias and repeatability',()=>{
  assert.deepEqual(scale('caliper',20.15),{main:20,tick:3,step:.05,reading:20.15});
  assert.deepEqual(scale('micrometer',20.63),{main:20.5,tick:13,step:.01,reading:20.63});
  assert.equal(scale('micrometer',1.005).reading,1.01);
  assert.equal(scale('dial',-.035).reading,-.03);
  assert.equal(scale('caliper',.075).reading,.1);
  assert.equal(scale('micrometer',20.499).main,20.5);
  assert.equal(scale('dial',-.03).reading,-.03);
  for(const name of ['caliper','micrometer','dial']){
    for(let trial=0;trial<10;trial++){
      const a=contactReading(name,80,trial,true),b=contactReading(name,80,trial,false);
      near(b.reading-a.reading,2*a.step);near(a.reading,a.main+a.tick*a.step);
    }
  }
  const s=summarize([20,20.01,20.02],.01);
  near(s.mean,20.01);near(s.uA,.01/Math.sqrt(3));near(s.uB,.01/Math.sqrt(12));near(s.uc,Math.sqrt(.0001*5/12));
  assert.equal(summarize([20],.05).uc,null);
  assert.throws(()=>summarize([NaN],.01));assert.throws(()=>scale('bad',0));
});
test('P3 · GO/NO-GO directions, inclusive limits and probe fits',()=>{
  for(const tool of ['plug','ring'])for(const v of [19.97,19.98,20,20.02,20.03]){
    const r=gauge(tool,v,19.98,20.02);
    assert.equal(r.pass,Math.abs(v-20)<.020001);
    assert.equal(r.go,tool==='plug'?v>=19.98:v<=20.02);
  }
  const f=circleThrough([[5,5],[2,8],[-1,5]]);
  near(f.diameter,6);near(f.x,2);near(f.y,5);
  assert.throws(()=>circleThrough([[0,0],[1,1],[2,2]]));
  near(contactReading('cmm',100,2,true).reading,20.1,.005);
});
test('P3 · eight zones, datum prerequisite, roughness and equality',()=>{
  for(const [kind,expected] of Object.entries({straight:12,flat:24,round:24,cylinder:29,position:26,runout:24,parallel:12,perpendicular:12})){
    const p={kind,a:12,b:['parallel','perpendicular'].includes(kind)?0:5,tolerance:expected,datum:false};
    const before=evaluateFeature(p);near(before.required,expected);
    if(['parallel','perpendicular','position','runout'].includes(kind))assert.equal(before.pass,null);
    assert.equal(evaluateFeature({...p,datum:true}).pass,true);
    assert.equal(evaluateFeature({...p,datum:true,tolerance:expected-.1}).pass,false);
  }
  assert.deepEqual(profileStats([3,5,3,5]),{Ra:1,Rq:1});
  const p=evaluateFeature({kind:'rough',a:4,b:0,tolerance:3});
  near(p.stats.Rq,Math.sqrt(8));near(p.stats.Ra,8/Math.PI,.02);assert.equal(p.pass,true);
  assert.throws(()=>evaluateFeature({kind:'round',a:NaN,b:0,tolerance:1}));
});
const plan={process:'finish',instrument:'micrometer',n:100,seed:727,bias:0};
const complete=p=>assemble(measure(manufacture(p)));
test('P3 · seed 727 fixture, equipment time, production and inspection streams',()=>{
  const r=complete(plan);
  assert.deepEqual(r,complete(plan));
  assert.deepEqual([r.good,r.accepted,r.falseAccept,r.falseReject,r.success,r.remaining,r.time],[182,160,1,23,61,38,8566]);
  near(r.cost,8566/61);
  const blanks=p=>manufacture(p).parts;
  assert.deepEqual(blanks(plan),blanks({...plan,instrument:'caliper'}));
  assert.notDeepEqual(blanks(plan),blanks({...plan,seed:729}));
  assert.throws(()=>assemble(manufacture(plan)));
  for(const seed of [-1,2**32,NaN,.5])assert.throws(()=>manufacture({...plan,seed}));
});
test('P3 · independently recount all accepted pairs, yields and zero denominators',()=>{
  for(const process of ['turn','finish','grind'])for(const instrument of ['caliper','micrometer','comparator'])for(const seed of [0,727,4294967295]){
    const r=complete({...plan,seed,instrument,process});
    const good=r.parts.filter(({actual:v,kind})=>kind==='hole'?v>=0&&v<=21:v>=-18&&v<=-5);
    assert.equal(r.good,good.length);assert.equal(r.good+r.falseAccept-r.falseReject,r.accepted);
    const seen=new Set();
    const passes=r.pairs.filter(({hole,shaft,gap})=>{
      assert.ok(!seen.has(hole)&&!seen.has(shaft+plan.n));seen.add(hole);seen.add(shaft+plan.n);
      const a=r.parts[hole],b=r.parts[plan.n+shaft];
      assert.ok(a.accept&&b.accept);
      near(a.actual-b.actual,gap);return gap>=5&&gap<=39;
    }).length;
    assert.equal(r.success,passes);assert.equal(r.rate,r.pairs.length?passes/r.pairs.length:null);
    if(!passes)assert.equal(r.cost,null);
    assert.equal(histogram(r.parts.map(x=>x.actual)).reduce((a,b)=>a+b,0),200);
  }
});
