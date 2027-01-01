import {validateLink} from './cohesion.js';
import {bytes} from './archive.js';
import {pair} from './i18n.js';
// There is a single owner for each record. The non-enumerable project.records
// view keeps the six labs compatible without persisting any table or photo twice.
export const schema='pearlite-project/2',software='0.18.0',legacy='0.16.0';
export const models={datasets:'empiria-sources-1',personal:'personal-1',metal:'metallography-1',
  calibration:'empiria-plan-1',fields:'fields-1',reliability:'marine-research-1'};
export const labs=Object.keys(models);
export const now=()=>new Date().toISOString();
export function check(ok){if(!ok)throw Error('Invalid or unsupported experiment package')}
const uuid=()=>crypto.randomUUID();
const identified=id=>typeof id==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id);
const plain=v=>v&&typeof v==='object'&&!Array.isArray(v);
const line=v=>typeof v==='string'&&v.length<=256;
const maxExperiments=120;
export const limit=64*1024**2;
export function serialize(project){
  return JSON.stringify(validate(project),(_,v)=>{
    if(typeof v==='number'&&!Number.isFinite(v))throw Error('Non-finite value');
    return v;
  });
}
export function encode(project){
  const raw=serialize(project);
  if(bytes(raw).length>limit)throw Error('Project > 64 MiB');
  return raw;
}

