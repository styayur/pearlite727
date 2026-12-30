import {say} from './phase-dictionary.js';
import {placeTooltip} from './chart-position.js';

// Each series owns its projected chart coordinates and its readout, including
// units. Never infer values from RGB or apply a linear inverse to a log axis.
// A discrete trace picks a stored sample even between two displayed points.
export function chartHit(series,px,py,sx=1,sy=1,radius=12){
  let best;
  for(const [row,curve] of series.entries()){
    const {points}=curve;
    for(let i=0;i<points.length;i++){
      const [x,y]=points[i],[a,b]=i&&!curve.scatter?points[i-1]:points[i];
      const dx=(x-a)*sx,dy=(y-b)*sy,ux=(px-a)*sx,uy=(py-b)*sy;
      const f=Math.max(0,Math.min(1,(ux*dx+uy*dy)/(dx*dx+dy*dy||1)));
      const d=(ux-f*dx)**2+(uy-f*dy)**2;
      if(d>radius*radius||best&&d>=best.d)continue;
      const index=f>.5||!i||curve.scatter?i:i-1;
      best={row,index,d};
      if(curve.interpolate&&i&&f>0&&f<1){
        best.point=[a+(x-a)*f,b+(y-b)*f,curve.interpolate(i-1,f)];
      }
    }
  }
  return best;
}

const owners=new WeakMap();
const dismissers=new WeakMap();
const observed=new WeakSet();
// A pointer-only reading can appear while focus is outside the figure.
// Use one listener per document and never save references to retired charts.
function dismissActive(e){
  if(e.key!=='Escape'||e.isComposing||e.defaultPrevented)return;
  const marks=e.currentTarget.querySelectorAll('.chart-figure .chart-tip:not([hidden])');
  for(const mark of marks){
    if(!mark.getClientRects().length||mark.closest('.pg-browsing'))continue;
    e.preventDefault(); e.stopPropagation();
    dismissers.get(mark)?.();
  }
}
function dismissOnEscape(tip,clear){
  const doc=tip.ownerDocument;
  dismissers.set(tip,clear);
  if(!observed.has(doc)){
    doc.addEventListener('keydown',dismissActive,true);
    observed.add(doc);
  }
}

