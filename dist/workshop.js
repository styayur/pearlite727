import { recipe, initialThermal, startThermal, stepThermal } from './materials.js';
import { contact } from './contact.js';

export const modelVersion = 'workshop-2';
export const sceneVersion = 3;
export const shapes = {block:[5,2.8,3.4], rod:[8.5,1.3,1.3], sheet:[6.2,0.75,4.4]};
export const limit = 64;

export function bounded(value,min,max,label) {
  if (!Number.isFinite(value) || value<min || value>max) throw Error(label+'超出范围');
  return value;
}
export const byId = (scene,id) => scene.items.find(p=>p.id===id);
export const materialName = item => item.recipe?.name || item.name;
function record(item,action,detail='') {
  item.history.push({action,detail});
  if (item.history.length>48) item.history.shift();
}
function position(value) {
  if (!Array.isArray(value) || value.length!==2) throw Error('需要台面位置');
  return value.map(n=>bounded(n,-50,50,'位置'));
}
function offset(pos,dx,dz) {
  return [Math.min(50,Math.max(-50,pos[0]+dx)),Math.min(50,Math.max(-50,pos[1]+dz))];
}
function solid(item) {
  if (item.thermal?.solidFraction !== 1) throw Error('材料完全凝固后再加工');
}
function add(scene,fields) {
  if (scene.items.length>=limit) throw Error('台面和收纳处最多保存 64 个物品与部件');
  const id='p'+scene.next++;
  const item={id,seed:(scene.next*2654435761)>>>0,parent:null,parts:[],stored:false,marks:[],history:[],origin:null,...fields};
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
  record(item,'取材','按配方取出新的材料');
  return item.id;
}
export function freshScene() {
  const scene={application:'PearLite727',version:sceneVersion,modelVersion,next:1,items:[],held:null,section:null,paused:false,muted:true,speed:1,effort:0.7};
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
  if (item.kind!=='stock') throw Error('请选择独立材料部件');
  solid(item);
  return item;
}
function mount(scene,head,handle) {
  if (head.id===handle.id) throw Error('需要不同的锤头与柄');
  const tool=add(scene,{name:'组合锤',kind:'hammer',position:[...head.position],parts:[head.id,handle.id]});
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
  record(part,'拆下',tool.id);
  return part;
}
function form(item,p,punch=false) {
  solid(item);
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
  if (scene.items.length===limit) throw Error('收纳空间已满');
  scene.items=scene.items.filter(p=>p.id!==item.id);
  if (scene.held===item.id) scene.held=null;
  if (scene.section===item.id) scene.section=null;
  const parts=[];
  for (const [start,end] of [[0,fraction],[fraction,1]]) {
    const copy=structuredClone(item);
    delete copy.id;
    const child=add(scene,{...copy,origin:item.id,kind:'stock',name:materialName(item),position:offset(item.position,((start+end)/2-0.5)*item.size[0]+(start?0.3:-0.3),0)});
    child.size[0]*=end-start;
    const [a,b]=item.domain??[0,1];
    child.domain=[a+start*(b-a),a+end*(b-a)];
    child.marks=child.marks.filter(m=>m.u+2*m.rx/item.size[0]>start && m.u-2*m.rx/item.size[0]<end)
      .map(m=>({...m,u:(m.u-start)/(end-start)}));
    parts.push(child);
  }
  for (const child of parts) record(child,'切开',item.id+' → '+parts.map(p=>p.id).join(' + '));
  return parts[0].id;
}
function duplicate(scene,item) {
  const cloneOne=(source,parent,pos)=>{
    const fields=structuredClone(source);
    delete fields.id;
    const result=add(scene,{...fields,parts:[],parent,position:pos,origin:source.id});
    record(result,'沙盒复制',source.id);
    return result;
  };
  const clone=cloneOne(item,null,offset(item.position,2.4,2.4));
  for (const id of item.parts) clone.parts.push(cloneOne(byId(scene,id),clone.id,[...clone.position]).id);
  return clone.id;
}

export function applyCommand(scene,action,p={}) {
  if (action==='create') return create(scene,p);
  if (action==='time') {
    if (p.muted!==undefined) scene.muted=Boolean(p.muted);
    if (p.paused!==undefined) scene.paused=Boolean(p.paused);
    if (p.speed!==undefined) scene.speed=bounded(p.speed,.25,4,'模拟速度');
    return;
  }
  if (action==='effort') {scene.effort=bounded(p.value,.05,1,'力度');return}
  if (action==='retrieve') {
    const item=byId(scene,p.id);
    if (!item?.stored || item.parent) throw Error('该物品未收起');
    item.stored=false;item.position=position(p.position);return item.id;
  }
  const item=byId(scene,p.id);
  if (!item || item.stored || byId(scene,item.parent)?.stored) throw Error('物品已移出现场');
  if (['heat','slow','quench','temper'].includes(action)) {
    if (item.parts.length) throw Error('请选定需要处理的部件');
    startThermal(item,action,p.options??{});
    record(item,({heat:'加热',slow:'缓冷',quench:'淬火',temper:'回火'})[action]);
    return item.id;
  }
  if (action==='section') {scene.section=scene.section===item.id?null:item.id;return item.id}
  if (action==='strike') {
    const tool=freeItem(scene,scene.held);
    const {head,depth}=contact(scene,tool,item,p.u,p.v,scene.effort);
    const label=tool.kind==='punch'?'压入':'敲击';
    record(item,label,tool.id+' · '+depth.toFixed(3)+' cm');
    record(head,'工具接触',item.id);
    if (head!==tool) record(tool,label,item.id);
    return item.id;
  }
  freeItem(scene,item.id);
  switch(action) {
    case 'take': scene.held=item.id;return item.id;
    case 'drop': if(scene.held===item.id) scene.held=null;
      if(p.position) item.position=position(p.position);return item.id;
    case 'move': item.position=position(p.position);return item.id;
    case 'store': item.stored=true;
      if(scene.held===item.id) scene.held=null;
      if(scene.section===item.id || item.parts.includes(scene.section)) scene.section=null;
      return;
    case 'copy':return duplicate(scene,item);
    case 'assemble':return mount(scene,mountable(scene,item.id),mountable(scene,p.other));
    case 'disassemble':
      if(item.kind!=='hammer') throw Error('请选择组合锤');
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
      if(item.parts.length) throw Error('请先拆下部件');
      if(action==='cut') return cut(scene,item,p.fraction);
      if(action==='shape'||action==='punch') {form(item,p,action==='punch');return item.id}
      throw Error('未知操作');
  }
}

export function tick(scene) {
  if(scene.paused) return false;
  let changed=false;
  for(const item of scene.items) if(item.thermal?.process) {stepThermal(item);changed=true}
  return changed;
}

export class Workshop {
  constructor(scene=freshScene()) {this.scene=scene;this.previous=null}
  run(action,p) {
    const next=structuredClone(this.scene);
    const id=applyCommand(next,action,p);
    if (!['section','time','effort','take','drop'].includes(action)) this.previous=this.scene;
    this.scene=next;
    return id;
  }
  restore(scene) {this.previous=this.scene;this.scene=scene}
  undo() {
    if (!this.previous) throw Error('还没有可撤销的加工或场景操作');
    this.scene=this.previous;this.previous=null;
  }
}
