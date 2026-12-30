import {nearest,candidates,fields,lines,landmarks} from './phase-map.js';
import {knowledge,catalog,fieldAt} from './phase-knowledge.js';
import { CONST, coexistence, equilibrium, PHASES, reactions, reactionEnds } from './science.js';

export const fullView = Object.freeze([CONST.MIN_C, CONST.MAX_C, CONST.MIN_T, CONST.MAX_T]);
export const views = {
  full:fullView, steel:[0,2.3,610,1210], ferrite:[0,.048,20,960],
  peritectic:[0,.62,1370,1555], eutectic:[1.9,6.67,1010,1300],
};
const clamp = (a,x,b) => Math.min(b,Math.max(a,x));
const hitRadius=touch=>touch?12:9;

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
    axes.push(text(left-6,y(t)+4,+t.toFixed(t>=1000?1:2),'end'));
  }
  axes.push(text(left-5,12,'°C','end'),text(right,height-3,'wt% C','end'));
  for(const field of fields){
    const {geometry,id}=knowledge(field);
    const points=geometry.map(([c,t])=>x(c)+','+y(t)).join(' ');
    const fill=!field.id.includes('+')?'transparent':field.id.includes('liquid')?'#f3e6d6':'#e2eee6';
    body.push(`<polygon data-pd="${id}" points="${points}" fill="${fill}"/>`);
  }
  for (const edge of lines){
    const {start:[c,t],end:[e,f],id}=edge;
    const style=t===f?'pd-isotherm':id==='CD'?'pd-edge pd-estimate':'pd-edge';
    body.push(`<g data-edge="${id}" data-pd="${knowledge(edge).id}">`+line(x(c),y(t),x(e),y(f),style)+'</g>');
  }
  for(const point of landmarks){
    const {id,symbol}=knowledge(point),[c,t]=point.at;
    const isCentre=reactions.some(r=>r.carbon===c&&r.temperature===t);
    const marker=point.id==='Curie'?'<path d="M0 -4 L4 0 L0 4 L-4 0Z"/>':
      '<circle r="'+(isCentre?3.7:2.15)+'"/>';
    body.push(`<g data-pd="${id}" class="pd-landmark" transform="translate(${x(c)},${y(t)})">${marker}`+
      (isCentre&&p.w>390||point.id==='Curie'&&p.w>360&&Math.abs(y(CONST.T_EUTECTOID)-y(t))>19
        ?'<text x="7" y="-5">'+symbol+'</text>':'')+'</g>');
  }
  if (b===CONST.MAX_C && l<CONST.T_CEMENTITE_MELT) {
    const mid=(bottom+y(Math.min(h,CONST.T_CEMENTITE_MELT)))/2;
    if (bottom-mid>25) body.push(`<text transform="translate(${right-7},${mid})rotate(-90)" text-anchor="middle">Fe₃C</text>`);
  }
  // Only numbers and module-owned symbols enter markup.
  return `<defs><clipPath id="pd-clip"><rect x="${left-2}" y="${top-2}" width="${w+4}" height="${d+4}"/></clipPath></defs>
    <rect x="${left}" y="${top}" width="${w}" height="${d}" fill="#fffcf6" stroke="#96aa9c"/>
    <g clip-path="url(#pd-clip)">${body.join('')}</g>${axes.join('')}
    <g clip-path="url(#pd-clip)" class="pd-marker"></g>
    <g clip-path="url(#pd-clip)">${fieldLabels(p,view)}
      <circle data-pd="sample" class="pg-dot" r="5"/>
    </g>
    <circle class="pd-pointer" r="5" visibility="hidden"/>`;
}

