import {benchCarrier,validateCarrier} from './geometry-transfer.js';
import {History} from './history.js';
import {appendEvent as record,checkpoint} from './ledger.js';
import {archive,changeRecord} from './dossier.js';
import {processItem,studies} from './processing.js';
import { recipe, density, initialThermal, startThermal, stepThermal, resistance, applyColdWork } from './materials.js';
import { contact, stockMass } from './contact.js';
import { castInMold } from './casting.js';
import { deformPoint, cutPlastic, validPlastic } from './plasticity.js';
import { geometryBounds } from './shape-geometry.js';
import { initializeMicro, copyMicro } from './metallogenesis.js';
import { containerSpec } from './containers.js';
import { newContainer, batchOf, loadMaterial, transfer, demold, stepContainer, elementMasses } from './material-flow.js';
import { isReference, createReferenceItem, referenceInfo, startHold, pauseHold, resumeHold, stopHold, stepKinetics } from './kinetics.js';

import {fabricate,resumeAt} from './continuity-model.js';

export const modelVersion = 'workshop-8';
export const sceneVersion = 9;
export const shapes = {block:[5,2.8,3.4], rod:[8.5,1.3,1.3], sheet:[6.2,0.75,4.4]};
export const activeLimit = 64; // Top-level rigid bodies; a mounted tool is one body.
export const collectionLimit = 128; // Stored entities, counting every component.
export const recipeLimit = 32;
export const limit = 3*activeLimit+collectionLimit; // Largest supported tool has two parts.

