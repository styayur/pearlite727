import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createPhysics } from '../dist/physics.js';
import { rotate, partPose, angle } from '../dist/physics-geometry.js';
import { Workshop, byId } from '../dist/workshop.js';
import { encodeScene, decodeScene } from '../dist/storage.js';

const dt=1/60, upright=[0,0,0,1], up=[0,1,0];
const tick=(p,n)=>{for(let i=0;i<n;i++) p.step(dt);};
const near=(a,b,tol=.03)=>assert.ok(Math.abs(a-b)<tol,`${a} vs ${b} (tolerance ${tol} cm)`);
const distance=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
function stock(id,size,position,material='medium') {
  const item=structuredClone(new Workshop().scene.items.find(p=>p.recipe.id===material));
  Object.assign(item,{id,size,position:[position[0],position[2]],motion:{position,rotation:upright,
    linear:[0,0,0],angular:[0,0,0],sleeping:false}});
  return item;
}
async function setup(t,items,callbacks={}) {
  const w=new Workshop();
  if(items) {w.scene.items=items;w.scene.next=100;}
  const p=await createPhysics(callbacks);
  t.after(()=>p.dispose());
  p.sync(w.scene);
  const run=(action,fields)=>{const id=w.run(action,fields);p.sync(w.scene);return id;};
  return {w,p,run};
}

test('vendored offline WebAssembly and license match their lock manifest',()=>{
  const base=new URL('../dist/vendor/rapier/',import.meta.url);
  const manifest=JSON.parse(readFileSync(new URL('manifest.json',base)));
  assert.equal(manifest.version,'0.19.3');
  for(const [path,{sha256}] of Object.entries(manifest.files)) {
    assert.equal(createHash('sha256').update(readFileSync(new URL(path,base))).digest('hex'),sha256);
  }
});

test('fixed tick, quaternion interpolation, 3 cm pickup and persistent legacy coordinates',async t=>{
  const item=stock('p1',[1,2,1],[2,1,-4]);
  delete item.motion;
  const {w,p,run}=await setup(t,[item]);
  run('take',{id:'p1'});
  p.step(dt);
  const before=p.pose('p1',0), after=p.pose('p1',1);
  near(before.position[1],1);
  near(p.pose('p1',.5).position[1],(before.position[1]+after.position[1])/2,.00001);
  assert.ok(after.position[1]>1 && after.position[1]<4);
  tick(p,60);
  near(p.pose('p1').position[1],4);
  p.turn('y',Math.PI*.5);
  tick(p,60);
  near(rotate(p.pose('p1').rotation,[1,0,0])[2],-1);
  const saved=decodeScene(encodeScene(w.scene));
  assert.deepEqual(saved.items[0].motion,w.scene.items[0].motion);
  run('drop',{id:'p1'});
  tick(p,300);
  near(p.pose('p1').position[1],1);
  assert.equal(p.active,false);
  assert.equal(w.scene.items[0].motion.sleeping,true);
  assert.deepEqual(w.scene.items[0].position,[w.scene.items[0].motion.position[0],w.scene.items[0].motion.position[2]]);
});

test('held sweep catches a 0.1 cm wall between endpoints, then gravity and contact audio take over',async t=>{
  let dropX; const sounds=[];
  const mover=stock('p1',[.4,.4,.4],[-1,3,0]),wall=stock('p2',[.1,12,8],[0,6,0]);
  const {w,p,run}=await setup(t,[mover,wall],{onDrop(){dropX=p.pose('p1').position[0];},onContact:e=>sounds.push(e)});
  run('take',{id:'p1'});p.target([30,3,0]);p.step(dt);
  assert.equal(w.scene.held,null);
  near(dropX,-.25,.025);
  tick(p,420);
  near(p.pose('p1').position[1],.2,.04);
  assert.equal(byId(w.scene,'p1').motion.sleeping,true);
  assert.ok(sounds.some(e=>e.otherId==='p2' && e.speed>7));
  assert.ok(sounds.some(e=>e.otherId===null));
  assert.equal(byId(w.scene,'p2').marks.length,0);
});

test('held translation follows the critically damped solution and carries velocity across retargeting',async t=>{
  const {p,run}=await setup(t,[stock('p1',[1,1,1],[0,5,0])]);
  run('take',{id:'p1'});p.target([8,5,0]);
  const omega=24,decay=Math.exp(-omega*dt);
  p.step(dt);
  const x=8-8*(1+omega*dt)*decay, v=8*omega**2*dt*decay;
  near(p.pose('p1').position[0],x,.00001);
  // Retarget to the current position while the item is moving. It should
  // continue forward, then settle back to this point with no velocity reset.
  p.target([x,5,0]);p.step(dt);
  near(p.pose('p1').position[0],x+v*dt*decay,.00001);
  tick(p,90);near(p.pose('p1').position[0],x,.001);
  p.target([50,5,0]);
  for(let i=0;i<12;i++) {
    const before=p.pose('p1').position;
    p.step(dt);assert.ok(distance(before,p.pose('p1').position)<=168*dt+.0001);
  }
});

