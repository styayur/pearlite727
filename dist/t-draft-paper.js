// Orthographic model coordinates use x along the shaft, y into the front
// view and z up. Paper coordinates are millimetres, y positive downwards.
import {segment,diameter,sectionArea,properties} from './tech-geometry.js';
import {check,number,rotational,seq} from './t-draft-engine.js';
export const fmt=(x,n=3)=>Number.isFinite(x)?String(+x.toFixed(n)):'—';
export const signed=(x,n=3)=>Number.isFinite(x)?(x>=0?'+':'')+fmt(x,n):'—';
export const profiles={
  stepped:[[24,24,24,0,0],[44,40,40,0,0],[28,30,30,0,0]],
  sleeve:[[10,54,54,26,26],[38,36,36,22,22],[4,36,32,22,22]],
  flange:[[12,68,68,30,30],[18,40,40,30,30]],
  spindle:[[30,20,20,0,0],[62,28,34,0,0],[15,38,38,0,0],[24,24,24,0,0]],
  straight:[[80,30,30,0,0]]
};
// A dimension schedule is explicit 2D evidence. No bitmap recognition,
// arbitrary hidden bore inference or reconstruction of unseen undercuts.
export function rebuild(rows){
  check(Array.isArray(rows)&&rows.length>0&&rows.length<=20,'segments');
  let x=0;
  const sections=rows.map(r=>{
    check(Array.isArray(r)&&r.length===5,'segments');
    const [w,d,D,b,B]=r.map(x=>number(x,0,1e5));
    const s=segment(x,x+w,d,D,b,B);x+=w;return s;
  });
  return rotational({length:x,sections});
}
export const schedule=g=>rotational(g).sections.map(s=>[s.x1-s.x0,s.d0,s.d1,s.b0,s.b1]);
export function reconstructions(rows,mode='full',bore=8){
  const g=rebuild(rows);
  if(mode==='full')return [g];
  check(mode==='outline','mode');
  const solid=rows.map(([l,a,b])=>[l,a,b,0,0]);
  const inner=number(bore,.001,1e5);
  return [rebuild(solid),rebuild(solid.map(([l,a,b])=>[l,a,b,inner,inner]))];
}
export function inspectDrawing(rows,overall){
  const g=rebuild(rows),p=properties(g);
  number(overall,0,1e5);
  return {length:g.length,closure:overall-g.length,pass:Math.abs(overall-g.length)<=1e-7,
    diameter:Math.max(...g.sections.flatMap(s=>[s.d0,s.d1])),volume:p.volume,area:p.area,
    wall:Math.min(...g.sections.flatMap(s=>[(s.d0-s.b0)/2,(s.d1-s.b1)/2]))};
}
export function sectionAt(g,x){
  rotational(g);number(x,0,g.length);
  const i=g.sections.findIndex(s=>x<s.x1);
  return {x,i:i<0?g.sections.length-1:i,d:diameter(g,x),b:diameter(g,x,true),area:sectionArea(g,x)};
}
// Two observations can constrain one projection and still leave alternatives.
// Candidate repairs are evaluated geometrically, not by answer index.
export function repairCases(g){
  rotational(g);
  const s=g.sections[0],r=s.d0/2,b=s.b0/2;
  return {radius:r,inner:b,length:g.length,alternatives:[r,r*.75,r*1.2]};
}
export function repairCheck(g,choice){
  const {radius,length}=repairCases(g);
  return {line:choice.line==='visible',radius:Math.abs(number(choice.radius,0,1e5)-radius)<1e-7,
    dimension:Math.abs(number(choice.dimension,0,2e5)-length)<1e-7,
    closed:choice.closure==='reference'};
}

