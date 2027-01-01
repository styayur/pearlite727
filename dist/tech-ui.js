export function el(root,tag,value,cls){
  const node=document.createElement(tag);
  if(value!=null)node.textContent=value;
  if(cls)node.className=cls;
  root.append(node);return node;
}
export const row=p=>el(p,'div',null,'tech-actions');
export const grid=p=>el(p,'div',null,'tech-pair');
export const note=(p,s)=>el(p,'p',s,'tech-note');
export const fmt=(n,k=3)=>Number.isFinite(n)?String(+n.toFixed(k)):'—';
export function btn(p,id,title,click,primary=false){
  const b=el(p,'button',title,primary?'tech-main':'');
  b.type='button';b.dataset.action=id;b.onclick=click;return b;
}
export function choose(p,label,key,choices,selected,onchange){
  const s=el(el(p,'label',label),'select');s.dataset.field=key;
  for(const [val,title] of choices)s.add(new Option(title,val));
  s.value=selected;
  if(onchange)s.onchange=()=>onchange(s.value);
  return s;
}
export function field(p,label,key,value,type='number'){
  const i=el(el(p,'label',label),'input');i.type=type;i.value=value;i.dataset.field=key;
  if(type==='number')i.step='any';else i.maxLength=90;
  return i;
}
export function table(p,head,wide=false){
  const host=wide?el(p,'div',null,'tech-scroll'):p;
  if(wide){host.tabIndex=0;host.setAttribute('role','region');host.setAttribute('aria-label',head.join(' · '))}
  const a=el(host,'table'),r=el(el(a,'thead'),'tr');
  for(const title of head)el(r,'th',title).scope='col';
  const body=el(a,'tbody');
  return (...args)=>{const tr=el(body,'tr');return args.map(v=>el(tr,'td',v??'—'))};
}
export function fold(p,title,open=false){
  const d=el(p,'details');d.open=open;el(d,'summary',title);return d;
}
export function link(p,title,href){
  const a=el(p,'a',title);a.href=href;a.target='_blank';a.rel='noopener';return a;
}
// This endpoint only downloads files. A caller or imported Blob must never
// choose an executable document type for a same-origin object URL.
export function attachment(data){
  return new Blob([typeof data==='string'?new TextEncoder().encode(data):data],
    {type:'application/octet-stream'});
}
export function download(filename,data){
  const a=document.createElement('a'),url=URL.createObjectURL(attachment(data));
  a.download=filename.replace(/[\x00-\x1f\x7f\\/]/g,'_');
  a.href=url;
  try{a.click()}finally{setTimeout(()=>URL.revokeObjectURL(url),30000)}
}
export function svg(root,w,h,label){
  const make=(tag,attrs={},text)=>{
    const n=document.createElementNS('http://www.w3.org/2000/svg',tag);
    for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));
    if(text!=null)n.textContent=text;return n;
  };
  const v=make('svg',{viewBox:'0 0 '+w+' '+h,class:'tech-plate',role:'img','aria-label':label});
  root.append(v);
  return (tag,attrs,text)=>{const n=make(tag,attrs,text);v.append(n);return n};
}