export function bounded(value,min,max,label) {
  if (!Number.isFinite(value) || value<min || value>max) throw Error(label+'超出范围');
  return value;
}
export const byId = (scene,id) => scene.items.find(p=>p.id===id);
export const materialName = item => item.recipe?.name || item.name;
function position(value) {
  if (!Array.isArray(value) || value.length!==2) throw Error('需要台面位置');
  return value.map(n=>bounded(n,-50,50,'位置'));
}
function offset(pos,dx,dz) {
  return [Math.min(50,Math.max(-50,pos[0]+dx)),Math.min(50,Math.max(-50,pos[1]+dz))];
}
function solid(item) {
  if (isReference(item)) throw Error('实验参考钢不参与自由材料的凝固加工');
  if (item.thermal?.solidFraction !== 1) throw Error('材料完全凝固后再加工');
}
const activeRoots = scene => scene.items.filter(p=>!p.parent && !p.stored);
function treeSize(scene,item) {
  return 1+item.parts.reduce((sum,id)=>sum+treeSize(scene,byId(scene,id)),0);
}
export function inventoryUsage(scene) {
  const stored=scene.items.filter(p=>p.stored);
  return {active:activeRoots(scene).length,stored:stored.reduce((sum,p)=>sum+treeSize(scene,p),0)};
}
function needRoom(scene) {
  if(activeRoots(scene).length>=activeLimit) throw Error('台面已有 '+activeLimit+' 件物品，请先收起或回收一件');
}
function needIds(scene,count) {
  if(scene.next+count>999999999) throw Error('现场编号已用尽');
}
export function restMotion([x,z],height=0) {
  return {position:[x,height,z],rotation:[0,0,0,1],linear:[0,0,0],angular:[0,0,0],sleeping:true};
}
// Project the mounted boxes onto world axes, including the handle offset from the head.
function extents(scene,item,rotation) {
  const [x,y,z,w]=rotation;
  const rows=[[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],
    [2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],
    [2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]];
  const head=item.parts.length?byId(scene,item.parts[0]):item;
  const boxes=[[head,0,false]];
  if(item.parts.length) {
    const handle=byId(scene,item.parts[1]);
    boxes.push([handle,(head.size[2]+handle.size[0])/2,true]);
  }
  return rows.map(row=>{
    let low=Infinity,high=-Infinity;
    for(const [member,along,turned] of boxes) {
      const box=geometryBounds(member);
      for(const x of [box.low[0],box.high[0]]) for(const y of [box.low[1],box.high[1]]) for(const z of [box.low[2],box.high[2]]) {
        const point=turned?[-z,y,x+along]:[x,y,z+along];
        const projected=row.reduce((sum,value,index)=>sum+value*point[index],0);
        low=Math.min(low,projected);high=Math.max(high,projected);
      }
    }
    return [low,high];
  });
}
function spawn(scene,item,requested) {
  const rotation=item.motion.rotation;
  const [dx,dy,dz]=extents(scene,item,rotation);
  let pos;
  if(requested!==undefined) pos=position(requested);
  else {
    const occupied=activeRoots(scene).filter(p=>p!==item).map(p=>{
      const [x,,z]=p.motion.position,[sx,,sz]=extents(scene,p,p.motion.rotation);
      return [x+sx[0],x+sx[1],z+sz[0],z+sz[1]];
    });
    // Square rings keep ordinary spawns close to the original three workpieces.
    for(let r=0;r<=50 && !pos;r+=2) {
      for(let z=-r;z<=r && !pos;z+=2) for(let x=-r;x<=r;x+=2) {
        if(Math.max(Math.abs(x),Math.abs(z))!==r) continue;
        if(x+dx[0]<-50 || x+dx[1]>50 || z+dz[0]<-50 || z+dz[1]>50) continue;
        if(occupied.every(([l,h,b,f])=>x+dx[1]+.4<l || x+dx[0]-.4>h || z+dz[1]+.4<b || z+dz[0]-.4>f)) {
          pos=[x,z];break;
        }
      }
    }
    if(!pos) throw Error('台面没有足够的空位，请先移开或收起物品');
  }
  item.position=pos.map(n=>n===0?0:n);
  item.motion={...restMotion(item.position,-dy[0]),rotation};
}
function hold(scene,item) {
  const old=byId(scene,scene.held);
  if(old) old.motion.sleeping=false;
  scene.held=item.id;item.motion.sleeping=false;
  return item.id;
}
function add(scene,fields) {
  needIds(scene,1);
  const id='p'+scene.next++;
  const item={id,seed:(scene.next*2654435761)>>>0,parent:null,parts:[],stored:false,marks:[],history:[],origin:null,...fields};
  item.motion??=restMotion(item.position,(item.size?.[1]??0)/2);
  scene.items.push(item);
  return item;
}
function dimensions(size,lo=0.4,hi=18) {
  if (!Array.isArray(size)||size.length!==3) throw Error('需要长、高、宽');
  return size.map(n=>bounded(n,lo,hi,'尺寸'));
}
function create(scene,p) {
  if (!Object.hasOwn(shapes,p.shape)) throw Error('未知形状');
  const mix=recipe(p.material,p.carbon);
  const item=add(scene,{name:mix.name,kind:'stock',shape:p.shape,
    size:dimensions(p.size??shapes[p.shape]),position:position(p.position),recipe:mix});
  item.thermal=initialThermal(mix,item.seed);
  initializeMicro(item);
  record(item,'取材','按配方取出新的材料');
  return item.id;
}
export function freshScene() {
  const scene={application:'PearLite727',version:sceneVersion,modelVersion,next:1,items:[],recipes:[],held:null,section:null,paused:false,muted:true,speed:1,effort:0.7};
  for (const [material,shape,pos] of [['medium','block',[-5,1]],['copper','sheet',[4.8,2]],['low','rod',[1,-4.1]]])
    create(scene,{material,shape,position:pos});
  return scene;
}
function freeItem(scene,id) {
  const item=byId(scene,id);
  if (!item || item.parent || item.stored) throw Error('请先取出或拆下这件物品');
  return item;
}
function mountable(scene,id) {
  const item=freeItem(scene,id);
  if (isReference(item)) throw Error('实验参考钢不装配为工具');
  if (item.kind!=='stock'||item.fixture||item.container) throw Error('请选择独立材料部件');
  solid(item);
  return item;
}
function mount(scene,head,handle) {
  if (head.id===handle.id) throw Error('需要不同的锤头与柄');
  const tool=add(scene,{name:'组合锤',kind:'hammer',position:[...head.position],motion:structuredClone(head.motion),parts:[head.id,handle.id]});
  for (const part of [head,handle]) {
    part.parent=tool.id;
    record(part,'装配',tool.id);
    if (scene.held===part.id) scene.held=null;
  }
  record(tool,'装配',tool.parts.join(' + '));
  return tool.id;
}
function detach(scene,tool,index) {
  const part=byId(scene,tool.parts[index]);
  part.parent=null;
  part.position=offset(tool.position,index?3:-3,index?2:-2);
  part.motion=restMotion(part.position,part.size[1]/2);
  record(part,'拆下',tool.id);
  return part;
}
function form(item,p,punch=false) {
  solid(item);
  if(item.fixture || item.plastic) throw Error('已变形的材料可继续加工或重熔，快速造型仅用于未塑变材料');
  const shape=punch?'rod':p.shape;
  if (!Object.hasOwn(shapes,shape)) throw Error('未知形状');
  const ratios=dimensions(punch?[10,1,1]:(p.size??shapes[shape]));
  const volume=d=>d.reduce((a,b)=>a*b,1);
  const factor=Math.cbrt(volume(item.size)/volume(ratios));
  const next=dimensions(ratios.map(n=>n*factor),0.1,32);
  const [sx,sy,sz]=next.map((n,i)=>n/item.size[i]);
  item.marks.forEach(m=>{m.rx*=sx;m.rz*=sz;m.radius=Math.sqrt(m.rx*m.rz);m.depth*=sy});
  item.size=next;
  item.shape=shape;
  item.kind=punch?'punch':'stock';
  item.name=punch?materialName(item)+'压头':materialName(item);
  record(item,'等体积快速造型',punch?'压头':shape);
}
function cut(scene,item,fraction) {
  solid(item);
  bounded(fraction,0.1,0.9,'切分位置');
  if (item.size[0]*Math.min(fraction,1-fraction)<0.1) throw Error('分件长度至少 0.1 cm');
  needRoom(scene);needIds(scene,2);
  scene.items=scene.items.filter(p=>p.id!==item.id);
  if (scene.held===item.id) scene.held=null;
  if (scene.section===item.id) scene.section=null;
  const parts=[];
  for (const [start,end] of [[0,fraction],[fraction,1]]) {
    const copy=structuredClone(item);
    delete copy.id;
    const child=add(scene,{...copy,origin:item.id,kind:'stock',name:materialName(item),position:offset(item.position,((start+end)/2-0.5)*item.size[0]+(start?0.3:-0.3),0)});
    child.size[0]*=end-start;
    child.motion=restMotion(child.position,child.size[1]/2);
    const [a,b]=item.domain??[0,1];
    child.domain=[a+start*(b-a),a+end*(b-a)];
    child.materialOrigin=item.plastic?.ancestor??item.materialOrigin??item.origin??item.id;
    child.marks=child.marks.filter(m=>m.u+2*m.rx/item.size[0]>start && m.u-2*m.rx/item.size[0]<end)
      .map(m=>({...m,u:(m.u-start)/(end-start)}));
    cutPlastic(item,child,start,end);
    if(child.provenance) {
      const fraction=stockMass(child)/stockMass(item);
      child.provenance.sources.forEach(source=>source.mass*=fraction);
    }
    if(!validPlastic(child)) throw Error('分件超出变形模型的最小尺寸，请调整切分位置');
    delete child.support;
    parts.push(child);
  }
  const mass=stockMass(item);
  const before=elementMasses(item.recipe,mass);
  const total=parts.reduce((sum,child)=>sum+stockMass(child),0);
  if(Math.abs(total-mass)>1e-8*mass || before && ['iron','carbon'].some(key=>
    Math.abs(parts.reduce((sum,child)=>sum+elementMasses(child.recipe,stockMass(child))[key],0)-before[key])>1e-8*mass))
    throw Error('分件质量或成分不守恒');
  for (const child of parts) {
    child.lineage=[...(item.lineage??[]),item.id];
    record(child,'切开',item.id+' → '+parts.map(p=>p.id).join(' + '));
  }
  return parts[0].id;
}
function duplicate(scene,item,p) {
  needRoom(scene);needIds(scene,treeSize(scene,item)+(item.container?.batches.length??0));
  const cloneOne=(source,parent)=>{
    const fields=structuredClone(source);
    delete fields.id;
    const result=add(scene,{...fields,parts:[],stored:false,parent,origin:source.id});
    if(source.thermal)result.lineage=[...(source.lineage??[]),source.id];
    if(source.thermal || source.reference) copyMicro(source,result);
    if(source.container) for(const batch of result.container.batches) {
      const original=structuredClone(batch);
      batch.id='p'+scene.next++;
      copyMicro(original,batch);
      record(batch,'沙盒复制',original.id);
    }
    record(result,'沙盒复制',source.id);
    for(const id of source.parts) result.parts.push(cloneOne(byId(scene,id),result.id).id);
    return result;
  };
  const probe={...item};
  spawn(scene,probe,p.position);
  const clone=cloneOne(item,null);
  clone.position=probe.position;clone.motion=probe.motion;
  return p.hold?hold(scene,clone):clone.id;
}

