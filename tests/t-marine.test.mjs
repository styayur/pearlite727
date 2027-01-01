import test from 'node:test';
import assert from 'node:assert/strict';
import {bearing,bearingFrom,stribeck,journal,slider,cycle,diesel,shaft,shaftFrom,network,propeller,water,cam,fourBar} from '../dist/t-marine-model.js';
import {axialProfile} from '../dist/t-marine-lube.js';
import {frictionFactor} from '../dist/t-marine-network.js';
import {cylinder} from '../dist/tech-geometry.js';
import {lessons,ratings,sources} from '../dist/t-marine-book.js';
const close=(a,b,tol=1e-8)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=tol,`${a} vs ${b}, tolerance ${tol}`);
const part=(id,actual)=>({id,actual,revision:7,material:{id:'steel',density:7.85,alpha:12e-6}});
const {PI,cos,sin,hypot}=Math;

test('vented short journal has parabolic axial solution with zero end pressure',()=>{
  for(const n of [2,4,8,16,128]){
    const {u,integral}=axialProfile(n);
    for(let j=0;j<=n;j++)close(u[j],(j/n)*(1-j/n)/2,1e-13);
    close(integral,1/12,1e-13);
  }
  const q=bearing({mode:'given',ecc:0});
  close(q.capacity,0);close(q.pMax,0);close(q.hMin,60);
  assert.throws(()=>axialProfile(3));
});

test('half-film clipping, load projections and continuous peak converge without moving grid values',()=>{
  for(const ecc of [.1,.75,.95]){
    const data=[32,64,128,256,1024,2048].map(sectors=>bearing({mode:'given',ecc,sectors}));
    for(const result of data){
      assert.ok(result.field.slice(result.field.length/2).every(a=>a.pressure===0));
      assert.ok(result.pMax+1e-12>=result.gridMax);
      assert.ok(result.peak<PI&&result.peak>PI/2);
      close(result.pMax,data[0].pMax,1e-9);
    }
    const finest=data.at(-1);
    assert.ok(Math.abs(finest.quadratureError)<Math.abs(data[0].quadratureError));
    close(finest.capacity,finest.reference,finest.reference*1e-7);
  }
});

test('S15 scales with μ and speed and inverse square clearance at fixed eccentricity',()=>{
  const p={mode:'given',ecc:.54,temp:40},q=bearing(p);
  close(bearing({...p,viscosity:.09}).capacity/q.capacity,2);
  close(bearing({...p,rpm:1800}).capacity/q.capacity,2);
  close(bearing({...p,clearance:.24}).capacity/q.capacity,.25);
  const hot=bearing({temp:70}),cold=bearing({temp:30});
  assert.ok(hot.ecc>cold.ecc&&hot.hMin<cold.hMin);
  close(cold.reference,8000,1e-6);
  assert.ok(!bearing({rpm:0}).converged);
  assert.equal(bearing({mode:'dry'}).rise,null);assert.equal(bearing({mode:'dry'}).friction,.25);
  assert.equal(bearing({mode:'given',ecc:.95,roughness:2}).regime,'mixed');
  assert.equal(bearing({mode:'given',ecc:.95,roughness:5}).regime,'boundary');
  assert.ok(stribeck().every((q,i,a)=>!i||q.rpm>a[i-1].rpm));
});

test('S16 real stepped, hollow and tapered geometry, paired bore, no mutation or hidden stock',()=>{
  const actual={length:840,sections:[{x0:0,x1:420,d0:70,d1:70,b0:10,b1:10},{x0:420,x1:840,d0:90,d1:100,b0:10,b1:10}]};
  const a=part('a',actual),b=part('b',cylinder(114,30,90.1)),before=structuredClone([a,b]);
  close(journal(a,.5).d,90);close(journal(a,.75).d,95);
  close(bearingFrom(a,b).clearance,.1);
  assert.equal(journal(a,.75).tapered,true);
  const p=shaftFrom(a,b),q=shaft(p);
  assert.equal(q.parts.length,3);assert.equal(q.parts[0].b0,10);
  close(p.density,7850);close(q.L,2040);close(q.balance,0,1e-4);
  assert.deepEqual([a,b],before);
  assert.throws(()=>bearingFrom(a,b,{station:.75}),/interference/);
  assert.throws(()=>bearingFrom(a,a),/distinct/);
  assert.throws(()=>bearingFrom(a,part('z',cylinder(120,40))),/bore/);
});

