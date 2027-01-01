import {validateCarrier} from './geometry-transfer.js';
import {eligible,validEvents,pinLimit} from './ledger.js';
import {checkBook} from './dossier.js';
import {checkFabrication} from './continuity-model.js';
import { recipe, materialVersion, migrateLegacyThermal, validateThermal } from './materials.js';
import { legacyMaterialVersion } from './material-recipes.js';
import { validPlastic } from './plasticity.js';
import { initializeMicro, validMicro } from './metallogenesis.js';
import { validKinetics } from './kinetics.js';
import { validateContainer, validateSources, validateAlloy, flowVersion } from './material-flow.js';
import { stockMass } from './contact.js';
import { byId, modelVersion, sceneVersion, limit, activeLimit, collectionLimit, inventoryUsage, restMotion, shapes, bounded, supplyRecipe, recipeLimit } from './workshop.js';

export const saveKey='pearlite727.workshop.v2';
const header={application:'PearLite727',version:sceneVersion,model:modelVersion};
const models=new Map([[2,'workshop-1'],[3,'workshop-2'],[4,'workshop-3'],[5,'workshop-4'],[6,'workshop-5'],[7,'workshop-6'],[8,'workshop-7'],[sceneVersion,modelVersion]]);
export const maxSaveBytes=32_000_000;
function check(ok) {if (!ok) throw Error('存档内容无效，原现场已保留')}
const plain=x=>x!==null && typeof x==='object' && !Array.isArray(x);
const text=(x,n)=>typeof x==='string' && x.length<=n;
const id=x=>typeof x==='string' && /^p[1-9]\d{0,8}$/.test(x);
const numbers=(v,count,lo,hi)=>Array.isArray(v)&&v.length===count&&v.every(n=>Number.isFinite(n)&&n>=lo&&n<=hi);
function checked(source) {
  if(typeof source!=='string'||new Blob([source]).size>maxSaveBytes) throw Error('文件超过 32 MB 或内容无效');
  return source;
}
function parse(source) {
  checked(source);
  let data;
  try {data=JSON.parse(source)} catch {throw Error('无法读取 JSON 文本')}
  if(!plain(data)||data.application!==header.application||
    !models.has(data.version)||data.model!==models.get(data.version))
    throw Error('支持 v0.2.0 起的正式现场或配方。v0.1 实验记录请用原型打开。');
  return data;
}
function validatedRecipe(value,legacy) {
  check(plain(value));
  const result=recipe(value.id,value.carbon);
  check(value.version===(legacy?legacyMaterialVersion:materialVersion));
  for(const k of Object.keys(result)) if(k!=='version') check(result[k]===value[k]);
  return result;
}
export function encodeRecipe(mix) {return JSON.stringify({...header,type:'recipe',recipe:mix},null,2)}
export function decodeRecipe(source) {const d=parse(source);check(d.type==='recipe');return validatedRecipe(d.recipe,d.version===2)}
export function encodeScene(scene) {
  const {pourStream,...committed}=scene;
  return checked(JSON.stringify({...header,type:'scene',scene:committed}));
}
function validateMotion(m) {
  check(plain(m) && numbers(m.position,3,-10000,10000) && numbers(m.linear,3,-10000,10000) &&
    numbers(m.angular,3,-1000,1000) && numbers(m.rotation,4,-1.00001,1.00001) &&
    Math.abs(Math.hypot(...m.rotation)-1)<0.0001 && typeof m.sleeping==='boolean');
}
export function decodeScene(source) {
  const data=parse(source), s=data.scene;
  check(data.type==='scene' && plain(s) && Array.isArray(s.items) && s.items.length<=limit);
  check(s.application===data.application && s.version===data.version && s.modelVersion===data.model);
  const legacy=data.version===2;
  const planar=data.version<4;
  if(planar) {check(s.items.length<=64);s.recipes=[]}
  else {
    check(Array.isArray(s.recipes) && s.recipes.length<=recipeLimit);
    s.recipes=s.recipes.map(r=>{
      check(plain(r) && typeof r.material==='string' && Object.hasOwn(r,'carbon') && Object.hasOwn(shapes,r.shape) &&
        numbers(r.size,3,.4,18) && Number.isFinite(r.temperature));
      return supplyRecipe(r);
    });
  }
  check(Number.isInteger(s.next)&&s.next>=1&&s.next<=999999999 && typeof s.paused==='boolean');
  bounded(s.speed,.25,4,'速度');bounded(s.effort,.05,1,'力度');
  check(typeof s.muted==='boolean');
  if(s.manufacturingFocus!==undefined)check(data.version>=9&&id(s.manufacturingFocus)&&
    Number(s.manufacturingFocus.slice(1))<s.next);
  const ids=new Set();
  for(const p of s.items) {
    check(plain(p)&&id(p.id)&&!ids.has(p.id)&&Number(p.id.slice(1))<s.next);
    ids.add(p.id);
    check(['stock','punch','hammer','container'].includes(p.kind)&&text(p.name,96)&&typeof p.stored==='boolean');
    check(Number.isInteger(p.seed)&&p.seed>=0&&p.seed<=0xffffffff);
    if(planar) check(numbers(p.position,2,-50,50));
    else {
      validateMotion(p.motion);
      // The planar mirror is derived from the authoritative body pose on restore.
      p.position=[p.motion.position[0],p.motion.position[2]];
    }
    check(p.parent===null||id(p.parent));check(p.origin===null||id(p.origin));
    if(p.lineage!==undefined) {
      check(Array.isArray(p.lineage)&&p.lineage.length>0&&p.lineage.at(-1)===p.origin);
      check(p.lineage.every((v,i)=>id(v)&&Number(v.slice(1))<Number((p.lineage[i+1]??p.id).slice(1))));
    }
    check(Array.isArray(p.parts)&&validEvents(p));
    if(p.transfer!==undefined){
      check(data.version>=9&&plain(p.transfer)&&p.kind==='stock'&&Array.isArray(p.marks));
      validateCarrier(p);
    }
    if(p.fabrication!==undefined){
      const root=p.fabrication?.source;
      check(data.version>=9&&plain(root)&&root.transfer===undefined&&root.fabrication===undefined&&root.kind==='stock'&&
        !root.container&&!root.reference&&!root.parts?.length&&!root.flow&&p.kind==='stock'&&!p.reference&&!p.container);
      const single={...s,items:[root],milestones:undefined,casebook:undefined,held:null,section:null,recipes:[]};
      const restored=decodeScene(encodeScene(single)).items[0];
      check(Object.keys(root.recipe).every(k=>Object.hasOwn(restored.recipe,k)));
      p.fabrication.source=restored;
      checkFabrication(p);
    }
    check(Array.isArray(p.marks)&&p.marks.length<=96);
    if(p.workMode!==undefined) check(['hammer','punch'].includes(p.kind)&&['contact','press','bend'].includes(p.workMode));
    if(p.support!==undefined)check(id(p.support));
    if(p.materialOrigin!==undefined)check(id(p.materialOrigin));
    if(p.cutOffset!==undefined)check(numbers(p.cutOffset,3,-100,100));
    if(p.kind==='hammer') {
      check(p.parts.length===2 && p.parts[0]!==p.parts[1] && p.parts.every(id) && p.parent===null && !p.marks.length && !p.thermal);
      continue;
    }
    if(p.kind==='container') {
      check(data.version>=7 && !p.parts.length && p.parent===null && !p.thermal && !p.recipe &&
        !p.plastic && !p.marks.length && numbers(p.size,3,.1,32));
      validateContainer(p,ids,s.next);
      continue;
    }
    if(p.reference) {
      check(data.version>=8 && p.kind==='stock' && numbers(p.size,3,.4,18) && Object.hasOwn(shapes,p.shape));
      check(validKinetics(p));
      check(validMicro(p));
      continue;
    }
    check(!p.container && !p.flow);
    check(!p.parts.length&&numbers(p.size,3,0.09999999,32.000001)&&Object.hasOwn(shapes,p.shape));
    check(validPlastic(p));
    if(p.fixture!==undefined)check(p.fixture==='support'&&p.kind==='stock'&&!p.plastic&&!p.marks.length);
    if(p.domain!==undefined) check(numbers(p.domain,2,0,1)&&p.domain[1]>p.domain[0]);
    p.recipe=validatedRecipe(p.recipe,legacy);
    if(legacy) migrateLegacyThermal(p);
    validateThermal(p);
    if(data.version < 6 && !p.micro) initializeMicro(p,'legacy-unknown');
    check(validMicro(p));
    if(p.provenance) {
      check(data.version>=7 && p.provenance.version===flowVersion && id(p.provenance.batch));
      validateSources(p.provenance.sources,stockMass(p));
      validateAlloy(p.provenance,p.recipe,stockMass(p));
    }
    const previous=[];
    for(const m of p.marks) {
      check(plain(m)&&numbers([m.u,m.v],2,-100000,100000)&&numbers([m.rx,m.rz,m.radius],3,0.000001,10000));
      check(numbers([m.depth],1,0,p.size[1]*0.73)&&numbers([m.rim],1,0,1)&&['hammer','punch'].includes(m.tool));
      const nearby=previous.filter(q=>Math.abs(q.u-m.u)*p.size[0]<q.rx+m.rx-1e-9 && Math.abs(q.v-m.v)*p.size[2]<q.rz+m.rz-1e-9);
      check(m.depth+nearby.reduce((sum,q)=>sum+q.depth,0)<=p.size[1]*0.72+1e-8);
      previous.push(m);
    }
  }
  for(const p of s.items) {
    if(p.parent!==null) check(!p.stored&&p.kind==='stock'&&byId(s,p.parent)?.parts.includes(p.id));
    for(const child of p.parts) check(byId(s,child)?.parent===p.id);
  }
  if(planar) for(const p of s.items) {
    const height=p.parts.length?Math.max(...p.parts.map(id=>byId(s,id).size[1])):p.size[1];
    p.motion=restMotion(p.position,height/2);
    if(p.id===s.held) p.motion.sleeping=false;
  }
  const usage=inventoryUsage(s);
  check(usage.active<=activeLimit && usage.stored<=collectionLimit);
  if(s.held!==null) check(byId(s,s.held)&&!byId(s,s.held).stored&&!byId(s,s.held).parent);
  if(s.section!==null) check(byId(s,s.section)&&!byId(s,s.section).stored&&!byId(s,byId(s,s.section).parent)?.stored);
  // Detached roots below are checked through the current encoder. Upgrade both
  // scene fields before re-entering it, also for version 8 journals.
  s.version=sceneVersion;
  s.modelVersion=modelVersion;
  if(s.milestones!==undefined) {
    check(Array.isArray(s.milestones)&&s.milestones.length<=pinLimit && data.version>=8);
    // Reuse the regular loader with a single detached root and no nested journal.
    s.milestones=s.milestones.map(root=>{
      check(plain(root)&&Array.isArray(root.parts)&&eligible(root));
      const single={...s,items:[root],milestones:undefined,casebook:undefined,held:null,section:null,recipes:[]};
      return decodeScene(encodeScene(single)).items[0];
    });
  }
  if(s.casebook!==undefined) {
    check(data.version>=8);
    checkBook(s.casebook);
    for(const run of s.casebook.runs)if(run.source){
      const single={...s,items:[run.source],milestones:undefined,casebook:undefined,held:null,section:null,recipes:[]};
      const restored=decodeScene(encodeScene(single)).items[0];
      // Journal snapshots are new in Praxis. Reject unknown recipe fields
      // instead of silently dropping a conflicting material property.
      check(Object.keys(run.source.recipe).every(k=>Object.hasOwn(restored.recipe,k)));
      run.source=restored;
    }
  }
  if(s.comparison!==undefined)check(Array.isArray(s.comparison)&&s.comparison.length===2&&
    s.comparison.every(x=>typeof x==='string'&&/^(p[1-9]\d{0,8}|m[0-7])$/.test(x)));
  delete s.pourStream;
  return s;
}
export function download(name,data) {
  const href=URL.createObjectURL(data instanceof Blob?data:new Blob([data],{type:'application/json'}));
  const a=document.createElement('a');a.href=href;a.download=name;a.click();
  setTimeout(()=>URL.revokeObjectURL(href),1000);
}