export function supplyRecipe(p) {
  const mix=recipe(p.material??'medium',p.carbon),shape=p.shape??'block';
  if(!Object.hasOwn(shapes,shape)) throw Error('未知形状');
  let size=dimensions(p.size??shapes[shape]);
  if(p.mass!==undefined) {
    const grams=bounded(p.mass,.001,100000,'质量');
    const scale=Math.cbrt(grams/(size.reduce((a,b)=>a*b,1)*density(mix)));
    size=dimensions(size.map(n=>n*scale));
  }
  return {material:mix.id,carbon:mix.carbon,shape,size,
    temperature:bounded(p.temperature??20,20,1600,'初温')};
}
function supply(scene,p) {
  needRoom(scene);
  const kind=p.kind??'stock';
  if(!['stock','hammer','punch','press','support','container','reference'].includes(kind)) throw Error('未知的供应物品');
  needIds(scene,kind==='hammer'?3:1);
  // Build off-scene so an invalid recipe or unavailable spawn never leaves loose parts.
  const batch={next:scene.next,items:[],held:null};
  let id;
  let config;
  if(kind==='container') {
    const spec=containerSpec(p.container);
    id=add(batch,{name:spec.name,kind:'container',shape:'block',size:spec.outer,
      position:[0,0],container:newContainer(p.container)}).id;
  } else if(kind==='reference') {
    id=add(batch,{...createReferenceItem(),name:referenceInfo.name,kind:'stock',
      shape:'block',size:[...shapes.block],position:[0,0]}).id;
    const item=byId(batch,id);
    initializeMicro(item);
    record(item,'取材','实验参考钢 · 960 °C × 1800 s 奥氏体化状态');
  } else if(kind==='hammer') {
    const head=create(batch,{material:'medium',shape:'block',size:[3.5,2,2],position:[0,0]});
    const handle=create(batch,{material:'low',shape:'rod',size:[5.5,.8,.8],position:[0,0]});
    id=mount(batch,byId(batch,head),byId(batch,handle));
  } else {
    config=supplyRecipe(kind==='punch'?{...p,shape:'rod'}:
      kind==='press'?{material:'medium',shape:'block',size:[2.5,3,3]}:
      kind==='support'?{material:'medium',shape:'block',size:[5.5,3,5]}:p);
    const {temperature}=config;
    id=create(batch,{...config,position:[0,0]});
    const material=byId(batch,id);
    if(kind==='punch') form(material,{},true);
    if(kind==='press') {material.kind='punch';material.name='平面压具';material.workMode='press'}
    if(kind==='support') {material.fixture='support';material.name='弯折支承'}
    if(temperature>20) {
      startThermal(material,'heat',{target:temperature});
      while(material.thermal.process) stepThermal(material);
      record(material,'预热',temperature+' °C');
    }
  }
  const item=byId(batch,id);
  spawn({items:[...scene.items,...batch.items]},item,p.position);
  if(p.remember && kind==='stock' && !scene.recipes.some(r=>JSON.stringify(r)===JSON.stringify(config))) {
    if(scene.recipes.length>=recipeLimit) throw Error('配方栏已满，请先移除一份配方');
    scene.recipes.push(config);
  }
  scene.next=batch.next;scene.items.push(...batch.items);
  return p.hold===false?id:hold(scene,item);
}