test('calculation includes support compliance in the Rayleigh quotient and preserves bending equilibrium',()=>{
  for(const [stiffness,rpm] of [[1000,794.103709647],[10000,0],[1e7,0]]){
    const a=shaft({tailDiameter:100,stiffness,intervals:4}),b=shaft({tailDiameter:100,stiffness,intervals:36});
    close(a.critical,b.critical,1e-4);
    if(rpm)close(a.critical,rpm,1e-4);
    close(a.balance,0,1e-4);close(a.momentResidual,0,.1);
    close(a.twist,2200*1000*3000/(206000/2.6*PI*100**4/32)*180/PI,1e-8);
    close(a.power,2*PI*6*2.2);
  }
  const a=shaft({offset:0}),b=shaft({offset:.1});
  assert.ok(a.reactions[1]<b.reactions[1]);
  close(a.critical,b.critical);close(a.torsional,b.torsional);
  close(a.reactions.reduce((x,y)=>x+y),b.reactions.reduce((x,y)=>x+y),1e-4);
});

test('S17 end reserve, local journal diameter and expansion control the available film',()=>{
  const a=shaft(),b=shaft({temp:110,sleeveTemp:20,clearance:.05});
  close(a.extension,1.26);close(a.reserve,.74);
  assert.ok(a.bearing&&a.bearing.power>0&&a.hotClearance>0);
  assert.ok(b.hotClearance<0&&b.reserve<0&&!b.bearing);
  const c=shaft({length:4500,rear:.70,temp:20,sleeveTemp:20});
  close(c.journalD,100);close(c.hotClearance,10.15);
  const bottom=shaft({load:-1e4});assert.ok(bottom.unloaded);assert.equal(bottom.bearing,null);
});

test('S18–19 exact pin distances, stroke, material point, speed and direction over both strokes',()=>{
  for(const rod of [170,320,650,1800])for(let angle=0;angle<=720;angle+=3){
    const q=slider({rod,angle,point:.37});
    close(hypot(q.pinX,q.pinY),160);
    close(hypot(q.pinX,q.sliderY-q.pinY),rod);
    close(hypot(q.pinX-q.pointX,q.pinY-q.pointY),rod*.37);
    close(q.sliderY+q.position,rod+160);
    if(angle%180===0){close(q.velocity,0);close(q.position,angle%360?320:0)}
    else assert.equal(Math.sign(q.velocity),Math.sign(sin(angle*PI/180)));
  }
  const a=diesel({rpm:420}),b=diesel({rpm:840});
  close(b.acceleration,4*a.acceleration);close(b.velocity,2*a.velocity);close(b.inertia,-85*b.acceleration);
  assert.ok(Math.abs(a.error)<Math.abs(diesel({rod:320}).error));
  assert.throws(()=>slider({rod:160}),/rod/);
});

test('dual cycle limits recover textbook Diesel and Otto balances',()=>{
  for(const c of [7,14,22]){
    const k=1.4;
    const q=cycle({compression:c,pressureRatio:1,cutoff:2});
    close(q.efficiency,1-(2**k-1)/(k*c**(k-1)));close(q.boundary,q.work);
    const o=cycle({compression:c,pressureRatio:2,cutoff:1});
    close(o.efficiency,1-c**(1-k));
    close(o.imep*o.volume,o.work);close(o.thermalResidual,0,1e-7);
  }
  assert.throws(()=>cycle({cutoff:1,pressureRatio:1}),/heat/);
});

test('linkage remains closed, rejects toggle and cam meets both dwells without jumps',()=>{
  for(const side of [1,-1])for(let angle=0;angle<360;angle+=3){
    const q=fourBar({side,angle});
    close(hypot(q.cx-135,q.cy),90);close(hypot(q.cx-q.bx,q.cy-q.by),120);
    const a=fourBar({angle,side,rpm:48});close(a.rodA,4*q.rodA);close(a.rockerW,2*q.rockerW);
  }
  assert.throws(()=>fourBar({angle:180,rod:90,rocker:90}),/toggle/);
  for(const angle of [0,120,160,280,360]){
    const q=cam({angle});close(q.velocity,0);close(q.acceleration,0);
    close(q.lift,angle===120||angle===160?15:0);
  }
  close(cam({angle:60}).velocity,.09);assert.throws(()=>cam({rise:300}),/cam/);
});

