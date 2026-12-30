export function add(parent,tag,label,cls){
  const el=document.createElement(tag);
  if(label!=null)el.textContent=label;
  if(cls)el.className=cls;
  parent.append(el);
  return el;
}
export function button(parent,label,fn,cls){
  const el=add(parent,'button',label,cls);
  el.type='button';el.onclick=fn;return el;
}
export function choose(parent,title,options,value,change){
  const el=add(add(parent,'label',title),'select');
  for(const [key,name] of options)el.add(new Option(name,key));
  el.value=value;el.onchange=()=>change(el.value);
  return el;
}
export function download(name,body){
  const a=document.createElement('a');
  a.download=name;
  a.href=URL.createObjectURL(body instanceof Blob?body:new Blob([body],{type:'text/plain;charset=utf-8'}));
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
}
export const fmt=(v,k=5)=>Number.isFinite(v)?String(+v.toPrecision(k)):'—';
export function link(parent,label,url){
  const a=add(parent,'a',label);a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a;
}
