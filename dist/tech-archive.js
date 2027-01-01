import {projectIndex,verifyStudy,verifyResearch} from './cohesion.js';
import {areaMoments} from './tech-section.js';
import {bytes,text,digest,zip,openZip} from './archive.js';
import {plan} from './tech-missions.js';
import {validateProject,model,schema,maxBytes,fork,summary,equivalent} from './tech-project.js';

const format='techne-zip/2',fileMax=48*1024**2,software='0.18.0';
const check=(ok,reason=['工程包损坏或版本不兼容','Invalid project archive'].join(' · '))=>{if(!ok)throw Error(reason)};
export function report(p,items=p.parts,version=software){
  const selected=new Set(items.map(a=>a.id));
  const history=({state,...step})=>{
    if(step.action==='assemble'&&!selected.has(step.op.mateId)){
      const {mateId,...op}=step.op;
      return {...step,op};
    }
    return step;
  };
  return {software:version,...(version==='0.17.0'?{}:{index:projectIndex(p,items)}),model,project:p.id,name:p.name,generated:p.updated,units:{length:'mm',mass:'g',angle:'°',density:'g/cm³',temperature:'°C',areaMoments:'mm⁴'},
    sources:{stock:'user / sandbox copy',geometry:'analytical or discretised',measurements:'simulation',
      defects:'teaching estimate',micrographs:'simulation',experimental:'see study provenance'},
    warning:'Teaching models only. No certification, lifetime or machine settings.',
    parts:items.map(a=>({...summary(a),material:a.material,actual:a.actual,design:a.design,areaMoments:areaMoments(a.actual),
      source:a.source,parent:a.parent,structure:a.structure,surface:a.surface,defects:a.defects,
      thermal:a.thermal,seed:a.seed,measurements:a.measurements,service:a.service,
      history:a.history.map(history)})),
    assemblies:p.assemblies.filter(a=>selected.has(a.partId)&&selected.has(a.mateId)),
    studies:p.studies.filter(s=>items.some(i=>i.id===s.partId)).map(({archive,...s})=>s),
    missions:p.missions.filter(m=>m.ids.every(id=>selected.has(id)))};
}
const paths=['manifest.json','project.json','report.json','README.txt','reference.py','reference.ipynb'];
export async function packProject(project,{signal,progress=()=>{}}={}){
  const p=validateProject(project);
  signal?.throwIfAborted();
  for(const s of p.studies)if(s.link)await verifyStudy(p,s);
  const files={'manifest.json':JSON.stringify({format,schema,software,model,id:p.id,revision:p.sequence}),
    'project.json':JSON.stringify(p),'report.json':JSON.stringify(report(p)),
    'README.txt':'Pearlite727 Technē · open techne.html → Library → Import ZIP. A new copy is created.\n'+
    'Measurements and generated microstructures are simulated. See report.json for quantities and sources.\n'+
    ['工程包含工件编号、图纸、测量、模拟结果和获准附加的研究数据，请核查分享权限。','Review identifiers, drawings, measurements, simulations and optional studies before sharing.'].join('\n')+'\n'+
    'Inspect scripts before running them locally. Browser import never runs bundled code.\n'};
  const {referencePython,notebook}=await import('./tech-reference.js');
  files['reference.py']=referencePython;
  files['reference.ipynb']=JSON.stringify(notebook);
  const sums=[];
  for(const [k,v] of Object.entries(files)){
    signal?.throwIfAborted();
    sums.push(await digest(v)+'  '+k);progress(sums.length/paths.length);
  }
  signal?.throwIfAborted();
  const out=zip({...files,SHA256SUMS:sums.join('\n')+'\n'});
  check(out.size<=fileMax,['工程包大于 48 MiB','Archive exceeds 48 MiB'].join(' · '));
  return out;
}
export async function unpackProject(blob,{signal,progress=()=>{}}={}){
  check(blob.size>0&&blob.size<=fileMax,['工程包过大或为空','Oversize or empty archive'].join(' · '));
  signal?.throwIfAborted();
  const archive=openZip(new Uint8Array(await blob.arrayBuffer()),{limit:fileMax,entries:paths.length+1,signal});
  const {names}=archive;
  check(names.length===paths.length+1&&['SHA256SUMS',...paths].every(n=>names.includes(n)));
  const sums=text(await archive.read('SHA256SUMS',2048)).trimEnd().split('\n');
  check(sums.length===paths.length);
  const data={};
  for(const [i,k] of paths.entries()){
    signal?.throwIfAborted();
    const raw=await archive.read(k,k==='project.json'?maxBytes:k==='report.json'?fileMax:128*1024);
    check(sums[i]===await digest(raw)+'  '+k);
    if(k.endsWith('.json'))data[k]=JSON.parse(text(raw));
    progress((i+1)/paths.length);
  }
  signal?.throwIfAborted();
  const m=data['manifest.json'],p=validateProject(data['project.json']);
  const legacy=m.format==='techne-zip/1'&&m.software==='0.17.0'&&p.studies.every(s=>s.link===undefined);
  check((legacy||m.format===format&&['0.17.1',software].includes(m.software))&&m.schema===schema&&m.model===model&&m.id===p.id&&m.revision===p.sequence);
  check(equivalent(report(p,p.parts,m.software),data['report.json']));
  for(const run of p.missions){
    const recipe=plan(run.index,run.config,run.fault);
    check(run.cursor<=recipe.steps.length&&!!run.result===(run.cursor===recipe.steps.length));
    for(const [i,step] of run.log.entries()){
      const want=recipe.steps[i];
      check(step.action===want.action&&step.id===run.ids[want.which]&&equivalent(step.op,want.op));
    }
  }
  for(const study of p.studies){
    if(study.link)await verifyStudy(p,study);
    if(!study.archive)continue;
    signal?.throwIfAborted();
    const embedded=Uint8Array.from(atob(study.archive),c=>c.charCodeAt(0));
    check(await digest(embedded)===study.sha256);
    const {unpack}=await import('./project.js');
    const nested=await unpack(new Blob([embedded]),{signal});
    if(study.link)verifyResearch(study,nested.project,equivalent);
  }
  return p;
}
function db(){
  return new Promise((resolve,reject)=>{
    const r=indexedDB.open('pearlite727.techne',1);
    r.onupgradeneeded=()=>r.result.createObjectStore('projects',{keyPath:'id'});
    r.onerror=()=>reject(r.error);r.onsuccess=()=>resolve(r.result);
  });
}
async function transaction(method,action){
  const pool=await db();
  try{return await new Promise((resolve,reject)=>{
    const tx=pool.transaction('projects',method),store=tx.objectStore('projects');
    let value;
    const fail=error=>{reject(error);tx.abort()};
    tx.oncomplete=()=>resolve(value);tx.onabort=()=>reject(tx.error??Error('Storage transaction aborted'));
    action(store,x=>{value=x},fail);
  })}finally{pool.close()}
}
export async function saveProject(p,expected=null){
  const raw=JSON.stringify(validateProject(p)),size=bytes(raw).length,hash=await digest(raw);
  const estimate=await navigator.storage?.estimate?.().catch(()=>null);
  check(!estimate||!(estimate.quota-estimate.usage<size),['空间不足，请导出 ZIP','Insufficient space. Export a backup.'].join(' · '));
  // Compute SHA outside the IndexedDB transaction. Check the same raw value
  // inside the write lock so corruption cannot displace a healthy backup.
  const prior=expected&&await transaction('readonly',(store,done)=>{
    const req=store.get(p.id);req.onsuccess=()=>done(req.result?.raw);
  });
  const healthy=typeof prior==='string'&&await digest(prior)===expected;
  return transaction('readwrite',(store,done,fail)=>{
    const req=store.get(p.id);
    req.onsuccess=()=>{
      const old=req.result;
      if((old?.hash??null)!==expected)return fail(Error(['其他窗口已保存，另存分支','Changed in another tab. Save a branch.'].join(' · ')));
      const previous=old&&healthy&&old.raw===prior&&old.hash!==hash?{raw:old.raw,hash:old.hash}:old?.previous;
      store.put({id:p.id,name:p.name,updated:p.updated,raw,hash,previous});
      done(hash);
    };
  });
}
export const listProjects=()=>transaction('readonly',(store,done)=>{
  const rows=[],r=store.openCursor();
  r.onsuccess=()=>{
    const cursor=r.result;
    if(!cursor)return done(rows.sort((a,b)=>b.updated.localeCompare(a.updated)));
    const {id,name,updated,previous}=cursor.value;
    if(typeof id==='string')rows.push({id,name:typeof name==='string'&&name?name.slice(0,120):id.slice(0,12),
      updated:typeof updated==='string'?updated.slice(0,40):'',previous:!!previous});cursor.continue();
  };
});
export async function loadProject(id,previous=false){
  const row=await transaction('readonly',(store,done)=>{
    const req=store.get(id);req.onsuccess=()=>done(req.result);
  });
  async function restore(record){
    check(record&&bytes(record.raw).length<=maxBytes&&await digest(record.raw)===record.hash);
    const p=validateProject(JSON.parse(record.raw));check(p.id===id);return p;
  }
  if(!previous)try{return {project:await restore(row),hash:row.hash,recovered:false}}catch(e){if(!row?.previous)throw e}
  return {project:fork(await restore(row.previous)),hash:null,recovered:true};
}