test('S20 pressure head, flow conservation, valve response and feasible root',()=>{
  for(const branch of ['parallel','series']){
    const a=network({branch}),b=network({branch,valve:.25});
    assert.ok(a.feasible&&b.feasible&&b.flow<a.flow&&b.head>a.head);
    close(a.continuity,0,1e-9);close(a.energyResidual,0,1e-9);close(a.splitResidual,0,1e-9);
    close(a.stations[6].pressure,101.325);
    close(a.stations[2].energy-a.stations[1].energy,a.head);
    close(a.useful,a.power*a.eta);
    if(branch==='parallel')close(a.one.loss,a.two.loss);
    else close(a.one.flow,a.two.flow);
  }
  for(const [p,issue] of [[{valve:0},'closed'],[{rpm:0},'stopped'],[{height:45},'shutoff'],[{height:-50},'gravity']]){
    const y=network(p);assert.equal(y.issue,issue);assert.equal(y.energyResidual,null);assert.deepEqual(y.stations,[]);
  }
  assert.ok(network({lift:10}).margin<0);assert.ok(network({temp:85}).margin<0);
  close(frictionFactor(1000),.064);assert.ok(water(20).vapor<water(80).vapor);
});

test('S21 propeller coefficients, physical domain, bollard and pressure reserve',()=>{
  const a=propeller(),b=propeller({rpm:720,speed:8});
  close(b.thrust,4*a.thrust);close(b.torque,4*a.torque);close(b.power,8*a.power);
  close(a.thrust*4/a.power,a.eta);close(propeller({speed:0}).eta,0);
  assert.ok(propeller({depth:6}).sigma>a.sigma);
  assert.equal(propeller({speed:1.8,rpm:360,diameter:.3}).advance,1);
  assert.equal(propeller({rpm:0}).torque,null);
  assert.equal(propeller({speed:100}).thrust,null);
  assert.equal(propeller({depth:.1}).submerged,false);
});

test('invalid state inputs and non-finite values rejected before reporting',()=>{
  for(const [fn,p] of [[shaft,{rear:.5}],[shaft,{bearingPosition:.081}],[shaft,{stiffness:0}],
    [shaft,{material:'constructor'}],[shaft,{material:['steel']}],[slider,{engine:'wrong'}],[bearing,{sectors:17}],[bearing,{viscosity:Infinity}],
    [bearing,{mode:'unknown'}],[network,{bends:.2}],[network,{branch:'x'}],[network,{valve:1e-30}],
    [network,{diameter:'45'}],[propeller,{speed:NaN}],[slider,{angle:Infinity}],[cam,{rpm:-1}]])
    assert.throws(()=>fn(p));
});

test('all mechanism and marine lessons have linked sources, exercises, labs and evidence scopes',()=>{
  const unique=new Set(lessons.map(q=>q.id));
  assert.equal(unique.size,lessons.length);assert.ok(lessons.length>=15);
  for(const q of lessons){
    assert.ok(q.sections.length>=2&&q.refs.length>0&&q.example.steps.length>1&&q.task.solution);
    for(const r of q.refs)assert.ok(sources.some(s=>s.id===r&&s.url.startsWith('https://')),r);
    for(const id of q.related)assert.ok(unique.has(id),id);
    for(const k of ['title','mistake','boundary','lead'])assert.equal(q[k].length,2);
  }
  for(const r of ratings)assert.ok(r.material&&r.dataset&&r.scope&&r.lab&&/^L[012]$/.test(r.level));
});

test('near-zero heat, tiny nonzero speeds and exposed blade tips stay explicit',()=>{
  const q=cycle({compression:2,pressureRatio:1+Number.EPSILON,cutoff:1});
  close(q.efficiency,1-2**(-.4),1e-12);
  const b=cycle({compression:2,pressureRatio:1,cutoff:1+Number.EPSILON});
  close(b.efficiency,1-2**(-.4),1e-12);
  assert.throws(()=>propeller({rpm:1e-300,speed:0}),/rpm/);
  assert.throws(()=>propeller({rpm:0,speed:1e-300}),/speed/);
  assert.equal(propeller({rpm:0,speed:0}).sigma,null);
  assert.equal(shaft({blade:10}).torqueMargin,null);
  assert.ok(Number.isFinite(shaft({blade:10,depth:7}).torqueMargin));
});
