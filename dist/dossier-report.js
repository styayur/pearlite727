import dictionary from './dossier-text.json' with {type:'json'};
import library from './guide-atlas-references.json' with {type:'json'};
import {mode,pair} from './i18n.js';
import {simulate} from './engineering.js';
import {words} from './engineering-terms.js';
import {reportRun} from './engineering-report.js';
import {engineeringReferences} from './engineering-references.js';
import {checkRecord,notes} from './dossier.js';

export const tr=key=>pair(...dictionary.entries[key],true);
export const terms=key=>Object.hasOwn(words,key)?pair(...words[key],true):key;
export const mechanisms=Object.keys(dictionary.failures);
export const dimensions=['symptom','cause','evidence','theory','remedy'];
export const findings=ids=>[...new Set(ids)].map(id=>dictionary.failures[id].map(p=>pair(...p,true)));
const bibliography=new Map([...library,...engineeringReferences].map(r=>[r.id,r]));
const sources={plasticity:'plastic',brittle:'mechanics',fatigue:'fatigue',concentration:'mechanics',
  corrosion:'sea',wear:'bearing',crack:'asm-quench',distortion:'asm-quench',tolerance:'nist',
  interference:'iso',clearance:'expansion',casting:'sand-casting'};
export const reference=id=>bibliography.get(sources[id]);
const number=n=>Number.isFinite(n)?String(+n.toPrecision(8)):String(n);
const unit={carbon:'wt% C',massG:'g',sizeCm:'cm',temperatureC:'°C',temperT:'°C',carbonSkin:'wt% C',caseLeft:'mm'};
const value=v=>Array.isArray(v)?v.map(value).join(' → '):typeof v==='string'?terms(v):number(v);
const html=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const md=s=>html(s).replace(/([\\|*_\x60[\]()!])/g,'\\$1').replace(/\r?\n/g,'<br>');
const cell=s=>{
  const v=String(s);
  const literal=/^[\s\x00-\x1f]*[=+\-@＝＋－＠]/u.test(v)&&!Number.isFinite(Number(v))?"'"+v:v;
  return '"'+literal.replaceAll('"','""')+'"';
};
export function replay(record) {
  checkRecord(record);
  return simulate(record.id,record.params,record.source,record.model);
}
export function makeReport(record){
  const run=reportRun({...replay(record),time:record.time,serial:record.serial});
  const rows=[];
  const row=(group,key,v,u='')=>rows.push([tr(group),key,String(v),u]);
  row('title',tr('name'),run.title);
  row('title',tr('run'),record.serial);
  row('title',tr('time'),record.time);
  row('title',tr('model'),run.model);
  row('title',tr('identity'),run.workpieceId);
  row('title',tr('seed'),run.seed);
  row('title',tr('source'),tr(record.committed?'commit':'trial'));
  row('title',tr('limits'),tr('safety'));
  for(const key of notes)row('writeup',tr(key),record.memo[key]||'—');
  for(const [k,v] of Object.entries(run.initial))if(v!=null)row('initial',terms(k),value(v),unit[k]);
  for(const [k,v] of Object.entries(run.params))row('inputs',run.labels[k],value(v),run.units[k]);
  run.steps.forEach((s,i)=>row('steps',String(i+1),s.description));
  for(const [k,v] of Object.entries(run.results))row('results',run.labels[k],number(v),run.units[k]);
  for(const [x,y] of run.trace)row('results','σ (ε = '+number(x)+')',number(y),'MPa');
  for(const key of ['observations','formulas','limitations']) {
    const group={observations:'facts',formulas:'formulas',limitations:'limits'}[key];
    run[key].forEach((s,i)=>row(group,String(i+1),s));
  }
  for(const [name,...evidence] of findings(run.failures))
    evidence.forEach((v,i)=>row('hypotheses',name+' · '+tr(dimensions[i]),v));
  const refs=new Set([...run.sources,...run.failures.map(id=>reference(id).url)]);
  for(const url of refs) {
    const ref=[...bibliography.values()].find(r=>r.url===url);
    row('references',ref?.title??'URL',url);
  }
  const columns=['group','metric','value','unit'].map(tr);
  return {schema:'pearlite-report-1',language:mode,record,run,columns,rows};
}

// Reports are always regenerated from validated inputs. The only embedded SVG
// comes from the local drawing functions. Text fields never become markup.
export function exportReport(record,format) {
  const report=makeReport(record);
  const {run,columns,rows}=report;
  const table=[columns,...rows];
  const title=tr('title')+' · '+run.title+' #'+record.serial;
  const metadata=html(JSON.stringify({schema:report.schema,columns,rows}));
  const svg=run.svg.replace(/^<svg [^>]*>/,open=>open+'<title>'+html(title)+'</title><metadata>'+metadata+'</metadata>');
  if(format==='json')return JSON.stringify(report,null,2);
  if(format==='svg')return svg;
  if(format==='csv')return '\uFEFF'+table.map(r=>r.map(cell).join(',')).join('\r\n')+'\r\n';
  if(format==='md') {
    const line=r=>'| '+r.map(md).join(' | ')+' |';
    return ['# '+title,'',line(columns),'|---|---|---|---|',...rows.map(line),'',
      'ε → σ (MPa)','','    '+run.trace.map(([x,y])=>number(x)+' → '+number(y)).join('\n    '),''].join('\n');
  }
  if(format!=='html')throw RangeError('format');
  const line=(row,tag)=>'<tr>'+row.map(s=>'<'+tag+'>'+html(s)+'</'+tag+'>').join('')+'</tr>';
  return '<!doctype html><html lang="'+(mode==='en'?'en':'zh-CN')+'"><meta charset="utf-8">'+
    '<meta name="viewport" content="width=device-width,initial-scale=1"><title>'+html(title)+'</title>'+
    '<style>body{max-width:58rem;margin:2rem auto;padding:0 1rem;font:16px/1.56 system-ui;color:#26332e}'+
    'svg{display:block;width:min(100%,34rem);margin:auto}table{width:100%;border-collapse:collapse;table-layout:fixed}'+
    'td,th{white-space:pre-wrap;overflow-wrap:anywhere;text-align:left;vertical-align:top;border-bottom:1px solid #ccd5cf;padding:.4em}'+
    'th:nth-child(3){width:45%}th:last-child{width:12%}tr,svg{break-inside:avoid}h1{font-size:1.5rem}'+
    '@media print{body{font-size:10pt;margin:0}svg{width:90mm}}</style><h1>'+html(title)+'</h1>'+
    '<p>'+html(tr('safety'))+'</p>'+run.svg+'<table><thead>'+line(columns,'th')+
    '</thead><tbody>'+rows.map(r=>line(r,'td')).join('')+'</tbody></table></html>';
}
