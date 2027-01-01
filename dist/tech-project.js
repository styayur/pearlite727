import {studyState} from './cohesion.js';
import {sampleStructure} from './tech-structure.js';
// A command runs on Workshop's private copy. No UI or storage is touched until
// every operation, including the last step of a route, has been accepted.
import {History as Workshop} from './history.js';
import {benchSpec} from './geometry-transfer.js';
import {presets} from './material-recipes.js';
import {cylinder,diameter,properties,validateGeometry} from './tech-geometry.js';
import {validateSketch} from './tech-sketch.js';
import {processPart,validateState} from './tech-process.js';
import {measure} from './tech-measure.js';
import {assemble} from './tech-assembly.js';

export const schema='techne-project/1',model='techne-1',maxBytes=32*1024**2;
const uid=()=>crypto.randomUUID(), clone=structuredClone;
const time=()=>new Date().toISOString();
export const materials=presets.map(p=>({
  id:p.id,name:p.name,density:p.density,alpha:({copper:16.7,aluminium:23.1}[p.id]??12)*1e-6,
  family:p.family,composition:p.carbon==null?{[p.id==='copper'?'Cu':'Al']:100}:{Fe:100-p.carbon,C:p.carbon},
  source:p.sourceUrl
})).concat([
  {id:'bronze',name:'CuSn10',family:'copper',density:8.8,alpha:18e-6,composition:{Cu:90,Sn:10}},
  {id:'brass',name:'CuZn30',family:'copper',density:8.5,alpha:20e-6,composition:{Cu:70,Zn:30}},
  {id:'castIron',name:'Fe–3.3C–2Si',family:'castIron',density:7.2,alpha:11e-6,composition:{Fe:94.7,C:3.3,Si:2}}
]);
const finite=Number.isFinite, inRange=(x,lo,hi)=>finite(x)&&x>=lo&&x<=hi;
const line=(v,max=120)=>typeof v==='string'&&v.length>0&&v.length<=max;
const array=(a,n)=>Array.isArray(a)&&a.length<=n;
function check(ok,info=['工程数据不完整','Invalid project'].join(' · ')){if(!ok)throw RangeError(info)}
export const activePart=p=>p.parts.find(a=>a.id===p.active);
export function material(id){
  const v=materials.find(m=>m.id===id);
  check(v,['材料','Material'].join(' · '));return clone(v);
}
function validateMaterial(mat){
  check(line(mat.id)&&line(mat.name)&&inRange(mat.density,.1,24)&&inRange(mat.alpha,0,.001));
  const vals=Object.values(mat.composition);
  check(vals.every(n=>inRange(n,0,100))&&Math.abs(vals.reduce((a,b)=>a+b,0)-100)<.001,['成分总和应为 100 wt%','Check composition'].join(' · '));
}
export function stepped(d=20,shoulder=26,length=80,land=30){
  check(d<shoulder&&land>0&&land<length,['台阶尺寸','Shoulder must exceed journal'].join(' · '));
  return {length,sections:[{x0:0,x1:land,d0:d,d1:d,b0:0,b1:0},{x0:land,x1:length,d0:shoulder,d1:shoulder,b0:0,b1:0}]};
}
function physical(part){
  const {history,measurements,service,...snapshot}=part;
  return clone(snapshot);
}
function entry(part,action,op,output={}){
  check(part.history.length<160,['履历已满，请另建分支','Branch from this workpiece to continue'].join(' · '));
  part.history.push({action,op:clone(op),output:clone(output),at:time(),revision:part.revision,
    sampleCount:part.measurements.length,serviceCount:part.service.length,
    ...(action==='stock'||action==='process'||action==='design'||action==='branch'?{state:physical(part)}:{})});
}
export function makePart({name='A01',design=stepped(),actual=cylinder(30,80),material:mat=material('medium'),sketch,source=null,seed=727}={}){
  validateMaterial(mat);validateGeometry(actual);validateGeometry(design);
  if(sketch)validateSketch(sketch);
  const mass=properties(actual).volume*mat.density/1000;
  const p={id:uid(),name,revision:0,design:clone(design),actual:clone(actual),material:clone(mat),mass,stockMass:mass,
    chips:0,temperature:20,structure:{},surface:{},defects:[],thermal:[],strain:0,measurements:[],history:[],
    service:[],parent:null,seed,source:clone(source),...(sketch?{sketch:clone(sketch)}:{})};
  if(source?.kind==='sandbox'&&source.thermal){
    const thermal=source.thermal;
    p.strain=thermal.coldWork??0;
    p.structure.coldWork=p.strain;
    if(['quenched','tempered'].includes(thermal.structure))p.structure.phase=thermal.structure;
  }
  entry(p,'stock',{source:source?.kind??'user',mass});return p;
}
export function freshProject(name='727 · A'){
  const part=makePart();
  return {schema,model,id:uid(),name,active:part.id,mode:'learn',parts:[part],assemblies:[],
    parent:null,created:time(),updated:time(),route:[],routes:[],studies:[],missions:[],reports:[],sequence:0};
}
export function fromBench(item,options){
  const spec=benchSpec(item,material,options);
  if(spec.resume)validateTransferredPart(spec.resume);
  return spec;
}
export function validateTransferredPart(part){
  const project=freshProject();
  project.active=part.id;project.parts=[part];validateProject(project);
  return part;
}
function resumePart({resume,source}){
  const p=clone(validateTransferredPart(resume));
  const prior=p.id;
  p.id=uid();p.parent={id:prior,index:p.history.length-1,revision:p.revision};
  p.source={...clone(source),origin:clone(resume.source?.origin??resume.source)};
  for(const h of p.history)if(h.state)h.state.id=p.id;
  for(const m of p.measurements)m.partId=p.id;
  entry(p,'branch',{parent:p.parent,source:'sandbox'});
  return validateTransferredPart(p);
}
function checkSolid(x){
  validateMaterial(x.material);validateGeometry(x.design);validateGeometry(x.actual);
  if(x.sketch)validateSketch(x.sketch);
  check(inRange(x.mass,1e-12,1e12)&&inRange(x.chips,0,1e12)&&finite(x.stockMass)&&
    Math.abs(x.chips+x.mass-x.stockMass)<=1e-7*Math.max(1,x.stockMass),['质量账不平','Check stock and chips'].join(' · '));
  check(Array.isArray(x.thermal)&&Array.isArray(x.defects)&&finite(x.temperature)&&Number.isInteger(x.seed));
  validateState(x);
}
function tree(value,depth=0){
  check(depth<64,['层级过深','Excessive nesting'].join(' · '));
  if(value==null)return;
  if(typeof value==='number')check(finite(value),['非有限读数','Non-finite value'].join(' · '));
  if(typeof value==='object'){
    check(Array.isArray(value)||Object.getPrototypeOf(value)===Object.prototype);
    for(const k of Object.keys(value)){
      check(!['__proto__','constructor','prototype'].includes(k));tree(value[k],depth+1);
    }
  }
}
// Separate JS engines can round trigonometric functions differently. Never
// apply a tolerance to identifiers, decisions, units or the shape of records.
export function equivalent(a,b){
  if(a===b)return true;
  if(finite(a)&&finite(b))return Math.abs(a-b)<=1e-10*Math.max(1,Math.abs(a),Math.abs(b));
  if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
  const keys=Object.keys(a);
  return keys.length===Object.keys(b).length&&keys.every(k=>Object.hasOwn(b,k)&&equivalent(a[k],b[k]));
}
export function validateProject(project,deep=true){
  const p=project;
  if(deep)tree(p);
  check(p.schema===schema&&p.model===model&&line(p.id)&&line(p.name)&&Number.isSafeInteger(p.sequence)&&p.sequence>=0&&line(p.updated)&&line(p.created)&&
    ['explore','learn','free'].includes(p.mode)&&array(p.parts,64)&&activePart(p)&&array(p.assemblies,128)&&
    array(p.route,80)&&array(p.routes,32)&&array(p.studies,60)&&array(p.missions,36)&&array(p.reports,128));
  if(p.ancestors!==undefined){
    check(array(p.ancestors,4096)&&p.ancestors.every(v=>line(v)&&v!==p.id)&&
      new Set(p.ancestors).size===p.ancestors.length&&(p.ancestors.at(-1)??null)===p.parent);
  }
  const ids=new Set();
  for(const part of p.parts){
    check(line(part.id)&&!ids.has(part.id)&&line(part.name)&&Number.isInteger(part.revision)&&part.revision>=0);
    ids.add(part.id);
    check(array(part.history,160)&&part.history.length&&array(part.measurements,160)&&array(part.service,160));
    if(deep||part===activePart(p)){
      checkSolid(part);
      for(const v of part.measurements){
        check(line(v.id)&&finite(v.truth)&&finite(v.value)&&v.op&&typeof v.stale==='boolean'&&v.source==='simulation'&&
          (v.stale?v.revision<part.revision:v.revision===part.revision)&&v.partId===part.id);
        if(deep){
          const target=v.stale?part.history.find(e=>e.state?.revision===v.revision)?.state:part;
          check(target);
          const result=measure(target,v.op);
          for(const k of Object.keys(result))check(equivalent(v[k],result[k]),['读数已变','Check measurement'].join(' · '));
        }
      }
    }
    if(deep)check(equivalent(part.history.findLast(e=>e.state)?.state,physical(part)),['工件与履历不符','Workpiece and history differ'].join(' · '));
    if(deep)for(const e of part.history){
      check(line(e.action)&&e.op&&Number.isInteger(e.revision)&&e.revision<=part.revision);
      if(e.state){check(e.state.id===part.id);checkSolid(e.state)}
    }
  }
  for(const a of p.assemblies){
    const x=p.parts.find(t=>t.id===a.partId),y=p.parts.find(t=>t.id===a.mateId);
    check(x&&y&&x!==y&&a.op&&line(a.id)&&(a.stale||a.revision===x.revision&&a.mateRevision===y.revision));
    if(deep&&!a.stale){
      const result=assemble(x,y,a.op);
      for(const k of Object.keys(result))check(equivalent(a[k],result[k]),['装配数据已变','Reassemble the recorded parts'].join(' · '));
    }
  }
  for(const s of p.studies)check(line(s.id)&&ids.has(s.partId)&&s.kind==='Research'&&line(s.created)&&line(s.projectName)&&
    Number.isSafeInteger(s.revision)&&s.revision>=0&&s.summary&&typeof s.summary==='object'&&
    (s.archive==null||line(s.archive,24*1024**2)&&/^[a-f0-9]{64}$/.test(s.sha256)));
  const seen=new Set();
  for(const study of p.studies){
    check(!seen.has(study.id));seen.add(study.id);
    if(study.link!==undefined){
      const state=studyState(p,study),l=study.link;
      check(!seen.has(l.id)&&(l.previous===null||seen.has(l.previous)&&l.previous!==study.id));
      seen.add(l.id);
      if(deep)check(equivalent(sampleStructure(state,l.location,l.depth),study.summary.sample));
    }
  }
  for(const m of p.missions){
    check(line(m.id)&&Number.isInteger(m.index)&&m.index>=0&&m.index<=5&&m.config&&array(m.ids,2)&&m.ids.length>0&&
      m.ids.every(id=>ids.has(id))&&array(m.log,32)&&m.cursor===m.log.length&&m.cursor>0&&typeof m.fault==='boolean');
    if(m.result)check(typeof m.result.pass==='boolean'&&m.result.source==='simulation'&&
      array(m.metrics,2)&&m.metrics.length===m.ids.length&&m.metrics.every((v,i)=>v.id===m.ids[i]&&finite(v.mass)&&finite(v.chips)));
  }
  for(const v of p.route)check(line(v.type));
  for(const v of p.routes)check(line(v.name)&&array(v.ops,80)&&v.ops.every(o=>line(o.type)));
  check(new TextEncoder().encode(JSON.stringify(p)).length<=maxBytes,['工程超出 32 MiB','Project exceeds 32 MiB'].join(' · '));
  return p;
}
function changed(p,part){
  part.revision++;
  for(const r of part.measurements)r.stale=true;
  for(const r of part.service)r.stale=true;
  for(const a of p.assemblies)if([a.partId,a.mateId].includes(part.id))a.stale=true;
}
function add(p,part){
  p.parts.push(part);p.active=part.id;return part;
}
export function branchAt(part,index=part.history.length-1,name=part.name+' ↗'){
  check(Number.isInteger(index)&&index>=0&&index<part.history.length);
  const point=part.history[index],physicalPoint=part.history.slice(0,index+1).reverse().find(e=>e.state);
  check(physicalPoint,['没有可恢复工序','Missing state'].join(' · '));
  const b={...clone(physicalPoint.state),id:uid(),name,parent:{id:part.id,index,revision:point.revision},history:[],
    measurements:[],service:[]};
  entry(b,'branch',{parent:b.parent});
  return b;
}
export function apply(p,action,op={}){
  const item=activePart(p);
  switch(action){
    case 'create':return add(p,op.resume?resumePart(op):makePart(op));
    case 'select':check(p.parts.some(t=>t.id===op.id));p.active=op.id;return activePart(p);
    case 'mode':p.mode=op.mode;break;
    case 'rename':p.name=op.name.trim();break;
    case 'branch':return add(p,branchAt(item,op.index,op.name));
    case 'design':
      validateGeometry(op.geometry);item.design=clone(op.geometry);
      if(op.sketch){validateSketch(op.sketch);item.sketch=clone(op.sketch)}else delete item.sketch;
      changed(p,item);entry(item,'design',op);break;
    case 'process':{
      const result=processPart(item,clone(op));
      changed(p,item);entry(item,'process',op,result);
      return result;
    }
    case 'measure':{
      const result={...measure(item,op),id:uid(),partId:item.id,revision:item.revision,stale:false,op:clone(op),source:'simulation'};
      item.measurements.push(result);entry(item,'measure',op,{id:result.id,pass:result.pass,truth:result.truth,value:result.value});
      return result;
    }
    case 'assemble':{
      const mate=p.parts.find(x=>x.id===op.mateId);
      check(mate&&mate!==item,['请选择另一工件','Select a different part'].join(' · '));
      const result={...assemble(item,mate,op),id:uid(),partId:item.id,mateId:mate.id,
        revision:item.revision,mateRevision:mate.revision,stale:false,op:clone(op)};
      p.assemblies.push(result);
      entry(item,'assemble',op,{id:result.id,pass:result.pass});return result;
    }
    case 'detach':{
      const a=p.assemblies.find(x=>x.id===op.id);check(a);
      p.assemblies.splice(p.assemblies.indexOf(a),1);entry(item,'detach',op);break;
    }
    case 'service':
      item.service.push({...clone(op),revision:item.revision,stale:false});entry(item,'service',op);break;
    case 'route':
      check(array(op.ops,80));p.route=clone(op.ops);break;
    case 'saveRoute':
      check(p.route.length&&line(op.name));p.routes.push({id:uid(),name:op.name,ops:clone(p.route)});break;
    case 'execute':
      check(p.route.length>0);
      for(const step of p.route)apply(p,'process',step);
      break;
    case 'parameter':{
      const study=p.studies.find(s=>s.id===op.id&&s.partId===item.id&&s.revision===item.revision);
      check(study&&inRange(op.alpha,1e-7,1e-4),['参数超出教学范围','Coefficient out of range'].join(' · '));
      const b=branchAt(item);b.material.alpha=op.alpha;
      b.material.evidence={studyId:study.id,source:'user',unit:'1/K'};
      b.history[0].state=physical(b);return add(p,b);
    }
    case 'study':{
      check(p.id===op.projectId);
      check(item.id===op.partId&&item.revision===op.revision,['原件已变，返回对应版本','Select the original revision'].join(' · '));
      const study={...clone(op),id:uid()};p.studies.push(study);
      entry(item,'study',{id:study.id,kind:op.kind});return study;
    }
    default:throw RangeError(['工程操作无效','Unknown workshop operation'].join(' · '));
  }
  return item;
}
export function engineering(project=freshProject(),mission){
  validateProject(project);
  return new Workshop(project,(p,action,op)=>{
    const result=action==='mission'&&mission?mission(p,op):apply(p,action,op);
    p.sequence++;p.updated=time();
    validateProject(p,false);
    return result?.id??p.active;
  });
}
export function fork(project,name=project.name+' ↗'){
  const copy=clone(project);
  copy.ancestors=[...(project.ancestors??(project.parent?[project.parent]:[])),project.id];
  copy.parent=copy.id;copy.id=uid();copy.name=name.slice(0,120);
  copy.created=copy.updated=time();copy.sequence=0;return validateProject(copy);
}
export function summary(part){
  const first=part.actual.sections[0];
  return {id:part.id,revision:part.revision,name:part.name,mass:part.mass,chips:part.chips,
    diameter:diameter(part.actual,(first.x0+first.x1)/2),utilization:part.mass/part.stockMass,
    seconds:part.history.reduce((t,h)=>t+(h.output?.seconds??0),0),operations:part.history.filter(h=>h.action==='process').length};
}
