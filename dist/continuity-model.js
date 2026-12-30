import {stockMass} from './contact.js';
import {applyColdWork,density,resistance,startThermal,stepThermal} from './materials.js';
import {processItem,optionsFor} from './processing.js';
import {elementMasses} from './material-flow.js';
import {appendEvent} from './ledger.js';
import {accepts,exact,range,blank,machine,validateDrawing,onDrawing,allowance} from './continuity-geometry.js';
import {expansionFor,inspectCurrent,counterpart,assemble,service} from './continuity-readings.js';

export const version='continuity-1',maxSteps=128;
export const treatments=['harden','temper','anneal','normalize'];
const clone=structuredClone;
const close=(a,b)=>Math.abs(a-b)<=1e-9*Math.max(1,Math.abs(a),Math.abs(b));
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export const independent=item=>!!(item&&item.kind==='stock'&&!item.fixture&&!item.parent&&!item.stored&&
  !item.container&&!item.parts.length&&!item.reference&&item.recipe&&item.thermal);
export const available=item=>independent(item)&&item.thermal.solidFraction===1&&
  !item.thermal.process&&!item.thermal.front&&item.thermal.temperature===20&&!item.support;
export function materialBudget(item){
  const grams=stockMass(item);
  return {grams,elements:elementMasses(item.recipe,grams),density:density(item.recipe)};
}
function processHeat(part,op){
  accepts(optionsFor(part).includes(op),op==='temper'?'temper':'material');
  processItem(part,{op},{startThermal,resistance,applyColdWork});
  const peak=part.thermal.process.target;
  let remaining=1000;
  while(part.thermal.process){
    accepts(--remaining>0,'cycle');
    stepThermal(part);
  }
  accepts(part.thermal.temperature===20&&part.thermal.solidFraction===1,'cycle');
  return peak;
}
const stages={form:'成形',harden:'淬火',temper:'回火',anneal:'退火',normalize:'正火',
  rough:'粗加工',finish:'精加工',measure:'测量',assemble:'试装',service:'服役',diagnose:'失效分析'};