export function mountChart(host, label, pick, changed, preview) {
  const svg=host.ownerDocument.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('role','img');
  svg.setAttribute('aria-label',label);
  host.append(svg);
  let view=fullView, p, marker, selection, drag, cursor, hover, pinned, comparison, quiet=false, keyboard;
  let objects=new Map();
  const highlighted=new Map();
  svg.setAttribute('tabindex','0');
  const pointers=new Map();
  function emphasize(cls,item){
    for(const n of highlighted.get(cls)??[])n.classList.remove(cls);
    const info=knowledge(item);
    const next=[objects.get(info?.id??item?.id)].filter(Boolean);
    if(info&&cls==='pd-active'){
      const neighbours=info.kind==='region'?[]:info.adjacent.map(id=>objects.get('field/'+id));
      if(item.start)for(const pt of landmarks){
        if([item.start,item.end].some(a=>a[0]===pt.at[0]&&a[1]===pt.at[1]))
          neighbours.push(objects.get(knowledge(pt).id));
      }
      related(neighbours);
    }else if(cls==='pd-active')related([]);
    highlighted.set(cls,next);
    for(const n of next)n.classList.add(cls);
  }
  function related(nodes){
    for(const n of highlighted.get('related')??[])n.classList.remove('pd-related');
    highlighted.set('related',nodes.filter(Boolean));
    for(const n of highlighted.get('related'))n.classList.add('pd-related');
  }
  function show(hit){
    if(quiet)hit=null;
    if(hit?.item!==hover?.item)emphasize('pd-active',hit?.item);
    hover=hit;
    if(cursor){
      cursor.setAttribute('visibility',hit?'visible':'hidden');
      if(hit){
        cursor.setAttribute('cx',p.x(hit.at[0]));
        cursor.setAttribute('cy',p.y(hit.at[1]));
      }
    }
    preview?.(hit);
  }
  const clear=()=>{keyboard=null;if(hover)show(null)};
  function mark(c,t,state,specimen) {
    selection=[c,t,state,specimen];
    if (!p) return;
    const {x,y,top,bottom}=p, px=x(c), py=y(t);
    let html=`<path data-pd="track" class="pg-cursor" d="M${px},${top}V${bottom}"/>`;
    if(specimen) {
      const col=x(specimen.recipe.carbon);
      if(col>=p.left && col<=p.right) {
        const ys=specimen.thermal.history.map(r=>clamp(top,y(r.T),bottom));
        html+='<line data-pd="history" stroke="#8f6946" stroke-width="3" opacity=".55" x1="'+col+'" x2="'+col+'" y1="'+Math.min(...ys)+'" y2="'+Math.max(...ys)+'"/>';
        for(const py of ys)html+='<circle r="1.8" fill="#7a522e" cx="'+col+'" cy="'+py+'"/>';
      }
    }
    if (state.tieLine) {
      const a=x(state.tieLine.left), b=x(state.tieLine.right);
      html+=`<path data-pd="tie" class="pd-tie" d="M${a},${py}H${b}"/>`+
        [a,b].map(v=>`<circle cx="${v}" cy="${py}" r="3.5" fill="#954920"/>`).join('');
    }
    marker.innerHTML=html;
    const dot=objects.get('sample');
    dot.setAttribute('cx',px);
    dot.setAttribute('cy',py);
  }
  function draw(next) {
    clear();
    view=next;
    const {width,height}=svg.getBoundingClientRect();
    if (width<100 || height<100) return;
    p=projection(view,width,height);
    svg.setAttribute('viewBox',`0 0 ${width} ${height}`);
    svg.dataset.view=view.join(',');
    svg.innerHTML=diagram(view,p,width,height);
    marker=svg.querySelector('.pd-marker');
    cursor=svg.querySelector('.pd-pointer');
    objects=new Map([...svg.querySelectorAll('[data-pd]')].map(n=>[n.dataset.pd,n]));
    highlighted.clear();
    if (selection) mark(...selection);
    emphasize('pd-pinned',pinned);
    emphasize('pd-compare',comparison);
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
  function find(at,touch=false){
    const primary=nearest(p,at,hover?.item,hitRadius(touch));
    if(primary)return {...primary,xy:at};
    const [c,t]=p.point(at);
    const pos=[clamp(0,c,CONST.MAX_C),clamp(CONST.MIN_T,t,CONST.MAX_T)];
    const hit={item:fieldAt(...pos),at:pos,xy:at};
    if(!selection)return hit;
    const [C,T,state,specimen]=selection;
    const dx=Math.abs(p.x(C)-at[0]),dy=Math.abs(p.y(T)-at[1]);
    const tie=state.tieLine;
    if(dx<6&&dy<6)return {...hit,overlay:'sample',at:[C,T]};
    if(tie&&c>=tie.left&&c<=tie.right&&dy<4)return {...hit,overlay:'tie',at:[c,T],tie};
    if(specimen&&Math.abs(p.x(specimen.recipe.carbon)-at[0])<4){
      const ys=specimen.thermal.history.map(h=>p.y(h.T));
      if(at[1]>=Math.min(...ys)-2&&at[1]<=Math.max(...ys)+2)return {...hit,overlay:'history'};
    }
    return dx<3?{...hit,overlay:'track',at:[C,t]}:hit;
  }
  function nearby(hit,xy,touch){
    const hits=candidates(p,xy,hitRadius(touch));
    // A generous line target may cover an entire narrow two-phase region.
    // Keep the actual point under the finger available as a second choice.
    // The cementite field itself coincides with the right-hand boundary.
    const addField=at=>{
      const item=fieldAt(...at);
      if(item&&!hits.some(other=>other.item===item))hits.push({item,at});
    };
    if(hit.item.start&&hit.item.id==='Fe₃C')addField(hit.at);
    if(hit.dist>1.5)addField(p.point(xy));
    return hits;
  }
  svg.onpointerleave=clear;
  svg.onblur=clear;
  svg.onkeydown=e=>{
    if(quiet||!p)return;
    if(e.key==='Escape'&&hover){
      clear();e.preventDefault();e.stopPropagation();return;
    }
    if((e.key==='Enter'||e.key===' ')&&hover){
      e.preventDefault();
      const {at,item,xy}=hover;
      clear();pick(...at,item,candidates(p,xy,hitRadius(false)));return;
    }
    const dir=({ArrowRight:1,ArrowDown:1,ArrowLeft:-1,ArrowUp:-1,Home:0,End:0})[e.key];
    if(!Number.isFinite(dir))return;
    e.preventDefault();e.stopPropagation();
    const i=e.key==='Home'?0:e.key==='End'?catalog.length-1:
      ((keyboard??(dir>0?-1:0))+dir+catalog.length)%catalog.length;
    const item=catalog[i],[c,t]=item.at;
    if(c<view[0]||c>view[1]||t<view[2]||t>view[3])draw(fullView);
    keyboard=i;
    show({item,at:item.at,xy:[p.x(c),p.y(t)],keyboard:true});
  };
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
      show(p.inside(at)?find(at):null);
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
        const touch=e.pointerType==='touch';
        const hit=find(at,touch);
        const [c,t]=hit.at;
        clear();
        if(hit.item?.start||hit.item?.notes)pick(c,t,hit.item,nearby(hit,at,touch));
        else {
          const sample=hit.overlay==='sample'||hit.overlay==='tie'?[c,t]:[+c.toFixed(3),Math.round(t)];
          pick(...sample,fieldAt(...sample),[],hit.overlay);
        }
      }
    }
  };
  const observer=new ResizeObserver(()=>draw(view));
  observer.observe(svg);
  draw(view);
  return {mark,draw,clear,get view(){return view},quiet(value){
    quiet=value;clear();host.classList.toggle('pd-clean',quiet);
  },emphasize(item,other){
    if(item!==pinned){pinned=item;emphasize('pd-pinned',item)}
    if(other!==comparison){comparison=other;emphasize('pd-compare',other)}
  },focus(c,t){
    const span=Math.max(.06,Math.min(2,c*1.6));
    const a=clamp(0,c-span/2,CONST.MAX_C-span);
    const b=clamp(CONST.MIN_T,t-115,CONST.MAX_T-230);
    draw([a,a+span,b,b+230]);
  },zoom(factor){
    const center=[(view[0]+view[1])/2,(view[2]+view[3])/2];
    draw(transform(view,center,center,factor));
  },reveal(c,t) {
    if (c<view[0] || c>view[1] || t<view[2] || t>view[3]) draw(fullView);
  },dispose(){observer.disconnect();pointers.clear()}};
}
