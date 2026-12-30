import {bytes,digest,openZip,text} from './archive.js';

const message=(zh,en)=>en+' · '+zh;
const limit=16*1024**2;
const tick=()=>new Promise(resolve=>setTimeout(resolve,0));
function guard(ok){if(!ok)throw RangeError('Table · invalid format or limit (16 MiB, 100000 rows, 256 columns, 500000 cells)')}
function checker(){
  let cells=0,count=0;
  return row=>{
    guard(Array.isArray(row)&&row.length<=256&&++count<=100000&&(cells+=row.length)<=500000);
    return Array.from(row,v=>{
      guard(v==null||['string','number','boolean'].includes(typeof v));
      const s=String(v??'');
      guard(s.length<=32768);
      return s;
    });
  };
}
function separator(s,decimal){
  const line=s.split(/[\r\n]/,1)[0].replace(/"(?:[^"]|"")*"/g,'');
  const choices=decimal===','?['\t',';','|']:['\t',';',',','|'];
  return choices.sort((a,b)=>line.split(b).length-line.split(a).length).find(d=>line.includes(d))||(s.split(/[\r\n]+/,6).filter(v=>/\S +\S/.test(v)).length>=2?' ':'\t');
}
export async function delimited(s,{delimiter='',decimal='.',signal,progress=()=>{}}={}){
  const d=delimiter||separator(s,decimal),out=[],validate=checker();
  guard(['\t',',',';','|',' '].includes(d)&&d!==decimal&&!s.includes('\x00'));
  let row=[],value='',quoted=false,closed=false;
  for(let i=0;i<=s.length;i++){
    if(i%65536===0){
      progress(.1+.85*i/(s.length||1));await tick();signal?.throwIfAborted();
    }
    const ch=s[i];
    if(quoted){
      guard(ch!==undefined);
      if(ch==='"'){
        if(s[i+1]==='"'){value+='"';i++}
        else {closed=true;quoted=false}
      }else value+=ch;
    }else if(ch===d||ch==='\n'||ch==='\r'||ch===undefined){
      guard(row.length<256);
      if(d!==' '||value||closed)row.push(value);
      value='';closed=false;
      if(ch!==d){
        if(row.length>1||row[0]!=='')if(row.length)out.push(validate(row));
        row=[];
        if(ch==='\r'&&s[i+1]==='\n')i++;
      }
    }else if(ch==='"'&&!value&&!closed)quoted=true;
    else {guard(!closed);value+=ch}
    guard(value.length<=32768);
  }
  return out;
}
function jsonRows(s){
  const data=JSON.parse(s),rows=Array.isArray(data)?data:data?.rows,validate=checker();
  guard(Array.isArray(rows)&&rows.length&&rows.length<=100000);
  if(Array.isArray(rows[0]))return rows.map(validate);
  const keys=new Set();
  for(const r of rows){
    guard(r&&typeof r==='object'&&!Array.isArray(r));
    for(const k of Object.keys(r)){keys.add(k);guard(keys.size<=256)}
  }
  const header=validate([...keys]);
  return [header,...rows.map(r=>validate(header.map(k=>Object.hasOwn(r,k)?r[k]:'')))];
}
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
    const s=new TextDecoder(codec,{fatal:true}).decode(raw);
    rows=/\.json$/i.test(input.name)||/^\s*(?:\{|"?(?:\[\s*[\[{]))/.test(s)?jsonRows(s):await delimited(s,{delimiter,decimal,signal,progress});
  }
  guard(sheets.length||rows.length&&rows[0].length);
  if(rows.some(r=>r.length!==rows[0].length))warnings.push(message('各行列数不同','Unequal column counts'));
  signal?.throwIfAborted();progress(1);
  return {sheets,rows,warnings,sha256};
}
