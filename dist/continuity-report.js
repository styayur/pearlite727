import library from './continuity-research.json' with {type:'json'};
import {mode} from './i18n.js';
import {fmt} from './lab-ui.js';
import {statusOf,stillFits,version} from './continuity-model.js';
import {name,t,warn,units,modelLimit} from './continuity-terms.js';
import {diagram,escape,legend} from './continuity-section.js';

const value=(key,v)=>key==='kind'||key==='tool'?name(v):typeof v==='number'?fmt(v,5)+(units[key]?' '+units[key]:''):String(v);
const describeObject=obj=>Object.entries(obj).filter(([k])=>k!=='op').map(([key,v])=>key==='mate'?
  name('assembly')+' '+v.id+' · Ø '+fmt(v.d0)+' → '+fmt(v.d1)+' mm · '+name('length')+' '+v.length+' mm':
  name(key)+' '+value(key,v)).join(' · ');
export function describeReading(r){
  if(!r)return '';
  const items=[name(r.tool),r.station+'%',r.temperature+' °C',name('measured')+' '+fmt(r.actual,6)+' mm'];
  if(r.indications)items.push(name('toolStep')+' '+fmt(r.step*1000)+' µm',r.indications.map(x=>fmt(x,5)).join(', ')+' mm',
    name('corrected')+' '+fmt(r.corrected,6)+' mm',name('error')+' '+fmt(r.error)+' µm',
    'uA '+fmt(r.uA)+' · uB '+fmt(r.uB)+' · uT '+fmt(r.uT)+' · uc '+fmt(r.uc)+' µm','#'+r.seed);
  else items.push('GO '+(r.go?'✓':'×'),'NO-GO '+(r.noGo?'✓':'×'));
  items.push(name(r.pass?'pass':'fail'));
  if(r.invalidatedAt)items.push(name('stale')+' #'+r.invalidatedAt);
  return items.join(' · ');
}
export const metrics=[
  ['coldGap','clearance','µm'],['hotGap','running','µm'],['tau','tau','MPa'],['pressure','pressure','MPa'],
  ['velocity','velocity','m/s'],['friction','friction','N'],['power','power','W']
];
export function describeService(row){
  if(!row)return '';
  return [...metrics.filter(([key])=>key in row).map(([key,label,unit])=>name(label)+' '+fmt(row[key],4)+' '+unit),
    ...(row.contact?[name(row.contact)]:[]),name(row.pass?'pass':'fail'),...row.problems.map(warn)].join(' · ');
}
export function report(item,scene){
  const state=statusOf(item),log=item.fabrication;
  const title=name('record')+' · '+item.id+' · '+name(log.plan.kind);
  const rows=[[name('lineage'),[...(item.lineage??[]),item.id].join(' → ')],
    [name('material'),name(item.recipe.id)+(item.recipe.carbon==null?'':' · '+item.recipe.carbon+' wt% C')+
      ' · ρ '+fmt(state.density)+' g/cm³ · α '+state.alpha+' µm/(m·K)'],
    [name('target'),describeObject(log.plan)],
    [name('stock'),fmt(state.initial.grams,6)+' g'],
    [name('mass'),fmt(state.grams,6)+' g · '+name('chips')+' '+fmt(state.frames.at(-1).scrap,6)+' g']];
  if(log.branch)rows.push([t('分支节点','Branch point'),log.branch.id+' #'+log.branch.step]);
  if(state.fit&&!stillFits(scene,state.fit))rows.push([name('assembly'),warn('changed')]);
  for(const f of state.frames){
    const cmd=log.steps[f.step-1],label='#'+f.step+' '+name(f.op);
    const details=[describeObject(cmd),f.peak?f.peak+' °C → '+f.temperature+' °C':'',name(f.structure),
      name('actual')+' '+fmt(f.geometry.d0)+' → '+fmt(f.geometry.d1)+' mm',
      name('mass')+' '+fmt(f.grams,6)+' g',name('chips')+' '+fmt(f.scrap,6)+' g',
      describeReading(f.reading),describeService(f.fit??f.service),...(f.diagnosis?.causes??[]).map(warn)];
    rows.push([label,details.filter(Boolean).join(' · ')]);
  }
  for(const c of state.chips)rows.push([name('chips')+' #'+c.step,fmt(c.grams,6)+' g'+
    (c.elements?' · Fe '+fmt(c.elements.iron,7)+' g · C '+fmt(c.elements.carbon,7)+' g':'')]);
  rows.push([version,modelLimit()]);
  for(const r of library.outputs)rows.push([t(...r.name)+' · L'+r.level,r.formula+' · '+t(...r.scope)+' · '+r.refs.join(', ')]);
  for(const r of library.sources)rows.push([r.id+' · '+r.title,r.url]);
  return {schema:'continuity-report-1',model:version,language:mode,id:item.id,title,rows,log,
    state:{...state,part:undefined},research:library};
}
export const formats={json:'application/json',csv:'text/csv',md:'text/markdown',html:'text/html',svg:'image/svg+xml'};
const cell=s=>'"'+(/^\s*[=+@\-]/.test(s)?"'":'')+s.replaceAll('"','""')+'"';
export function exportPart(item,scene,format){
  const data=report(item,scene),{title,rows,state}=data;
  if(format==='json')return JSON.stringify(data,null,2);
  if(format==='csv')return '\ufeff'+[[name('record'),title],...rows].map(row=>row.map(cell).join(',')).join('\r\n');
  if(format==='md')return '# '+title+'\n\n'+rows.map(([k,v])=>'**'+escape(k)+'**  \n'+escape(v)).join('\n\n');
  const svg=diagram(item,state,state.inspection?.station??50);
  if(format==='html')return '<!doctype html><html lang="'+(mode==='en'?'en':'zh')+'"><meta charset="utf-8">'+
    '<meta name="viewport" content="width=device-width, initial-scale=1"><title>'+escape(title)+'</title>'+
    '<style>body{max-width:860px;margin:auto;padding:20px;font:16px/1.5 sans-serif;color:#243632}svg{width:460px;max-width:100%}'+
    'h1{font-size:1.4em}table{border-collapse:collapse;table-layout:fixed;width:100%}th{width:26%}th,td{padding:8px;text-align:left;vertical-align:top;border-top:1px solid #bccbc2;overflow-wrap:anywhere}tr{break-inside:avoid}</style>'+
    '<body><h1>'+escape(title)+'</h1>'+svg+'<p>'+escape(legend(state))+'</p><table>'+rows.map(([k,v])=>'<tr><th scope="row">'+
      escape(k)+'</th><td>'+escape(v)+'</td></tr>').join('')+'</table></body></html>';
  if(format==='svg'){
    // Keep an accessible text description and all numeric rows in the file.
    return svg.replace('<title>','<desc>'+escape(rows.map(r=>r.join(' · ')).join('\n'))+'</desc><title>');
  }
  throw new TypeError('format');
}
