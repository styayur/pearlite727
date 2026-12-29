import {label} from './i18n.js';
import {element,button,control,select} from './guide-plot.js';
import {chartProbe} from './chart-probe.js';
import {say as prefix} from './phase-dictionary.js';

export const tr=s=>label(s,true);
export const fmt=(x,n=3)=>Number(x.toFixed(n)).toString();
export const slot=(parent,cls='')=>element(parent,'div','',cls);
export const row=parent=>slot(parent,'pg-controls');
export const say=(host,text)=>element(host,'p',text);
export const status=parent=>{
  const box=slot(parent,'lab-result');
  box.setAttribute('role','status');
  return box;
};
export function link(parent,id,title){
  const a=element(parent,'a',tr(title));
  a.dataset.chapter=id;
  a.href='#guide/'+id;
  return a;
}
export function action(parent,name,fn){
  return button(parent,tr(name),fn);
}
export function choice(parent,title,options,value,fn){
  return select(parent,tr(title),options.map(([id,name])=>[id,tr(name)]),value,fn);
}
export function slider(parent,title,min,max,step,value,fn,unit=''){
  const c=control(parent,tr(title),min,max,step,value,n=>{show(n);fn(n)});
  function show(n){c.update(n,fmt(n,5)+' '+unit)}
  show(value);
  return c.input;
}
export function drawing(parent,title,height=200,width=540){
  const canvas=element(parent,'canvas');
  canvas.width=width*2;canvas.height=height*2;
  canvas.setAttribute('role','img');
  canvas.setAttribute('aria-label',tr(title));
  const ctx=canvas.getContext('2d');
  ctx.scale(2,2);
  ctx.font='15px system-ui';
  ctx.lineWidth=1.6;
  return ctx;
}
export function line(g,x,y,u,v,color='#285747'){
  g.strokeStyle=color;
  g.beginPath();g.moveTo(x,y);g.lineTo(u,v);g.stroke();
}
export function circle(g,x,y,r,color,fill=false){
  g.beginPath();g.arc(x,y,r,0,Math.PI*2);
  if(fill){g.fillStyle=color;g.fill()}else {g.strokeStyle=color;g.stroke()}
}
export function plotLines(g,series,xlabel,ylabel,scope) {
  const points=series.flatMap(s=>s.points);
  const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);
  const minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys);
  const x=v=>66+440*(v-minX)/(maxX-minX||1),y=v=>158-124*(v-minY)/(maxY-minY||1);
  g.fillStyle='#233d35';
  line(g,66,25,66,158);line(g,66,158,512,158);
  g.fillText(ylabel,66,17);g.fillText(xlabel,240,187);
  for(const n of new Set([minX,maxX]))g.fillText(fmt(n,2),x(n)-18,178);
  for(const n of new Set([minY,maxY]))g.fillText(fmt(n,2),5,y(n)+4);
  const probes=[];
  for(const s of series){
    const color=s.color??'#286d5b';
    for(let j=0;j<s.points.length;j++){
      const [u,v]=s.points[j];
      if(j&&!s.scatter)line(g,x(s.points[j-1][0]),y(s.points[j-1][1]),x(u),y(v),color);
      if(s.points.length<20||s.scatter)circle(g,x(u),y(v),3,color,true);
    }
    const read=([u,v])=>{
      const a=fmt(u,5),b=fmt(v,3);
      if(scope==='stressCurve')return 'ε = '+a+' · σ = '+b+' MPa';
      if(scope==='solidCurve')return 'τ = '+a+' · fₛ = '+b+'%';
      if(scope==='steelCurve')return a+' s · '+b+' °C';
      return xlabel+' '+a+' · '+b+' '+ylabel;
    };
    const sample=pt=>[x(pt[0]),y(pt[1]),read(pt)];
    if(scope==='stressCurve'){
      for(const [i,key] of ['elastic','hardening','necking'].entries()){
        const [a,b]=s.points.slice(i,i+2);
        probes.push({name:prefix(key),points:[sample(a),sample(b)],
          interpolate:(_,w)=>read(a.map((v,j)=>v+(b[j]-v)*w))});
      }
    }else probes.push({points:s.points.map(sample),name:s.name??g.canvas.getAttribute('aria-label'),scatter:s.scatter});
  }
  if(scope)chartProbe(g.canvas,{series:probes,scope,
    source:scope==='steelCurve'?'Bloder et al. · BerndSchuscha / Zenodo v1.0 · CC BY 4.0':'Pearlite727 · praxis.js',
    url:scope==='steelCurve'?'https://doi.org/10.5281/zenodo.15487157':null});
}

// Keep state in the caller. Rebuild only on a structural or language change.
export function mountLab(host,render,dispose) {
  host.classList.add('pg-trial');
  host.dataset.localized='';
  const doc=host.ownerDocument;
  const controls=()=>[...host.querySelectorAll('input,select,button')];
  function build(){
    const previous=doc.activeElement;
    const focus=controls().indexOf(previous);
    host.replaceChildren();
    render(build);
    if(focus>=0){
      const nodes=controls();
      const target=nodes.find(n=>n.id&&n.id===previous.id)??nodes[focus];
      const next=nodes.slice(focus).find(n=>!n.disabled)??nodes.find(n=>!n.disabled);
      (target&&!target.disabled?target:next)?.focus({preventScroll:true});
    }
  }
  build();
  doc.addEventListener('pearlite-language',build);
  return ()=>{doc.removeEventListener('pearlite-language',build);dispose?.()};
}
