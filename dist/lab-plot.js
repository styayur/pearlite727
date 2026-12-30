import {chartHit} from './chart-probe.js';
import {placeTooltip} from './chart-position.js';
import {element,fmt} from './lab-ui.js';
import {pair} from './i18n.js';

const NS='http://www.w3.org/2000/svg';
const W=376,H=253,L=56,B=215,R=360,T=20;
function shape(tag,attrs,text) {
  const s=document.createElementNS(NS,tag);
  for(const [k,v] of Object.entries(attrs))s.setAttribute(k,v);
  if(text)s.textContent=text;
  return s;
}
const clamp=(n,min,max)=>Math.min(max,Math.max(min,n));

// A fixed projection keeps inverse picks, overlays and line geometry in the
// same coordinate space, including a horizontally compressed touch viewport.
export function plot(title,commit) {
  const root=element('div',null,'ep-chart');
  const heading=element('strong',title);
  const wrap=element('div',null,'ep-surface');
  const tip=element('span',null,'ep-tooltip');
  tip.hidden=true;
  tip.setAttribute('aria-hidden','true');
  const svg=shape('svg',{viewBox:'0 0 '+W+' '+H,role:'img','aria-label':title});
  const legend=element('div',null,'ep-key');
  const cursor=shape('g',{'aria-hidden':true});
  root.append(heading,wrap,legend);
  wrap.append(svg,tip);
  let spec,points,xy,selection,drag,frame;
  function draw(options) {
    const {x:[xmin,xmax],y:[ymin,ymax],xticks,yticks,xlabel,ylabel,series}=options;
    spec=options;
    const px=x=>L+(x-xmin)/(xmax-xmin)*(R-L);
    const py=y=>B-(y-ymin)/(ymax-ymin)*(B-T);
    const axis=shape('g',{class:'ep-grid'});
    axis.append(shape('text',{x:L,y:16},ylabel),shape('text',{x:R,y:H-5,'text-anchor':'end'},xlabel));
    for(const x of xticks){
      const label=fmt(x,3),edge=px(x)>R-8&&label.length>=4;
      // Keep the terminal decimal label inside the SVG at narrow widths.
      axis.append(shape('path',{d:'M'+px(x)+' '+T+'V'+B}),
        shape('text',{x:edge?W-3:px(x),y:B+16,'text-anchor':edge?'end':'middle'},label));
    }
    for(const y of yticks)axis.append(shape('path',{d:'M'+L+' '+py(y)+'H'+R}),
      shape('text',{x:L-6,y:py(y)+4,'text-anchor':'end'},fmt(y,2)));
    const lines=shape('g',{fill:'none'});
    points=series.map(({data,style='main',scatter=false,name})=>{
      const pts=data.map(([x,y])=>[px(x),py(y)]);
      const line=shape('g',{class:'ep-line '+style});
      if(!scatter)line.append(shape('polyline',{points:pts.map(p=>p.join(',')).join(' ')}));
      else for(const [cx,cy] of pts)line.append(style==='aux'?
        shape('rect',{x:cx-3,y:cy-3,width:6,height:6}):style==='alt'?
        shape('path',{d:'M'+(cx-4)+' '+cy+'h8M'+cx+' '+(cy-4)+'v8'}):
        shape('circle',{cx,cy,r:3}));
      if(scatter)line.classList.add('ep-samples');
      lines.append(line);
      return {points:pts,scatter,name,line};
    });
    legend.replaceChildren(...series.filter(s=>s.name).map(s=>element('span',s.name,'ep-key-'+(s.style||'main')+(s.scatter?' ep-sample-key':''))));
    svg.replaceChildren(axis,lines,cursor);
    xy={px,py,read:(x,y)=>[xmin+clamp((x-L)/(R-L),0,1)*(xmax-xmin),
      ymin+clamp((B-y)/(B-T),0,1)*(ymax-ymin)]};
    clear();
  }
  function mark(x,y,others=[]) {
    selection=[xy.px(x),xy.py(y)];
    const [cx,cy]=selection;
    cursor.replaceChildren(shape('path',{d:'M'+cx+' '+T+'V'+B,class:'ep-hair'}),
      ...others.map(([a,b])=>shape('rect',{x:xy.px(a)-3.5,y:xy.py(b)-3.5,width:7,height:7,class:'ep-stop'})),
      shape('circle',{cx,cy,r:5,class:'ep-point'}));
  }
  function clear(){
    cancelAnimationFrame(frame);frame=0;
    tip.hidden=true;
    points?.forEach(s=>s.line.classList.remove('ep-hot'));
  }
  function pick(event,apply) {
    const matrix=svg.getScreenCTM();
    if(!matrix||!spec)return;
    const point=new DOMPoint(event.clientX,event.clientY).matrixTransform(matrix.inverse());
    const {x,y}=point;
    const [u,v]=xy.read(x,y);
    if(apply){clear();commit?.(u,v);return}
    if(x<L||x>R||y<T||y>B){clear();return}
    const candidates=[];
    for(const s of points) {
      const hit=chartHit([s],x,y,matrix.a,matrix.d,9);
      s.line.classList.toggle('ep-hot',!!hit);
      if(hit&&s.name)candidates.push({name:s.name,...hit});
    }
    const hits=candidates.sort((a,b)=>a.d-b.d);
    const anchor=selection&&new DOMPoint(...selection).matrixTransform(matrix);
    const box=svg.getBoundingClientRect();
    const names=hits.map(h=>h.name).join(' / ');
    tip.textContent=(names?names+' · ':'')+spec.preview(u,v,hits[0]);
    tip.hidden=false;
    placeTooltip(tip,svg,event.clientX-box.left,event.clientY-box.top,
      anchor&&[anchor.x-box.left,anchor.y-box.top]);
  }
  if(commit)svg.classList.add('ep-draggable');
  svg.onpointerdown=e=>{
    if(!commit||e.button!==0||!e.isPrimary)return;
    drag=e.pointerId;
    svg.setPointerCapture(drag);
    clear();
  };
  svg.onpointermove=e=>{
    if(e.pointerType!=='mouse'&&drag!==e.pointerId)return;
    cancelAnimationFrame(frame);
    frame=requestAnimationFrame(()=>pick(e,drag===e.pointerId));
  };
  svg.onpointerup=e=>{
    if(drag===e.pointerId){drag=null;pick(e,true)}
  };
  svg.onpointerleave=clear;
  svg.onpointercancel=()=>{drag=null;clear()};
  const escape=e=>{
    if(e.key==='Escape'&&!tip.hidden){
      e.preventDefault();
      clear();
    }
  };
  document.addEventListener('keydown',escape,true);
  return {root,draw,mark,dispose(){clear();document.removeEventListener('keydown',escape,true)}};
}
