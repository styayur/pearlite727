import {test} from 'node:test';
import assert from 'node:assert/strict';
import {base,cylinder,gear} from '../dist/tech-geometry.js';
import {measure,forms,surfaceProfile,toleranceFit,stackLimits} from '../dist/tech-measure.js';
const near=(a,b,e=1e-9)=>assert.ok(Math.abs(a-b)<=e,[a,b]);
const part=(actual,design=actual)=>({actual,design,id:'A',revision:4,material:{alpha:12e-6},seed:727,temperature:20});
const shaft={length:50,sections:[
  {x0:0,x1:25,d0:20,d1:20.02,b0:10,b1:10.04},
  {x0:25,x1:50,d0:26,d1:26,b0:0,b1:0}
]};
test('P4 positions use actual dimensions, sign, datum, probe direction and the right shoulder',()=>{
  const p=part(shaft);
  near(measure(p,{x:12.5}).truth,20.01);
  near(measure(p,{x:25}).truth,26);
  near(measure(p,{x:0,x2:25,type:'step'}).truth,-3);
  near(measure(p,{type:'inner',x:12.5}).truth,10.02);
  near(measure(p,{type:'depth'}).truth,25);
  near(measure(p,{type:'length'}).truth,50);
  assert.throws(()=>measure(p,{type:'depth',datum:'right'}),/bore/);
  assert.throws(()=>measure(p,{type:'inner',x:26}),/bore/);
  const q=part({...cylinder(20,50),keyway:{x0:1,x1:32,width:5,depth:3}});
  near(measure(q,{angle:90}).truth,17);near(measure(q,{angle:0}).truth,20);
  near(measure(q,{angle:90,x:36}).truth,20);
  const block=part({...base(40,18,5),relief:{nx:2,ny:1,depths:[0,1]}});
  near(measure(block,{type:'width'}).truth,18);
  near(measure(block,{type:'height',x:30}).truth,4);
  near(measure(block,{type:'height',x:10}).truth,5);
  near(measure(part(gear(2,30)),{type:'outer'}).truth,64);
});
test('P4 repeatability and separated corrections for temperature, contact, zero and quantisation',()=>{
  const p=part(cylinder(20,40)),op={x:4,zero:9.5,contact:4,temperature:120,samples:12};
  const q=measure(p,op);
  near(q.truth,20);near(q.actual,20.024);near(q.step,.001);
  assert.deepEqual(q,measure(p,op));assert.notDeepEqual(q.errors,measure(p,{...op,seed:99}).errors);
  near(q.value,(q.mean-.0095)/1.0012);
  near(q.uB,.001/Math.sqrt(12));assert.ok(q.expanded>0);
  assert.equal(q.partId,p.id);assert.equal(q.revision,p.revision);
  assert.ok(q.readings.every((x,i)=>Math.abs(x-q.actual-.0095-q.errors[i])<.00050001));
  assert.equal(measure(p,{samples:1}).decision,'review');
  assert.equal(measure(p,{instrument:'ruler'}).decision,'review');
  assert.equal(measure(p,{tolerance:0}).pass,true);
  assert.equal(measure(p,{lower:20,upper:20.03}).decision,'review');
  assert.equal(measure(p,{instrument:'dial',nominal:19.8}).mean,.2);
});
test('P4 no reading over a blind hole, an outlying section rejects the part',()=>{
  assert.throws(()=>measure(part(shaft),{type:'inner',sections:3}),/bore/);
  const out=part({length:50,sections:[{x0:0,x1:50,d0:20,d1:19.96,b0:12,b1:12.06}]},cylinder(20,50,12));
  const q=measure(out,{type:'outer',sections:3,tolerance:.02});
  assert.deepEqual(q.stations.map(r=>r.pass),[true,true,false]);
  assert.equal(q.pass,false);near(q.value,19.962);assert.equal(q.decision,'reject');
  const m=measure(out,{type:'inner',sections:3});assert.equal(m.stations.length,3);assert.equal(m.pass,false);
  assert.equal(measure(part(cylinder(20,50)),{nominal:20,tolerance:.02}).decision,'accept');
});
test('P4 nine form proxies separate centring, form, orientation and datum effects',()=>{
  const p=part(cylinder(20,50));
  for(const type of forms){
    const r=measure(p,{type});near(r.truth,0);assert.ok(r.stats.method&&!r.stats.virtual);
  }
  const check=(type,o,v)=>near(measure(p,{type,...o}).truth,v);
  check('runout',{eccentricity:40},.08);check('runout',{eccentricity:40,datum:'centres'},0);
  check('roundness',{eccentricity:40,lobe:12},.024);
  check('position',{eccentricity:12,tilt:20},.044);
  check('straightness',{tilt:30,bow:20},.02);
  check('parallelism',{tilt:30},.03);
  check('flatness',{bow:14,tilt:15},.014);check('perpendicularity',{tilt:15},.015);
  check('totalRunout',{tilt:40},.04);check('cylindricity',{lobe:10,tilt:30},.02);
  near(measure(part(shaft),{type:'cylindricity'}).truth,3);
});
test('P4 profile reuses the last matching surface zone, unit conversion and filtering assumptions',()=>{
  const p=part(cylinder(35,50,20));
  p.surface={zones:[{x0:0,x1:50,inner:false,ra:2,method:'turn'},{x0:8,x1:40,inner:false,ra:.6,method:'grind'},{x0:0,x1:50,inner:true,ra:.3,method:'hone'}]};
  const main=surfaceProfile(p,12);
  assert.equal(surfaceProfile(p,1).method,'turn');
  assert.equal(surfaceProfile(p,8).method,'grind');assert.equal(surfaceProfile(p,40).method,'turn');
  assert.equal(surfaceProfile(p,50).method,'turn');
  assert.equal(main.method,'grind');assert.equal(surfaceProfile(p,12,{inner:true}).method,'hone');
  near(main.theoreticalRa,1.5625);assert.ok(main.Ra<main.Rq&&main.Rq<main.Rt);
  near(measure(p,{type:'roughness',x:12}).truth,main.Ra/1000);
  assert.throws(()=>surfaceProfile(p,12,{radius:.05,feed:.11}),/sampling/);
  assert.throws(()=>measure(p,{type:'roughness',cutoff:2,feed:.01}),/sampling/);
});
test('P4 limited IT grades, signed worst-case chain and conditional RSS',()=>{
  const a=toleranceFit(20);near(a.hole.min,20);near(a.hole.max,20.021);near(a.shaft.min,19.987);
  assert.equal(a.type,'clearance');assert.equal(toleranceFit(20,'H',7,6,7).type,'transition');
  assert.equal(toleranceFit(30,'H',7,6,50).type,'interference');
  assert.throws(()=>toleranceFit(18));assert.throws(()=>toleranceFit(31));assert.throws(()=>toleranceFit(25,'H',9));
  const members=[{sign:1,min:20,max:21},{sign:-1,min:12,max:13},{sign:-1,min:7,max:8}];
  const b=stackLimits(members);assert.deepEqual(b,{worst:{min:-1,max:2},statistical:null});
  near(stackLimits(members,true).statistical.sigma,Math.sqrt(3)/6);
  assert.throws(()=>stackLimits([]));
});
test('P4 invalid records fail without modifying geometry or control inputs',()=>{
  const p=part(shaft),before=JSON.stringify(p);
  for(const op of [{x:-1},{x:Infinity},{angle:361},{instrument:'bad'},{samples:1.5},{samples:50},{sections:0},{sections:100},{zero:NaN},{type:'inner',instrument:'micrometer'},{type:'flatness',start:5,end:4},{lower:20,upper:19}]){
    assert.throws(()=>measure(p,op));
  }
  assert.equal(before,JSON.stringify(p));
});

