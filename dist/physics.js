import R from './vendor/rapier/rapier.mjs';
import { zero, identity, dot, add, sub, scale, length, clamp, limit, valid, vec, quat, xyz, xyzw,
  unit, cross, inverse, mul, rotate, slerp, angle, interpolate, partsOf, partPose, placed,
  intersects, obstacles, sweep } from './physics-geometry.js';
import { planStrike, strokeGoal, arrived } from './physics-strike.js';
import { containerSpec, cavityFloor } from './containers.js';
import { density } from './materials.js';

const dt = 1/60, cm = .01;
let ready;
const metres = v => vec(scale(v,cm));
const centimetres = v => scale(xyz(v),100);
const same = (a,b) => a && b && a.length===b.length && a.every((v,i)=>Math.abs(v-b[i])<1e-5);
const pristine = (position,rotation=identity) => ({position,rotation,linear:zero,angular:zero,sleeping:false});
const axes = {x:[1,0,0],y:[0,1,0],z:[0,0,1]};

// Exact fixed-target solution of x'' + 2ωx' + ω²(x-goal)=0 over one tick.
// Input velocity is the root origin's world velocity, in centimetres/second.
// Apply the handling speed cap before performing the swept movement.
function followSpring(position,target,velocity) {
  const omega=24, decay=Math.exp(-omega*dt), maxSpeed=168;
  const offset=sub(position,target), c=add(velocity,scale(offset,omega));
  const next=add(target,scale(add(offset,scale(c,dt)),decay));
  const nextVelocity=limit(scale(sub(velocity,scale(c,omega*dt)),decay),maxSpeed);
  if (length(sub(next,target))<.001 && length(nextVelocity)<.025)
    return {position:target,velocity:zero};
  return {position:add(position,limit(sub(next,position),maxSpeed*dt)),velocity:nextVelocity};
}

function initialMotion(item) {
  const m = item.motion ?? {}, planar = valid(item.position,2) ? item.position : [0,0];
  const p = valid(m.position,3) ? [...m.position] : [planar[0],(item.size?.[1]??0)/2,planar[1]];
  return {position:[clamp(p[0],-50,50),clamp(p[1],-10,80),clamp(p[2],-50,50)],
    rotation:valid(m.rotation,4) ? unit(m.rotation,identity) : identity,
    linear:valid(m.linear,3) ? limit(m.linear,900) : zero,
    angular:valid(m.angular,3) ? limit(m.angular,32) : zero, sleeping:m.sleeping===true};
}
function signature(item,index) {
  return [item.kind,...(item.parts.length ? item.parts.map(id=>index.get(id)) : [item])
    .flatMap(p=>[p.id,...p.size,p.recipe?.id,p.recipe?.carbon,p.container?.kind,p.plastic?.revision,p.fixture,JSON.stringify(p.marks)])].join('/');
}
function inherit(entry, pose) {
  const com = centimetres(entry.body.worldCom());
  const angular = xyz(entry.body.angvel());
  return {...pose, angular, linear:add(centimetres(entry.body.linvel()),cross(angular,sub(pose.position,com))),sleeping:false};
}
// Place changed geometry before inserting it into the solver. Exact shape
// distances allow existing stacks and adjacent rotated parts to stay in place.
function separate(parts, motion, others) {
  let p = {...motion,position:[...motion.position]};
  for (let pass=0; pass<=others.length; pass++) {
    let lift = 0;
    for (const part of parts) {
      const at = placed(part,p,null);
      for (const o of others) {
        if (!intersects(at.box,o.box)) continue;
        const contact = part.shape.contactShape(vec(at.position),quat(at.rotation),o.shape,vec(o.position),quat(o.rotation),0);
        if (contact && contact.distance < -.005) lift = Math.max(lift,o.box.hi[1]-at.box.lo[1]+.012);
      }
    }
    if (!lift) break;
    p.position[1]+=lift;
    p.sleeping=false;
  }
  return p;
}

/** Positions and linear velocities use cm and cm/s. Rotations are XYZW.
 * Call sync after workshop commands and sync(scene,{reset:true}) for undo/load.
 * step consumes one fixed tick. pose interpolates the last two solved frames.
 * target and turn operate on the currently held root, with world-space axes.
 */
