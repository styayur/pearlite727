import registry from './dataset-registry.json' with {type:'json'};
export {registry};

const paperCitation=r=>r.authors.join(', ')+' ('+r.year+'). '+r.title+'. '+r.edition+'. '+(r.doi??r.url);
export function citations(r,format){
  if(format==='bib')return '@dataset{empiria-'+r.id+',\n  author={'+r.authors.join(' and ')+'},\n  title={'+r.title+
    '},\n  year={'+r.year+'},\n  url={'+r.url+'},\n  note={'+r.edition+'}'+(r.doi?',\n  doi={'+r.doi+'}':'')+'\n}\n';
  if(format==='ris')return ['TY  - DATA',...r.authors.map(a=>'AU  - '+a),'TI  - '+r.title,'PY  - '+r.year,
    'UR  - '+r.url,...(r.doi?['DO  - '+r.doi]:[]),'ER  - ',''].join('\r\n');
  return paperCitation(r);
}
// The registry is read-only. Each searchable field is normalized at most
// once per record. Empty filters avoid constructing the index altogether.
const searchable=new WeakMap();
const normalize=s=>s.normalize('NFKC').toLowerCase();
function match(r,key,s){
  if(!s)return true;
  let fields=searchable.get(r);
  if(!fields)searchable.set(r,fields={});
  return (fields[key]??=normalize(JSON.stringify(key==='all'?r:r.condition))).includes(s);
}
export function filterRecords({search='',material='',type='',provider='',temperature='',condition=''}){
  const text=normalize(search.trim()),term=normalize(condition.trim());
  return registry.filter(r=>(!material||r.material===material)&&(!type||r.id===type)&&(!provider||r.provider===provider)
    &&match(r,'condition',term)&&match(r,'all',text)&&(temperature===''||r.temperature&&+temperature>=r.temperature[0]&&+temperature<=r.temperature[1]));
}
export async function observations(id,retry=false){
  if(id==='tension'){
    const {default:{rows}}=await (retry?import('./nist-tension.json?retry',{with:{type:'json'}}):import('./nist-tension.json',{with:{type:'json'}}));
    return rows;
  }
  if(id==='impact')return (await (retry?import('./charpy-data.json?retry',{with:{type:'json'}}):import('./charpy-data.json',{with:{type:'json'}}))).default.rows;
  if(id==='ttt'){
    const {holdCurves}=await (retry?import('./kinetics-data.js?retry'):import('./kinetics-data.js'));
    return [['t (s)','f (1)','T (°C)'],...holdCurves.flatMap(c=>Array.from({length:c.points.length/2},
      (_,i)=>[c.points[2*i],c.points[2*i+1],c.temperature]))];
  }
  if(!['thermal','fatigue','corrosion','hardness','cooling'].includes(id))return [];
  const {data,experiments}=await (retry?import('./evidence.js?retry'):import('./evidence.js'));
  if(id==='thermal')return [['Tmid (°C)','α (µm/(m·K))','ID','Interval'],...experiments().thermal.results.map(r=>[r.x,r.y,r.id,r.window])];
  if(id==='hardness')return [['d (µm)','HV 1','ID','i'],...experiments().hardness.map(r=>[r.d,r.y,r.id,r.n])];
  if(id==='cooling')return [['T (°C)','ΔL (µm)','K/s','t (s)'],...Object.entries(data.cooling).flatMap(([rate,r])=>r.samples.map(([time,temp,l])=>[temp,l,rate,time]))];
  return [['σa (MPa)','N (cycles)','ID','σmax (MPa)'],...data.fatigue.filter(r=>(r[4]==='shift')===(id==='corrosion')).map(r=>[r[2],r[3],r[0],r[1]])];
}
export function labInput(r,rows){
  const tension=r.id==='tension';
  return {catalogue:r.id,source:paperCitation(r)+' · '+r.process,license:r.license,template:tension?'tension':'measure',sha256:r.sha256,rows,
    params:tension?{mode:'gauge',A0:2.55*1.53,L0:3,Lu:null,fitMin:.0004,fitMax:.002}:{}};
}
