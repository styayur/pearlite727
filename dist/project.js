import {pair} from './i18n.js';
import {bytes,digest,openZip,text,zip} from './archive.js';

import {schema,software,legacy,models,labs,fresh,branch,record,addExperiment,validate,hydrate,check,now,limit,serialize,encode} from './specimens.js';
export {labs,fresh,branch,record,active,summary,addSpecimen,selectSpecimen,editSpecimen,
  addExperiment,selectExperiment,moveExperiment,renameExperiment} from './specimens.js';

const dbName='pearlite727.empiria';
export async function capacity(project){
  const size=bytes(serialize(project)).length;
  let available=null;
  try{
    const {quota,usage}=await navigator.storage.estimate();
    if(Number.isFinite(quota-usage))available=Math.max(0,quota-usage);
  }catch{} // Private browsing may deny estimates. A write transaction is authoritative.
  return {bytes:size,limit,available};
}

// Build the entire import in isolation. A failed or cancelled file cannot
// replace a previous experiment or partially commit a batch.
export async function importTables(p,files,{signal,progress=()=>{}}={}){
  const inputs=Array.from(files);
  check(inputs.length&&inputs.length<=120);
  signal?.throwIfAborted();
  const copy=hydrate(structuredClone(p));
  const [{readTable},{guessHeader,numeric,replay,guessUnit},{setupFor,analyze}]=await Promise.all([
    import('./tabular.js'),import('./personal-table.js'),import('./personal-model.js')]);
  let budget=limit-bytes(encode(copy)).length;
  for(const [i,file] of inputs.entries()){
    try{
      const {rows:raw,sha256,warnings,sheets}=await readTable(file,{signal,progress:v=>progress((i+v)/inputs.length)});
      const header=guessHeader(raw),table=replay({raw,header}),{names}=table;
      const columns=[];
      for(const [i] of names.entries()){
        if(table.rows.some(r=>numeric(r.cells[i])!==null))columns.push(i);
        if(columns.length===2)break;
      }
      if(!columns.length)throw Error(pair('无有效读数','No numeric observations'));
      if(columns.length===1)columns.unshift(-1);
      const initial={...setupFor('measure',names,{repeats:false}),kind:'scatter',columns,
        units:columns.map(c=>c===-1?'':guessUnit(names[c]))};
      const result=analyze({...table,settings:initial});
      if(!result.points.length)throw Error(pair('请逐表核对列','Check column mapping'));
      const state={id:crypto.randomUUID(),created:now(),software,model:'personal-1',initial,header,
        source:file.name,origin:'manual',sha256,warnings,sheetName:sheets[0]??'',decimal:'.',
        parse:{encoding:'utf-8',delimiter:'',decimal:'.',sheet:0},raw,steps:[],cursor:0,report:{},
        summary:{axes:result.axes,values:result.values,stats:result.stats,fit:result.fit,used:result.points.length,
          invalid:result.invalid.length,excluded:result.excluded.length}};
      addExperiment(copy,'personal',file.name.slice(0,120));
      const e=record(copy,'personal',state,{staged:true,privateKeys:['raw','source','report','steps','sheetName']});
      budget-=bytes(JSON.stringify(e)).length;
      if(budget<0)throw RangeError('Project > 64 MiB');
    }catch(error){
      signal?.throwIfAborted();
      throw Error(file.name+' · '+error.message);
    }
  }
  signal?.throwIfAborted();
  encode(copy);
  return copy;
}
async function transaction(mode,work){
  const db=await new Promise((resolve,reject)=>{
    const open=indexedDB.open(dbName,1);
    open.onupgradeneeded=()=>{for(const name of ['index','data'])open.result.createObjectStore(name)};
    open.onsuccess=()=>resolve(open.result);
    open.onerror=()=>reject(open.error);
  });
  try{
    return await new Promise((resolve,reject)=>{
      const tx=db.transaction(['index','data'],mode);
      let result,error;
      tx.oncomplete=()=>resolve(result?.result);
      tx.onabort=()=>reject(error??tx.error??Error('Storage unavailable'));
      try{result=work(tx.objectStore('index'),tx.objectStore('data'),reason=>{error=Error(reason);tx.abort()})}
      catch(e){error=e;tx.abort()}
    });
  }finally{db.close()}
}
export const list=()=>transaction('readonly',index=>index.getAll());
export const remove=(id,expected)=>transaction('readwrite',(index,data,abort)=>{
  const latest=index.get(id);
  latest.onsuccess=()=>{
    if(latest.result?.hash!==expected)return abort('Changed in another tab. Refresh the list.');
    index.delete(id);data.delete(id);data.delete(id+'-previous');
  };
});
export async function persist(project,expected){
  const {id,title,updated}=project;
  const raw=encode(project),hash=await digest(raw);
  // Hashing is asynchronous. Check before opening the write transaction,
  // then compare the complete row inside it before rotating the backup.
  const current=expected==null?null:await transaction('readonly',(_,data)=>data.get(id));
  if(current&&await digest(current.raw)!==current.hash)throw Error('Corrupted record. Restore previous or save a copy.');
  await transaction('readwrite',(index,data,abort)=>{
    const old=data.get(id);
    old.onsuccess=()=>{
      if((old.result?.hash??null)!==expected||current?.raw!==old.result?.raw)
        return abort('Changed in another tab. Save a copy.');
      try{
        if(old.result)data.put(old.result,id+'-previous');
        data.put({raw,hash},id);index.put({id,title,updated,hash},id);
      }catch(e){abort(e.name+' · '+e.message)}
    };
  });
  return hash;
}
async function read(id){
  const row=await transaction('readonly',(_,data)=>data.get(id));
  check(row&&row.hash===await digest(row.raw));
  const project=hydrate(JSON.parse(row.raw));
  check(project.id===id.replace(/-previous$/,''));
  return {project,hash:row.hash};
}
export async function restore(id,previous=false){
  if(!previous)try{return await read(id)}catch{}
  const {project}=await read(id+'-previous');
  return {project:branch(project,project.title+' ↶'),hash:null,recovered:true};
}
const pretty=v=>JSON.stringify(v,null,2)+'\n';
const clean=s=>String(s).replace(/[<>]/g,c=>c==='<'?'&lt;':'&gt;');
// Pack canonical citations from the shipped registry even when free text is omitted.
async function citation(key,state){
  const id=key==='datasets'?state.id:key==='calibration'?state.kind:key==='personal'?state.catalogue:null;
  if(id==null){check(!['datasets','calibration'].includes(key));return null}
  const {registry,citations}=await import('./datasets.js');
  const r=registry.find(v=>v.id===id);
  check(r&&state.sha256===r.sha256);
  if(key==='datasets')check(state.version===r.edition);
  if(key==='calibration')check(['thermal','fatigue'].includes(id));
  return [citations(r),r.url,r.license,r.process].join(' · ');
}
async function verifyObservations(state){
  if(!state.catalogue)return;
  const {observations}=await import('./datasets.js');
  const rows=await observations(state.catalogue);
  check(rows.length>1&&state.raw.length>1&&Array.isArray(state.raw[1]));
  const subset=rows.length!==state.raw.length;
  if(subset)check(['impact','ttt','thermal','hardness','cooling'].includes(state.catalogue));
  const expected=subset?rows.filter((r,i)=>!i||String(r[2])===state.raw[1][2]):rows;
  check(expected.length===state.raw.length&&expected.every((r,i)=>{
    const actual=state.raw[i];
    return Array.isArray(actual)&&r.length===actual.length&&r.every((v,j)=>String(v??'')===actual[j]);
  }));
}
const methods={datasets:'EXPERIMENTAL-DATA',personal:'LABORATORY',calibration:'CALIBRATION',
  metal:'METALLOGRAPHY',fields:'COMPUTATIONAL-MATERIALS',reliability:'MARINE-ENGINEERING'};
