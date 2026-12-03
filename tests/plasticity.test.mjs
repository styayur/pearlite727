import test from 'node:test';
import assert from 'node:assert/strict';
import { Workshop, byId, tick } from '../dist/workshop.js';
import { deform, deformPoint, referencePoint, materialCoordinate, validPlastic } from '../dist/plasticity.js';
import { geometryCells, geometryBounds } from '../dist/shape-geometry.js';
import { buildMesh } from '../dist/bench-mesh.js';
import { stockMass, surfaceOffset } from '../dist/contact.js';
import R from '../dist/vendor/rapier/rapier.mjs';
import { createPhysics } from '../dist/physics.js';
import { partsOf, rotate, add } from '../dist/physics-geometry.js';
import { encodeScene, decodeScene } from '../dist/storage.js';

const near=(a,b,tolerance=1e-8)=>assert.ok(Math.abs(a-b)<=tolerance,`${a} ≠ ${b}`);
const steps=(physics,n=360)=>{for(let i=0;i<n;i++)physics.step();};
function press(w,target='p2',fields={}) {
  w.run('strike',{id:target,u:.5,v:.5,...fields});
}
function tool(w,material='medium') {
  const id=w.run('supply',{kind:'punch',material,position:[-15,0]});
  w.run('workMode',{id,mode:'press'});
  return id;
}
function heat(w,id,mode,target) {
  w.run(mode,{id,options:{target}});
  while(byId(w.scene,id).thermal.process)tick(w.scene);
}
function meshVolume(item) {
  return Math.abs(buildMesh(item,false).reduce((sum,{points:[a,b,c]})=>sum+
    a[0]*(b[1]*c[2]-b[2]*c[1])+a[1]*(b[2]*c[0]-b[0]*c[2])+a[2]*(b[0]*c[1]-b[1]*c[0]),0)/6);
}

test('pressing changes thickness and breadth, conserves mass and visible volume, and persists both participants',()=>{
  const w=new Workshop(),id=tool(w),before=stockMass(byId(w.scene,'p2'));
  press(w);
  const item=byId(w.scene,'p2'),head=byId(w.scene,id),box=geometryBounds(item);
  assert.ok(box.high[1]-box.low[1]<item.size[1]);
  assert.ok(box.high[2]-box.low[2]>item.size[2]);
  near(stockMass(item),before);
  near(meshVolume(item),item.size.reduce((a,b)=>a*b,1));
  assert.ok(item.thermal.coldWork>0 && head.thermal.coldWork>0);
  assert.equal(head.plastic.revision,1);
  assert.ok(item.plastic.nodes.every(node=>node.work>0));
  assert.deepEqual(decodeScene(encodeScene(w.scene)),w.scene);
});

test('multi-directional repeated contacts stay invertible with a bounded local displacement field',()=>{
  const w=new Workshop(),id=tool(w);
  w.run('workMode',{id,mode:'contact'});
  for(const axis of [2,0,1,2,1])press(w,'p2',{axis,sign:-1,point:[.35,.4,0],u:.35});
  const item=byId(w.scene,'p2');
  assert.equal(item.plastic.revision,5);
  for(const point of [[-1,.2,.5],[2,-.2,-1],[0,0,0]]) {
    const mapped=deformPoint(item,point);
    referencePoint(item,mapped).forEach((value,i)=>near(value,point[i]));
  }
  assert.ok(validPlastic(item));
  near(meshVolume(item)/item.size.reduce((a,b)=>a*b,1),1,.003);
  assert.ok(geometryCells(item).length>=1 && geometryCells(item).length<16);
});

test('material and thermal state change both sides of the same contact model',()=>{
  function response(material,treated=false,hot=false) {
    const w=new Workshop(),id=tool(w,material);
    if(treated){heat(w,'p1','heat',850);heat(w,'p1','quench',20);}
    if(hot)heat(w,'p1','heat',600);
    press(w,'p1');
    return [byId(w.scene,'p1').plastic.events[0].amount,byId(w.scene,id).plastic.events[0].amount];
  }
  const soft=response('copper'),hard=response('medium'),quenched=response('medium',true),hot=response('medium',false,true);
  assert.ok(soft[0]<hard[0] && soft[1]>hard[1]);
  assert.ok(quenched[0]<hard[0] && quenched[1]>hard[1]);
  assert.ok(hot[0]>hard[0]);
});

