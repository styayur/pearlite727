// Parsing is intentionally strict. Empty cells, dates, formula text, hexadecimal
// literals and strings with trailing units cannot silently become measurements.
export function numeric(cell,decimal='.') {
  let s=String(cell??'').trim().replace(/^−/,'-');
  if(decimal===','){
    if(s.includes('.'))return null;
    s=s.replace(',','.');
  }
  if(!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(s))return null;
  const n=Number(s);
  return Number.isFinite(n)&&Math.abs(n)<=1e100&&(!n||Math.abs(n)>=1e-100)?n:null;
}

export function guessHeader(rows,decimal='.') {
  const first=rows.findIndex(row=>row.some(cell=>numeric(cell,decimal)!==null));
  if(first<1)return first<0?0:-1;
  return first-1;
}

const dimensions=[
  {'1':1,'%':1e-2,'µε':1e-6,'mm/mm':1,'mV/V':1e-3},
  {mm:1,'µm':1e-3,m:1e3,cm:10},
  {N:1,kN:1e3,kgf:9.80665},
  {MPa:1,GPa:1e3,kPa:1e-3,Pa:1e-6,'N/mm²':1},
  {'N·m':1,'N·mm':.001},
  {'°':1,rad:180/Math.PI},
  {'°C':1,K:1},
  {'px²':1,px:1}
];
export function unitsOf(unit) {
  const dimension=dimensions.find(d=>Object.hasOwn(d,unit));
  return dimension?Object.keys(dimension):[unit];
}