export async function createPhysics({onDrop,onContact}={}) {
  await (ready ??= R.init());
  const world = new R.World({x:0,y:-9.81,z:0});
  world.lengthUnit=.04;
  world.timestep=dt;
  world.maxCcdSubsteps=4;
  world.numSolverIterations=8;
  world.integrationParameters.contact_natural_frequency=180;
  world.integrationParameters.normalizedAllowedLinearError=.0005;
  const queue = new R.EventQueue(true);
  const floorSize = [180,12,180], floorPose = {position:[0,-6,0],rotation:identity};
  const floor = placed({id:null,offset:zero,rotation:identity,size:floorSize,shape:new R.Cuboid(...scale(floorSize,.5))},floorPose,null);
  const ground = world.createCollider(R.ColliderDesc.cuboid(...scale(floorSize,.005)).setTranslation(0,-.06,0).setFriction(.72));
  const entries = new Map(), handles = new Map([[ground.handle,{owner:null,id:null}]]), lastSound = new Map();
  let scene, held, goal, stroke, followVelocity=zero, disposed=false, ticks=0;
  function updateLoads() {
    for(const e of entries.values()) {
      const c=e.item.container;
      if(!c || e.loadRevision===c.revision)continue;
      const batch=c.batches[0],mass=(batch?.flow.mass??0)/1000;
      const [l,,w]=containerSpec(c.kind).cavity;
      const height=mass?mass*1000/density(batch.recipe)/(l*w):0;
      // Uniform fill prism approximation, expressed in body-local metres.
      // Additional mass has no collider, so filling never seals the opening.
      const inertia=[height*height+w*w,l*l+w*w,l*l+height*height].map(n=>mass*n*.0001/12);
      e.body.setAdditionalMassProperties(mass,vec([0,(cavityFloor(e.item)+height/2)*cm,0]),
        vec(inertia),quat(identity),true);
      e.body.recomputeMassPropertiesFromColliders();
      e.loadRevision=c.revision;
    }
  }
  function writeMotion(item,m) {
    item.motion={position:[...m.position],rotation:[...m.rotation],linear:[...m.linear],angular:[...m.angular],sleeping:m.sleeping};
    item.position=[m.position[0],m.position[2]];
  }
  function publish(e) {
    const m = e.now;
    writeMotion(e.item,m);
    if (!e.members.length) return;
    const com=centimetres(e.body.worldCom());
    for (const [i,member] of e.members.entries()) {
      const part=e.parts.find(part=>part.id===member.id);
      const pose=partPose(m,{offset:part.memberOffset,rotation:part.memberRotation});
      writeMotion(member,{...pose,linear:add(m.linear,cross(m.angular,sub(pose.position,com))),
        angular:m.angular,sleeping:m.sleeping});
    }
  }
  function readBody(e) {
    e.now = {position:centimetres(e.body.translation()),rotation:unit(xyzw(e.body.rotation()),identity),
      linear:centimetres(e.body.linvel()),angular:xyz(e.body.angvel()),sleeping:e.body.isSleeping()};
    publish(e);
  }
  function insert(item,sig,parts,motion,members) {
    const others = obstacles(entries.values(),null,floor);
    const m = separate(parts,motion,others);
    const desc = R.RigidBodyDesc.dynamic().setTranslation(...scale(m.position,cm)).setRotation(quat(m.rotation))
      .setLinvel(...scale(m.linear,cm)).setAngvel(vec(m.angular)).setCcdEnabled(true)
      .setLinearDamping(.3).setAngularDamping(.9);
    const body = world.createRigidBody(desc);
    const e = {id:item.id,item,sig,body,parts,members,now:m,prev:m,colliders:[],
      radius:Math.max(...parts.map(p=>length(p.offset)+length(p.size)/2))};
    for (const part of parts) {
      const descriptor=part.points?R.ColliderDesc.convexHull(new Float32Array(part.points.flat().map(value=>value*cm))):
        R.ColliderDesc.cuboid(...scale(part.size,.005));
      const collider = world.createCollider(descriptor
        .setTranslation(...scale(part.offset,cm)).setRotation(quat(part.rotation)).setMass(part.mass)
        .setFriction(.58).setRestitution(.08).setActiveEvents(R.ActiveEvents.COLLISION_EVENTS),body);
      e.colliders.push(collider.handle);
      handles.set(collider.handle,{owner:item.id,id:part.id});
    }
    // Only restore sleep on a support. An old save or a removed support
    // must not leave a free body suspended forever.
    if (m.sleeping && !length(m.linear) && !length(m.angular)) {
      if (parts.some(part=>{
        const at=placed(part,m,null);
        return others.some(o=>{
          const near={lo:at.box.lo.map((v,i)=>v-(i===1?.025:0)),hi:at.box.hi};
          if (!intersects(near,o.box)) return false;
          if (o===floor) return at.box.lo[1]<=.025;
          // Near exact face/face tangency the shape query may return a zero
          // normal. Probe a little below the object to identify its support.
          const probe=add(at.position,[0,-.024,0]);
          const hit=part.shape.contactShape(vec(probe),quat(at.rotation),o.shape,vec(o.position),quat(o.rotation),.002);
          return hit && hit.normal2.y>.3;
        });
      })) body.sleep();
    }
    entries.set(e.id,e);
    readBody(e); e.prev=e.now;
    return e;
  }
  function remove(e) {
    for (const h of e.colliders) handles.delete(h);
    world.removeRigidBody(e.body);
    entries.delete(e.id);
  }
  function wakeNeighbours(changed) {
    // A newly restored sleeping stack has no solver contact graph yet.
    // Propagate the wake through touching neighbours before the first step.
    const pending=[changed];
    while (pending.length) {
      const support=pending.pop();
      const boxes=support.parts.map(part=>placed(part,support.now,support.id).box);
      for (const e of entries.values()) {
        if (e===changed || !e.body.isSleeping()) continue;
        if (e.parts.some(part=>{
          const box=placed(part,e.now,e.id).box;
          const near={lo:box.lo.map(v=>v-.05),hi:box.hi.map(v=>v+.05)};
          return boxes.some(other=>intersects(near,other));
        })) {
          e.body.wakeUp();
          readBody(e);
          pending.push(e);
        }
      }
    }
  }
  function cancelStrike() {
    if (stroke && entries.has(held)) {goal=entries.get(held).now;followVelocity=zero;}
    stroke=null;
  }
  function release(e) {
    if (!e) return;
    e.body.setBodyType(R.RigidBodyType.Dynamic,true);
    e.body.setLinvel(metres(limit(e.now.linear,160)),true);
    e.body.setAngvel(vec(limit(e.now.angular,10)),true);
  }
  function sync(next,{reset=false}={}) {
    if (disposed) return;
    if (reset) {
      cancelStrike();
      for (const e of entries.values()) remove(e);
      held=null;goal=null;lastSound.clear();
      queue.clear();
    }
    if (scene!==next && stroke && stroke.phase!=='rebound') cancelStrike();
    scene=next;
    const index = new Map(scene.items.map(p=>[p.id,p]));
    const roots = scene.items.filter(p=>!p.stored && !p.parent);
    const pending=[], derived=new Map();
    // Capture source poses while their Rapier bodies and mass properties exist.
    for (const e of entries.values()) {
      if (e.members.length) for (const p of e.parts) {
        const item=index.get(p.id);
        if (item && !item.parent && !item.stored) derived.set(p.id,inherit(e,
          partPose(e.now,{offset:p.memberOffset,rotation:p.memberRotation})));
      }
      if (index.has(e.id)) continue;
      const children=roots.filter(p=>p.origin===e.id && !entries.has(p.id) && p.domain)
        .sort((a,b)=>a.domain[0]-b.domain[0]);
      if (children.length!==2) continue;
      let edge=-e.item.size[0]/2;
      for (const [i,p] of children.entries()) {
        const offset=edge+p.size[0]/2+(i===0?-.025:.025);
        const local=p.cutOffset?add(p.cutOffset,[i===0?-.025:.025,0,0]):[offset,0,0];
        const pose={position:add(e.now.position,rotate(e.now.rotation,local)),rotation:e.now.rotation};
        derived.set(p.id,inherit(e,pose));
        edge+=p.size[0];
      }
    }
    for (const item of roots) {
      const e=entries.get(item.id), sig=signature(item,index);
      const edited=e && (item.motion && (!same(item.motion.position,e.now.position) || !same(item.motion.rotation,e.now.rotation))
        || !same(item.position,[e.now.position[0],e.now.position[2]]));
      if (e && e.sig===sig && !edited) {
        e.item=item;e.members=item.parts.map(id=>index.get(id));continue;
      }
      let motion=derived.get(item.id) ?? initialMotion(item);
      if (!e && item.parts.length && entries.has(item.parts[0])) motion=entries.get(item.parts[0]).now;
      if (e && edited && (!item.motion || same(item.motion.position,e.now.position)) && valid(item.position,2))
        motion={...motion,position:[item.position[0],motion.position[1],item.position[1]]};
      pending.push({item,sig,motion,parts:partsOf(item,index)});
    }
    const refresh=new Set(pending.map(p=>p.item.id));
    for (const e of entries.values()) {
      const item=index.get(e.id);
      if (!item || item.parent || item.stored || refresh.has(e.id)) {
        wakeNeighbours(e);
        remove(e);
      }
    }
    for (const p of pending) insert(p.item,p.sig,p.parts,p.motion,p.item.parts.map(id=>index.get(id)));
    if (held!==scene.held || refresh.has(held)) {
      const retainedGoal=held===scene.held && !stroke ? goal : null;
      cancelStrike();
      if (held!==scene.held) release(entries.get(held));
      held=entries.has(scene.held)?scene.held:null;
      const e=entries.get(held);
      if (e) {
        wakeNeighbours(e);
        if (!retainedGoal) followVelocity=reset?zero:limit(inherit(e,e.now).linear,168);
        e.body.setBodyType(R.RigidBodyType.KinematicPositionBased,true);
        goal=retainedGoal ?? {position:reset?e.now.position:[e.now.position[0],Math.min(80,e.now.position[1]+3),e.now.position[2]],rotation:e.now.rotation};
        readBody(e);
      } else goal=null;
    }
    if (stroke && (!entries.has(stroke.target) || refresh.has(stroke.target))) cancelStrike();
    updateLoads();
  }
  function target(position,rotation) {
    if (!held || stroke || !valid(position,3) || (rotation!==undefined && !valid(rotation,4))) return false;
    goal={position:[clamp(position[0],-50,50),clamp(position[1],-1,80),clamp(position[2],-50,50)],
      rotation:rotation?unit(rotation,goal.rotation):goal.rotation};
    return true;
  }
  function turn(axis,radians) {
    const v=valid(axis,3)?axis:axes[axis];
    if (!held || stroke || !v || !length(v) || !Number.isFinite(radians)) return false;
    const q=[...scale(unit(v,axes.y),Math.sin(radians/2)),Math.cos(radians/2)];
    return target(goal.position,mul(q,goal.rotation));
  }
  function strike(toolId,targetId,partId,point,normal,onHit,mode) {
    const tool=entries.get(toolId), other=entries.get(targetId);
    const candidates=other?.parts.filter(p=>p.id===(partId??targetId))??[];
    const part=candidates.sort((a,b)=>length(sub(partPose(other.now,a).position,point))-length(sub(partPose(other.now,b).position,point)))[0];
    if (disposed || stroke || held!==toolId || !tool || !part || other===tool ||
      !['punch','hammer'].includes(tool.item.kind) || !valid(point,3) || !valid(normal,3) ||
      length(normal)<1e-6 || typeof onHit!=='function') return false;
    stroke=planStrike(tool,other,part,point,normal,onHit,mode??tool.item.kind);
    return !!stroke;
  }
  function passive(a,b,speed) {
    if (!onContact || speed<7 || !a || !b) return;
    if (!a.owner) [a,b]=[b,a];
    const key=[a.owner,b.owner??'bench'].sort().join('/');
    if (ticks-(lastSound.get(key)??-100)<9) return;
    lastSound.set(key,ticks);
    onContact({id:a.owner,otherId:b.owner,partId:a.id,otherPartId:b.id,speed,strength:clamp(speed/140,.08,1)});
  }
  function control(e, events) {
    const other=stroke && entries.get(stroke.target);
    const part=other?.parts[stroke?.partIndex];
    if (stroke && (!part || (stroke.elapsed+=dt)>2)) cancelStrike();
    if (stroke) goal=strokeGoal(stroke,e,other,part);
    const current=e.now, delta=sub(goal.position,current.position), distance=length(delta);
    const radians=angle(current.rotation,goal.rotation);
    const rate=stroke ? (stroke.mode==='press'||stroke.mode==='punch'?22:30) : 17;
    const blend=1-Math.exp(-rate*dt);
    let position;
    if (stroke) {
      position=distance<.012?goal.position:add(current.position,limit(scale(delta,blend),3));
      followVelocity=zero;
    } else {
      const next=followSpring(current.position,goal.position,followVelocity);
      position=next.position;followVelocity=next.velocity;
    }
    const end={position,
      rotation:radians<.004?goal.rotation:slerp(current.rotation,goal.rotation,Math.min(blend,.21/radians))};
    const hit=(length(sub(end.position,current.position))>1e-6 || radians>1e-6) && sweep(e,end,obstacles(entries.values(),e,floor));
    const next=hit?hit.pose:end;
    e.body.setNextKinematicTranslation(metres(next.position));
    e.body.setNextKinematicRotation(quat(next.rotation));
    if (hit) {
      if (stroke?.phase==='advance' && hit.obstacle.owner===other.id && hit.obstacle.id===part.id &&
          hit.part.id===e.parts[0].id && dot(hit.normal,rotate(partPose(other.now,part).rotation,stroke.faceNormal))>.85) {
        const callback=stroke.onHit;
        stroke.phase='rebound';
        events.push(()=>{if (stroke?.onHit===callback) callback();});
      } else {
        const wasStrike=!!stroke;
        cancelStrike();
        const closing=Math.max(-dot(delta,hit.normal),-dot(sub(end.position,current.position),hit.normal));
        const approachSpeed=-dot(sub(end.position,current.position),hit.normal)/dt;
        if (!wasStrike && (closing<.08 || approachSpeed<1.5 && closing<.35) && hit.depth<.008 && radians<.008) {
          goal=next;followVelocity=zero; // Numeric grazing, including a nearly level floor drag.
          return;
        }
        const incoming=scale(sub(end.position,current.position),1/dt);
        const tangent=sub(incoming,scale(hit.normal,Math.min(0,dot(incoming,hit.normal))));
        // Finish this tick at first contact. Integrating a full dynamic tick
        // here would spend the same interval twice on fast angular impacts.
        events.push(()=>{
          release(e);
          e.body.setLinvel(metres(limit(tangent,120)),true);
          held=scene.held=null;goal=null;
          readBody(e);
          onDrop?.(e.id);
          if (!wasStrike) passive({owner:e.id,id:hit.part.id},{owner:hit.obstacle.owner,id:hit.obstacle.id},length(incoming));
        });
      }
    } else if (stroke && arrived(next,goal)) {
      const phases={lift:'align',align:'ready',ready:'advance'};
      if (phases[stroke.phase]) stroke.phase=phases[stroke.phase];
      else {stroke=null;goal=next;}
    }
  }
  function step(seconds=dt) {
    if (disposed || !scene || !Number.isFinite(seconds) || seconds<=0) return false;
    const events=[], quiet=stroke ? [stroke.tool,stroke.target] : [];
    for (const e of entries.values()) e.prev=e.now;
    if (held && goal) control(entries.get(held),events);
    world.step(queue);
    ticks++;
    queue.drainCollisionEvents((h1,h2,started)=>{
      const a=handles.get(h1),b=handles.get(h2);
      if (!started || !a || !b || quiet.includes(a.owner) || quiet.includes(b.owner)) return;
      const va=entries.get(a.owner)?.prev.linear??zero, vb=entries.get(b.owner)?.prev.linear??zero;
      events.push(()=>passive(a,b,length(sub(va,vb))));
    });
    for (const e of entries.values()) {
      if (!e.now.sleeping || !e.body.isSleeping()) readBody(e);
      const [x,y,z]=e.now.position;
      if (!valid(e.now.position,3) || Math.abs(x)>50.001 || Math.abs(z)>50.001 || y< -4) {
        const rescue=separate(e.parts,pristine([clamp(x||0,-42,42),4,clamp(z||0,-42,42)]),
          obstacles(entries.values(),e,floor));
        e.body.setTranslation(metres(rescue.position),true); e.body.setRotation(quat(rescue.rotation),true);
        e.body.setLinvel(vec(zero),true); e.body.setAngvel(vec(zero),true);
        readBody(e);e.prev=e.now;
      }
    }
    if (ticks%120===0) for (const [key,t] of lastSound) if (ticks-t>=9) lastSound.delete(key);
    for (const notify of events) notify();
    return true;
  }
  function pose(id,alpha=1) {
    const e=entries.get(id);
    if (!e) return null;
    return {...interpolate(e.prev,e.now,clamp(Number.isFinite(alpha)?alpha:1,0,1)),sleeping:e.now.sleeping};
  }
  function dispose() {
    if (disposed) return;
    disposed=true;stroke=goal=scene=held=null;
    entries.clear();handles.clear();lastSound.clear();queue.free();world.free();
  }
  return {sync,step,pose,target,turn,strike,cancelStrike,dispose,updateLoads,get striking(){return !!stroke},get active(){
    if (stroke) return true;
    for (const e of entries.values()) {
      if (e.id===held ? goal && (!arrived(e.now,goal) || length(followVelocity)>.025) : !e.now.sleeping) return true;
    }
    return false;
  }};
}
