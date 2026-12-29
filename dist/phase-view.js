import {nearest} from './phase-map.js';
import { CONST, coexistence, equilibrium, PHASES, reactions, reactionEnds } from './science.js';

export const fullView = Object.freeze([CONST.MIN_C, CONST.MAX_C, CONST.MIN_T, CONST.MAX_T]);
export const views = {
  full:fullView, steel:[0,2.3,610,1210], ferrite:[0,.048,20,960],
  peritectic:[0,.62,1370,1555], eutectic:[1.9,6.67,1010,1300],
};
const clamp = (a,x,b) => Math.min(b,Math.max(a,x));

// Use CSS pixels, including after a layout change. The same transform is
// used for drawing, picking, pinch centres and panning.
export function projection(view,width,height) {
  const [a,b,l,h] = view;
  const left = 44, right = width-18, top = 22, bottom = height-37;
  const w = right-left, d = bottom-top;
  return {left,right,top,bottom,w,d,
    x:c=>left+(c-a)/(b-a)*w, y:t=>bottom-(t-l)/(h-l)*d,
    point:([x,y])=>[a+(x-left)/w*(b-a),l+(bottom-y)/d*(h-l)],
    inside:([x,y])=>x>=left && x<=right && y>=top && y<=bottom};
}

// Move the material point under 'from' to 'to' while magnifying by factor.
// Clamp the complete window at the physical domain limits.
export function transform(view,from,to,factor=1) {
  function axis(i,minSpan) {
    const min=fullView[i], max=fullView[i+1], old=view[i+1]-view[i];
    const span=clamp(minSpan,old/factor,max-min);
    const start=clamp(min,from[i/2]-(to[i/2]-view[i])*span/old,max-span);
    return [start,start+span];
  }
  return [...axis(0,.008),...axis(2,8)];
}

export function ticks(a,b,pixels,spacing) {
  const raw=(b-a)/Math.max(2,Math.floor(pixels/spacing));
  const unit=10**Math.floor(Math.log10(raw));
  const step=[1,2,2.5,5,10].find(v=>v*unit>=raw)*unit;
  const values=[];
  for (let i=Math.ceil(a/step-1e-9);i<=Math.floor(b/step+1e-9);i++)
    values.push(+(i*step).toFixed(7));
  return values;
}

const edges = coexistence.flatMap(f=>f.edges);
const symbols = region=>region.split('+').map(id=>PHASES[id].symbol).join(' + ');

// Place a label only where it fits within the visible part of the field.
// Intersect three nearby horizontal slices to keep letters off sloping edges.
function fieldLabels(p,view) {
  const [a,b]=view, best=new Map();
  for (let py=p.top+13;py<p.bottom-10;py+=5) {
    const t=p.point([0,py])[1];
    const margin=10*(view[3]-view[2])/p.d;
    const clearance=Math.min(py-p.top,p.bottom-py,...reactions.map(r=>Math.abs(p.y(r.temperature)-py)));
    if (clearance<11) continue;
    const rows=[[a,a]];
    for (const {at,start,end} of edges) {
      if (t<start[1] || t>end[1]) continue;
      const v=at(t), delta=Math.abs(at(t+margin)-v);
      rows.push([v-delta,v+delta]);
    }
    rows.push([b,b]);
    for (let i=1;i<rows.length;i++) {
      const lo=Math.max(a,rows[i-1][1]), hi=Math.min(b,rows[i][0]);
      const width=p.x(hi)-p.x(lo);
      if (width<18) continue;
      const c=(lo+hi)/2, state=equilibrium(c,t);
      if (state.invariant) continue;
      const text=symbols(state.regionId);
      if (width<text.length*7+10) continue;
      const score=Math.min(86,width)*.34+Math.min(85,clearance)
        - Math.abs(py-(p.top+p.d/2))*.04;
      if (score>(best.get(text)?.score??-Infinity)) best.set(text,{score,x:p.x(c),y:py});
    }
  }
  return [...best].map(([text,{x,y}])=>
    `<text class="pd-label" x="${x}" y="${y+4}" text-anchor="middle">${text}</text>`).join('');
}