export const layers=['visible','hidden','center','dimension','cut'];
const scales=[10,5,2,1,.5,.2,.1,.05,.02,.01,.005,.002,.001,.0005];
export const ratio=v=>v>=1?fmt(v,6)+':1':'1:'+fmt(1/v,6);
export function layout(g,format='A4',requested=0,angle=1){
  rotational(g);check(['A4','A3'].includes(format)&&[1,3].includes(angle));
  const [W,H]=format==='A4'?[297,210]:[420,297],D=Math.max(...g.sections.flatMap(s=>[s.d0,s.d1]));
  const frame=8,left=frame+19,right=W-frame-8,top=frame+15,bottom=H-frame-40;
  const step=30,hgap=34;
  const limit=Math.min((right-left-hgap)/(g.length+D),(bottom-top-step)/(2*D));
  const scale=requested===0?scales.find(s=>s<=limit+1e-12):requested;
  check(scales.includes(scale)&&scale<=limit+1e-12,'paper');
  const l=g.length*scale,d=D*scale;
  const x0=left+(right-left-(l+hgap+d))/2;
  const x=angle===1?x0:x0+d+hgap;
  const y=top+(bottom-top-d*2-step)/2+d/2;
  const sideX=angle===1?x+l+hgap+d/2:x0+d/2;
  const frontY=angle===1?y:y+d+step;
  const topY=angle===1?y+d+step:y;
  return {W,H,frame,scale,D,l,d,front:[x,frontY],plan:[x,topY],left:[sideX,frontY],section:[sideX,topY],
    format,angle,available:scales.filter(s=>s<=limit+1e-12)};
}
export function project(point,view,box){
  const [x,y,z]=point,[cx,cy]=box[view],k=box.scale;
  if(view==='front')return [cx+x*k,cy-z*k];
  if(view==='plan')return [cx+x*k,cy-y*k];
  check(['left','section'].includes(view),'view');
  return [cx-y*k,cy-z*k];
}
// Exact intersections of parallel 45° paper lines with an annulus.
// The bore is an excluded interval along every chord, including its centre.
export function hatch(center,r,b,pitch=2.7){
  check(r>b&&b>=0&&r<1000&&pitch>0&&r/pitch<2000,'hatch');
  const lines=[],q=Math.SQRT1_2;
  for(let k=-Math.floor(r/pitch);k<=Math.floor(r/pitch);k++){
    const t=pitch*k;
    const a=Math.sqrt(Math.max(0,r*r-t*t));
    const c=Math.abs(t)<b?Math.sqrt(b*b-t*t):0;
    const point=v=>[center[0]+(v+t)*q,center[1]+(t-v)*q];
    if(a<=c)continue;
    if(c)lines.push([point(-a),point(-c)],[point(c),point(a)]);
    else lines.push([point(-a),point(a)]);
  }
  return lines;
}
export function sheet(g,options={}){
  const {format='A4',angle=1,scale=0,x=g.length/2,show=layers,labels={},repair=null,
    heading='A01',tolerance='',frameText='',convention='',beyond=false}=options;
  const box=layout(g,format,scale,angle);
  const {W,H,frame,front,plan,left,section,scale:k,d,D,l}=box;
  const cut=sectionAt(g,x),items=[];
  let view='border';
  const append=(kind,layer,options)=>{
    if(!layers.includes(layer)||show.includes(layer))items.push({view,kind,layer,...options});
  };
  const line=(layer,a,b,face='',extra={})=>append('line',layer,{a,b,face,...extra});
  const circle=(layer,a,r,face='',extra={})=>r>0&&append('circle',layer,{a,r,face,...extra});
  const label=(layer,a,text,size=3.1,anchor='middle',more={})=>
    append('text',layer,{a,text,size,anchor,...more});
  const axis=(a,b)=>line('center',a,b);
  function arrow(a,tx,ty){
    for(const s of [-1,1])line('dimension',a,[a[0]+tx*2.1-ty*s*.62,a[1]+ty*2.1+tx*s*.62]);
  }
  function cross(a,r){
    axis([a[0]-r-3,a[1]],[a[0]+r+3,a[1]]);
    axis([a[0],a[1]-r-3],[a[0],a[1]+r+3]);
  }
  function dimH(x1,x2,y,edge,n,more={}){
    for(const a of [x1,x2])line('dimension',[a,edge],[a,y+1.5]);
    const out=Math.abs(x2-x1)<12;
    line('dimension',[x1-(out?4:0),y],[x2+(out?4:0),y]);
    arrow([x1,y],out?-1:1,0);arrow([x2,y],out?1:-1,0);
    label('dimension',[(x1+x2)/2,y-1.4],n,3.1,'middle',more);
  }
  const a=frame,b=W-frame,c=H-frame;
  for(const [m,n] of [[[a,a],[b,a]],[[b,a],[b,c]],[[b,c],[a,c]],[[a,c],[a,a]],[[a,c-23],[b,c-23]],
    [[a,c-11.5],[b,c-11.5]],[[b-62,c-23],[b-62,c]],[[b-116,c-23],[b-116,c]]])
    line('border',m,n);
  label('border',[a+4,c-15.7],String(heading).slice(0,33),3.7,'start');
  label('border',[a+4,c-4.7],tolerance||labels.limit||'mm',3.1,'start',{detail:'fit'});
  label('border',[b-89,c-15.7],format+'  ·  '+ratio(k)+'  ·  mm');
  label('border',[b-89,c-4.7],(angle===1?labels.first:labels.third)||('∠ '+angle));
  label('border',[b-31,c-15.7],(labels.study||'727')+(frameText?' · '+convention:''),frameText?2.6:3.1);
  if(frameText){
    const [mark,value,datum]=frameText.split(' | '),y=c-5.75;
    const start=b-31-(datum?24:20);
    const cell=(from,to)=>{
      for(const side of [-1,1])line('border',[from,y+4*side],[to,y+4*side]);
      line('border',[from,y-4],[from,y+4]);
    };
    cell(start,start+8);cell(start+8,start+40);
    if(datum)cell(start+40,start+48);
    const end=start+(datum?48:40);
    line('border',[end,y-4],[end,y+4]);
    // Draw symbols in paper space so the essential control survives missing fonts.
    const cx=start+4;
    const rule=(a,b,c,d)=>line('border',[cx+a,y+b],[cx+c,y+d],'',{detail:'frame'});
    const ring=()=>circle('border',[cx,y],1.85,'',{detail:'frame'});
    if(['⌖','○','⌭'].includes(mark))ring();
    if(mark==='⌖'){rule(-2.8,0,2.8,0);rule(0,-2.8,0,2.8)}
    if(mark==='⏤')rule(-2.5,0,2.5,0);
    if(mark==='⏥'){
      rule(-2.8,1.5,1.5,1.5);rule(-1.5,-1.5,2.8,-1.5);
      rule(-2.8,1.5,-1.5,-1.5);rule(1.5,1.5,2.8,-1.5);
    }
    if(mark==='∥'||mark==='⌭'){
      const s=mark==='∥'?1.2:2.05;
      for(const d of [s,-s])rule(d-.9,2.3,d+.9,-2.3);
    }
    if(mark==='⊥'){rule(-2.4,2,2.4,2);rule(0,2,0,-2.2)}
    if(mark==='↗'||mark==='⌰'){
      for(const d of mark==='↗'?[0]:[-1,1]){
        rule(-1.6+d,2,1.6+d,-2);rule(1.6+d,-2,1.25+d,-.5);rule(1.6+d,-2,.25+d,-1.35);
      }
      if(mark==='⌰')rule(-2.6,2,-.6,2);
    }
    const modifier=value.match(/[ⓂⓁ]/u)?.[0];
    label('border',[start+(modifier?21:24),y+1.1],value.split(' Ⓜ')[0].split(' Ⓛ')[0],3.1,'middle',{detail:'frame'});
    if(modifier){
      circle('border',[start+35,y],2.4,'',{detail:'frame'});
      label('border',[start+35,y+1],modifier==='Ⓜ'?'M':'L',2.8,'middle',{detail:'frame'});
    }
    if(datum)label('border',[start+44,y+1.1],datum,3.1,'middle',{detail:'frame'});
  }else label('border',[b-31,c-4.7],labels.note||'A–A',2.9,'middle',{detail:'frame'});
  for(const [what,origin] of [['front',front],['plan',plan]]){
    view=what;
    const [x0,y0]=origin;
    label('tag',[x0+l/2,y0-d/2-5.6],labels[what]||what);
    for(let i=0;i<g.sections.length;i++){
      const s=g.sections[i],prev=g.sections[i-1];
      const u=x0+s.x0*k,v=x0+s.x1*k;
      for(const sign of [-1,1]){
        const z=sign*k/2;
        if(!repair||what!=='plan'||i>0||sign<0||repair.line!=='none')
          line(repair&&what==='plan'&&i===0&&sign>0?repair.line:'visible',
            [u,y0+z*s.d0],[v,y0+z*s.d1],'f'+i);
        if(s.b0+s.b1)line('hidden',[u,y0+z*s.b0],[v,y0+z*s.b1],'i'+i);
      }
      if(i===0||s.d0!==prev.d1){
        const r=Math.max(prev?.d1||0,s.d0)*k/2;
        line('visible',[u,y0-r],[u,y0+r],'f'+i);
      }
      if(i&&s.b0!==prev.b1){
        const r=Math.max(s.b0,prev.b1)*k/2;
        line('hidden',[u,y0-r],[u,y0+r],'i'+(s.b0?i:i-1));
      }
      if(i===g.sections.length-1)line('visible',[v,y0-s.d1*k/2],[v,y0+s.d1*k/2],'f'+i);
    }
    axis([x0-4,y0],[x0+l+4,y0]);
    if(what==='front'){
      const xx=x0+x*k;
      for(const sign of [-1,1]){
        const h=y0+sign*(d/2+1.5);
        line('cut',[xx,h],[xx,h+sign*3],'',{station:true});
        line('cut',[xx-4,h],[xx,h],'',{station:true});
        line('cut',[xx-.9,h-.44],[xx,h]);
        line('cut',[xx-.9,h+.44],[xx,h]);
        label('cut',[xx-6,h+1],'A',2.8);
      }
      // A visible grip on the drawing, with a much wider invisible hit area.
      line('cut',[xx,y0-d/2],[xx,y0+d/2],'',{station:true,thin:true});
      dimH(x0,x0+l,y0+d/2+12,y0+d/2+2,repair?.closure==='reference'?'('+fmt(repair.dimension,6)+')':fmt(repair?repair.dimension:g.length,6),{detail:'size'});
      const rail=x0-11;
      for(const sign of [-1,1]){
        const y=y0+sign*d/2;
        line('dimension',[rail-1.4,y],[x0-1,y]);
        arrow([rail,y],0,-sign);
      }
      line('dimension',[rail,y0-d/2],[rail,y0+d/2]);
      label('dimension',[rail-1.6,y0],'Ø '+fmt(D,6),3.1,'middle',{turn:-90,detail:'fit'});
    }
  }
  view='left';
  label('tag',[left[0],left[1]-d/2-5.6],labels.left||'Left');
  let max=0,min=Infinity;
  const seen=new Set();
  for(let i=0;i<g.sections.length;i++){
    const s=g.sections[i];
    for(const end of [0,1]){
      const outer=repair&&i===0&&!end?repair.radius*2:s['d'+end];
      const inner=s['b'+end];
      for(const [value,hid,face] of [[outer,outer<max,'f'+i],[inner,inner>min,'i'+i]]){
        if(value===0||seen.has(value))continue;
        if(repair&&end===1&&i===0&&s.d0===s.d1&&face==='f0')continue;
        circle(hid?'hidden':'visible',left,value*k/2,face);
        seen.add(value);
      }
      max=Math.max(max,outer);min=Math.min(min,inner);
    }
  }
  cross(left,d/2);
  view='section';
  label('cut',[section[0],section[1]-d/2-5.6],'A–A  ·  x = '+fmt(x,5));
  // Look along +x after removing everything in front of the cut.
  // A farther OD is visible only beyond the running outside envelope.
  // A farther bore edge is visible only inside the remaining clear aperture.
  if(beyond&&show.includes('cut')){
    let high=cut.d,low=cut.b;
    for(let i=cut.i;i<g.sections.length;i++){
      const s=g.sections[i];
      for(const j of i===cut.i?[1]:[0,1]){
        const od=s['d'+j],id=s['b'+j];
        if(od>high+1e-8)circle('visible',section,od*k/2,'f'+i,{beyond:true});
        if(id<low-1e-8)circle('visible',section,id*k/2,'i'+i,{beyond:true});
        high=Math.max(high,od);low=Math.min(low,id);
      }
    }
  }
  const outer=cut.d*k/2,inner=cut.b*k/2;
  for(const [a,b] of hatch(section,outer,inner))line('cut',a,b,'',{thin:true,hatch:true});
  circle('cut',section,outer,'f'+cut.i);
  if(inner)circle('cut',section,inner,'i'+cut.i);
  cross(section,d/2);
  return {items,box,cut};
}

