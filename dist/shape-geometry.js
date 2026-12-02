import { surfaceOffset } from './contact.js';
import { deformPoint, shapeKnots, supportBoxes } from './plasticity.js';

export function geometryCells(item) {
  if(item.fixture) return supportBoxes(item);
  if(!item.plastic && !item.marks.length) return [{size:[...item.size],offset:[0,0,0]}];
  const knots=shapeKnots(item);
  if(!item.marks.length && knots.length===2)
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
