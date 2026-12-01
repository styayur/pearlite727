import { add, sub, scale, rotate, mul, angle, dot, cross, length, clamp, unit, inverse, identity, partPose } from './physics-geometry.js';

// Anchor the picked surface in the target part's frame so a moving target
// carries its contact point through wind-up. The collider is a flat prism
// even where the material renderer draws a shallow impression.
export function planStrike(tool, target, part, point, normal, onHit, mode) {
  const frame = partPose(target.now,part);
  const local = rotate(inverse(frame.rotation),sub(point,frame.position));
  const localNormal = unit(rotate(inverse(frame.rotation),normal),[0,1,0]);
  const axis = localNormal.map(Math.abs).indexOf(Math.max(...localNormal.map(Math.abs)));
  if (local.some((v,i)=>i!==axis && Math.abs(v)>part.size[i]/2+.08)) return null;
  if (Math.abs(local[axis]-Math.sign(localNormal[axis])*part.size[axis]/2)>part.size[axis]*.75+.08) return null;
  local[axis] = Math.sign(localNormal[axis])*part.size[axis]/2;
  const faceNormal = [0,0,0];
  faceNormal[axis] = Math.sign(localNormal[axis]);
  return {tool:tool.id,target:target.id,part:part.id,local,faceNormal,onHit,mode,
    phase:'lift',start:tool.now,elapsed:0};
}

export function strokeGoal(action, tool, target, part) {
  const frame = partPose(target.now,part);
  const point = add(frame.position,rotate(frame.rotation,action.local));
  const n = rotate(frame.rotation,action.faceNormal);
  // The working end is the head's -X face (area height × width).
  const source = [1,0,0];
  const rotation = n[0] < -.99999 ? [0,0,1,0] : unit([...cross(source,n),1+dot(source,n)],identity);
  const reach = tool.parts[0].size[0]/2;
  const faceCenter = add(point,scale(n,reach));
  const clearance = clamp(reach*.6,1,4);
  const above = add(faceCenter,scale(n,clearance));
  // Turn above the surface before lowering the working face. The local Z
  // handle stays horizontal for a top-face strike on a flat workpiece.
  const high = Math.max(action.start.position[1],above[1]+tool.parts[0].size[1]/2+1);
  switch (action.phase) {
    case 'lift': return {position:[action.start.position[0],high,action.start.position[2]],rotation:action.start.rotation};
    case 'align': return {position:[above[0],high,above[2]],rotation};
    case 'ready': case 'rebound': return {position:above,rotation};
    default: return {position:add(faceCenter,scale(n,-.16)),rotation};
  }
}
export function arrived(pose, goal) {
  return length(sub(pose.position,goal.position)) < .012 && angle(pose.rotation,goal.rotation) < .004;
}
