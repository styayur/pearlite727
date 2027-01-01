import {bytes,digest,zip,openZip,text} from './archive.js';
import {packProject,unpackProject} from './tech-archive.js';
import {reference,notebook} from './t-reference.js';
const labs=['courses','drawing','fits','stress','fem','materials','bearing','shaft','diesel','flow','failure','evidence','voyage'];
const version='0.18.0',format='thalassa-zip/1',MiB=1024**2;
const names={'manifest.json':4096,'workshop.zip':48*MiB,'labs.json':4*MiB,'records.json':12*MiB,'replay.py':128*1024,'replay.ipynb':160*1024,'README.txt':2048};
function check(test){
  if(!test)throw RangeError(['检查工程包的格式、校验值和大小','Check archive schema, checksums and limits'].join(' · '));
}
function validate(book){
  const {project,sleeve,reports}=book;
  check(sleeve===null||project.parts.some(p=>p.id===sleeve&&p.id!==project.active));
  check(book.labs&&book.labs.constructor===Object&&Array.isArray(reports)&&reports.length<=100);
  for(const [k,v] of Object.entries(book.labs))check(labs.includes(k)&&v&&v.constructor===Object);
  for(const r of reports)check(labs.includes(r.station)&&r.project===project.id&&typeof r.at==='string'&&
    typeof r.data.title==='string'&&/^L[0-3]$/.test(r.data.level)&&JSON.stringify(r.data).length<=131072&&
    Array.isArray(r.selection)&&r.selection.every(q=>project.parts.some(a=>a.id===q.id&&Number.isSafeInteger(q.revision)&&q.revision>=0&&q.revision<=a.revision)));
  let count=0;
  function walk(obj,n=0){
    check(++count<=500000&&n<30);
    if(obj===null||typeof obj==='boolean')return;
    if(typeof obj==='string')return check(obj.length<=128*1024);
    if(typeof obj==='number')return check(Number.isFinite(obj)&&Math.abs(obj)<1e100);
    check(obj&&typeof obj==='object'&&(Array.isArray(obj)?obj.length<=16384:obj.constructor===Object));
    for(const [key,value] of Object.entries(obj)){
      check(!['prototype','__proto__','constructor'].includes(key)&&key.length<240);
      walk(value,n+1);
    }
  }
  walk(book.labs);walk(reports);
  return book;
}
export async function pack(current){
  const book=structuredClone(current),{project,labs,sleeve,reports}=validate(book);
  const entries={'manifest.json':JSON.stringify({format,version,project:project.id,sleeve,sequence:project.sequence}),
    'workshop.zip':new Uint8Array(await (await packProject(project)).arrayBuffer()),
    'labs.json':JSON.stringify(labs),'records.json':JSON.stringify(reports),
    'replay.py':reference,'replay.ipynb':JSON.stringify(notebook),
    'README.txt':'Thalassa · Open in Project to review a copy. Open workshop.zip in Technē.\n'+
    'These are recorded inputs and results, not signed or verified certificates. Check source and data permissions before sharing.\n'+
    'Use trusted release code only. After inspection run python -I replay.py or replay.ipynb in the unzipped directory. Do not execute unknown scripts.\n'+
    ['工程菜单可打开副本。仅用于教学。分享前核实来源、隐私和许可，不要运行来源不明的脚本。','Project opens a teaching copy. Check rights before sharing. Do not run untrusted scripts.'].join('\n')};
  const sums=[];
  for(const [key,v] of Object.entries(entries)){
    check((typeof v==='string'?bytes(v).length:v.length)<=names[key]);
    sums.push(await digest(v)+'  '+key);
  }
  return zip({...entries,SHA256SUMS:sums.join('\n')+'\n'});
}
export async function unpack(file){
  check(file.size<=65*MiB&&file.size);
  const z=openZip(new Uint8Array(await file.arrayBuffer()),{limit:65*MiB,entries:8});
  if(!z.names.includes('workshop.zip')){
    return {project:await unpackProject(file),labs:{},reports:[],sleeve:null};
  }
  check(z.names.length===8&&Object.keys(names).every(k=>z.names.includes(k)));
  const sums=text(await z.read('SHA256SUMS',2048)).trimEnd().split('\n');
  check(sums.length===7);
  const files={};
  for(const [k,limit] of Object.entries(names)){
    const v=await z.read(k,limit);
    check(sums.shift()===await digest(v)+'  '+k);
    // Ignore all bundled executable content on import.
    if(k.endsWith('.json'))files[k]=JSON.parse(text(v));
    else if(k==='workshop.zip')files[k]=new Blob([v]);
  }
  const m=files['manifest.json'],project=await unpackProject(files['workshop.zip']);
  check(m.format===format&&m.version===version&&m.project===project.id&&m.sequence===project.sequence);
  const book=validate({project,sleeve:m.sleeve,labs:files['labs.json'],reports:files['records.json']});
  if(book.labs.voyage) (await import('./t-voyage.js')).checkVoyage(book.labs.voyage,project);
  return book;
}
