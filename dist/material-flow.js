import { density, stepThermal, validateThermal, recipe } from './materials.js';
import { stockMass } from './contact.js';
import { initializeMicro, fieldIdentity, validMicro } from './metallogenesis.js';
import { containerSpec, cavityFloor, worldPoint, rotateVector, fillSize } from './containers.js';

export const flowVersion='material-flow-1';
const copy=x=>structuredClone(x);
const epsilon=1e-8;
export const batchOf=item=>item?.container?.batches[0]??null;
export const contentMass=item=>item.container.batches.reduce((s,b)=>s+b.flow.mass,0);
export function newContainer(kind) {
  containerSpec(kind);
  return {version:'foundry-container-1',kind,batches:[],revision:0};
}
function nextIdentity(scene) {
  if(scene.next>=999999999)throw Error('现场编号已用尽');
  return 'p'+scene.next++;
}
export function fullyLiquid(batch) {
  if(!batch || batch.thermal.solidFraction!==0 || batch.thermal.front || batch.thermal.process)
    throw Error('请先完成熔清加热，再转移完全液态批次');
}
function sameComposition(a,b) {
  return a.recipe.family===b.recipe.family && a.recipe.carbon===b.recipe.carbon &&
    (a.recipe.carbon!==null || a.recipe.id===b.recipe.id);
}
export function available(container,mix) {
  return containerSpec(container.container.kind).capacity*density(mix)-contentMass(container);
}
function sourcesOf(item,mass) {
  if(item.provenance) {
    const total=item.provenance.sources.reduce((s,p)=>s+p.mass,0);
    return item.provenance.sources.map(p=>({
      ...copy(p),mass:p.mass*mass/total,
      history:[...copy(p.history),...copy(item.history)].slice(-48)
    }));
  }
  return [{item:item.id,field:fieldIdentity(item),mass,recipe:copy(item.recipe),
    history:copy(item.history)}];
}
function history(batch,action,detail) {
  batch.history.push({action,detail});batch.history=batch.history.slice(-48);
}
function settleShape(container,batch) {
  if(batch.thermal.solidFraction!==0 && !batch.flow.received)return;
  batch.size=fillSize(container,batch,density(batch.recipe));
  batch.marks=[];delete batch.plastic;delete batch.domain;delete batch.cutOffset;delete batch.support;
}
export function loadMaterial(scene,container,item) {
  if(!container?.container || !item?.thermal || item.fixture || item.container || item.parent || item.stored)
    throw Error('请选择独立材料装入容器');
  if(batchOf(container))throw Error('已有批次。请将另一份熔体从容器浇入，或先脱模');
  if(item.parts.length || item.thermal.process || item.thermal.front)throw Error('装料前请拆下部件并完成当前热过程');
  const grams=stockMass(item),spec=containerSpec(container.container.kind);
  if(grams>available(container,item.recipe)+epsilon)throw Error('物料超过空腔容量');
  if(item.thermal.solidFraction!==0 && (item.plastic || item.size.some((v,i)=>v>spec.cavity[i])))
    throw Error('固体装料须能放入空腔。可切分材料或先熔清');
  if(item.thermal.solidFraction!==0 && item.thermal.solidFraction!==1)throw Error('固液共存材料暂不支持装料');
  const batch=copy(item);
  batch.id=nextIdentity(scene);batch.parent=null;batch.parts=[];batch.stored=false;
  batch.origin=item.id;batch.kind='stock';
  batch.flow={version:flowVersion,mass:grams,sources:sourcesOf(item,grams),received:false,
    enthalpy:grams*(batch.thermal.temperature+100*(1-batch.thermal.solidFraction)),revision:0};
  // The old solid micro field remains until complete melting. Molten input
  // already has no old grains, and gets a receiving domain immediately.
  if(batch.thermal.solidFraction===0) {
    batch.materialOrigin=batch.id;
    batch.thermal.grainSeed=(batch.seed+Number(batch.id.slice(1))*2654435761)>>>0;
    initializeMicro(batch,'solidification');batch.flow.received=true;
  }
  history(batch,'装料',item.id+' → '+container.id);
  settleShape(container,batch);
  container.container.batches=[batch];container.container.revision++;
  scene.items=scene.items.filter(p=>p.id!==item.id);
  if(scene.held===item.id)scene.held=null;
  if(scene.section===item.id)scene.section=null;
  return container.id;
}
function receivedBatch(scene,source,grams,container) {
  const id=nextIdentity(scene),seed=(source.seed+Number(id.slice(1))*2654435761)>>>0;
  const batch={id,seed,kind:'stock',name:source.recipe.name,shape:container.container.kind==='crucible'||container.container.kind==='tray'?'block':container.container.kind,
    size:[1,1,1],marks:[],history:copy(source.history),origin:source.id,parent:null,parts:[],stored:false,
    recipe:copy(source.recipe),thermal:copy(source.thermal),materialOrigin:id};
  batch.thermal.seed=seed;batch.thermal.grainSeed=seed;
  batch.thermal.nuclei=batch.thermal.grainSize=batch.thermal.lastSolidification=null;
  batch.flow={version:flowVersion,mass:grams,enthalpy:grams*(batch.thermal.temperature+100),
    sources:source.flow.sources.map(p=>({...copy(p),mass:p.mass*grams/source.flow.mass})),received:true,revision:0};
  initializeMicro(batch,'solidification');
  history(batch,'接收熔体',source.id+' → '+container.id);
  return batch;
}
// The normalized specific enthalpy is h=T+100(1-fs). Both inputs are fully
// liquid of identical composition, with the same illustrative heat capacity.
// This makes mixing energy-conserving within this contract, without J/g claims.
export function transfer(scene,sourceContainer,targetContainer,requested) {
  const source=batchOf(sourceContainer),target=batchOf(targetContainer);
  if(!sourceContainer?.container || !targetContainer?.container || sourceContainer===targetContainer ||
    sourceContainer.stored || targetContainer.stored)throw Error('请选择不同的台面容器');
  fullyLiquid(source);
  if(target) {
    fullyLiquid(target);
    if(!sameComposition(source,target))throw Error('本版只合并相同成分的完全熔体');
  }
  if(!Number.isFinite(requested)||requested<=0)throw Error('转移量须为有限正数');
  const room=available(targetContainer,source.recipe);
  if(room<=epsilon)throw Error('接收容器已满，转移停止');
  if(requested>source.flow.mass+epsilon || requested>room+epsilon)
    throw Error('转移量超过源端余额或接收容量');
  const grams=Math.min(requested,source.flow.mass,room);
  const sourceKeys=new Set([...(target?.flow.sources??[]),...source.flow.sources].map(p=>p.item+'/'+p.field));
  if(sourceKeys.size>256)throw Error('来源账本已达预算，请先脱模');
  // Construct both new states before committing either one.
  const from=copy(source),to=target?copy(target):receivedBatch(scene,source,grams,targetContainer);
  if(target) {
    const total=to.flow.mass+grams;
    const energy=to.flow.enthalpy+grams*(source.thermal.temperature+100);
    // Equivalent to the enthalpy balance for identical liquid heat capacities.
    // Preserve equal temperatures exactly at the model's upper boundary.
    to.thermal.temperature+=(source.thermal.temperature-to.thermal.temperature)*(grams/total);
    to.flow.enthalpy=energy;to.flow.mass=total;
    for(const contribution of source.flow.sources) {
      const entry=to.flow.sources.find(p=>p.item===contribution.item&&p.field===contribution.field);
      const amount=contribution.mass*grams/source.flow.mass;
      if(entry)entry.mass+=amount;else to.flow.sources.push({...copy(contribution),mass:amount});
    }
    const last=to.thermal.history.at(-1);
    last.T=to.thermal.temperature;
  }
  const remaining=source.flow.mass-grams;
  from.flow.mass=remaining;
  from.flow.enthalpy=remaining*(from.thermal.temperature+100);
  from.flow.sources.forEach(p=>p.mass*=remaining/source.flow.mass);
  from.flow.revision++;to.flow.revision++;
  settleShape(targetContainer,to);
  if(remaining>0)settleShape(sourceContainer,from);
  sourceContainer.container.batches=remaining>0?[from]:[];
  targetContainer.container.batches=[to];
  sourceContainer.container.revision++;targetContainer.container.revision++;
  return grams;
}
export function stepContainer(container) {
  const batch=batchOf(container);
  if(!batch?.thermal.process || container.stored)return false;
  const previous=batch.thermal.solidFraction;
  stepThermal(batch);
  if(previous!==0 && batch.thermal.solidFraction===0) {
    batch.flow.received=true;
    settleShape(container,batch);
    container.container.revision++;
  }
  batch.flow.enthalpy=batch.flow.mass*(batch.thermal.temperature+100*(1-(batch.thermal.solidFraction??1)));
  return true;
}
export function demold(container) {
  const batch=batchOf(container);
  if(!batch || batch.thermal.solidFraction!==1 || batch.thermal.process || batch.thermal.temperature>100)
    throw Error('完全凝固并冷却至 100°C 以下后脱模');
  const size=batch.flow.received?fillSize(container,batch,density(batch.recipe)):batch.size;
  if(size[1]<.1)throw Error('料层不足 0.1 cm，请重熔后汇入较小模腔');
  const result=copy(batch);
  result.size=size;result.kind='stock';result.shape=['rod','sheet'].includes(container.container.kind)?container.container.kind:'block';
  result.provenance={version:flowVersion,batch:batch.id,sources:copy(batch.flow.sources)};
  delete result.flow;
  history(result,'脱模',container.id);
  container.container.batches=[];container.container.revision++;
  return result;
}
export function pourLip(source) {
  const spec=containerSpec(source.container.kind);
  const edges=[[spec.cavity[0]/2,0,0],[-spec.cavity[0]/2,0,0],[0,0,spec.cavity[2]/2],[0,0,-spec.cavity[2]/2]];
  return edges.map(p=>rotateVector(source.motion.rotation,[p[0],spec.outer[1]/2,p[2]]))
    .reduce((a,b)=>a[1]<b[1]?a:b);
}
export function pourGeometry(source,target) {
  if(!source?.container||!target?.container)return null;
  const spec=containerSpec(source.container.kind),q=source.motion.rotation;
  const up=rotateVector(q,[0,1,0]),targetUp=rotateVector(target.motion.rotation,[0,1,0]);
  const start=pourLip(source).map((v,i)=>v+source.motion.position[i]);
  const tq=target.motion.rotation,inverse=[-tq[0],-tq[1],-tq[2],tq[3]];
  const at=rotateVector(inverse,start.map((v,i)=>v-target.motion.position[i]));
  const dest=containerSpec(target.container.kind),top=dest.outer[1]/2;
  if(up[1]>.88 || up[1]<-.05 || targetUp[1]<.98 || at[1]<top+.15 || at[1]>top+16 ||
    Math.abs(at[0])>dest.cavity[0]/2-.12 || Math.abs(at[2])>dest.cavity[2]/2-.12)return null;
  const batch=batchOf(target),height=batch?fillSize(target,batch,density(batch.recipe))[1]:0;
  const end=[start[0],worldPoint(target,[0,cavityFloor(target)+height,0])[1],start[2]];
  return {start,end,tilt:Math.acos(up[1])};
}
export function validateContainer(item,seen,next) {
  const c=item.container,spec=containerSpec(c?.kind);
  if(c.version!=='foundry-container-1' || !Number.isSafeInteger(c.revision)||c.revision<0 ||
    !Array.isArray(c.batches)||c.batches.length>1 || item.size.some((v,i)=>v!==spec.outer[i]))
    throw Error('容器契约无效');
  for(const b of c.batches) {
    if(!/^p[1-9]\d{0,8}$/.test(b.id)||seen.has(b.id)||Number(b.id.slice(1))>=next)throw Error('批次身份冲突');
    seen.add(b.id);
    const f=b.flow;
    if(!f || f.version!==flowVersion || !Number.isFinite(f.mass)||f.mass<=0 ||
      f.mass>spec.capacity*density(b.recipe)+epsilon || !Array.isArray(f.sources)||!f.sources.length||f.sources.length>256 ||
      !Number.isSafeInteger(f.revision)||f.revision<0 || typeof f.received!=='boolean')throw Error('物料账本无效');
    validateSources(f.sources,f.mass);
    if(!Number.isFinite(f.enthalpy)||Math.abs(f.enthalpy-f.mass*(b.thermal.temperature+100*(1-(b.thermal.solidFraction??1))))>1e-6)
      throw Error('归一化焓账本不一致');
    const mix=recipe(b.recipe.id,b.recipe.carbon);
    if(JSON.stringify(mix)!==JSON.stringify(b.recipe)||!validMicro(b))throw Error('批次材料场无效');
    if(!Array.isArray(b.size)||b.size.length!==3||b.size.some(n=>!Number.isFinite(n)||n<=0||n>32)||
      !Array.isArray(b.marks)||b.marks.length>96||!Array.isArray(b.history)||b.history.length>48)
      throw Error('批次几何无效');
    validateThermal(b);
  }
}
export function validateSources(sources,mass) {
  if(!Array.isArray(sources)||!sources.length||sources.length>256)throw Error('来源无效');
  for(const p of sources) {
    if(!/^p[1-9]\d{0,8}$/.test(p.item)||!/^p[1-9]\d{0,8}@\d{1,12}$/.test(p.field)||
      !Number.isFinite(p.mass)||p.mass<=0||!Array.isArray(p.history)||p.history.length>48)throw Error('来源质量无效');
    recipe(p.recipe.id,p.recipe.carbon);
  }
  if(Math.abs(sources.reduce((s,p)=>s+p.mass,0)-mass)>Math.max(1e-7,mass*1e-10))throw Error('来源质量不守恒');
}