function forkPart(scene,parent,at,position){
  if(!parent?.fabrication)throw Error('continuity/source');
  const source=parent.fabrication.source;
  needRoom(scene);needIds(scene,1);
  const fields=structuredClone(source);
  delete fields.id;
  const child=add(scene,{...fields,origin:parent.id,lineage:[...(parent.lineage??[]),parent.id]});
  copyMicro(source,child);
  record(child,'沙盒复制',parent.id+' #'+at);
  resumeAt(child,parent,at);
  spawn(scene,child,position);
  return child.id;
}
function makeBearing(scene,basic){
  const id=supply(scene,{material:'copper',shape:'block',size:[3,3.6,3.6],hold:false});
  const item=byId(scene,id);
  for(const command of [
    {op:'form',plan:{kind:'bearing',length:24,basic,limit:20,outer:basic+6}},
    {op:'rough',allowance:.3},{op:'finish',offset:10,taper:0},
    {op:'measure',tool:'cmm',temperature:20,station:50,samples:5,zero:0,repeat:1}
  ])fabricate(scene,item,command);
  spawn(scene,item);
  return id;
}
// Returned engineering solids never enter the prism-only forming engine.
// A replacement is allowed only after a local, revision-checked operation.
function receivePart(scene,request){
  const {transfer,position}=request;
  const {material,carbon,size,shape}=benchCarrier(transfer);
  const prior=request.id?freeItem(scene,request.id):null;
  if(prior){
    const t=prior.transfer;
    if(!t||scene.held===prior.id||t.projectId!==transfer.projectId||t.part.id!==transfer.part.id||
      t.revision!==request.expected||transfer.revision!==t.revision+1||
      JSON.stringify(t.part.history)!==JSON.stringify(transfer.part.history.slice(0,-1)))
      throw Error('transfer/conflict');
  }else{needRoom(scene);needIds(scene,1)}
  const mix=recipe(material,carbon);
  const p=prior??add(scene,{kind:'stock',position:[0,0],size});
  Object.assign(p,{name:transfer.part.name.slice(0,90),shape,size,recipe:mix,transfer:structuredClone(transfer)});
  p.thermal=initialThermal(mix,p.seed);
  if(!prior)initializeMicro(p);
  record(p,prior?'加工':'取材',transfer.part.id+' · r'+transfer.revision);
  validateCarrier(p);
  spawn(scene,p,prior?prior.position:position);
  if(new TextEncoder().encode(JSON.stringify(scene)).length>31998000)throw Error('transfer/size');
  return p.id;
}
export function applyCommand(scene,action,p={}) {
  if(action==='receivePart')return receivePart(scene,p);
  const incoming=byId(scene,p.id)?.transfer;
  if(incoming&&action==='copy'){
    const id=receivePart(scene,{transfer:incoming,position:p.position});
    return p.hold?hold(scene,byId(scene,id)):id;
  }
  if((incoming&&!['take','drop','store','retrieve','recycle','move'].includes(action))||
     (['assemble','replace','load'].includes(action)&&byId(scene,p.other)?.transfer)||
     (action==='applyRoute'&&byId(scene,p.source?.id)?.transfer))throw Error('transfer/managed');
  if(action==='makeBearing')return makeBearing(scene,p.basic);
  if(action==='forkPart')return forkPart(scene,freeItem(scene,p.id),p.at,p.position);
  if(action==='fabricate'){
    const part=freeItem(scene,p.id);
    const id=fabricate(scene,part,p.command);
    if(p.command.op==='form') {
      spawn(scene,part);
      if(scene.held===id)scene.held=null;
    }
    return id;
  }
  // Machined dimensions are authoritative. Generic prism operations would
  // invalidate their geometry and mass outside the manufacturing journal.
  const managed=byId(scene,p.id)?.fabrication;
  if(action==='copy'&&managed){
    const id=forkPart(scene,byId(scene,p.id),managed.steps.length,p.position);
    return p.hold?hold(scene,byId(scene,id)):id;
  }
  if((managed&&!['take','drop','store','retrieve','section','recycle','move','checkpoint','archive','annotate','removeRecord'].includes(action))||
      (['assemble','replace','load'].includes(action)&&byId(scene,p.other)?.fabrication)||
      (action==='applyRoute'&&byId(scene,p.source?.id)?.fabrication))
    throw Error('请在手册的连续制造中加工此件，或从取材节点建立分支。');
  if(action==='archive')return archive(scene,p);
  if(action==='annotate'||action==='removeRecord')return changeRecord(scene,p,action==='removeRecord');
  if(action==='applyRoute') {
    const {source,operations}=p;
    const item=freeItem(scene,source?.id);
    if(JSON.stringify(item)!==JSON.stringify(source) || p.params?.material!=='source' ||
      !Array.isArray(operations)||!operations.length||operations.length>20)
      throw Error('原件已变化或没有兼容工序，请重新复制试样');
    const mass=stockMass(item);
    const serial=archive(scene,p,operations);
    for(const {op,effort} of operations) {
      if(!['forge','anneal','normalize','harden','temper'].includes(op))throw Error('该工艺超出当前材料或状态范围');
      applyCommand(scene,'craft',{id:item.id,op,effort});
      // Resolve this one specimen in isolation. Never advance other processes
      // or the scene clock, even when the original bench is paused.
      let remaining=20000;
      while(item.thermal.process){
        if(--remaining<0)throw Error('热过程超过可回放范围');
        stepThermal(item);
      }
    }
    if(stockMass(item)!==mass)throw Error('分件质量或成分不守恒');
    record(item,'实验回写','#'+serial+' · '+operations.map(o=>o.op).join(' → '));
    return item.id;
  }
  if(action==='checkpoint')return checkpoint(scene,p.id);
  if(action==='unpin') {
    if(!Number.isInteger(p.index)||!scene.milestones?.[p.index])throw Error('关键状态已变化');
    scene.milestones.splice(p.index,1);return;
  }
  if(action==='study' && Object.hasOwn(studies,p.key)) {
    const [label,materials]=studies[p.key];
    let id;
    for(const material of materials) {
      id=supply(scene,{material,shape:'rod',size:[4,.8,1],hold:false});
      record(byId(scene,id),label);
    }
    return id;
  }
  if (action==='create') {needRoom(scene);return create(scene,p)}
  if (action==='supply') return supply(scene,p);
  if (action==='forgetRecipe') {
    const index=scene.recipes.findIndex(r=>JSON.stringify(r)===JSON.stringify(p.recipe));
    if(index<0) throw Error('配方已变化，请重新选择');
    scene.recipes.splice(index,1);return;
  }
  if (action==='time') {
    if (p.muted!==undefined) scene.muted=Boolean(p.muted);
    if (p.paused!==undefined) scene.paused=Boolean(p.paused);
    if (p.speed!==undefined) scene.speed=bounded(p.speed,.25,4,'模拟速度');
    return;
  }
  if (action==='effort') {scene.effort=bounded(p.value,.05,1,'力度');return}
  if (action==='kinetics') {
    const item=byId(scene,p.id);
    if(!item || !isReference(item)) throw Error('等温贝氏体处理仅用于实验参考钢');
    const op=p.op??'hold';
    if(op==='hold') startHold(item,p.temperature,p.playback??30);
    else if(op==='pause') pauseHold(item);
    else if(op==='resume') resumeHold(item);
    else if(op==='stop') stopHold(item);
    else throw Error('未知的动力学操作');
    const label={hold:'等温保温',pause:'暂停保温',resume:'继续保温',stop:'终止保温'}[op];
    record(item,label,op==='hold'?`${p.temperature} °C · 回放 ${p.playback??30}× · 实测曲线`:'');
    return item.id;
  }
  if (action==='retrieve') {
    const item=byId(scene,p.id);
    if (!item?.stored || item.parent) throw Error('该物品未收起');
    needRoom(scene);spawn(scene,item,p.position);item.stored=false;
    return p.hold?hold(scene,item):item.id;
  }
  const item=byId(scene,p.id);
  if(action==='recycle') {
    if(!item || item.parent) throw Error('请选择完整物品回收');
    const removed=new Set([item.id,...item.parts]);
    scene.items=scene.items.filter(p=>!removed.has(p.id));
    if(removed.has(scene.held)) scene.held=null;
    if(removed.has(scene.section)) scene.section=null;
    return item.id;
  }
  if(action==='copy' && item && !item.parent) return duplicate(scene,item,p);
  if (!item || item.stored || byId(scene,item.parent)?.stored) throw Error('物品已移出现场');
  if (['heat','slow','quench','temper'].includes(action)) {
    if(item.fixture)throw Error('弯折支承仅提供常温约束');
    if (isReference(item)) throw Error('实验参考钢不接受自由二元热处理，请使用等温贝氏体处理');
    if (item.parts.length) throw Error('请选定需要处理的部件');
    const subject=item.container?batchOf(item):item;
    if(!subject)throw Error('容器为空，请先装料');
    const path=startThermal(subject,action,p.options??{});
    const label=({heat:'加热',slow:'缓冷',quench:'淬火',temper:'回火'})[action];
    const param=[path.target+' °C','×'+path.cooling,path.nucleation,path.treatment].join(' · ');
    record(item,label,param);
    if(item.container)record(subject,label,item.id+' · '+param);
    return item.id;
  }
  if(action==='load') {
    if(isReference(byId(scene,p.other))) throw Error('实验参考钢不装入容器或重熔');
    const result=loadMaterial(scene,item,byId(scene,p.other));
    return result;
  }
  if(action==='transfer') return transfer(scene,item,byId(scene,p.other),p.mass);
  if(action==='demold') {
    needRoom(scene);needIds(scene,1);
    const result=demold(item);
    const batchId=result.id;
    result.id='p'+scene.next++;
    result.origin=batchId;
    result.motion=restMotion(item.position,result.size[1]/2);
    spawn(scene,result);
    scene.items.push(result);
    return result.id;
  }
  if (action==='section') {scene.section=scene.section===item.id?null:item.id;return item.id}
  if(action==='workMode') {
    if(!['hammer','punch'].includes(item.kind) || !['contact','press','bend'].includes(p.mode)) throw Error('请选择工具与加工方式');
    item.workMode=p.mode;return item.id;
  }
  if(action==='support') {
    freeItem(scene,item.id);solid(item);
    const support=freeItem(scene,p.other);
    if(support.fixture!=='support' || item.parts.length || item.fixture ||
      item.size[0]*(item.plastic?.scale[0]??1)<support.size[0]*.9 ||
      item.size[2]*(item.plastic?.scale[2]??1)>support.size[2])
      throw Error('请选择能跨过支承且宽度不超过支承的棒或片');
    if(Math.abs(support.motion.rotation[3])<.999) throw Error('请先将支承放平');
    const rail=support.size[0]*.38;
    const bottom=Math.min(...[-rail,rail].map(x=>
      deformPoint(item,[x/(item.plastic?.scale[0]??1),-item.size[1]/2,0])[1]));
    item.motion={...restMotion(support.position,support.motion.position[1]+support.size[1]/2-bottom),sleeping:false};
    item.position=[...support.position];item.support=support.id;
    if(scene.held===item.id)scene.held=null;
    return item.id;
  }
  if (action==='strike') {
    if(isReference(item)) throw Error('实验参考钢不参与敲击与塑变');
    const tool=freeItem(scene,scene.held);
    const {head,depth,mode}=contact(scene,tool,item,p.u,p.v,scene.effort,p);
    const label=mode==='press'?'压扁':mode==='bend'?'弯折':tool.kind==='punch'?'压入':'敲击';
    record(item,label,tool.id+' · '+depth.toFixed(3)+' cm');
    record(head,'工具接触',item.id);
    if (head!==tool) record(tool,label,item.id);
    return item.id;
  }
  freeItem(scene,item.id);
  switch(action) {
    case 'take': return hold(scene,item);
    case 'cast': {
      if(isReference(item)) throw Error('实验参考钢不浇铸');
      castInMold(item,p.mold);
      item.motion=restMotion(item.position,item.size[1]/2);
      if(scene.held===item.id) scene.held=null;
      return item.id;
    }
    case 'drop':
      if(p.position) spawn(scene,item,p.position);
      if(scene.held===item.id) scene.held=null;
      item.motion.sleeping=false;return item.id;
    case 'move': spawn(scene,item,p.position);return item.id;
    case 'store':
      if(inventoryUsage(scene).stored+treeSize(scene,item)>collectionLimit) throw Error('收藏空间已满（含部件 '+collectionLimit+' 件）');
      item.stored=true;
      if(scene.held===item.id) scene.held=null;
      if(scene.section===item.id || item.parts.includes(scene.section)) scene.section=null;
      return;
    case 'assemble':return mount(scene,mountable(scene,item.id),mountable(scene,p.other));
    case 'disassemble':
      if(item.kind!=='hammer') throw Error('请选择组合锤');
      needRoom(scene);
      detach(scene,item,0);detach(scene,item,1);
      scene.items=scene.items.filter(p=>p!==item);
      if(scene.held===item.id) scene.held=null;
      if(scene.section===item.id) scene.section=null;
      return item.parts[0];
    case 'replace': {
      if(item.kind!=='hammer'||![0,1].includes(p.index)) throw Error('请选择锤头或柄');
      const next=mountable(scene,p.other);
      const previous=detach(scene,item,p.index);
      item.parts[p.index]=next.id;next.parent=item.id;
      if(scene.held===next.id) scene.held=null;
      record(next,'装配',item.id);record(item,'替换',previous.id+' → '+next.id);return item.id;
    }
    default:
      if(item.container)throw Error('容器保持开放空腔，可装料、浇注、脱模与收纳');
      if(item.parts.length) throw Error('请先拆下部件');
      if(item.fixture) throw Error('支承保持固定几何，可拿持、收藏与回收');
      if(isReference(item)) throw Error('实验参考钢保持实验形态，可观察、收纳、复制或回收');
      if(action==='craft') {
        const result=processItem(item,p,{startThermal,resistance,applyColdWork});
        record(item,result.action,result.detail);
        return result.cut?cut(scene,item,result.cut):item.id;
      }
      if(action==='cut') return cut(scene,item,p.fraction);
      if(action==='shape'||action==='punch') {form(item,p,action==='punch');return item.id}
      throw Error('未知操作');
  }
}