export const ink={visible:'#1b3732',hidden:'#556966',center:'#356584',dimension:'#2b5d50',
  cut:'#873f27',border:'#1b3732',tag:'#1b3732'};
const stroke={visible:.5,hidden:.27,center:.23,dimension:.24,cut:.52,border:.32};
const pattern={hidden:'3 1.6',center:'9 1.4 1.2 1.4'};
export function drawSheet(doc,scene){
  const {W,H}=scene.box;
  const svg=doc.createElementNS('http://www.w3.org/2000/svg','svg');
  for(const [name,value] of Object.entries({width:W+'mm',height:H+'mm',viewBox:'0 0 '+W+' '+H,
    'font-family':'system-ui, sans-serif','font-variant-numeric':'tabular-nums',fill:'none'}))svg.setAttribute(name,value);
  for(const item of scene.items){
    const {kind,a:[x,y],b,layer,face,thin,station,hatch,detail,turn}=item;
    const node=doc.createElementNS(svg.namespaceURI,kind);
    const attrs=kind==='line'?{x1:x,y1:y,x2:b[0],y2:b[1]}:kind==='circle'?{cx:x,cy:y,r:item.r}:{x,y};
    if(kind==='text'){
      attrs.fill=ink[layer];attrs['font-size']=item.size;attrs['text-anchor']=item.anchor;
      if(turn)attrs.transform='rotate('+turn+' '+x+' '+y+')';
      node.textContent=item.text;
    }else{
      attrs.stroke=ink[layer];attrs['stroke-width']=thin?.21:stroke[layer];
      if(pattern[layer])attrs['stroke-dasharray']=pattern[layer];
      if(station&&thin)attrs['stroke-dasharray']='6 1.5 1.2 1.5';
    }
    for(const [key,value] of Object.entries(attrs))node.setAttribute(key,String(value));
    node.dataset.layer=layer;node.dataset.view=item.view;
    if(face)node.dataset.face=face;
    if(hatch)node.dataset.hatch='';
    if(item.beyond)node.dataset.beyond='';
    if(station)node.dataset.station='';
    if(detail)node.dataset.detail=detail;
    svg.append(node);
  }
  return svg;
}
export function dxf(scene){
  // R2000, all graphic coordinates on the plotted sheet in mm. Text and
  // GD&T annotations remain in SVG/PDF, not ambiguous legacy SHX escapes.
  const code=[];
  const put=(...kv)=>{for(const v of kv)code.push(typeof v==='number'?fmt(v,9):v)};
  const dash={CONTINUOUS:[],HIDDEN:[3,-1.6],CENTER:[9,-1.4,1.2,-1.4]};
  put(0,'SECTION',2,'HEADER',9,'$ACADVER',1,'AC1015',9,'$INSUNITS',70,4,0,'ENDSEC');
  put(0,'SECTION',2,'TABLES',0,'TABLE',2,'LTYPE',5,'20',330,'0',100,'AcDbSymbolTable',70,3);
  let handle=0x21;
  const next=()=>(handle++).toString(16).toUpperCase();
  for(const [name,lines] of Object.entries(dash)){
    put(0,'LTYPE',5,next(),330,'20',100,'AcDbSymbolTableRecord',100,'AcDbLinetypeTableRecord',2,name,70,0,3,name,
      72,65,73,lines.length,40,lines.reduce((n,x)=>n+Math.abs(x),0));
    for(const len of lines)put(49,len,74,0);
  }
  put(0,'ENDTAB',0,'ENDSEC',0,'SECTION',2,'ENTITIES');
  for(const {kind,a,b,r,layer,hatch} of scene.items){
    if(kind==='text'||layer==='border')continue;
    const typ=layer==='hidden'?'HIDDEN':layer==='center'?'CENTER':'CONTINUOUS';
    put(0,kind.toUpperCase(),5,next(),100,'AcDbEntity',8,hatch?'HATCH':layer.toUpperCase(),6,typ,
      100,kind==='line'?'AcDbLine':'AcDbCircle',10,a[0],20,scene.box.H-a[1],30,0);
    if(kind==='line')put(11,b[0],21,scene.box.H-b[1],31,0);
    else put(40,r);
  }
  put(0,'ENDSEC',0,'EOF');
  return code.join('\r\n')+'\r\n';
}
