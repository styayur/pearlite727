import {tableCSV} from './personal-table.js';
import {express} from './personal-math.js';
import {fmt,serialize} from './personal-chart.js';
import {templates} from './personal-model.js';

export const sources={
  measured:['实测（用户声明）','Measurement (user statement)'],
  manual:['用户录入','User entry'],public:['公开数据','Public data'],simulation:['模拟练习','Simulation']
};
export const sections={
  title:['实验名称','Experiment'],purpose:['实验目的','Objective'],principle:['实验原理','Theory'],
  materials:['仪器与材料','Apparatus and specimens'],procedure:['实验步骤','Procedure'],
  observations:['现象分析','Observations'],errors:['误差与影响因素','Sources of error'],
  uncertainty:['不确定度','Uncertainty'],conclusion:['结论','Conclusion'],questions:['思考题','Questions'],
  references:['参考文献','References']
};
export const references=[
  'NIST/SEMATECH. Confidence limits for the mean. https://www.itl.nist.gov/div898/handbook/eda/section3/eda352.htm',
  'NIST. Combining uncertainty components. https://physics.nist.gov/cuu/Uncertainty/combination.html',
  'D. Roylance. Transformation of Stresses and Strains. https://web.mit.edu/course/3/3.11/www/modules/trans.pdf'
];

export function summary(result,settings,t,warnings=[]) {
  const {points,values,stats,fit,invalid,excluded,axes}=result;
  const info=[...warnings,axes.join(' · '),
    t('有效行数','Used rows')+' '+points.length,
    t('无效原行','Invalid source rows')+' '+(invalid.join(', ')||'—'),
    t('手动排除原行','Manually excluded rows')+' '+(excluded.join(', ')||'—')];
  if(!stats)return info.join('\n');
  for(const [name,value] of Object.entries(values))info.push(name+' = '+fmt(value,10));
  if(fit&&(settings.showFit||settings.kind==='residual')){
    info.push('ŷ = '+fmt(fit.slope,10)+' x + ('+fmt(fit.intercept,10)+') · n = '+fit.n+
      ' · ['+fmt(fit.lo)+', '+fmt(fit.hi)+'] · RMSE '+fmt(fit.rmse)+' · R² '+fmt(fit.r2));
  }
  if(settings.params.repeats){
    info.push(t('重复测量','Repeated measurements')+' · '+axes[1]+' = '+express(stats),
      t('均值的 95% t 区间仅计重复性，假设独立近似正态。','95% t interval for the mean assumes independent normal repeats and excludes type B.'),
      'u² = uₐ² + uᵦ² + 2ρuₐuᵦ · U = ku · k ≠ P');
    info.push(Object.entries(stats).map(([key,value])=>key+' = '+fmt(value,10)).join('\n'));
  }
  return info.join('\n');
}

function processed({points,axes,extra},settings) {
  const table=[['#',...axes]];
  const rosette=settings.template==='rosette';
  const trueCurve=settings.template==='tension'&&extra.length?new Map(extra.map(p=>[p.id,p])):null;
  if(trueCurve)table[0].push('ln(1+ε)','σ(1+ε) (MPa)');
  if(rosette)table[0].push('εx (µε)','εy (µε)','γxy (µε)','ε1 (µε)','ε2 (µε)','θ (°)','σ2 (MPa)');
  for(const {id,x,y,mohr} of points){
    const line=[id,x,y];
    if(trueCurve)line.push(trueCurve.get(id)?.x,trueCurve.get(id)?.y);
    if(rosette)line.push(mohr.ex,mohr.ey,mohr.gxy,mohr.e1,mohr.e2,mohr.angle,mohr.s2);
    table.push(line);
  }
  return table;
}

function escape(s) {
  return String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
}

