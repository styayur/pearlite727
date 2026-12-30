import {bytes,digest,openZip,text,zip} from './archive.js';

const dbName='pearlite727.empiria',schema='pearlite-project/1',software='0.16.0';
export const labs=['datasets','personal','metal','calibration','fields','reliability'];
const models={datasets:'empiria-sources-1',personal:'personal-1',metal:'metallography-1',
  calibration:'empiria-plan-1',fields:'fields-1',reliability:'marine-research-1'};
const now=()=>new Date().toISOString();
const limit=64*1024**2;
const check=ok=>{if(!ok)throw Error('Invalid or unsupported experiment package')};
export function fresh(title='Empiria'){
  return {schema,software,id:crypto.randomUUID(),created:now(),updated:now(),title,records:{},notes:'',references:'',parent:null};
}
export function branch(project,title,linked=true){
  return {...structuredClone(project),id:crypto.randomUUID(),parent:linked?project.id:null,title,created:now(),updated:now()};
}
export function record(project,key,state,options={}){
  check(labs.includes(key)&&state?.model===models[key]);
  const previous=project.records[key];
  project.records[key]={id:previous?.id??crypto.randomUUID(),created:previous?.created??now(),
    updated:now(),software,model:state.model,state,privateKeys:options.privateKeys??[]};
  project.updated=now();
}
function validate(p){
  check(p?.schema===schema&&p.software===software&&typeof p.id==='string'&&typeof p.title==='string'
    &&typeof p.notes==='string'&&typeof p.references==='string'&&typeof p.updated==='string'
    &&p.records&&typeof p.records==='object'&&!Array.isArray(p.records)&&typeof p.created==='string');
  for(const [key,r] of Object.entries(p.records)){
    check(labs.includes(key)&&r?.model===models[key]&&r.state?.model===r.model&&r.software===software&&typeof r.id==='string'&&r.state&&typeof r.state==='object'
      &&!Array.isArray(r.state)&&Array.isArray(r.privateKeys)&&r.privateKeys.every(k=>typeof k==='string'));
  }
  return p;
}
function encode(project){
  const raw=JSON.stringify(validate(project),(_,v)=>{
    if(typeof v==='number'&&!Number.isFinite(v))throw Error('Non-finite value');
    return v;
  });
  if(bytes(raw).length>limit)throw Error('Project > 64 MiB');
  return raw;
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
  const raw=encode(project),hash=await digest(raw);
  const {id,title,updated}=JSON.parse(raw);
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
  return {project:validate(JSON.parse(row.raw)),hash:row.hash};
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
export async function pack(original,{raw=false,metadata=false,annotations=false,figure}={}){
  const p=JSON.parse(encode(original)),omissions=[];
  if(!metadata){p.title='Empiria';p.notes='';p.references='';p.parent=null}
  const files={},records={},credits=new Set();
  for(const [key,r] of Object.entries(p.records)){
    const state=r.state,credit=await citation(key,state);
    if(credit)credits.add(credit);
    credits.add('https://github.com/styayur/pearlite727/blob/v'+software+'/docs/'+methods[key]+'.md');
    if(key==='personal')await verifyObservations(state);
    const omit=k=>{if(Object.hasOwn(state,k)){omissions.push(key+'/'+k);delete state[k]}};
    if(!metadata)for(const k of new Set([...r.privateKeys,'metadata','notes','source','report','workpiece'])){
      if(!['images','raw','steps','initial','outputs'].includes(k))omit(k);
    }
    if(key==='personal'&&!metadata){
      for(const settings of [state.initial,...(state.steps??[]).filter(s=>s.op==='setup').map(s=>s.value)]){
        if(settings){settings.title='';settings.annotation=''}
      }
      state.report={};state.source=credit??'';state.sheetName='';
    }
    if(key==='personal'&&!raw){omit('raw');omit('steps')}
    if(key==='metal'){
      if(!raw)omit('images');
      if(!annotations){
        if(raw&&state.images){
          state.fields=state.fields.filter(f=>state.images[f.id]).map(({id,source,sha256,type,width,height})=>
            ({id,source,sha256,type,width,height,history:[],cursor:0,analysis:null}));
          omissions.push('metal/annotations');
        }else omit('fields');
        omit('metadata');
      }
    }
    const originalData=key==='metal'?'images':key==='personal'?'raw':null;
    let dataFile=null;
    if(originalData&&state[originalData]!=null){
      dataFile='data/'+key+'.json';
      files[dataFile]=JSON.stringify(state[originalData]);delete state[originalData];
    }
    const stateFile='processed/'+key+'.json';
    files[stateFile]=JSON.stringify(state);
    const outputs=state.output??state.outputs??state.results??state.groups??state.summary??state.records??null;
    files['results/'+key+'.json']=pretty(outputs);
    const info={method:'docs/'+methods[key]+'.md',sourceSha256:state.sha256??null,
      level:key==='calibration'?'L3 fit / L2 exploration':key==='datasets'?'observations':
        key==='reliability'||key==='fields'?'L1 / L2 by output':'L2 arithmetic',
      bounds:'See method and results/'+key+'.json',license:state.license??'Input rights remain with the source'};
    records[key]={...r,...info,state:undefined,stateFile,dataFile,dataSha256:dataFile?await digest(files[dataFile]):null};
  }
  files['manifest.json']=pretty({...p,records,omissions,format:'empiria-zip/1',dataset:'episteme-data-1',metadata,raw,annotations});
  files['models/versions.json']=pretty(Object.fromEntries(Object.entries(records).map(([k,r])=>[k,r.model])));
  files['references/sources.txt']=[...credits,p.references,'Pearlite727 v'+software+' · https://github.com/styayur/pearlite727',
    'Data terms and credit · LICENSING.md · docs/EXPERIMENTAL-DATA.md'].join('\n');
  files['report.md']='# '+clean(p.title)+'\n\n'+clean(p.notes)+'\n\n'+Object.entries(records).map(([key,r])=>
    '## '+key+' · '+r.model+'\n\n'+r.id+' · '+r.created+' · '+r.level+'\n\n'+
    r.method+' · [Results](results/'+key+'.json) · [Inputs]('+r.stateFile+')').join('\n\n')+'\n';
  if(figure)files['figures/view.png']=figure;
  files['README.md']='Open research.html in Pearlite727 v'+software+' and import this ZIP. Select an experiment to recompute.\n'+
    ['在项目菜单导入，选择实验重算。省略原始数据或标注时仅可复查保留的结果，参见 manifest.json。','See manifest.json for omissions that limit recalculation.'].join('\n')+'\n'+
    'All entries are data. SHA256SUMS detects corruption and does not authenticate the sender.\n';
  files.SHA256SUMS=(await Promise.all(Object.entries(files).map(async ([k,v])=>(await digest(v))+'  '+k))).join('\n')+'\n';
  return zip(files);
}
export async function unpack(blob){
  check(blob.size<=96*1024**2);
  const archive=openZip(new Uint8Array(await blob.arrayBuffer()),{entries:64});
  const files=new Map();
  for(const line of text(await archive.read('SHA256SUMS',8192)).trimEnd().split('\n')){
    const m=line.match(/^([0-9a-f]{64})  ([\w./-]+)$/);
    check(m&&/^(?:manifest\.json|models\/versions\.json|references\/sources\.txt|(?:report|README)\.md|figures\/view\.png|(?:data|processed|results)\/[a-z]+\.json)$/.test(m[2]));
    check(m&&!files.has(m[2])&&m[2]!=='SHA256SUMS');
    const body=await archive.read(m[2],limit);
    check(await digest(body)===m[1]);
    files.set(m[2],body);
  }
  check(files.size===archive.names.length-1);
  function parse(name){
    check(files.has(name));
    return JSON.parse(text(files.get(name)),(k,v)=>{
      check(!['__proto__','constructor','prototype'].includes(k));
      check(typeof v!=='number'||Number.isFinite(v));return v;
    });
  }
  const m=parse('manifest.json');
  check(m.format==='empiria-zip/1'&&m.dataset==='episteme-data-1'&&Array.isArray(m.omissions));
  check(m.software===software&&m.schema===schema&&m.records&&typeof m.records==='object'&&!Array.isArray(m.records));
  check([m.raw,m.metadata,m.annotations].every(b=>typeof b==='boolean'));
  for(const file of files.keys()){
    if(file.endsWith('.json')&&!['manifest.json','models/versions.json'].includes(file)){
      const [dir,key]=file.slice(0,-5).split('/');
      check(Object.hasOwn(m.records,key)&&labs.includes(key));
      if(dir==='data')check(m.raw&&m.records[key].dataFile===file);
      if(dir==='results')parse(file);
    }
  }
  const versions=parse('models/versions.json');
  check(Object.keys(versions).length===Object.keys(m.records).length);
  const p={schema,software,id:m.id,title:m.title,updated:m.updated,created:m.created,
    references:m.references,notes:m.notes,records:{}},incomplete=[];
  for(const [key,r] of Object.entries(m.records)){
    check(labs.includes(key)&&r.stateFile==='processed/'+key+'.json');
    const state=parse(r.stateFile);
    check(versions[key]===models[key]&&r.software===software&&r.model===versions[key]&&state.model===r.model);
    await citation(key,state);
    check(files.has('results/'+key+'.json')&&!Object.hasOwn(state,key==='metal'?'images':'raw'));
    if(r.dataFile){
      check(m.raw&&['personal','metal'].includes(key)&&r.dataFile==='data/'+key+'.json'&&files.has(r.dataFile)&&
        r.dataSha256===await digest(files.get(r.dataFile)));
      state[key==='metal'?'images':'raw']=parse(r.dataFile);
    }
    if((key==='personal'&&!state.raw)||(key==='metal'&&!state.fields)){
      incomplete.push(key);continue;
    }
    if(key==='personal'){
      check(m.raw&&Array.isArray(state.raw)&&state.software===software);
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
    p.records[key]={id:r.id,software,model:r.model,privateKeys:r.privateKeys,created:r.created,updated:r.updated,state};
  }
  validate(p);
  const result=branch(p,p.title);
  if(incomplete.length)result.notes+='\n'+incomplete.map(k=>k+' · '+pretty(parse('results/'+k+'.json'))).join('\n');
  encode(result);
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
