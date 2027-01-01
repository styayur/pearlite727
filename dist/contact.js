import { applyColdWork, density, resistance } from './materials.js';
import { deform } from './plasticity.js';
import { containerSpec } from './containers.js';
import { isReference, referenceDensity } from './kinetics.js';

export function stockMass(item) {
  if(item.transfer)return item.transfer.part.mass;
  if(item.fabrication)return item.fabrication.geometry.volume*density(item.recipe)/1000;
  if(item.flow)return item.flow.mass;
  if(item.container) return containerSpec(item.container.kind).ownMass+
    item.container.batches.reduce((sum,batch)=>sum+batch.flow.mass,0);
  const [length,height,width]=item.size;
  let volume=length*height*width;
  if(item.fixture==='support') volume*=.392;
  for (const {u,v,rx,rz,rim,depth} of item.marks) {
    volume+=depth*(rim*area(u,v,length,width,2*rx,2*rz)-area(u,v,length,width,rx,rz));
  }
  return volume*(isReference(item) ? referenceDensity : density(item.recipe));
}

export function mass(scene, item) {
  if (!item.parts.length) return stockMass(item);
  return item.parts.reduce((total, id) => total + stockMass(scene.items.find(p => p.id === id)), 0);
}

// C1 compact kernel. Integral of (1-x²)² bounds the volume displaced near an edge.
function kernel(x) {
  return Math.abs(x) < 1 ? (1 - x*x)**2 : 0;
}
function integral(a,b) {
  const primitive = x => x - 2*x**3/3 + x**5/5;
  const lo=Math.max(-1,a), hi=Math.min(1,b);
  return hi<=lo ? 0 : primitive(hi) - primitive(lo);
}
function area(u,v,length,width,rx,rz) {
  return rx*rz*integral(-u*length/rx,(1-u)*length/rx)*integral(-v*width/rz,(1-v)*width/rz);
}

export function surfaceOffset(item,u,v) {
  const [length,,width] = item.size;
  let offset = 0;
  for (const mark of item.marks) {
    const x = (u-mark.u)*length/mark.rx, z = (v-mark.v)*width/mark.rz;
    offset += mark.depth*(mark.rim*kernel(x/2)*kernel(z/2)-kernel(x)*kernel(z));
  }
  return offset;
}

export function contact(scene, tool, target, u, v, effort, hit={}) {
  if (!['hammer','punch'].includes(tool.kind) || tool.id === target.id || target.parts.length || target.parent === tool.id || target.container)
    throw Error('拿起锤或压头，再点另一件材料的实体表面');
  if (![u,v,effort].every(Number.isFinite) || u<0 || u>1 || v<0 || v>1 || effort<0.05 || effort>1)
    throw Error('接触位置或力度超出范围');
  const head = tool.parts.length ? scene.items.find(p=>p.id===tool.parts[0]) : tool;
  const members=tool.parts.map(id=>scene.items.find(p=>p.id===id));
  if ([head,target,...members].some(p => p.thermal.solidFraction !== 1)) throw Error('材料明确完全凝固后才能接触加工');
  if(target.fixture) throw Error('请选择支承上的工件');
  const axis=hit.axis??1, mode=tool.workMode??'contact', point=hit.point??[u,1,v];
  if(![0,1,2].includes(axis) || !Array.isArray(point) || point.length!==3 ||
    !point.every(value=>Number.isFinite(value)&&value>=0&&value<=1)) throw Error('材料坐标无效');
  const targetResistance=resistance(target), toolResistance=resistance(head);
  const share=toolResistance/(toolResistance+targetResistance);
  const amount=.24*effort*share/targetResistance;
  let span=.38;
  if(mode==='bend') {
    const support=scene.items.find(item=>item.id===target.support && item.fixture==='support' && !item.stored && !item.parent);
    const position=target.motion.position, base=support?.motion.position;
    if(!support || axis!==1 || (hit.sign??1)<0 ||
      Math.abs(position[0]-base[0])>.15 || Math.abs(position[2]-base[2])>.15 ||
      Math.abs(position[1]-(base[1]+support.size[1]/2+target.size[1]*(target.plastic?.scale[1]??1)/2))>.3 ||
      Math.abs(target.motion.rotation[3])<.999 || Math.abs(support.motion.rotation[3])<.999)
      throw Error('先将棒或片放到弯折支承，待落稳后从上方压入');
    if(point[0]<.3 || point[0]>.7) throw Error('请压在两处支承之间');
    span=support.size[0]*.3/(target.size[0]*(target.plastic?.scale[0]??1));
  }
  if(mode!=='contact' || axis!==1 || (hit.sign??1)<0 || target.plastic) {
    const dose=deform(target,{mode,axis,point,amount:mode==='bend'?amount*.2:amount,sign:-(hit.sign??1),span});
    applyColdWork(target,dose);
    deform(head,{mode:'tool',axis:0,point:[0,.5,.5],amount:.12*effort*(1-share)/toolResistance});
    applyColdWork(head,.12*effort*(1-share)/toolResistance);
    return {head,depth:dose*target.size[axis],mode};
  }
  if (target.marks.length >= 96) throw Error('此件表面已记录 96 处加工，请切分或换一件材料');
  const [length,height,width] = target.size;
  const face = head.size[1]*head.size[2];
  const rx = Math.min(length*0.44, Math.max(length*0.045,Math.sqrt(face)*0.48));
  const rz = Math.min(width*0.44, Math.max(width*0.055,Math.sqrt(face)*0.48));
  const rim = area(u,v,length,width,rx,rz)/area(u,v,length,width,2*rx,2*rz);
  const compliance = resistance(head)/(resistance(head)+resistance(target));
  const drive = effort * Math.sqrt(mass(scene,tool)/100) * compliance / (Math.sqrt(face)*resistance(target));
  // Sum of all negative lobe amplitudes bounds the depth everywhere, even at overlapping hits.
  const nearby = target.marks.filter(m=>Math.abs(m.u-u)*length<m.rx+rx && Math.abs(m.v-v)*width<m.rz+rz);
  const remaining = height*0.72 - nearby.reduce((d,m)=>d+m.depth,0);
  const depth = Math.min(remaining, height*0.35*drive/(1+drive));
  if (depth < height*0.001) throw Error('这里已达局部压入限度，换个落点试试');
  target.marks.push({u,v,rx,rz,radius:Math.sqrt(rx*rz),rim,depth,tool:tool.kind});
  applyColdWork(target, Math.min(1,depth/height));
  deform(head,{mode:'tool',axis:0,point:[0,.5,.5],amount:.12*effort*(1-share)/toolResistance});
  applyColdWork(head,.12*effort*(1-share)/toolResistance);
  return {head, depth:depth*(1-rim)};
}