function diagram(view,p,width,height) {
  const [a,b,l,h]=view;
  const {x,y,left,right,top,bottom,w,d}=p;
  const body=[], axes=[];
  const line=(x1,y1,x2,y2,cls)=>`<path class="${cls}" d="M${x1},${y1}L${x2},${y2}"/>`;
  const text=(x,y,label,anchor='middle')=>`<text x="${x}" y="${y}" text-anchor="${anchor}">${label}</text>`;
  const carbonTicks=ticks(a,b,w,54).filter(c=>x(b)-x(c)>46);
  for (const c of [...carbonTicks,b]) {
    body.push(line(x(c),top,x(c),bottom,'pd-grid'));
    axes.push(text(x(c),bottom+16,+c.toFixed(4)));
  }
  const temps=reactions.map(r=>r.temperature).filter(t=>t>=l && t<=h);
  for (const t of [l,h]) if (temps.every(v=>Math.abs(y(v)-y(t))>19)) temps.push(t);
  for (const t of ticks(l,h,d,37)) if (temps.every(v=>Math.abs(y(v)-y(t))>19)) temps.push(t);
  for (const t of temps) {
    body.push(line(left,y(t),right,y(t),'pd-grid'));
    axes.push(text(left-6,y(t)+4,+t.toFixed(2),'end'));
  }
  axes.push(text(left-5,12,'°C','end'),text(right,height-3,'wt% C','end'));
  for (const {edges:[u,v]} of coexistence) {
    const points=[u.start,u.end,v.end,v.start].map(([c,t])=>x(c)+','+y(t)).join(' ');
    body.push(`<polygon points="${points}" fill="${u.phase==='liquid'||v.phase==='liquid'?'#f2e6d7':'#e1ede6'}"/>`);
  }
  for (const {start:[c,t],end:[e,f],id} of edges)
    body.push(`<g data-edge="${id}"><title>${id}</title>`+line(x(c),y(t),x(e),y(f),id==='CD'?'pd-edge pd-estimate':'pd-edge')+'</g>');
  for (const r of reactions) {
    const ends=reactionEnds(r), py=y(r.temperature);
    body.push(line(x(ends[0].carbon),py,x(ends.at(-1).carbon),py,'pd-isotherm'),
      `<circle cx="${x(r.carbon)}" cy="${py}" r="3" fill="#306c5a"/>`);
  }
  body.push(fieldLabels(p,view));
  if (b===CONST.MAX_C && l<CONST.T_CEMENTITE_MELT) {
    const mid=(bottom+y(Math.min(h,CONST.T_CEMENTITE_MELT)))/2;
    if (bottom-mid>25) body.push(`<text transform="translate(${right-7},${mid})rotate(-90)" text-anchor="middle">Fe₃C</text>`);
  }
  // Only numbers and module-owned symbols enter markup.
  return `<defs><clipPath id="pd-clip"><rect x="${left-2}" y="${top-2}" width="${w+4}" height="${d+4}"/></clipPath></defs>
    <rect x="${left}" y="${top}" width="${w}" height="${d}" fill="#fffcf6" stroke="#96aa9c"/>
    <g clip-path="url(#pd-clip)">${body.join('')}</g>${axes.join('')}
    <g clip-path="url(#pd-clip)" class="pd-marker"></g>`;
}