test('supported bending is permanent, repeatable, bounded and rejected without its fixture',()=>{
  const w=new Workshop(),id=tool(w),support=w.run('supply',{kind:'support',hold:false,position:[15,0]});
  w.run('take',{id});w.run('workMode',{id,mode:'bend'});
  assert.throws(()=>press(w,'p3'),/支承/);
  w.run('support',{id:'p3',other:support});
  const original=stockMass(byId(w.scene,'p3'));
  for(let i=0;i<3;i++)press(w,'p3');
  const rod=byId(w.scene,'p3');
  assert.ok(deformPoint(rod,[0,0,0])[1]<-.1);
  near(deformPoint(rod,[-rod.size[0]/2,0,0])[1],0);
  near(stockMass(rod),original);
  near(meshVolume(rod),rod.size.reduce((a,b)=>a*b,1));
  const saved=encodeScene(w.scene);
  w.run('recycle',{id:support});
  assert.throws(()=>press(w,'p3'),/支承/);
  assert.deepEqual(decodeScene(saved).items.find(p=>p.id==='p3').plastic,rod.plastic);
});

test('bent and dented cuts preserve ancestor coordinates, mass and reference mapping through repeated cuts',()=>{
  const w=new Workshop(),id=tool(w);
  w.run('workMode',{id,mode:'contact'});press(w);
  w.run('workMode',{id,mode:'press'});press(w);
  const parent=structuredClone(byId(w.scene,'p2')),mass=stockMass(parent);
  const childId=w.run('cut',{id:parent.id,fraction:.43});
  const children=w.scene.items.filter(p=>p.origin===parent.id);
  near(children.reduce((sum,p)=>sum+stockMass(p),0),mass);
  for(const child of children) {
    const [a,b]=child.domain;
    const position=deformPoint(child,[0,0,0]);
    const coordinate=materialCoordinate(child,position);
    near(coordinate.coordinate[0],(a+b)/2);
    assert.equal(coordinate.ancestor,parent.id);
    const source=deformPoint(parent,[((a+b)/2-.5)*parent.size[0],0,0]);
    position.forEach((value,i)=>near(value+child.cutOffset[i],source[i]));
    assert.ok(validPlastic(child));
  }
  w.run('cut',{id:childId,fraction:.5});
  assert.deepEqual(decodeScene(encodeScene(w.scene)),w.scene);
  const short=w.run('supply',{material:'copper',shape:'block',size:[.4,1,1],hold:false});
  deform(byId(w.scene,short),{mode:'press',axis:0,amount:.2});
  const before=encodeScene(w.scene);
  assert.throws(()=>w.run('cut',{id:short,fraction:.25}),/最小尺寸/);
  assert.equal(encodeScene(w.scene),before);
});

test('deformation limit rejection is atomic, section and recycle preserve state, remelting resets mapping with conserved mass',()=>{
  const w=new Workshop(),id=tool(w);
  let rejected=false;
  for(let i=0;i<150;i++) {
    const before=encodeScene(w.scene);
    try {press(w);}
    catch {assert.equal(encodeScene(w.scene),before);rejected=true;break;}
  }
  assert.ok(rejected);
  const item=structuredClone(byId(w.scene,'p2')),mass=stockMass(item);
  w.run('section',{id:item.id});
  assert.deepEqual(byId(w.scene,item.id),item);
  w.run('recycle',{id:item.id});w.run('undoRecycle');
  assert.deepEqual(byId(w.scene,item.id),item);
  heat(w,item.id,'heat',1150);
  assert.equal(byId(w.scene,item.id).plastic,undefined);
  near(stockMass(byId(w.scene,item.id)),mass);
});

test('legacy v4 defaults preserve old marks and reject malformed plastic geometry without changing the live scene',()=>{
  const w=new Workshop(),old=JSON.parse(encodeScene(w.scene));
  old.version=old.scene.version=4;old.model=old.scene.modelVersion='workshop-3';
  const migrated=decodeScene(JSON.stringify(old));
  assert.equal(migrated.version,6);assert.equal(migrated.items[0].plastic,undefined);
  tool(w);press(w);
  const saved=encodeScene(w.scene),bad=JSON.parse(saved);
  bad.scene.items[1].plastic.nodes[4].y=100;
  assert.throws(()=>decodeScene(JSON.stringify(bad)));
  assert.equal(encodeScene(w.scene),saved);
});

test('Rapier convex cells conserve mass, follow member frames, release and settle after repeated rebuilds',async t=>{
  const w=new Workshop(),id=tool(w);
  w.run('workMode',{id,mode:'contact'});
  press(w,'p2',{axis:2,point:[.5,.5,1]});
  const p=await createPhysics();t.after(()=>p.dispose());p.sync(w.scene);
  const item=byId(w.scene,'p2'),cells=partsOf(item,new Map());
  near(cells.reduce((sum,part)=>sum+part.mass,0)*1000,stockMass(item));
  assert.ok(cells.length>=1 && cells.length<16);
  for(let cycle=0;cycle<5;cycle++){
    w.run('take',{id:'p2'});p.sync(w.scene);steps(p,60);
    w.run('drop',{id:'p2'});p.sync(w.scene);steps(p);
    assert.ok(byId(w.scene,'p2').motion.position[1]>.05);
    assert.ok(byId(w.scene,'p2').motion.sleeping);
    p.sync(decodeScene(encodeScene(w.scene)),{reset:true});
  }
  p.dispose();assert.equal(p.step(),false);
});