export function tick(scene,items=scene.items) {
  if(scene.paused) return false;
  let changed=false;
  for(const item of items) {
    if(item.container) {changed=stepContainer(item)||changed;continue}
    if(isReference(item)) {
      if(item.kinetics.phase!=='holding' || item.stored || item.parent && byId(scene,item.parent).stored) continue;
      stepKinetics(item,.05*scene.speed);changed=true;
      continue;
    }
    if(!item.thermal?.process || item.stored || (item.parent && byId(scene,item.parent).stored)) continue;
    stepThermal(item);changed=true;
  }
  return changed;
}

export class Workshop extends History {
  constructor(scene=freshScene(),command=applyCommand) {super(scene,command)}
  run(action,p) {
    const next=structuredClone(this.scene);
    if(action==='undoRecycle') {
      const batch=this.recycled;
      if(!batch) throw Error('本次现场还没有可恢复的回收件');
      const root=batch.find(item=>!item.parent);
      if(root.stored) {
        if(inventoryUsage(next).stored+batch.length>collectionLimit) throw Error('请先腾出足够的收藏空间');
      } else needRoom(next);
      next.items.push(...structuredClone(batch));
      this.remember(this.past);this.future.length=0;this.scene=next;this.recycled=null;
      return root.id;
    }
    const id=this.command(next,action,p);
    if (!['section','time','effort','take','drop'].includes(action)) this.remember(this.past);
    if(action==='recycle') this.recycled=this.scene.items.filter(item=>item.id===id || item.parent===id);
    this.future.length=0;
    this.scene=next;
    return id;
  }
}