export function mountChart(host, label, pick, changed, preview) {
  const svg=host.ownerDocument.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('role','img');
  svg.setAttribute('aria-label',label);
  host.append(svg);
  let view=fullView, p, marker, selection, drag;
  const pointers=new Map();
  function mark(c,t,state,specimen) {
    selection=[c,t,state,specimen];
    if (!p) return;
    const {x,y,top,bottom}=p, px=x(c), py=y(t);
    let html=`<path class="pg-cursor" d="M${px},${top}V${bottom}"/>`;
    if(specimen) {
      const col=x(specimen.recipe.carbon);
      if(col>=p.left && col<=p.right) {
        const ys=specimen.thermal.history.map(r=>clamp(top,y(r.T),bottom));
        html+='<line stroke="#8f6946" stroke-width="3" opacity=".55" x1="'+col+'" x2="'+col+'" y1="'+Math.min(...ys)+'" y2="'+Math.max(...ys)+'"/>';
        for(const py of ys)html+='<circle r="1.8" fill="#7a522e" cx="'+col+'" cy="'+py+'"/>';
      }
    }
    if (state.tieLine) {
      const a=x(state.tieLine.left), b=x(state.tieLine.right);
      html+=`<path class="pd-tie" d="M${a},${py}H${b}"/>`+
        [a,b].map(v=>`<circle cx="${v}" cy="${py}" r="3.5" fill="#954920"/>`).join('');
    }
    html+=`<circle class="pg-dot" cx="${px}" cy="${py}" r="5"/>`;
    marker.innerHTML=html;
  }
  function draw(next) {
    view=next;
    const {width,height}=svg.getBoundingClientRect();
    if (width<100 || height<100) return;
    p=projection(view,width,height);
    svg.setAttribute('viewBox',`0 0 ${width} ${height}`);
    svg.dataset.view=view.join(',');
    svg.innerHTML=diagram(view,p,width,height);
    marker=svg.querySelector('.pd-marker');
    if (selection) mark(...selection);
    changed(view);
  }
  const local=e=>{
    const m=svg.getScreenCTM().inverse();
    const {x,y}=new DOMPoint(e.clientX,e.clientY).matrixTransform(m);
    return [x,y];
  };
  svg.addEventListener('wheel',e=>{
    const at=local(e);
    if (!p?.inside(at)) return;
    e.preventDefault();
    const center=p.point(at);
    const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?p.d:1);
    draw(transform(view,center,center,Math.exp(clamp(-1,-delta*.002,1))));
  },{passive:false});
  function gesture() {
    const [a,b]=pointers.values();
    return b ? {center:[(a[0]+b[0])/2,(a[1]+b[1])/2],span:Math.hypot(a[0]-b[0],a[1]-b[1])}
      : {center:a,span:0};
  }
  svg.onpointerleave=()=>preview?.(null);
  svg.onpointerdown=e=>{
    const pt=local(e);
    if (e.button!==0 || !p?.inside(pt) || pointers.size>=2) return;
    svg.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId,pt);
    drag={...gesture(),moved:pointers.size>1};
  };
  svg.onpointermove=e=>{
    if (!pointers.has(e.pointerId)) {
      if(!p || pointers.size || e.pointerType==='touch')return;
      const at=local(e);
      preview?.(p.inside(at)?nearest(p,at)??{at:p.point(at)}:null);
      return;
    }
    pointers.set(e.pointerId,local(e));
    const {center,span}=gesture();
    const [x,y]=drag.center;
    if (!drag.moved && Math.hypot(center[0]-x,center[1]-y)<5) return;
    const ratio=span && drag.span ? span/drag.span : 1;
    draw(transform(view,p.point(drag.center),p.point(center),ratio));
    drag={center,span,moved:true};
  };
  svg.onpointerup=svg.onpointercancel=svg.onlostpointercapture=e=>{
    if (!pointers.delete(e.pointerId)) return;
    if (pointers.size) drag={...gesture(),moved:true};
    else if (e.type==='pointerup' && !drag.moved) {
      const at=local(e);
      if (p.inside(at)) {
        const [c,t]=p.point(at);
        const hit=nearest(p,at);
        if(hit)pick(...hit.at,hit.item);
        else pick(+c.toFixed(3),Math.round(t));
      }
    }
  };
  const observer=new ResizeObserver(()=>draw(view));
  observer.observe(svg);
  draw(view);
  return {mark,draw,zoom(factor){
    const center=[(view[0]+view[1])/2,(view[2]+view[3])/2];
    draw(transform(view,center,center,factor));
  },reveal(c,t) {
    if (c<view[0] || c>view[1] || t<view[2] || t>view[3]) draw(fullView);
  },dispose(){observer.disconnect();pointers.clear()}};
}
