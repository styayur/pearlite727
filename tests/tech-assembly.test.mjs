import {test} from 'node:test';
import assert from 'node:assert/strict';
import {gear,cylinder,base} from '../dist/tech-geometry.js';
import {assemble,motionAt,solveJoints} from '../dist/tech-assembly.js';

const near=(a,b,e=1e-9)=>assert.ok(Math.abs(a-b)<e,[a,b]);
const part=(actual,design=actual,alpha=12e-6)=>({actual,design,material:{alpha}});
const pinion=part(gear(2,20)),wheel=part(gear(2,40));
const shaft=part(cylinder(20,40)),bush=part(cylinder(32,22,20.02));
test('P5 coordinate constraints — ranks, redundant rows, conflicts and locked drive',()=>{
  for(const [kind,dof] of Object.entries({coaxial:2,coincident:3,parallel:4,perpendicular:5,distance:5,fixed:0,revolute:1,prismatic:1})){
    const q=solveJoints([kind]);assert.equal(q.dof,dof);assert.equal(q.rank,6-dof);
  }
  assert.deepEqual(solveJoints(['coaxial','coincident']).free,['rx']);
  assert.deepEqual(solveJoints(['coaxial','parallel']).warnings,['redundant']);
  assert.deepEqual(solveJoints(['parallel','perpendicular']).problems,['conflict']);
  assert.deepEqual(solveJoints([{kind:'distance',distance:5},{kind:'distance',distance:2}]).problems,['conflict']);
  const locked=assemble(shaft,bush,{type:'joint',joint:'revolute',extra:'fixed'});
  assert.ok(!locked.movable&&!locked.pass&&locked.problems.includes('locked'));
  const slide=assemble(shaft,bush,{type:'joint',joint:'prismatic',rpm:60});
  near(motionAt(slide,.25).slide,.5);near(motionAt(slide,.5).slide,1);near(motionAt(slide,.25).output,0);
  assert.throws(()=>solveJoints(['wrong']));
});
test('S07 S08 the worst fit comes from actual, full-length linear segments and thermal expansion',()=>{
  const taper={length:20,sections:[
    {x0:0,x1:10,d0:20,d1:20.03,b0:0,b1:0},
    {x0:10,x1:20,d0:19.8,d1:19.8,b0:0,b1:0}
  ]};
  const sleeve=part(cylinder(35,18,20.02));
  const bad=assemble(part(taper,cylinder(20,20)),sleeve,{});
  assert.ok(!bad.pass&&bad.problems.includes('interference'));
  near(bad.designGap,.02);near(bad.gap,-.01);near(bad.station,10);near(bad.maxGap,.22);
  const cold=assemble(shaft,bush,{type:'shaft',rpm:750});
  near(cold.gap,.02);near(cold.radialGap,.01);near(cold.axialGap,18);
  const hot=assemble(shaft,bush,{temperature:150});
  near(hot.gap,-.0112);assert.equal(hot.pass,false);assert.equal(hot.power,null);near(motionAt(hot,1).input,0);
  const expanded=assemble(shaft,bush,{temperature:150,mateTemperature:150});assert.ok(expanded.pass);
  const offset=assemble(part(taper),part(cylinder(30,8,20.02)),{offset:10,shoulder:true});
  assert.ok(offset.pass&&offset.shoulder);near(offset.gap,.22);
  assert.ok(!assemble(shaft,bush,{offset:28}).pass);
});
test('P5 support, press fit, material mismatch, power and geometry failures',()=>{
  const force=part(cylinder(20.04,40));
  const tight=assemble(force,bush,{press:true});
  assert.ok(tight.pass&&tight.warnings.includes('elasticity'));near(tight.outputRpm,600);
  assert.ok(!assemble(force,bush,{press:true,maxPress:.001}).pass);
  assert.ok(!assemble(shaft,bush,{press:true}).pass);
  const bearing=assemble(shaft,bush,{type:'bearing',load:1000,mu:.005,rpm:600});
  near(bearing.power,Math.PI);near(bearing.pressure,1000/(22*20));near(bearing.velocity,.2*Math.PI);
  assert.ok(!assemble(shaft,part(cylinder(32,22)),{}).pass);
  assert.ok(!assemble(part(base(25,10,10)),bush,{}).pass);
  assert.ok(!assemble(shaft,bush,{offset:40}).pass);
  const thermal=assemble(shaft,part(bush.actual,bush.design,18e-6),{temperature:100,mateTemperature:100});
  near(thermal.gap,20.02*(1+80*18e-6)-20*(1+80*12e-6));
});
test('S09 signed motion follows the pitch relation and reducer hierarchy, including reverse drive',()=>{
  for(const type of ['gear','reducer'])for(const rpm of [600,0,-230.5]){
    const r=assemble(pinion,wheel,{type,rpm});
    assert.ok(r.pass);near(r.center,60);near(r.ratio,2);near(r.outputRpm,-rpm/2);
    near(r.backlash,0);near(r.first.base,20*Math.cos(Math.PI/9));
    near(r.first.tip,22);near(r.second.root,37.5);near(r.contactRatio,1.6351859635714632);
    const t=motionAt(r,.175);near(t.input*20+(t.output-r.phase)*40,0);
    if(type==='reducer'){
      assert.equal(r.members.length,8);assert.equal(r.members[0].parent,'inputShaft');
      near(t.angles[0],t.angles[2]);near(t.angles[1]-r.phase,t.angles[5]);near(t.angles[3],0);
    }
  }
  assert.ok(assemble(part(gear(2,12)),wheel,{type:'gear'}).warnings.includes('undercut'));
  assert.ok(assemble(pinion,wheel,{type:'gear',center:60.1}).backlash>0);
});
test('S10 incompatible gears and impossible spacing never transmit motion',()=>{
  for(const mate of [part(gear(2,40,25)),part(gear(2.5,40)),shaft]){
    const r=assemble(pinion,mate,{type:'gear'});
    assert.ok(!r.pass&&!r.movable);near(motionAt(r,20).input,0);
  }
  for(const op of [{center:55},{center:100},{extra:'perpendicular'},{extra:'fixed'}]){
    const blocked=assemble(pinion,wheel,{type:'gear',...op});
    assert.ok(!blocked.pass);near(blocked.outputRpm,0);
  }
  assert.ok(assemble(pinion,wheel,{type:'gear'}).pass);
});
test('P5 key engagement uses the physical seat, hub wall and width',()=>{
  const slotted=part({...cylinder(20,42),keyway:{x0:4,x1:30,width:6,depth:3}});
  const op={type:'key',offset:4,keyLength:12,keyHeight:6,keyWidth:6};
  const a=assemble(slotted,bush,op);
  assert.ok(a.pass);near(a.outputRatio,1);near(motionAt(a,.17).input,motionAt(a,.17).output);
  for(const changed of [{keyLength:25},{keyWidth:7},{keyHeight:9},{offset:0}]){
    assert.ok(assemble(slotted,bush,{...op,...changed}).problems.includes('keySize'));
  }
  assert.ok(!assemble(shaft,bush,op).pass);
  assert.ok(assemble(shaft,bush,{...op,virtualSeat:true}).pass);
  assert.equal(assemble(shaft,bush,{type:'coupling'}).ratio,1);
});
test('P5 bolt, washer and nut require a compatible through hole, diameter, pitch and thread engagement',()=>{
  const a=part(cylinder(30,12,10.6)),b=part(cylinder(30,8,11));
  const op={type:'bolt',nominal:10,pitch:1.5,k:.2,torque:20};
  const q=assemble(a,b,op);assert.ok(q.pass&&!q.movable);near(q.preload,10000);near(q.grip,22);
  for(const change of [{length:24},{nutPitch:1.25},{nutDiameter:11}]){
    const v=assemble(a,b,{...op,...change});assert.ok(!v.pass);assert.equal(v.preload,null);
  }
  assert.ok(!assemble(a,shaft,op).pass);
});
test('P5 finite output, pure evaluation and unsupported inputs',()=>{
  const before=JSON.stringify([shaft,bush]);
  for(const op of [{rpm:Infinity},{mu:-1},{temperature:-1000},{type:'unknown'}])assert.throws(()=>assemble(shaft,bush,op));
  assert.throws(()=>assemble(shaft,shaft,{}));
  const r=assemble(shaft,bush,{});assert.deepEqual(r,JSON.parse(JSON.stringify(r)));
  assert.equal(JSON.stringify([shaft,bush]),before);
});

test('P5 mesh cannot run past the base tangent, a cutter warning alone keeps the drive free',()=>{
  for(const z of [8,12,14,16,20])for(const type of ['gear','reducer']){
    const small=part(gear(2,z));
    for(const [a,b] of [[small,wheel],[wheel,small]]){
      const r=assemble(a,b,{type,rpm:600});
      assert.equal(r.pass,z>=16);
      assert.equal(r.movable,z>=16);
      assert.equal(r.problems.includes('profile'),z<16);
      assert.equal(r.warnings.includes('undercut'),z<18);
      if(z<16){
        near(r.outputRpm,0);near(motionAt(r,3).input,0);
      }else assert.ok(motionAt(r,3).input>0);
    }
  }
});