function advance(state,command){
  const {op}=command, {part,plan,frames}=state, step=frames.length+1;
  accepts(typeof op==='string'&&Object.hasOwn(stages,op)&&(op==='form')===(step===1),'order');
  const before=state.grams, frame={step,op,input:command};
  const one=()=>accepts(exact(command,['op']));
  if(op==='form'){
    one();
    state.geometry=blank(plan,1000*before/state.density);
    // An equivalent die closes the prior surface. Keep the original geometry in
    // the immutable root and the inherited strain in the actual thermal state.
    part.marks=[];
    delete part.plastic;
    applyColdWork(part,.08);
    state.surface='formed';
  }else if(treatments.includes(op)){
    one();
    frame.peak=processHeat(part,op);
    state.surface='heated';
  }else if(op==='rough'||op==='finish'){
    state.geometry=machine(plan,state.geometry,command);
    state.surface=op;
    state.lastCut=step;
  }else if(op==='measure'){
    accepts(state.geometry.d0>0,'uncut');
    const seed=(part.seed+Math.imul(step,2654435761))>>>0;
    const reading=inspectCurrent(state.geometry,plan,state.alpha,command,seed);
    state.inspection=frame.reading={step,rev:state.rev,...reading};
    state.measurements.push(frame.reading);
    state.fit=state.service=null;
  }else if(op==='assemble'){
    accepts(exact(command,['op','mate'])&&command.mate?.id!==part.id);
    state.fit=frame.fit=assemble(state,command.mate);
    state.service=null;
  }else if(op==='service'){
    state.service=frame.service=service(state,command);
  }else{
    one();
    accepts(state.fit,'assemble');
    frame.diagnosis={causes:[...(state.service??state.fit).problems],assembly:state.fit.mate.id,
      cut:state.lastCut??null,inspection:state.inspection?.step??null};
  }
  if(['form','rough','finish',...treatments].includes(op)){
    state.rev=step;
    state.inspection=state.fit=state.service=null;
    for(const row of state.measurements)row.invalidatedAt??=step;
  }
  const g=state.geometry;
  state.grams=g.volume*state.density/1000;
  if(!close(before,state.grams)){
    accepts(before>state.grams,'addition');
    const grams=before-state.grams;
    state.chips.push({step,grams,elements:elementMasses(part.recipe,grams)});
    for(const source of part.provenance?.sources??[])source.mass*=state.grams/before;
  }
  const scrap=state.chips.reduce((a,b)=>a+b.grams,0);
  accepts(close(state.initial.grams,state.grams+scrap),'balance');
  part.size=g.box.map(x=>x/10);
  part.shape=['hole','base'].includes(plan.kind)?'block':'rod';
  appendEvent(part,stages[op],version+' · '+plan.kind+' #'+step);
  const result=frame.reading??frame.service??frame.fit;
  frames.push({...frame,rev:state.rev,geometry:g,grams:state.grams,removed:before-state.grams,
    scrap,structure:part.thermal.structure,temperature:part.thermal.temperature,coldWork:part.thermal.coldWork,
    surface:state.surface,allowance:allowance(g,plan),inTolerance:onDrawing(g,plan),
    pass:result?.pass??null,problems:result?.problems??frame.diagnosis?.causes??[]});
}
export function replayFabrication(log,at=log.steps.length){
  accepts(log.version===version&&available(log.source)&&!log.source.fabrication,'source');
  validateDrawing(log.plan);
  range(at,1,maxSteps,1);
  accepts(Array.isArray(log.steps)&&at<=log.steps.length&&log.steps.length<=maxSteps,'full');
  const part=clone(log.source), initial=materialBudget(part);
  const state={part,initial,grams:initial.grams,density:initial.density,alpha:expansionFor(part.recipe),
    plan:log.plan,frames:[],measurements:[],chips:[],inspection:null,fit:null,service:null};
  for(let i=0;i<at;i++)advance(state,log.steps[i]);
  return state;
}
export function statusOf(item){
  return item?.fabrication?replayFabrication(item.fabrication):null;
}
export function actualMate(scene,id){
  const item=scene.items.find(p=>p.id===id);
  accepts(available(item)&&item.fabrication,'bore');
  return counterpart(item,statusOf(item));
}
export function stillFits(scene,fit){
  if(!fit)return false;
  try{return same(fit.mate,actualMate(scene,fit.mate.id))}catch{return false}
}
function writeBack(item,log,state){
  const part=state.part;
  for(const key of ['size','shape','thermal','micro','marks','provenance']){
    if(Object.hasOwn(part,key))item[key]=part[key];
  }
  delete item.plastic;
  item.fabrication={...log,geometry:state.geometry};
  accepts(close(stockMass(item),state.grams),'balance');
}
// Only selected inputs enter a new record. Mating dimensions come from a live
// second item in the same transaction, never the form, export, or a stale preview.
export function fabricate(scene,item,command){
  accepts(available(item),'source');
  let log=item.fabrication;
  if(!log){
    accepts(command?.op==='form'&&exact(command,['op','plan']),'form');
    log={version,source:clone(item),plan:clone(command.plan),steps:[],branch:null};
    command={op:'form'};
  }
  if(command.op==='assemble'){
    accepts(exact(command,['op','other'])&&command.other!==item.id,'bore');
    command={op:'assemble',mate:actualMate(scene,command.other)};
  }
  accepts(log.steps.length<maxSteps,'full');
  const next={...log,steps:[...log.steps,clone(command)]};
  const state=replayFabrication(next);
  if(command.op==='service')accepts(stillFits(scene,state.fit),'changed');
  writeBack(item,next,state);
  appendEvent(item,stages[command.op],version+' · '+log.plan.kind+' #'+next.steps.length);
  return item.id;
}
export function resumeAt(item,parent,at){
  const prior=parent.fabrication;
  range(at,0,prior.steps.length,1);
  if(at===0)return;
  const log={version,source:clone(item),plan:clone(prior.plan),steps:clone(prior.steps.slice(0,at)),
    branch:{id:parent.id,step:at}};
  const state=replayFabrication(log);
  writeBack(item,log,state);
  item.history=state.part.history;
  if(state.part.priorOperations)item.priorOperations=state.part.priorOperations;
}
export function checkFabrication(item){
  const f=item.fabrication;
  accepts(exact(f,['version','source','plan','steps','branch','geometry'])&&f.source.id===item.id&&
    f.source.seed===item.seed&&f.source.origin===item.origin&&same(f.source.lineage,item.lineage)&&
    same(f.source.recipe,item.recipe)&&!item.plastic&&!item.parent&&!item.fixture&&!item.parts.length&&
    item.kind==='stock'&&!item.support&&!item.marks.length&&!item.reference&&!item.container,'source');
  if(f.branch!==null){
    accepts(exact(f.branch,['id','step'])&&f.branch.id===item.origin&&item.lineage?.at(-1)===item.origin);
    range(f.branch.step,1,f.steps.length,1);
  }
  const state=replayFabrication(f);
  const {part}=state;
  accepts(same(f.geometry,state.geometry)&&same(part.size,item.size)&&part.shape===item.shape&&
    same(part.history,item.history)&&same(part.priorOperations,item.priorOperations)&&
    same(part.domain,item.domain)&&same(part.materialOrigin,item.materialOrigin)&&
    same(part.thermal,item.thermal)&&same(part.micro,item.micro)&&same(part.provenance,item.provenance),'replay');
}