test('rotational sweep catches the far end of a thin rod with its centre stationary',async t=>{
  const rod=stock('p1',[12,.5,.5],[0,4,0]);
  const post=stock('p2',[.1,9,.1],[4,4.5,-4]);
  const {w,p,run}=await setup(t,[rod,post]);
  run('take',{id:'p1'});p.target([0,4,0]);p.turn(up,Math.PI*.5);
  for(let i=0;i<90 && w.scene.held;i++)p.step(dt);
  assert.equal(w.scene.held,null);
  const rotation=angle(upright,p.pose('p1').rotation);
  assert.ok(rotation>.63 && rotation<.84,`blocked at ${rotation} rad`);
});

for(const [partId,z] of [['p1',0],['p3',6]]) {
  test(`compound sweep blocks on the actual hammer member ${partId}`,async t=>{
    const sounds=[];
    const {w,p,run}=await setup(t,[stock('p1',[2,1,2],[-4,.5,0]),stock('p2',[.4,12,.5],[0,6,z]),
      stock('p3',[7,.8,.8],[-12,.4,-8],'low')],{onContact:e=>sounds.push(e)});
    const hammer=run('assemble',{id:'p1',other:'p3'});
    run('take',{id:hammer});tick(p,40);
    p.target([16,3.5,0]);
    for(let i=0;i<20 && w.scene.held;i++)p.step(dt);
    assert.equal(w.scene.held,null);
    assert.ok(sounds.some(e=>e.partId===partId && e.otherId==='p2'),JSON.stringify(sounds));
  });
}

test('fast thin sheet lands on a stack and stays above the supporting surface',async t=>{
  const top=stock('p3',[3,.1,3],[0,20,0],'low');
  top.motion.linear=[0,-800,0];
  const {p,w}=await setup(t,[stock('p1',[9,2,9],[0,1,0]),stock('p2',[6,1,6],[0,2.5,0],'copper'),top]);
  for(let i=0;i<360;i++) {
    p.step(dt);
    assert.ok(p.pose('p3').position[1]>2.9);
  }
  near(p.pose('p3').position[1],3.05,.04);
  assert.ok(w.scene.items.every(p=>p.motion.sleeping));
});

test('strike confirms the selected face once, updates workshop and rebounds without passive tool audio',async t=>{
  const sounds=[];let hits=0,atHit;
  const {w,p,run}=await setup(t,null,{onContact:e=>sounds.push(e)});
  const hammer=run('assemble',{id:'p1',other:'p3'});
  run('take',{id:hammer});tick(p,90);sounds.length=0;
  const b=byId(w.scene,'p2'),[x,y,z]=b.motion.position;
  const start=()=>p.strike(hammer,b.id,null,[x,y+b.size[1]/2,z],up,()=>{
    hits++;atHit=p.pose(hammer).position[1];
    near(atHit-byId(w.scene,'p1').size[0]/2,p.pose(b.id).position[1]+b.size[1]/2,.04);
    run('strike',{id:b.id,u:.5,v:.5});
  });
  assert.equal(start(),true);
  assert.equal(start(),false);
  tick(p,5);p.cancelStrike();tick(p,100);
  assert.equal(hits,0);
  assert.equal(start(),true);
  tick(p,120);
  assert.equal(hits,1);
  assert.equal(byId(w.scene,b.id).marks.length,1);
  assert.equal(byId(w.scene,b.id).history.filter(h=>h.action==='敲击').length,1);
  assert.ok(p.pose(hammer).position[1]>atHit+.5);
  assert.equal(p.striking,false);
  assert.equal(w.scene.held,hammer);
  assert.ok(!sounds.some(e=>[e.id,e.otherId].includes(hammer)));
  assert.equal(start(),true);
  p.sync(decodeScene(encodeScene(w.scene)),{reset:true});tick(p,140);
  assert.equal(hits,1);
});

test('wrong part or an intervening object cannot confirm the selected punch contact',async t=>{
  const {w,p,run}=await setup(t,[stock('p1',[5,.8,.8],[-8,.4,0]),stock('p2',[6,1,6],[4,.5,0]),
    stock('p3',[5,2,5],[4,2,0],'copper')]);
  run('punch',{id:'p1'});run('take',{id:'p1'});tick(p,60);
  let hit=0;
  assert.equal(p.strike('p1','p2','p3',[4,1,0],up,()=>hit++),false);
  assert.equal(p.strike('p1','p2',null,[4,1,0],up,()=>hit++),true);
  tick(p,180);assert.equal(hit,0);assert.equal(p.striking,false);
  assert.equal(byId(w.scene,'p2').marks.length,0);
});

