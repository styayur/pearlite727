import { surfaceOffset } from './contact.js';
import { deformPoint, shapeKnots, supportBoxes } from './plasticity.js';

export const proxyTolerance = .0125; // cm, for merging unmarked cross sections.
function proxyKnots(item, knots) {
  if(item.marks.length || knots.length<=2) return knots;
  const [length,height,width]=item.size;
  const corners=u=>[-1,1].flatMap(y=>[-1,1].map(z=>deformPoint(item,[(u-.5)*length,y*height/2,z*width/2])));
  const samples=knots.map(corners), selected=[0];
  // Keep every breakpoint that cannot be represented by a bounded linear
  // envelope. No collision queries or rotational sweeps are disabled.
  while(selected.at(-1)<knots.length-1) {
    const start=selected.at(-1);
    let end=start+1;
    for(let candidate=start+2;candidate<knots.length;candidate++) {
      let error=0;
      for(let k=start+1;k<candidate;k++) {
        const t=(knots[k]-knots[start])/(knots[candidate]-knots[start]);
        for(let c=0;c<4;c++) {
          const estimated=samples[start][c].map((v,a)=>v+t*(samples[candidate][c][a]-v));
          error=Math.max(error,Math.hypot(...samples[k][c].map((v,a)=>v-estimated[a])));
        }
      }
      if(error>proxyTolerance) break;
      end=candidate;
    }
    selected.push(end);
  }
  return selected.map(i=>knots[i]);
}
export function geometryCells(item) {
  if(item.fixture) return supportBoxes(item);
  if(!item.plastic && !item.marks.length) return [{size:[...item.size],offset:[0,0,0]}];
  const knots=proxyKnots(item,shapeKnots(item));
  if(!item.marks.length && !item.plastic.nodes.some(node=>node.q || node.y || node.z))
    return [{size:item.size.map((value,index)=>value*item.plastic.scale[index]),offset:[0,0,0]}];
  const [length,height,width]=item.size;
  const along=item.marks.length?[...new Set([...knots,...Array.from({length:17},(_,index)=>index/16)])].sort((a,b)=>a-b):knots;
  const across=item.marks.length?4:1, result=[];
  for(let index=1;index<along.length;index++) for(let column=0;column<across;column++) {
    const points=[];
    for(const u of [along[index-1],along[index]]) for(const v of [column/across,(column+1)/across]) {
      points.push(deformPoint(item,[(u-.5)*length,-height/2,(v-.5)*width]));
      points.push(deformPoint(item,[(u-.5)*length,height/2+surfaceOffset(item,u,v),(v-.5)*width]));
    }
    const low=[0,1,2].map(axis=>Math.min(...points.map(point=>point[axis])));
    const high=[0,1,2].map(axis=>Math.max(...points.map(point=>point[axis])));
    const offset=low.map((value,axis)=>(value+high[axis])/2);
    result.push({offset,size:low.map((value,axis)=>high[axis]-value),
      points:points.map(point=>point.map((value,axis)=>value-offset[axis])),
      fraction:(along[index]-along[index-1])/across});
  }
  return result;
}

export function geometryBounds(item) {
  const cells=geometryCells(item);
  return {low:[0,1,2].map(axis=>Math.min(...cells.map(cell=>cell.offset[axis]-cell.size[axis]/2))),
    high:[0,1,2].map(axis=>Math.max(...cells.map(cell=>cell.offset[axis]+cell.size[axis]/2)))};
}