export function guessUnit(name) {
  const s=String(name).trim().replaceAll('μ','µ').replaceAll('²','2');
  const m=s.match(/(?:^|[\s_(/\[（])([^\s_()[\]（）]+)[)\]）]?$/);
  if(!m)return '';
  const u=m[1].replace('mm2','mm²').replace('px2','px²');
  if(u==='-'||u==='–')return '1';
  if(['deg','degree'].includes(u))return '°';
  if(u==='με'||u==='ue'||u==='µm/m')return 'µε';
  if(u==='°C'||u==='℃')return '°C';
  if(u==='Nm'||u==='N*m')return 'N·m';
  if(u==='Nmm'||u==='N*mm')return 'N·mm';
  if(u==='um')return 'µm';
  return dimensions.some(d=>Object.hasOwn(d,u))||/[(（\[]/.test(s)?u:'';
}

export function convert(n,from,to) {
  if(n==null||from===to||!to)return n;
  const d=dimensions.find(d=>Object.hasOwn(d,from)&&Object.hasOwn(d,to));
  if(!d)throw new RangeError(from+' → '+to);
  return n*d[from]/d[to]+(from==='K'?-273.15:to==='K'?273.15:0);
}

// Each row retains its one-based source file line (including header).
// Replaying never mutates the imported strings, even during an edit or sort.
export function replay({raw,header,steps=[],cursor=steps.length,decimal='.',initial}) {
  if(!Array.isArray(raw)||!raw.length||raw.length>150001||!Number.isInteger(header)||
    header< -1||header>=raw.length-1||!Number.isInteger(cursor)||cursor<0||cursor>steps.length||
    steps.length>1000||!['.',','].includes(decimal))throw new RangeError('Table or history');
  let width=0;
  for(const row of raw){
    if(!Array.isArray(row)||row.length>256||row.some(v=>typeof v!=='string'))throw new TypeError('Cells');
    width=Math.max(width,row.length);
  }
  if(!width||width*raw.length>2e6)throw new RangeError('Table size');
  // Bound replay work even for imported projects with many whole-table
  // operations. Cell edits and settings changes stay constant time.
  const active=steps.slice(0,cursor);
  const afterReset=active.findLastIndex(s=>s.op==='reset')+1;
  let work=0;
  for(const {op} of active.slice(afterReset)){
    if(op==='sort')work+=raw.length*Math.ceil(Math.log2(raw.length));
    if(['smooth','derive','filter'].includes(op))work+=raw.length;
    if(work>25_000_000)throw new RangeError('Table replay limit · 25M');
  }
  const names=Array.from({length:width},(_,j)=>raw[header]?.[j]?.trim()||'#'+(j+1));
  const rows=raw.slice(header+1).map((r,index)=>({id:index+header+2,cells:r.slice(),excluded:false}));
  const byId=new Map(rows.map(r=>[r.id,r]));
  let settings=initial;
  for(const step of active.slice(afterReset)){
    const {op,col,id}=step;
    if(op==='setup'){settings=step.value;continue}
    if(op==='exclude'){
      if(typeof step.excluded!=='boolean'||!byId.has(id))throw new TypeError('Selection');
      byId.get(id).excluded=step.excluded;
      continue;
    }
    if(!Number.isInteger(col)||col<0||col>=names.length)throw new RangeError('Column');
    const read=row=>typeof row.cells[col]==='number'?row.cells[col]:numeric(row.cells[col],decimal);
    if(op==='edit'){
      if(typeof step.value!=='string'||!byId.has(id))throw new TypeError('Edit');
      byId.get(id).cells[col]=step.value;
    }else if(op==='sort'){
      const values=new Map(rows.map(r=>[r,read(r)]));
      rows.sort((a,b)=>{
        const x=values.get(a),y=values.get(b);
        if(x===null||y===null)return Number(x===null)-Number(y===null);
        return step.reverse?y-x:x-y;
      });
    }else if(op==='filter'){
      if(![step.min,step.max].every(Number.isFinite)||step.min>step.max)throw new RangeError('min ≤ max');
      for(const row of rows){
        const x=read(row);
        if(x===null||x<step.min||x>step.max)row.excluded=true;
      }
    }else if(op==='derive'||op==='smooth'){
      if(typeof step.name!=='string'||!step.name.trim()||names.length>=256||(names.length+1)*raw.length>2e6)
        throw new RangeError('Column name or table size');
      if(op==='derive'&&![step.scale,step.offset].every(Number.isFinite))throw new RangeError('a, b');
      if(op==='smooth'&&(!Number.isInteger(step.window)||step.window<2||step.window>101))throw new RangeError('2 ≤ n ≤ 101');
      const recent=[];
      for(const row of rows){
        const n=read(row);
        let value=null;
        if(op==='smooth'){
          if(n===null||row.excluded)recent.length=0;
          else{
            recent.push(n);
            if(recent.length>step.window)recent.shift();
            if(recent.length===step.window)value=recent.reduce((s,x)=>s+x,0)/recent.length;
          }
        }else if(n!==null)value=n*step.scale+step.offset;
        if(value!==null&&!Number.isFinite(value))throw new RangeError('a·x+b');
        row.cells[names.length]=value;
      }
      names.push(step.name);
    }else throw new TypeError('Operation');
  }
  return {names,rows,settings};
}

// The generated local program reads only JSON as data. No imported strings
// are interpolated in the executable and no formula or package code is run.
export function processingScript() {
  return [
    '#!/usr/bin/env node',
    '// node personal-replay.mjs personal-report.json > table.json',
    "import {readFileSync} from 'node:fs';",
    numeric.toString(),replay.toString(),
    "const input=JSON.parse(readFileSync(process.argv[2],'utf8'));",
    "console.log(JSON.stringify(replay(input.experiment)));"
  ].join('\n');
}

export function tableCSV(rows) {
  const safe=cell=>{
    const s=String(cell??'');
    const prefix=(!Number.isFinite(numeric(s))&&/^[\s\uFEFF]*[=+\-@＝＋－＠]/.test(s))||/^[\t\r\n]/.test(s)?"'":'';
    return '"'+prefix+s.replaceAll('"','""')+'"';
  };
  return '\uFEFF'+rows.map(row=>row.map(safe).join(',')).join('\r\n');
}