test('disassembly starts at rotated mount transforms, and cut children retain the parent frame',async t=>{
  const {w,p,run}=await setup(t,null);
  const tool=run('assemble',{id:'p1',other:'p3'});
  run('take',{id:tool});p.target([-10,12,-10]);p.turn('y',Math.PI/2);tick(p,90);
  const root=p.pose(tool),head=byId(w.scene,'p1'),handle=byId(w.scene,'p3');
  const mounted=partPose(root,{offset:[0,0,(head.size[2]+handle.size[0])/2],rotation:[0,-Math.SQRT1_2,0,Math.SQRT1_2]});
  run('disassemble',{id:tool});
  assert.ok(distance(root.position,p.pose('p1').position)<.02);
  assert.ok(distance(mounted.position,p.pose('p3').position)<.02);
  assert.ok(angle(mounted.rotation,p.pose('p3').rotation)<.001);
  assert.equal(p.pose(tool),null);
  const first=run('cut',{id:'p1',fraction:.25});
  const kids=w.scene.items.filter(part=>part.origin==='p1');
  assert.equal(kids.length,2);
  for(const child of kids) assert.ok(angle(root.rotation,p.pose(child.id).rotation)<.001);
  near(distance(p.pose(kids[0].id).position,p.pose(kids[1].id).position),head.size[0]/2+.05);
  const original=p.pose(first);
  run('section',{id:first});
  assert.deepEqual(p.pose(first),original);
  run('take',{id:first});p.target([-20,16,-20]);tick(p,160);
  assert.ok(distance(p.pose(kids[0].id).position,p.pose(kids[1].id).position)>5);
});

test('coincident restored boxes separate before solving, storage releases bodies, outliers recover',async t=>{
  const pieces=['p1','p2','p3'].map(id=>stock(id,[2,1,2],[0,.5,0]));
  const {p,w,run}=await setup(t,pieces);
  assert.ok(p.pose('p3').position[1]>2.49);
  p.step(dt);
  assert.ok(w.scene.items.every(item=>Math.hypot(...item.motion.linear)<24));
  run('store',{id:'p2'});assert.equal(p.pose('p2'),null);
  run('retrieve',{id:'p2',position:[20,5]});near(p.pose('p2').position[0],20);
  const free=byId(w.scene,'p1');
  free.motion.position=[49,3,8]; free.motion.linear=[500,0,0];
  p.sync(w.scene,{reset:true});tick(p,200);
  assert.ok(Math.abs(p.pose('p1').position[0])<50);
  assert.ok(p.pose('p1').position[1]>.46);
  p.dispose();p.dispose();assert.equal(p.active,false);assert.equal(p.pose('p3'),null);
});

test('restored held pose stays at its saved height and follows lateral targets at that height',async t=>{
  const {w,p,run}=await setup(t,null);
  run('take',{id:'p1'});
  p.target([-7,13.25,4]);p.turn('z',.62);tick(p,90);
  const saved=decodeScene(encodeScene(w.scene));
  const m=byId(saved,'p1').motion, [x,y,z]=m.position;
  p.sync(saved,{reset:true});tick(p,180);
  assert.equal(saved.held,'p1');
  near(p.pose('p1').position[1],y,.0001);
  assert.ok(angle(m.rotation,p.pose('p1').rotation)<.0001);
  p.target([x+8,y,z-3]);tick(p,90);
  near(p.pose('p1').position[0],x+8);
  near(p.pose('p1').position[1],y,.0001);
});

test('removing a sleeping stack support wakes its neighbour before any solver tick',async t=>{
  const base=stock('p1',[4,2,4],[0,1,0]), middle=stock('p2',[2,2,2],[0,3,0]);
  const top=stock('p3',[1,1,1],[0,4.5,0]);
  base.motion.sleeping=middle.motion.sleeping=top.motion.sleeping=true;
  const {p,w,run}=await setup(t,[base,middle,top]);
  p.sync(w.scene,{reset:true});
  assert.equal(p.active,false);
  assert.equal(byId(w.scene,'p2').motion.sleeping,true);
  run('store',{id:'p1'});
  assert.equal(p.active,true);
  assert.equal(byId(w.scene,'p2').motion.sleeping,false);
  assert.equal(byId(w.scene,'p3').motion.sleeping,false);
  tick(p,10);assert.ok(p.pose('p2').position[1]<1.8);
  tick(p,300);near(p.pose('p2').position[1],1);
  near(p.pose('p3').position[1],2.5);
  assert.equal(p.active,false);
});

test('slow shallow approach stops in the hand; a renewed firm push releases at the same wall',async t=>{
  const {p,w,run}=await setup(t,[stock('p1',[1,1,1],[-1.001,3,0]),stock('p2',[1,8,4],[0,4,0])]);
  run('take',{id:'p1'});p.target([-.89,3,0]);tick(p,60);
  assert.equal(w.scene.held,'p1');near(p.pose('p1').position[0],-1,.01);
  p.target([5,3,0]);tick(p,2);assert.equal(w.scene.held,null);
  tick(p,240);assert.equal(w.scene.items[0].motion.sleeping,true);
});