test('P4 bore CMM reconstructs three compensated contacts on each actual section',()=>{
  const p=part(cylinder(30,40,20.035)),r=measure(p,{type:'inner',instrument:'cmm',angle:61,sections:3});
  for(const row of r.stations){
    near(row.truth,20.035);assert.equal(row.contacts.length,3);
    for(const [x,y,z] of row.contacts){near(x,row.x);near(Math.hypot(y,z),row.truth/2)}
  }
});

test('P4 interval probes end on the selected land, point probes retain the right shoulder',()=>{
  const p=part({length:80,sections:[
    {x0:0,x1:30,d0:20,d1:20,b0:8,b1:8},
    {x0:30,x1:80,d0:26,d1:26,b0:0,b1:0}
  ]});
  for(const type of ['straightness','parallelism','cylindricity','totalRunout','position']){
    near(measure(p,{type,end:30}).truth,0);
    near(measure(p,{type,inner:true,end:30}).truth,0);
    assert.throws(()=>measure(p,{type,inner:true,end:30.0001}),/bore/);
  }
  near(measure(p,{type:'cylindricity',start:30}).truth,0);
  near(measure(p,{type:'roundness',x:30,end:30}).stats.min,13);
  assert.throws(()=>measure(p,{type:'roundness',inner:true,x:30,end:30}),/bore/);
  assert.throws(()=>measure(part(cylinder(16,20)),{type:'position',inner:true,start:1,end:2}),/bore/);
  near(measure(part(shaft),{type:'cylindricity',inner:true,end:25}).truth,.02);
});
