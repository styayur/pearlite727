import {pair} from './i18n.js';

export function fmt(x,digits=3) {
  if(!Number.isFinite(x))return '—';
  const abs=Math.abs(x);
  if(abs>=1e6||abs>0&&abs<.5*10**-digits)return x.toExponential(digits);
  return String(Number(x.toFixed(digits)));
}
const scale={
  K:['temperature',1], '°C':['temperature',1,273.15],
  m:['length',1],mm:['length',1e-3],'µm':['length',1e-6],nm:['length',1e-9],
  kg:['mass',1],g:['mass',.001],s:['time',1],min:['time',60],h:['time',3600],
  Pa:['stress',1],MPa:['stress',1e6],GPa:['stress',1e9],
  'J/mol':['energy',1],'kJ/mol':['energy',1e3],
  'mol/mol':['mole',1],'mol%':['mole',.01],'kg/kg':['massRatio',1],'wt%':['massRatio',.01]
};
export function unit(value,from,to) {
  if(!Number.isFinite(value)||!Object.hasOwn(scale,from)||!Object.hasOwn(scale,to))
    throw new TypeError('Invalid quantity');
  const [kind,f,offset=0]=scale[from],[target,d,base=0]=scale[to];
  const si=value*f+offset;
  if(kind!==target||!Number.isFinite(si)||(kind==='temperature'&&si<0)||!Number.isFinite((si-base)/d))
    throw new RangeError('Incompatible units or magnitude');
  return (si-base)/d;
}

export function element(tag,text,cls) {
  const el=document.createElement(tag);
  if(text!=null)el.textContent=text;
  if(cls)el.className=cls;
  return el;
}
export function chapterLink(target,zh,en) {
  const a=element('a',pair(zh,en));
  a.href='#guide/'+target;
  a.dataset.chapter=target.split('/')[0];
  a.dataset.target=target;
  return a;
}
export function saveFile(filename,content,mime='text/plain') {
  const a=element('a'),href=URL.createObjectURL(new Blob([content],{type:mime+';charset=utf-8'}));
  a.download=filename;
  a.href=href;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(()=>URL.revokeObjectURL(href),1000);
}

const levels=[['视觉示意','Illustration'],['定性规律','Qualitative trend'],
  ['理论计算','Theoretical calculation'],['限定条件标定','Calibrated in scope'],
  ['独立数据验证','Independently validated']];
export function confidence(level,zh,en) {
  if(!Number.isInteger(level)||!levels[level])throw new RangeError('Unknown evidence level');
  const el=element('small','L'+level+' · '+pair(...levels[level])+(zh?' · '+pair(zh,en):''),'ep-level');
  el.dataset.level=String(level);
  return el;
}
export function explain({level,formula,inputs,scope,source,href,validation,repeat}) {
  const details=element('details',null,'ep-explain');
  const title=element('summary',pair('如何得到这个结果','How this result was obtained')+' · ');
  title.append(confidence(level));
  const rows=element('dl');
  details.append(title,rows);
  for(const [zh,en,value] of [['关系式','Relation',formula],['输入','Inputs',inputs],['条件与局限','Conditions and limits',scope],
    ['依据','Source',source],['验证','Validation',validation],['复现','Reproduce',repeat]]){
    if(value==null||value==='')continue;
    const dd=element('dd');
    if(en==='Source'&&href&&/^https:\/\//.test(href)){
      const a=element('a',value);
      a.href=href;a.target='_blank';a.rel='noopener noreferrer';
      dd.append(a);
    } else dd.append(value);
    rows.append(element('dt',pair(zh,en)),dd);
  }
  details.append(chapterLink('validation','查看分级与证据','Inspect evidence levels'));
  return details;
}

// A temporarily blank number is an edit, not a command to use zero.
export function numeric({key,name,min,max,step,value,units='',onInput}) {
  const root=element('div',null,'ep-number');
  const label=element('label',name+(units?' · '+units:''));
  const field=element('input'),slider=element('input'),error=element('small');
  error.setAttribute('role','alert');error.hidden=true;
  for(const [input,type] of [[field,'number'],[slider,'range']]){
    Object.assign(input,{type,min,max,step,value});
    input.dataset.input=key;
    input.setAttribute('aria-label',label.textContent);
  }
  label.append(field);root.append(label,slider,error);
  const set=v=>{field.value=slider.value=String(v);error.hidden=true;field.removeAttribute('aria-invalid')};
  for(const input of [field,slider])input.oninput=()=>{
    const n=input.valueAsNumber;
    if(!Number.isFinite(n)||!input.validity.valid||n<min||n>max){
      field.setAttribute('aria-invalid','true');
      error.hidden=false;
      error.textContent=pair('保留上一次结果。范围 ','Previous result retained. Range ')+min+' – '+max+
        ' '+units+pair('，步长 ',' · Step ')+step;
      return;
    }
    if(input===slider)set(n);
    else {slider.value=String(n);error.hidden=true;field.removeAttribute('aria-invalid')}
    onInput(n);
  };
  return {root,field,slider,set};
}

// Bounded A/B snapshots contain model inputs only. Views own their lifetime.
export function comparison(initial=null) {
  let saved=initial==null?null:structuredClone(initial);
  return {pin(value){saved=structuredClone(value)},clear(){saved=null},read(){return structuredClone(saved)}};
}
