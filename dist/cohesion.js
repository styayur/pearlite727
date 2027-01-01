// Stable foreign keys between autonomous stores. An exchange token is a
// capability to a single window and never becomes part of a saved identity.
import {digest} from './archive.js';
const id=x=>typeof x==='string'&&x.length>0&&x.length<=120;
const fraction=x=>Number.isFinite(x)&&x>=0&&x<=1;
const coordinate=x=>Number.isFinite(x)&&x>=0&&x<=1e5;
function guard(ok){
  if(!ok)throw Error(['工件、试样或版本不匹配','Workpiece, specimen or revision mismatch'].join(' · '));
}
export function validateLink(x){
  guard(x?.schema==='engineering-link/1'&&[x.id,x.projectId,x.partId,x.materialId,x.phase].every(id)&&
    Number.isInteger(x.seed)&&Number.isSafeInteger(x.revision)&&x.revision>=0&&
    (x.carbon===null||Number.isFinite(x.carbon)&&x.carbon>=0&&x.carbon<=100)&&
    x.model==='techne-1'&&x.source==='simulation'&&x.unit==='mm'&&x.confidence==='L0'&&x.hardeningConfidence==='L1'&&
    fraction(x.location)&&fraction(x.depth)&&coordinate(x.x)&&coordinate(x.distance)&&
    id(x.at)&&Number.isFinite(Date.parse(x.at))&&/^[a-f0-9]{64}$/.test(x.stateSha256)&&
    (x.previous===null||id(x.previous)));
  return x;
}
export const stateAt=(part,revision)=>part.history.findLast(e=>e.state?.revision===revision)?.state;
export async function linkSample(p,part,sample,previous=null){
  const {location,x,depth,distance,phase}=sample;
  const state=stateAt(part,part.revision);
  guard(state&&p.parts.includes(part));
  return validateLink({schema:'engineering-link/1',id:crypto.randomUUID(),projectId:p.id,partId:part.id,
    revision:part.revision,previous,materialId:part.material.id,carbon:part.material.composition.C??null,model:p.model,seed:part.seed,
    source:'simulation',confidence:'L0',hardeningConfidence:'L1',at:new Date().toISOString(),unit:'mm',location,depth,x,distance,phase,
    stateSha256:await digest(JSON.stringify(state))});
}
export function observations(s){
  return s.experiments.filter(e=>e.record).map(e=>{
    const r=e.record;
    return {id:e.id,model:r.model,lab:e.key,source:r.state.origin??(e.key==='metal'?'see fields':'unknown'),
      sha256:r.state.sha256??null,values:r.state.summary??null};
  });
}
// Validate study references even when raw files were intentionally omitted.
export function studyState(p,s){
  const link=validateLink(s.link),a=s.summary;
  const part=p.parts.find(w=>w.id===s.partId);
  const state=part&&stateAt(part,s.revision);
  guard((s.projectId===p.id||p.ancestors?.includes(s.projectId))&&state&&link.partId===s.partId&&link.revision===s.revision&&link.projectId===s.projectId&&
    link.materialId===state.material.id&&link.carbon===(state.material.composition.C??null)&&link.seed===state.seed&&[a?.research,a?.specimen,a?.code].every(id)&&
    ['location','depth','x','distance','phase'].every(k=>a.sample?.[k]===link[k])&&
    Array.isArray(a.observations)&&a.observations.length<=120&&a.observations.every(o=>[o.id,o.lab,o.model].every(id))&&
    new Set(a.observations.map(o=>o.id)).size===a.observations.length);
  if(link.previous!==null){
    const prev=p.studies.find(v=>v.id===link.previous);
    guard(prev?.archive&&prev!==s&&prev.partId===s.partId&&prev.revision===s.revision&&
      prev.summary.specimen===a.specimen&&prev.summary.research===a.parent&&
      prev.summary.sample.location===link.location&&prev.summary.sample.depth===link.depth);
  }
  return state;
}
export async function verifyStudy(p,s,reply){
  const state=studyState(p,s);
  guard((!reply||sameLink(s.link,reply))&&await digest(JSON.stringify(state))===s.link.stateSha256);
}
export function sameLink(a,b){
  return !!a&&!!b&&Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>a[k]===b[k]);
}
export function verifyResearch(study,copy,match){
  const a=study.summary,s=copy.specimens.find(v=>v.id===a.specimen);
  guard(copy.parent===a.research&&s&&s.code===a.code&&(!study.link||sameLink(study.link,s.engineering))&&
    match(a.observations,observations(s)));
  return s;
}

// An index of immutable keys and offsets, not another owner of raw records.
// Subset exports never enumerate unrelated workpieces, studies or routes.
export function projectIndex(p,parts=p.parts){
  const wanted=new Set(parts.map(a=>a.id));
  const studies=p.studies.filter(s=>wanted.has(s.partId));
  return {schema:'engineering-index/1',projectId:p.id,parent:p.parent,ancestors:p.ancestors??(p.parent?[p.parent]:[]),model:p.model,sequence:p.sequence,
    created:p.created,updated:p.updated,units:{length:'mm',mass:'g',time:'s',temperature:'°C',composition:'wt%'},
    workpieces:parts.map(a=>({id:a.id,revision:a.revision,parent:a.parent,materialId:a.material.id,composition:a.material.composition,
      source:a.source?.kind??'user',sourceId:a.source?.id??null,
      sourceProjectId:a.source?.projectId??null,sourcePartId:a.source?.partId??null,sourceRevision:a.source?.revision??null,
      changes:a.history.map(({action,at,revision},index)=>({index,action,at:at??null,revision})),
      drawings:a.history.flatMap((e,index)=>e.state&&['stock','design','branch'].includes(e.action)?[index]:[]),
      process:a.history.flatMap((e,index)=>e.action==='process'?[index]:[]),
      measurements:a.measurements.map(m=>({id:m.id,revision:m.revision,stale:m.stale,source:m.source})),
      studies:studies.filter(s=>s.partId===a.id).map(s=>s.id)})),
    routes:parts===p.parts?p.routes.map((r,index)=>({index,name:r.name,steps:r.ops.length})):[],
    assemblies:p.assemblies.filter(a=>wanted.has(a.partId)&&wanted.has(a.mateId))
      .map(({id,partId,mateId,revision,mateRevision,stale})=>({id,partId,mateId,revision,mateRevision,stale:!!stale})),
    analyses:studies.map(s=>({study:s.id,reference:s.link??null,project:s.summary.research??null,specimen:s.summary.specimen??null,
      created:s.created,archiveSha256:s.sha256??null,
      experiments:(s.summary.observations??[]).map(o=>({id:o.id??null,lab:o.lab??null,model:o.model??null,source:o.source??null}))})),
    report:{name:'report.json',revision:p.sequence}};
}