// Keep the current specimen's active paths (e.g. processed/metal.json)
// stable for the independent Python readers. Every other record gets a
// numbered slot. No filename is derived from a specimen code or user input.
function slots(p){
  const out=[];
  for(const s of p.specimens)for(const e of s.experiments)if(e.record){
    const current=p.specimen===s.id&&s.active[e.key]===e.id;
    const slot=current?e.key:e.key+'-'+(out.length+1);
    out.push({s,e,key:e.key,slot});
  }
  return out;
}
function output(state){
  return state.output??state.outputs??state.results??state.groups??state.summary??state.records??null;
}
export async function pack(original,{raw=false,metadata=false,annotations=false,figure,specimen}={}){
  let scope=original;
  if(specimen!=null){
    check(!figure||specimen===original.specimen);
    scope={...original,specimen,specimens:original.specimens.filter(s=>s.id===specimen),
      notes:'',references:''};
  }
  const p=JSON.parse(encode(scope)),omissions=[];
  if(!metadata){
    p.title='Empiria';p.notes='';p.references='';p.parent=null;
    for(const [n,s] of p.specimens.entries()){
      s.code='S'+String(n+1).padStart(2,'0');
      delete s.engineering;
      s.status=s.treatment=s.tags='';
      for(const e of s.experiments)e.title='';
    }
  }
  const files={},records={},credits=new Set(),sections=[];
  for(const {s,e,key,slot} of slots(p)){
    const r=e.record;
    e.record=slot;
    const state=r.state,credit=await citation(key,state);
    if(credit)credits.add(credit);
    credits.add('https://github.com/styayur/pearlite727/blob/v'+software+'/docs/'+methods[key]+'.md');
    if(key==='personal'&&!r.incomplete)await verifyObservations(state);
    const omit=k=>{if(Object.hasOwn(state,k)){omissions.push(slot+'/'+k);delete state[k]}};
    if(!metadata)for(const k of new Set([...r.privateKeys,'metadata','notes','source','report','workpiece'])){
      if(!['images','raw','steps','initial','outputs'].includes(k))omit(k);
    }
    if(key==='personal'&&!metadata){
      for(const settings of [state.initial,...(state.steps??[]).filter(s=>s.op==='setup').map(s=>s.value)]){
        if(settings){settings.title='';settings.annotation=''}
      }
      state.report={};state.source=credit??'';state.sheetName='';
      if(state.summary)delete state.summary.axes;
    }
    if(key==='personal'&&!raw){omit('raw');omit('steps')}
    if(key==='metal'){
      if(!raw)omit('images');
      if(!annotations){
        if(raw&&state.images&&state.fields){
          state.fields=state.fields.filter(f=>state.images[f.id]).map(({id,source,sha256,type,width,height})=>
            ({id,source,sha256,type,width,height,history:[],cursor:0,analysis:null}));
          omissions.push(slot+'/annotations');
        }else omit('fields');
        omit('metadata');
      }
    }
    const originalData=key==='metal'?'images':key==='personal'?'raw':null;
    let dataFile=null;
    if(originalData&&state[originalData]!=null){
      dataFile='data/'+slot+'.json';
      files[dataFile]=JSON.stringify(state[originalData]);delete state[originalData];
    }
    const stateFile='processed/'+slot+'.json',result='results/'+slot+'.json';
    files[stateFile]=JSON.stringify(state);
    files[result]=pretty(output(state));
    const info={method:'docs/'+methods[key]+'.md',sourceSha256:state.sha256??null,
      level:key==='calibration'?'L3 fit / L2 exploration':key==='datasets'?'observations':
        key==='reliability'||key==='fields'?'L1 / L2 by output':'L2 arithmetic',
      bounds:'See method and '+result,license:state.license??'Input rights remain with the source'};
    records[slot]={...r,...info,state:undefined,stateFile,dataFile,
      dataSha256:dataFile?await digest(files[dataFile]):null};
    sections.push('## '+clean(s.code)+' · '+key+' · '+clean(e.title)+' · '+r.model+'\n\n'+
      r.id+' · '+r.created+' · '+info.level+'\n\n'+info.method+' · [Results]('+result+') · [Inputs]('+stateFile+')');
  }
  files['manifest.json']=pretty({...p,records,omissions,format:'empiria-zip/2',dataset:'episteme-data-1',metadata,raw,annotations});
  files['models/versions.json']=pretty(Object.fromEntries(Object.entries(records).map(([k,r])=>[k,r.model])));
  files['references/sources.txt']=[...credits,p.references,'Pearlite727 v'+software+' · https://github.com/styayur/pearlite727',
    'Data terms and credit · LICENSING.md · docs/EXPERIMENTAL-DATA.md'].join('\n');
  files['report.md']='# '+clean(p.title)+'\n\n'+clean(p.notes)+'\n\n'+sections.join('\n\n')+'\n';
  if(figure)files['figures/view.png']=figure;
  files['README.md']='Open research.html in Pearlite727 v'+software+' and import this ZIP. Select an experiment to recompute.\n'+
    ['在项目菜单导入，选择实验重算。省略原始数据或标注时仅可复查保留的结果，参见 manifest.json。','See manifest.json for omissions that limit recalculation.'].join('\n')+'\n'+
    'All entries are data. SHA256SUMS detects corruption and does not authenticate the sender.\n';
  files.SHA256SUMS=(await Promise.all(Object.entries(files).map(async ([k,v])=>(await digest(v))+'  '+k))).join('\n')+'\n';
  return zip(files);
}