function room(p,n){
  if(p.specimens.reduce((sum,s)=>sum+s.experiments.length,n)>maxExperiments)
    throw RangeError(pair('实验总数上限','Max experiments: ')+maxExperiments);
}
const specimen=(p,id)=>p.specimens.find(s=>s.id===id);
export const active=p=>specimen(p,p.specimen);
const selected=(s,key)=>s.experiments.find(e=>e.id===s.active[key]);
export function summary(p){
  return p.specimens.flatMap(s=>s.experiments.map(e=>({specimen:s.id,code:s.code,...e,incomplete:!!e.record?.incomplete})));
}
function view(p){
  return Object.defineProperty(p,'records',{get(){
    const s=active(this),records={};
    for(const key of Object.keys(s.active)){
      const r=selected(s,key).record;
      if(r&&!r.incomplete)records[key]=r;
    }
    return records;
  }});
}
export function fresh(title='Empiria'){
  const p={schema,software,id:uuid(),created:now(),updated:now(),title,specimens:[],notes:'',references:'',parent:null};
  addSpecimen(p);return view(p);
}
export function branch(project,title,linked=true){
  return view({...structuredClone(project),id:uuid(),parent:linked?project.id:null,title,created:now(),updated:now()});
}
export function selectSpecimen(p,id){
  const s=specimen(p,id);check(s);
  p.specimen=id;p.updated=now();return s;
}
function metadata(p,id,values){
  const {tags,status,treatment}=values;
  check([values.code,tags,status,treatment].every(line));
  const code=values.code.trim();
  if(!code||p.specimens.some(s=>s.id!==id&&s.code===code))throw Error(pair('试样编号为空或重复','Missing or duplicate specimen code'));
  return {code,tags,status,treatment};
}
export function addSpecimen(p,code,{from=null,linked=true,...values}={}){
  if(p.specimens.length>=120)throw RangeError(pair('试样总数上限','Max specimens: 120'));
  const src=from?specimen(p,from):null;
  check(!from||src);
  if(!code){
    let n=p.specimens.length;
    do{code='S'+String(++n).padStart(2,'0')}while(p.specimens.some(s=>s.code===code));
  }
  const fields=metadata(p,null,{tags:'',status:'',treatment:'',...src,...values,code});
  room(p,src?.experiments.length??0);
  const s={...fields,id:uuid(),parent:linked?from:null,experiments:[],active:{}};
  if(src){
    if(linked&&src.engineering)s.engineering=structuredClone(src.engineering);
    for(const e of src.experiments){
      const next=experiment(e.key,e.title,e,linked);
      s.experiments.push(next);
      if(src.active[e.key]===e.id)s.active[e.key]=next.id;
    }
  }
  if(src)encode({...p,specimen:s.id,specimens:[...p.specimens,s]});
  p.specimens.push(s);
  return selectSpecimen(p,s.id);
}
export function editSpecimen(p,id,values){
  const s=specimen(p,id);check(s);
  Object.assign(s,metadata(p,id,{...s,...values}));p.updated=now();return s;
}
function locate(p,id){
  for(const s of p.specimens){
    const e=s.experiments.find(v=>v.id===id);
    if(e)return [s,e];
  }
  throw Error(pair('找不到实验','Unknown experiment'));
}
function experiment(key,title,src,linked){
  check(labs.includes(key)&&line(title)&&(!src||src.key===key));
  const record=src?.record?structuredClone(src.record):null;
  if(record){
    record.parent=linked?record.id:null;
    record.id=uuid();record.created=record.updated=now();
  }
  return {id:uuid(),key,title,parent:linked?src?.id??null:null,record};
}
export function addExperiment(p,key,title='',from=null){
  room(p,1);
  const s=active(p),e=experiment(key,title,from?locate(p,from)[1]:null,true);
  if(from)checkAddition(p,s,e);
  s.experiments.push(e);s.active[key]=e.id;p.updated=now();return e;
}
// Check a large copy against the total budget before changing selection or
// touching the original. The batch loader validates its entire staged copy.
function checkAddition(p,s,e){
  const experiments=s.experiments.filter(item=>item.id!==e.id);
  const next={...s,experiments:[...experiments,e],active:{...s.active,[e.key]:e.id}};
  encode({...p,specimens:p.specimens.map(item=>item===s?next:item)});
}
export function selectExperiment(p,id){
  const [s,e]=locate(p,id);
  selectSpecimen(p,s.id);s.active[e.key]=id;return e;
}
export function renameExperiment(p,id,title){
  check(line(title));
  const [,e]=locate(p,id);e.title=title;p.updated=now();return e;
}
export function moveExperiment(p,id,target){
  const [s,e]=locate(p,id),dest=specimen(p,target);check(dest);
  if(dest!==s){
    s.experiments.splice(s.experiments.indexOf(e),1);
    dest.experiments.push(e);
    if(s.active[e.key]===id){
      const replacement=s.experiments.findLast(x=>x.key===e.key);
      if(replacement)s.active[e.key]=replacement.id;else delete s.active[e.key];
    }
  }
  return selectExperiment(p,id);
}
// Opening the same pristine catalogue example again is navigation. Do not
// duplicate the 12,848-row table on every trip through the dataset viewer.
function pristine(state){
  return (state?.catalogue||state?.example)&&!state.steps?.length&&!Object.keys(state.report??{}).length;
}
export function record(p,key,state,options={}){
  check(labs.includes(key)&&state?.model===models[key]);
  const s=active(p);
  let e=selected(s,key);
  if(e?.record?.incomplete)e=null;
  if(key==='personal'&&e?.record&&e.record.state.id!==state.id){
    e=pristine(state)&&s.experiments.find(v=>{
      const old=v.key===key&&!v.record?.incomplete&&v.record?.state;
      return pristine(old)&&old.catalogue===state.catalogue&&old.source===state.source&&
        old.sha256===state.sha256&&old.origin===state.origin&&old.header===state.header&&
        JSON.stringify(old.initial)===JSON.stringify(state.initial)&&JSON.stringify(old.raw)===JSON.stringify(state.raw);
    });
  }
  const adding=!e;
  if(adding){
    room(p,1);
    e=experiment(key,key==='personal'?String(state.source??'').slice(0,120):'');
  }
  const previous=e.record;
  const next={id:previous?.id??uuid(),parent:previous?.parent??null,created:previous?.created??now(),
    updated:now(),software,model:state.model,state,privateKeys:options.privateKeys??[]};
  if(key==='personal'&&!options.staged&&previous?.state.id!==state.id)checkAddition(p,s,{...e,record:next});
  if(adding)s.experiments.push(e);
  e.record=next;s.active[key]=e.id;
  p.updated=next.updated;
  return e;
}
function validateRecord(key,r){
  check(plain(r)&&identified(r.id)&&(r.parent==null||identified(r.parent))&&
    line(r.created)&&line(r.updated)&&r.model===models[key]&&plain(r.state)&&r.state.model===r.model&&
    [legacy,'0.16.1','0.17.0','0.17.1',software].includes(r.software)&&Array.isArray(r.privateKeys)&&r.privateKeys.every(line)&&
    (r.incomplete==null||r.incomplete===true&&['personal','metal'].includes(key)));
}
export function validate(p){
  check(p?.schema===schema&&p.software===software&&identified(p.id)&&(p.parent==null||identified(p.parent))&&
    typeof p.title==='string'&&typeof p.notes==='string'&&typeof p.references==='string'&&
    line(p.created)&&line(p.updated)&&Array.isArray(p.specimens)&&p.specimens.length>0&&p.specimens.length<=120);
  const ids=new Set([p.id]),codes=new Set();
  const unique=id=>{check(identified(id)&&!ids.has(id));ids.add(id)};
  let count=0;
  for(const s of p.specimens){
    unique(s.id);
    if(s.engineering!==undefined)validateLink(s.engineering);
    check([s.code,s.tags,s.status,s.treatment].every(line)&&s.code&&s.code===s.code.trim()&&!codes.has(s.code)&&
      (s.parent==null||identified(s.parent))&&Array.isArray(s.experiments)&&plain(s.active));
    codes.add(s.code);
    for(const e of s.experiments){
      unique(e.id);
      check(++count<=maxExperiments&&line(e.title)&&labs.includes(e.key)&&Object.hasOwn(s.active,e.key)&&
        (e.parent==null||identified(e.parent)));
      if(e.record!==null){validateRecord(e.key,e.record);unique(e.record.id)}
    }
    for(const key of Object.keys(s.active))check(labs.includes(key)&&selected(s,key)?.key===key);
  }
  check(active(p));return p;
}
export function hydrate(p){
  if(p?.schema==='pearlite-project/1'){
    check(p.software===legacy&&plain(p.records));
    const {records,...rest}=p;
    const next={...rest,schema,software,specimens:[]},s=addSpecimen(next);
    for(const [key,r] of Object.entries(records)){
      check(r.software===legacy);
      addExperiment(next,key).record=r;
    }
    next.updated=p.updated;p=next;
  }
  if(p?.schema===schema&&['0.16.1','0.17.0','0.17.1'].includes(p.software))p={...p,software};
  check(!Object.hasOwn(p,'records'));
  return view(validate(p));
}