// A transient preview has no effect on the linked range input. A tap, drag
// or keyboard change of that input explicitly replaces the retained reading.
export function modelProbe(svg,selected,read,commit){
  const host=svg.parentElement,doc=svg.ownerDocument;
  host.classList.add('chart-figure');
  const tip=doc.createElement('div'),mark=doc.createElement('span');
  tip.className='chart-tip';
  mark.className='chart-marker';
  for(const el of [tip,mark]){
    el.hidden=true;
    el.setAttribute('aria-hidden','true');
    host.append(el);
  }
  const clear=()=>{tip.hidden=mark.hidden=true};
  dismissOnEscape(tip,clear);
  let drag;
  function pick(e,apply){
    const matrix=svg.getScreenCTM();
    if(!matrix)return;
    const point=new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse());
    const sample=read(point.x);
    if(apply){clear();commit(sample.value);return}
    const anchor=new DOMPoint(sample.x,sample.y).matrixTransform(matrix);
    const box=svg.getBoundingClientRect(),parent=host.getBoundingClientRect();
    const locked=selected.getBoundingClientRect();
    if(tip.textContent!==sample.text)tip.textContent=sample.text;
    tip.hidden=mark.hidden=false;
    mark.style.transform='translate('+(anchor.x-parent.left)+'px,'+(anchor.y-parent.top)+'px)';
    placeTooltip(tip,svg,anchor.x-box.left,anchor.y-box.top,
      [locked.left+locked.width/2-box.left,locked.top+locked.height/2-box.top]);
  }
  svg.addEventListener('pointerdown',e=>{
    if(e.button===0&&e.isPrimary)drag=[e.clientX,e.clientY,e.pointerId];
  });
  svg.addEventListener('pointermove',e=>{
    if(drag&&drag[2]===e.pointerId&&e.buttons===1){
      const dx=Math.abs(e.clientX-drag[0]);
      if(dx>5&&dx>Math.abs(e.clientY-drag[1]))pick(e,true);
    }else if(e.pointerType==='mouse'&&!e.buttons)pick(e,false);
  });
  for(const name of ['pointerleave','pointercancel'])
    svg.addEventListener(name,()=>{drag=null;clear()});
  // A compatibility click can round clientX down to the nearest integer.
  // Keep the subpixel precision of the preview on fine-grained scales.
  svg.addEventListener('pointerup',e=>{
    if(drag?.[2]===e.pointerId)pick(e,true);
    drag=null;
  });
  return clear;
}
let serial=0;
export function refreshCharts(host){
  for(const chart of host.querySelectorAll('.chart-pick'))owners.get(chart)?.refresh();
}
export function chartProbe(chart,options){
  let {series,scope,source,url}=options;
  owners.get(chart)?.dispose();
  series=series.filter(s=>s.points.length);
  if(!series.length)return;
  const host=chart.parentElement;
  const doc=host.ownerDocument;
  const append=(parent,tag,cls,value)=>{
    const el=doc.createElement(tag);
    if(cls)el.className=cls;
    if(value)el.textContent=value;
    parent.append(el);return el;
  };
  host.classList.add('chart-figure');
  const tip=append(host,'div','chart-tip');
  dismissOnEscape(tip,clear);
  tip.hidden=true;
  tip.setAttribute('role','tooltip');
  const mark=append(host,'span','chart-marker');
  mark.hidden=true;
  mark.setAttribute('aria-hidden','true');
  const data=append(host,'details','chart-data');
  data.dataset.localized=tip.dataset.localized='';
  const summary=append(data,'summary',null,say('step')+' · '+say('origin'));
  summary.id='chart-data-'+(++serial);
  const help=append(data,'div',null,say('keys'));
  help.id=summary.id+'-keys';
  append(data,'div',null,say(scope));
  const sourceLine=append(data,'div',null,say('data')+' · ');
  const sourceNode=append(sourceLine,url?'a':'span',null,source);
  if(url){sourceNode.href=url;sourceNode.target='_blank';sourceNode.rel='noopener noreferrer'}
  const table=append(data,'pre');
  table.tabIndex=0;
  table.setAttribute('aria-label',say('step'));
  data.ontoggle=()=>{
    if(data.open&&!table.textContent)table.textContent=series.map(c=>
      c.name+'\n'+c.points.map(p=>p[2]).join('\n')).join('\n\n');
  };
  const live=append(host,'div','chart-announcement');
  live.setAttribute('aria-live','polite');
  live.dataset.localized='';
  chart.setAttribute('tabindex','0');
  chart.setAttribute('aria-describedby',summary.id+' '+help.id);
  chart.setAttribute('aria-keyshortcuts','ArrowLeft ArrowRight ArrowUp ArrowDown Home End Enter Escape');
  chart.classList.add('chart-pick');
  let active,pinned=false,scheduled,event,resize;
  function coords(){
    const box=chart.getBoundingClientRect();
    if(chart.getScreenCTM){
      const transform=chart.getScreenCTM();
      if(!transform)return;
      return {sx:transform.a,sy:transform.d,left:transform.e,top:transform.f,box};
    }
    return {sx:box.width/(chart.width/2),sy:box.height/(chart.height/2),left:box.left,top:box.top,box};
  }
  function clear(){
    cancelAnimationFrame(scheduled);scheduled=undefined;
    resize?.disconnect();resize=null;
    pinned=false;active=event=null;tip.hidden=mark.hidden=true;
    if(live.textContent)live.textContent='';
    chart.classList.remove('chart-locked');
  }
  function show(hit,geo,announce){
    if(!geo||!hit){clear();return}
    active=hit;
    const {sx,sy,left,top,box}=geo;
    const curve=series[hit.row];
    const [x,y,reading]=hit.point??curve.points[hit.index];
    const title=(pinned?say('locked')+' · ':'')+curve.name;
    const sourceText=say('data')+' · '+source;
    const message=title+' · '+reading;
    if(announce&&live.textContent!==message)live.textContent=message;
    chart.classList.toggle('chart-locked',pinned);
    tip.replaceChildren();
    append(tip,'strong',null,title);
    append(tip,'span',null,reading);
    if(pinned&&box.width>=480&&box.height>=220)append(tip,'small',null,sourceText);
    mark.hidden=tip.hidden=false;
    const parent=host.getBoundingClientRect();
    const cx=left+sx*x,cy=top+sy*y;
    mark.style.transform='translate('+(cx-parent.left)+'px,'+(cy-parent.top)+'px)';
    const avoid=options.avoid&&[left+sx*options.avoid[0]-box.left,top+sy*options.avoid[1]-box.top];
    placeTooltip(tip,chart,cx-box.left,cy-box.top,avoid,()=>tip.querySelector('small')?.remove());
    if(pinned&&!resize){
      // Observe only while locked. A narrower article changes both the scale
      // of a canvas and its centring offset inside the parent.
      resize=new ResizeObserver(()=>{
        if(!chart.isConnected)return clear();
        if(pinned&&active)show(active,coords(),false);
      });
      resize.observe(host);
      resize.observe(chart);
    }else if(!pinned&&resize){resize.disconnect();resize=null}
  }
  function move(){
    scheduled=undefined;
    if(pinned||!chart.isConnected)return;
    const m=coords();
    if(!m||!m.sx||!m.sy)return;
    const {clientX,clientY,pointerType}=event;
    const hit=chartHit(series,(clientX-m.left)/m.sx,(clientY-m.top)/m.sy,m.sx,m.sy,
      pointerType==='touch'?18:12);
    if(!hit?.point&&!active?.point&&active?.row===hit?.row&&active?.index===hit?.index)return;
    show(hit,m,false);
  }
  const moveHandler=e=>{
    if(pinned||e.pointerType==='touch')return;
    event=e;
    if(!scheduled)scheduled=requestAnimationFrame(move);
  };
  const pin=e=>{
    if(e.button!==0||e.defaultPrevented)return;
    cancelAnimationFrame(scheduled);
    pinned=false;
    event=e;move();
    if(active){pinned=true;show(active,coords(),true)}
  };
  function keyboard(e){
    const key=e.key;
    if(key==='Escape'&&active){e.preventDefault();e.stopPropagation();clear();return}
    if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End','Enter',' '].includes(key))return;
    e.preventDefault();e.stopPropagation();
    let {row=0,index=0}=active??{};
    if(key==='ArrowDown'||key==='ArrowUp'){
      row=(row+(key==='ArrowDown'?1:-1)+series.length)%series.length;
    }else if(key==='Home')index=0;
    else if(key==='End')index=series[row].points.length-1;
    else if(key==='Enter'||key===' ')pinned=!pinned;
    else if(active)index+=(key==='ArrowRight'?1:-1)*(e.shiftKey?10:1);
    index=Math.min(series[row].points.length-1,Math.max(0,index));
    show({row,index},coords(),true);
  }
  const leave=()=>{if(!pinned)clear()};
  const handlers={pointermove:moveHandler,pointerleave:leave,pointerup:pin,keydown:keyboard,blur:clear};
  for(const [type,fn] of Object.entries(handlers))chart.addEventListener(type,fn);
  owners.set(chart,{clear,refresh(){chartProbe(chart,options)},dispose(){
    clear();
    for(const [type,fn] of Object.entries(handlers))chart.removeEventListener(type,fn);
    for(const el of [tip,mark,data,live])el.remove();
    owners.delete(chart);
  }});
}