async function validateState(key,state,m){
  if(key==='personal'){
    check(m.raw&&Array.isArray(state.raw)&&[legacy,'0.16.1','0.17.0','0.17.1',software].includes(state.software));
    const {endpoint}=await import('./personal-view.js');
    await verifyObservations(state);endpoint(state);
  }
  if(key==='metal'){
    const {validateProject}=await import('./metal-model.js');
    validateProject(state);
    check(m.annotations||state.fields.every(f=>!f.history.length&&!f.analysis));
    for(const [id,value] of Object.entries(state.images??{})){
      const f=state.fields.find(row=>row.id===id);
      const raw=atob(value),bytes=new Uint8Array(raw.length);
      for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
      check(await digest(bytes)===f.sha256);
    }
  }
  if(key==='fields'){
    const {resume}=await import('./fields-transport.js');
    check(state.records&&Object.hasOwn(state.records,state.kind));
    for(const [kind,row] of Object.entries(state.records)){
      if(kind==='equilibrium'){
        const {envelope,equilibriumAt}=await import('./fields-equilibrium.js');
        equilibriumAt(envelope(row.parameters),row.parameters.x);
      }else{
        const s=resume(row.checkpoint);
        check(s.kind===kind&&Array.isArray(row.trace)&&row.trace.length<=300&&
          row.trace.every(r=>Array.isArray(r)&&r.length===2&&r.every(Number.isFinite)&&r[0]>=0&&r[0]<=s.time));
        if(row.reference)check(resume(row.reference).kind===kind);
      }
    }
  }
  if(key==='reliability'){
    const {initialize}=await import('./reliability-view.js');
    initialize({state});
  }
}
export async function unpack(blob,{signal,progress=()=>{}}={}){
  check(blob.size<=96*1024**2);
  signal?.throwIfAborted();
  const archive=openZip(new Uint8Array(await blob.arrayBuffer()),{entries:368,signal});
  const files=new Map();
  for(const line of text(await archive.read('SHA256SUMS',65536)).trimEnd().split('\n')){
    const match=line.match(/^([0-9a-f]{64})  ([\w./-]+)$/);
    check(match&&!files.has(match[2])&&match[2]!=='SHA256SUMS');
    const body=await archive.read(match[2],limit);
    check(await digest(body)===match[1]);
    files.set(match[2],body);
    progress(files.size/archive.names.length*.5);
  }
  check(files.size===archive.names.length-1);
  function parse(name){
    check(files.has(name));
    return JSON.parse(text(files.get(name)),(k,v)=>{
      check(!['__proto__','constructor','prototype'].includes(k));
      check(typeof v!=='number'||Number.isFinite(v));return v;
    });
  }
  const m=parse('manifest.json'),old=m.format==='empiria-zip/1';
  check(old?m.software===legacy&&m.schema==='pearlite-project/1':
    m.format==='empiria-zip/2'&&['0.16.1','0.17.0','0.17.1',software].includes(m.software)&&m.schema===schema);
  check(m.dataset==='episteme-data-1'&&Array.isArray(m.omissions)&&m.records&&
    typeof m.records==='object'&&!Array.isArray(m.records)&&[m.raw,m.metadata,m.annotations].every(b=>typeof b==='boolean'));
  const versions=parse('models/versions.json');
  const p={schema,software,id:m.id,title:m.title,updated:m.updated,created:m.created,
    references:m.references,notes:m.notes,parent:m.parent,specimens:[],specimen:m.specimen};
  if(old){
    const s=fresh().specimens[0];
    p.specimens=[s];p.specimen=s.id;
    for(const key of Object.keys(m.records))addExperiment(p,key).record=key;
    p.updated=m.updated;
  }else{
    check(Array.isArray(m.specimens)&&m.specimens.length<=120);
    p.specimens=m.specimens.map(({id,code,status,tags,treatment,parent,active,experiments,engineering})=>{
      check(Array.isArray(experiments)&&experiments.length<=120);
      check(engineering===undefined||m.metadata&&['0.17.1',software].includes(m.software));
      return {id,code,status,tags,treatment,parent,active,...(engineering===undefined?{}:{engineering}),
        experiments:experiments.map(({id,key,parent,title,record})=>({id,key,parent,title,record}))};
    });
  }
  const refs=slots(p),incomplete=[];
  check(refs.length<=120&&Object.keys(m.records).length===refs.length&&Object.keys(versions).length===refs.length);
  const expected=new Set(['manifest.json','models/versions.json','references/sources.txt','report.md','README.md']);
  if(files.has('figures/view.png'))expected.add('figures/view.png');
  let done=0;
  for(const {e,key,slot} of refs){
    signal?.throwIfAborted();
    const r=m.records[slot],result='results/'+slot+'.json';
    check(labs.includes(key)&&e.record===slot&&r?.stateFile==='processed/'+slot+'.json');
    expected.add(r.stateFile);expected.add(result);
    const state=parse(r.stateFile),outputs=parse(result);
    check(JSON.stringify(output(state))===JSON.stringify(outputs));
    check(versions[slot]===models[key]&&(!old||r.software===legacy)&&r.model===versions[slot]&&state.model===r.model);
    await citation(key,state);
    check(!Object.hasOwn(state,'images')&&!Object.hasOwn(state,'raw'));
    if(r.dataFile){
      check(m.raw&&['personal','metal'].includes(key)&&r.dataFile==='data/'+slot+'.json'&&files.has(r.dataFile)&&
        r.dataSha256===await digest(files.get(r.dataFile)));
      expected.add(r.dataFile);
      state[key==='metal'?'images':'raw']=parse(r.dataFile);
    }
    e.record={id:r.id,parent:r.parent??null,software:r.software,model:r.model,privateKeys:r.privateKeys,
      created:r.created,updated:r.updated,state};
    if((key==='personal'&&!state.raw)||(key==='metal'&&!state.fields)){
      incomplete.push(slot);
      e.record.incomplete=true;
      const {origin,catalogue,sha256,license}=state;
      e.record.state={model:r.model,summary:outputs,origin,catalogue,sha256,license};
    }else{
      await validateState(key,state,m);
    }
    progress(.5+.5*++done/refs.length);
  }
  check(files.size===expected.size&&[...expected].every(k=>files.has(k)));
  signal?.throwIfAborted();
  const result=branch(validate(p),p.title);
  encode(result);progress(1);
  return {project:result,incomplete};
}

// Migrate the two observation exports actually shipped in Episteme.
// Never adopt imported coefficients, residuals, formula text or permissions.
export async function migrateObservations(file){
  check(file.size<=2*1024**2);
  const old=JSON.parse(await file.text());
  const {data,experiments}=await import('./evidence.js');
  const {registry}=await import('./datasets.js');
  const kind=old.source?.id==='ep-sn'?'fatigue':old.source?.id==='ep-heat'?'thermal':null;
  check(kind&&old.version===data.version);
  const ref=experiments()[kind].results,rows=old.observations?.results;
  check(Array.isArray(rows)&&rows.length===ref.length);
  for(const [i,r] of ref.entries())for(const k of ['id','role','x','y','window','amplitude','cycles','max']){
    const v=rows[i][k];
    if((k==='x'||k==='y')&&typeof v==='number')check(Math.abs(v-r[k])<1e-12);
    else check(v===r[k]);
  }
  const p=fresh('Episteme · '+kind),source=registry.find(r=>r.id===kind);
  record(p,'calibration',{model:'empiria-plan-1',kind,role:'hold',sha256:source.sha256,
    migration:{version:old.version,sha256:await digest(await file.arrayBuffer())}});
  return p;
}
