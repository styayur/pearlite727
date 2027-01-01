// Shared validation for the small-table path and a dedicated parser worker.
// No imports here. A module worker does not inherit the page's import map.
const tick=()=>new Promise(resolve=>setTimeout(resolve,0));
export function guard(ok){if(!ok)throw RangeError('Table · invalid format or limit (16 MiB, 100000 rows, 256 columns, 500000 cells)')}
export function checker(){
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

export async function decodeTable(raw,{codec,json,...options}){
  const s=new TextDecoder(codec,{fatal:true}).decode(raw);
  return json||/^\s*(?:\{|"?(?:\[\s*[\[{]))/.test(s)?jsonRows(s):delimited(s,options);
}

if(typeof DedicatedWorkerGlobalScope!=='undefined'&&globalThis instanceof DedicatedWorkerGlobalScope){
  self.onmessage=async({data:{raw,options}})=>{
    try{
      const rows=await decodeTable(raw,{...options,progress:value=>self.postMessage({value})});
      self.postMessage({rows});
    }catch(e){self.postMessage({error:e.message,name:e.name})}
  };
  self.postMessage({ready:true});
}
