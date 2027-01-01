import {guard,checker,decodeTable} from './tabular-codec.js';
export {delimited} from './tabular-codec.js';
import {bytes,digest,openZip,text} from './archive.js';

const message=(zh,en)=>en+' · '+zh;
const limit=16*1024**2;
const tick=()=>new Promise(resolve=>setTimeout(resolve,0));
const elements=(doc,tag)=>Array.from(doc.getElementsByTagNameNS('*',tag));
async function xlsx(data,{sheet,signal,progress},warnings){
  const z=openZip(data,{limit:32*1024**2,entries:256,signal});
  if(z.names.some(n=>/vbaProject|externalLinks|embeddings/i.test(n)))warnings.push(message('已忽略嵌入内容','Embedded content ignored'));
  async function xml(name,max=2*1024**2){
    const s=text(await z.read(name,max));
    guard(!/<!DOCTYPE|<!ENTITY/i.test(s)&&(s.match(/</g)||[]).length<800000);
    const doc=new DOMParser().parseFromString(s,'application/xml');
    guard(!elements(doc,'parsererror').length);
    return doc;
  }
  const book=await xml('xl/workbook.xml'),rels=await xml('xl/_rels/workbook.xml.rels');
  const targets=new Map(elements(rels,'Relationship').filter(r=>!r.hasAttribute('TargetMode')||r.getAttribute('TargetMode')==='Internal')
    .map(r=>[r.getAttribute('Id'),r.getAttribute('Target')]));
  const tabs=elements(book,'sheet'),sheets=tabs.map(t=>t.getAttribute('name'));
  guard(Number.isInteger(sheet)&&sheet>=0&&tabs[sheet]);
  const file=targets.get(tabs[sheet].getAttribute('r:id'))?.replace(/^\/xl\//,'');
  guard(/^worksheets\/[\w.-]+\.xml$/.test(file));
  const strings=z.names.includes('xl/sharedStrings.xml')?elements(await xml('xl/sharedStrings.xml',6*1024**2),'si').map(t=>t.textContent):[];
  progress(.35);await tick();signal?.throwIfAborted();
  const doc=await xml('xl/'+file,16*1024**2),items=elements(doc,'row'),rows=[],validate=checker();
  if(elements(doc,'mergeCell').length)warnings.push(message('合并单元格仅保留原始值','Merged cells'));
  let formulas=0;
  for(const [i,r] of items.entries()){
    if(i%512===0){progress(.5+.45*i/items.length);await tick();signal?.throwIfAborted()}
    const row=[];
    for(const cell of elements(r,'c')){
      const ref=cell.getAttribute('r')?.match(/^([A-Z]{1,3})\d+$/);
      const col=ref?[...ref[1]].reduce((a,c)=>26*a+c.charCodeAt(0)-64,0)-1:row.length;
      guard(col<256&&!Object.hasOwn(row,col));
      const type=cell.getAttribute('t'),v=elements(cell,'v')[0]?.textContent??'';
      if(elements(cell,'f').length){formulas++;row[col]=''}
      else if(type==='s'){guard(/^\d+$/.test(v)&&strings[v]!==undefined);row[col]=strings[v]}
      else row[col]=type==='inlineStr'?elements(cell,'is')[0]?.textContent??'':type==='b'?(v==='1'?'TRUE':'FALSE'):v;
    }
    if(row.length)rows.push(validate(row));
  }
  if(formulas)warnings.push(message('跳过公式单元格 × ','Formula cells skipped')+formulas);
  warnings.push(message('显示底层值，日期可能为序列号','Stored values only, dates may be serials'));
  return {rows,sheets};
}
// XLSX uses DOMParser and stays on the yielding document path. For large
// text files transfer the owned buffer after the worker confirms readiness.
// Cancellation terminates even a synchronous JSON.parse. No stale result
// can replace a subsequently selected file.
async function decode(raw,options,signal,progress){
  const local=()=>decodeTable(raw,{...options,signal,progress});
  if(raw.length<256*1024||typeof Worker==='undefined'||typeof document==='undefined')return local();
  const url=new URL('./tabular-codec.js',import.meta.url);
  url.search=new URL(import.meta.url).search;
  let worker;
  try{worker=new Worker(url,{type:'module'})}catch{return local()}
  let abort;
  try{
    return await new Promise((resolve,reject)=>{
      abort=()=>reject(signal.reason);
      signal?.addEventListener('abort',abort,{once:true});
      if(signal?.aborted){abort();return}
      worker.onmessage=({data})=>{
        if(signal?.aborted)return;
        try{
          if(data.ready)worker.postMessage({raw,options},[raw.buffer]);
          else if(data.rows)resolve(data.rows);
          else if(data.error)reject(new ({RangeError,SyntaxError,TypeError}[data.name]??Error)(data.error));
          else progress(data.value);
        }catch(e){reject(e)}
      };
      worker.onmessageerror=()=>reject(Error('Table worker result'));
      worker.onerror=e=>{
        e.preventDefault();
        if(raw.byteLength)resolve(local());
        else reject(Error(e.message||'Table worker'));
      };
    });
  }finally{
    signal?.removeEventListener('abort',abort);
    worker.terminate();
  }
}
export async function readTable(input,{sheet=0,encoding='utf-8',delimiter='',decimal='.',signal,progress=()=>{}}={}){
  signal?.throwIfAborted();progress(0);
  const pasted=typeof input==='string';
  guard((pasted?input.length:input.size)<=limit);
  const raw=pasted?bytes(input):new Uint8Array(await input.arrayBuffer());
  guard(raw.length&&raw.length<=limit);
  const sha256=await digest(raw),warnings=[];
  signal?.throwIfAborted();progress(.1);
  let rows,sheets=[];
  if(/\.xlsx$/i.test(input.name)||(raw[0]===80&&raw[1]===75)){
    ({rows,sheets}=await xlsx(raw,{sheet,signal,progress},warnings));
  }else{
    const codec=pasted?'utf-8':raw[0]===255&&raw[1]===254?'utf-16le':raw[0]===254&&raw[1]===255?'utf-16be':encoding;
    rows=await decode(raw,{codec,json:/\.json$/i.test(input.name),decimal,delimiter},signal,progress);
  }
  guard(sheets.length||rows.length&&rows[0].length);
  if(rows.some(r=>r.length!==rows[0].length))warnings.push(message('各行列数不同','Unequal column counts'));
  signal?.throwIfAborted();progress(1);
  return {sheets,rows,warnings,sha256};
}