export function exportReport(kind,{experiment,table,result,svg,warnings,t}) {
  const {settings,rows,names}=table,{template}=settings;
  const spec=templates[template],notes=experiment.report;
  const title=notes.title||t(...spec.title);
  const headers=['#',...names,t('排除','Excluded')];
  const cited=rows=>tableCSV(experiment.catalogue?[...rows,
    ['# Source',experiment.source,experiment.license,'Pearlite727 0.16.1 · '+kind]]:rows);
  if(kind==='csv')return cited([headers,...rows.map(r=>[r.id,...Array.from(names,(_,i)=>r.cells[i]),r.excluded?1:0])]);
  if(kind==='raw')return cited(experiment.raw);
  if(kind==='values')return cited(processed(result,settings));
  const figure=svg?serialize(svg):'';
  if(kind==='json')return JSON.stringify({experiment,settings,result,warnings,figure,
    method:{formula:spec.formula,scope:t(...spec.scope),references}},null,2);
  const blocks=[];
  const add=(name,value)=>blocks.push([name,String(value||'—')]);
  const automatic={
    title,principle:spec.formula+'\n'+t(...spec.scope),references:references.join('\n')
  };
  add(t('来源与条件','Provenance and conditions'),[
    'Pearlite727 v0.16.1 · '+experiment.model+' · '+experiment.id+' · '+experiment.created,
    t(...sources[experiment.origin])+' · '+experiment.source,
    experiment.license||t('再分发权限未核准。','Redistribution permission not established.'),
    'SHA-256 '+(experiment.sha256||'—'),
    t('L2 理论计算。结果依赖输入、仪器和假设。','L2 theoretical calculation. Results depend on inputs, instruments and assumptions.'),
    JSON.stringify(settings,null,2)
  ].join('\n'));
  for(const [key,label] of Object.entries(sections)){
    add(t(...label),[automatic[key],notes[key]].filter(Boolean).join('\n'));
    if(key==='procedure'){
      const active=experiment.steps.slice(0,experiment.cursor);
      add(t('过程记录','Operation log'),active.map(s=>JSON.stringify(s)).join('\n'));
      add(t('数据处理','Analysis'),summary(result,settings,t,warnings));
    }
  }
  add(t('原始数据（CSV 安全转义）','Raw data (escaped for CSV)'),tableCSV(experiment.raw));
  add(t('计算值','Calculated values'),tableCSV(processed(result,settings)));
  if(kind==='md'){
    // Indent every imported line. It remains plain Markdown code even if it
    // contains fence delimiters, HTML or untrusted link destinations.
    return blocks.map(([name,value])=>'## '+name+'\n\n    '+value.replace(/\r\n?|\n/g,'\n    ')).join('\n\n')+'\n';
  }
  return '<!doctype html><html lang="'+(t('zh','en')==='en'?'en':'zh-CN')+'"><meta charset="utf-8">'+
    '<meta name="viewport" content="width=device-width,initial-scale=1"><title>'+escape(title)+'</title>'+
    '<style>body{margin:auto;padding:1em;max-width:65em;font:15px/1.5 system-ui;color:#243632}'+
    'svg{display:block;width:100%;max-width:50em;height:auto;break-inside:avoid}h2{font-size:1.15em;break-after:avoid}'+
    'pre{font:inherit;white-space:pre-wrap;overflow-wrap:anywhere;font-variant-numeric:tabular-nums}'+
    '@media print{body{font-size:10pt}pre{font-size:9pt}}</style><h1>'+escape(title)+'</h1>'+
    figure+blocks.map(([name,value])=>'<h2>'+escape(name)+'</h2><pre>'+escape(value)+'</pre>').join('')+'</html>';
}

export function printReport(html) {
  const frame=document.createElement('iframe');
  frame.title='PDF';
  Object.assign(frame.style,{position:'fixed',width:'1px',height:'1px',bottom:'0',border:'0'});
  frame.onload=()=>{
    frame.contentWindow.addEventListener('afterprint',()=>frame.remove(),{once:true});
    frame.contentWindow.print();
  };
  frame.srcdoc=html;
  document.body.append(frame);
  return ()=>frame.remove();
}