test('cutting a legacy dent uses the full parent frame after collider subdivision',async t=>{
  const w=new Workshop(),id=tool(w);
  w.run('workMode',{id,mode:'contact'});press(w);
  const parent=structuredClone(byId(w.scene,'p2')),p=await createPhysics();
  t.after(()=>p.dispose());p.sync(w.scene);
  const center=p.pose('p2').position;
  w.run('cut',{id:'p2',fraction:.4});p.sync(w.scene);
  const children=w.scene.items.filter(item=>item.origin==='p2');
  near(p.pose(children[0].id).position[0],center[0]-.3*parent.size[0]-.025,1e-5);
  near(p.pose(children[1].id).position[0],center[0]+.2*parent.size[0]+.025,1e-5);
});

test('sampled convex proxy error stays bounded on dents, local deformation and bends',async t=>{
  const p=await createPhysics();t.after(()=>p.dispose());
  const w=new Workshop(),id=tool(w);
  w.run('workMode',{id,mode:'contact'});press(w);
  const dent=structuredClone(byId(w.scene,'p2'));
  press(w,'p2',{axis:2,point:[.5,.5,1]});
  const local=structuredClone(byId(w.scene,'p2'));
  const bent=structuredClone(byId(w.scene,'p3'));
  deform(bent,{mode:'bend',amount:.025});
  const results=[];
  for(const item of [dent,local,bent]) {
    const parts=partsOf(item,new Map());
    let error=0;
    for(let row=0;row<17;row++)for(let col=0;col<65;col++) {
      const u=(col+.5)/65,v=(row+.5)/17;
      const point=deformPoint(item,[(u-.5)*item.size[0],item.size[1]/2+surfaceOffset(item,u,v),(v-.5)*item.size[2]]);
      const ray=new R.Ray({x:point[0],y:100,z:point[2]},{x:0,y:-1,z:0});
      const times=parts.filter(part=>Math.abs(point[0]-part.offset[0])<=part.size[0]/2+1e-6 &&
        Math.abs(point[2]-part.offset[2])<=part.size[2]/2+1e-6).map(part=>
        part.shape.castRay(ray,{x:part.offset[0],y:part.offset[1],z:part.offset[2]},{x:0,y:0,z:0,w:1},200,true))
        .filter(time=>time>=0 && time<=200);
      assert.ok(times.length,'proxy must cover the sampled material surface');
      error=Math.max(error,Math.abs(100-Math.min(...times)-point[1]));
    }
    assert.ok(error<.08,`proxy surface error ${error} cm`);
    results.push({id:item.id,revision:item.plastic?.revision??0,maxErrorCm:error});
  }
  t.diagnostic(JSON.stringify(results));
});

test('deformed stack, actual contact commit and cancellation remain stable in the fixed-step solver',async t=>{
  const w=new Workshop();w.scene.items=[];w.scene.held=null;
  const ids=[];
  for(let i=0;i<4;i++){
    const id=w.run('supply',{material:'copper',shape:'sheet',size:[6,.8,4],position:[0,0],hold:false});
    const item=byId(w.scene,id);deform(item,{mode:'press',amount:.12});
    item.motion.position[1]=.4+i*.9;item.motion.sleeping=false;ids.push(id);
  }
  const p=await createPhysics();t.after(()=>p.dispose());p.sync(w.scene);steps(p,600);
  for(let i=1;i<ids.length;i++)assert.ok(p.pose(ids[i]).position[1]-p.pose(ids[i-1]).position[1]>.65);
  assert.ok(w.scene.items.every(item=>item.motion.sleeping));
  const id=w.run('supply',{kind:'press',position:[-14,0]});p.sync(w.scene);steps(p,60);
  const target=byId(w.scene,ids.at(-1));
  const point=add(target.motion.position,rotate(target.motion.rotation,deformPoint(target,[0,target.size[1]/2,0])));
  let commits=0;
  const strike=()=>p.strike(id,target.id,null,point,[0,1,0],()=>{
    commits++;press(w,target.id);p.sync(w.scene);
  },'press');
  assert.ok(strike());steps(p,3);p.cancelStrike();steps(p,180);assert.equal(commits,0);
  assert.ok(strike());steps(p,240);assert.equal(commits,1);
  assert.ok(w.scene.items.every(item=>item.motion.linear.every(value=>Math.abs(value)<900)));
});
