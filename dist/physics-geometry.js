import R from './vendor/rapier/rapier.mjs';
import { stockMass } from './contact.js';
import { geometryCells } from './shape-geometry.js';
import { containerBoxes, containerSpec } from './containers.js';

export const zero = [0, 0, 0], identity = [0, 0, 0, 1];
export const dot = (a, b) => a.reduce((sum, v, i) => sum + v * b[i], 0);
export const add = (a, b) => a.map((v, i) => v + b[i]);
export const sub = (a, b) => a.map((v, i) => v - b[i]);
export const scale = (a, k) => a.map(v => v * k);
export const length = a => Math.hypot(...a);
export const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
export const limit = (a, max) => scale(a, Math.min(1, max / (length(a) || 1)));
export const valid = (a, n) => Array.isArray(a) && a.length === n && a.every(Number.isFinite);
export const vec = ([x,y,z]) => ({x,y,z});
export const quat = ([x,y,z,w]) => ({x,y,z,w});
export const xyz = ({x,y,z}) => [x,y,z];
export const xyzw = ({x,y,z,w}) => [x,y,z,w];
export const unit = (q, fallback) => length(q) > 1e-10 ? scale(q, 1 / length(q)) : [...fallback];
export const cross = ([x,y,z], [a,b,c]) => [y*c-z*b, z*a-x*c, x*b-y*a];
export const inverse = ([x,y,z,w]) => [-x,-y,-z,w];
export function mul([x,y,z,w], [a,b,c,d]) {
  return [w*a+x*d+y*c-z*b, w*b+y*d+z*a-x*c, w*c+z*d+x*b-y*a, w*d-x*a-y*b-z*c];
}
export function rotate(q, v) {
  const t = scale(cross(q, v), 2);
  return add(v, add(scale(t, q[3]), cross(q, t)));
}
export function slerp(a, b, t) {
  let cosine = dot(a, b);
  if (cosine < 0) { b = scale(b, -1); cosine = -cosine; }
  if (cosine > 0.9995) return unit(add(a, scale(sub(b, a), t)), identity);
  const angle = Math.acos(clamp(cosine, -1, 1));
  return scale(add(scale(a, Math.sin((1-t)*angle)), scale(b, Math.sin(t*angle))), 1/Math.sin(angle));
}
export const angle = (a, b) => 2 * Math.acos(clamp(Math.abs(dot(a,b)), 0, 1));
export const interpolate = (a, b, t) => ({
  position: add(a.position, scale(sub(b.position, a.position), t)),
  rotation: slerp(a.rotation, b.rotation, t)
});
export function partsOf(item, index) {
  const parts = item.parts?.length ? item.parts.map(id => index.get(id)) : [item];
  return parts.flatMap((p, i) => {
    const offset = i === 1 ? [0,0,(parts[0].size[2]+p.size[0])/2] : zero;
    const rotation = i === 1 ? [0,-Math.SQRT1_2,0,Math.SQRT1_2] : identity;
    const cells=p.container?containerBoxes(p):geometryCells(p);
    const grams=p.container?containerSpec(p.container.kind).ownMass:stockMass(p);
    const total=cells.reduce((sum,cell)=>sum+(cell.fraction??cell.size.reduce((a,b)=>a*b,1)),0);
    return cells.map(cell=>({
      id:p.id, size:cell.size, mass:grams/1000*(cell.fraction??cell.size.reduce((a,b)=>a*b,1))/total,
      offset:add(offset,rotate(rotation,cell.offset)),rotation, memberOffset:offset,memberRotation:rotation,
      points:cell.points,
      shape:cell.points?new R.ConvexPolyhedron(new Float32Array(cell.points.flat())):new R.Cuboid(...scale(cell.size,.5))
    }));
  });
}
export function partPose(root, part) {
  return {position:add(root.position, rotate(root.rotation, part.offset)), rotation:mul(root.rotation,part.rotation)};
}
// Exact axis-aligned bounds of an oriented cuboid, in workspace centimetres.
export function bounds(pose, size) {
  const axes = [[size[0]/2,0,0], [0,size[1]/2,0], [0,0,size[2]/2]].map(v => rotate(pose.rotation,v));
  const half = [0,1,2].map(i => Math.abs(axes[0][i])+Math.abs(axes[1][i])+Math.abs(axes[2][i]));
  return {lo:sub(pose.position,half), hi:add(pose.position,half)};
}
export const intersects = (a,b) => a.lo.every((v,i) => v<=b.hi[i] && a.hi[i]>=b.lo[i]);
export function placed(part, rootPose, owner) {
  const pose = partPose(rootPose,part);
  return {...part, ...pose, owner, box:bounds(pose,part.size)};
}
export function obstacles(entries, except, floor) {
  const result = [floor];
  for (const entry of entries) if (entry !== except) {
    for (const part of entry.parts) result.push(placed(part,entry.now,entry.id));
  }
  return result;
}
// A cast covers the entire translation of each part centre. During a turn,
// endpoint contacts bound the extra arc swept by any corner to 0.035 cm,
// below half the smallest manufacturable thickness (0.1 cm).
export function sweep(entry, end, others) {
  const start = entry.now;
  const arc = angle(start.rotation,end.rotation)*entry.radius;
  const slices = Math.max(1,Math.ceil(arc/.035));
  let from = start;
  for (let i=1; i<=slices; i++) {
    const to = i === slices ? end : interpolate(start,end,i/slices);
    let earliest = null;
    for (const part of entry.parts) {
      const a = partPose(from,part), b = partPose(to,part);
      const travel = sub(b.position,a.position);
      const boxA = bounds(a,part.size), boxB = bounds(b,part.size);
      const box = {lo:boxA.lo.map((v,k)=>Math.min(v,boxB.lo[k])-.04),
        hi:boxA.hi.map((v,k)=>Math.max(v,boxB.hi[k])+.04)};
      for (const obstacle of others) {
        if (!intersects(box,obstacle.box)) continue;
        // An exactly resting box has an ambiguous GJK witness against the
        // much larger table. Its lowest oriented corner gives the floor
        // distance directly, including during a simultaneous lift and turn.
        if (obstacle.owner===null) {
          const startY=boxA.lo[1], endY=boxB.lo[1];
          if (endY < -.001 && endY < startY-.00001) {
            const fraction=clamp(startY/(startY-endY),0,1);
            if (!earliest || fraction<earliest.fraction)
              earliest={fraction,normal:[0,1,0],depth:Math.max(0,-endY),part,obstacle};
          }
          continue;
        }
        const op = vec(obstacle.position), oq = quat(obstacle.rotation);
        let fraction = 1, normal, depth = 0;
        if (length(travel) > .00001) {
          const hit = part.shape.castShape(vec(a.position),quat(a.rotation),vec(travel),
            obstacle.shape,op,oq,vec(zero),0,1,false);
          if (hit) {
            const n = rotate(obstacle.rotation,xyz(hit.normal2));
            if (dot(travel,n) < -.00001) { fraction = hit.time_of_impact; normal = n; }
          }
        }
        if (!normal && arc > 1e-5) {
          const contact = part.shape.contactShape(vec(b.position),quat(b.rotation),obstacle.shape,op,oq,0);
          if (contact && contact.distance < -.001) {
            // Permit separation from ordinary resting solver penetration.
            const previous = part.shape.contactShape(vec(a.position),quat(a.rotation),obstacle.shape,op,oq,0);
            if (!previous || contact.distance < previous.distance-.0001) {
              fraction = 0; normal = xyz(contact.normal2); depth = -contact.distance;
            }
          }
        }
        if (normal && (!earliest || fraction < earliest.fraction)) {
          earliest = {fraction,normal,depth,part,obstacle};
        }
      }
    }
    if (earliest) {
      const t = (i-1+Math.max(0,earliest.fraction-.0002))/slices;
      return {...earliest, pose:interpolate(start,end,t)};
    }
    from = to;
  }
  return null;
}
