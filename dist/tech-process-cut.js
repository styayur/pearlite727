// Dimensions in mm. Diameters, including the inner envelope, are piecewise
// linear. Split at each tool boundary AND profile intersection before clipping.
import {diameter,gear,properties} from './tech-geometry.js';

export function requireStep(ok,code){
  if(!ok)throw new RangeError(code);
}
export function number(value,min=0,max=1e5){
  requireStep(Number.isFinite(value)&&value>=min&&value<=max,'process-range');
  return value;
}
const eps=1e-9;
function at(s,x,inner){
  const a=inner?s.b0:s.d0,b=inner?s.b1:s.d1;
  return a+(b-a)*(x-s.x0)/(s.x1-s.x0);
}
function segment(s,x0,x1){
  return {x0,x1,d0:at(s,x0),d1:at(s,x1),b0:at(s,x0,true),b1:at(s,x1,true)};
}
function trim(g,end){
  return {...g,length:end,sections:g.sections.filter(s=>s.x0<end).map(s=>segment(s,s.x0,Math.min(s.x1,end)))};
}
// A single radial infeed starts at the largest outside diameter inside the
// requested window. At a shoulder, test the endpoint on the included land.
export function turnReference(g,x0,x1){
  let d=0;
  for(const s of g.sections){
    const a=Math.max(x0,s.x0),b=Math.min(x1,s.x1);
    if(b>a)d=Math.max(d,at(s,a),at(s,b));
  }
  return d;
}
function clip(g,x0,x1,tool,inner){
  const sections=[],contacts=[];
  for(const s of g.sections){
    if(s.x0>=x1||s.x1<=x0){sections.push({...s});continue}
    const u=Math.max(x0,s.x0),v=Math.min(x1,s.x1),points=[u,v];
    if(u>s.x0)sections.push(segment(s,s.x0,u));
    const a=tool(u)-at(s,u,inner),b=tool(v)-at(s,v,inner);
    if(a*b<0){
      const cross=u+(v-u)*a/(a-b);
      if(cross>u+eps&&cross<v-eps)points.splice(1,0,cross);
    }
    for(let i=1;i<points.length;i++){
      const left=points[i-1],right=points[i],t=segment(s,left,right);
      const m=(left+right)/2;
      if((tool(m)-at(s,m,inner))*(inner?1:-1)>eps){
        contacts.push({x0:left,x1:right,inner,bite:Math.abs(tool(left)-at(s,left,inner))/2,
          bite1:Math.abs(tool(right)-at(s,right,inner))/2});
        t[inner?'b0':'d0']=tool(left);
        t[inner?'b1':'d1']=tool(right);
      }
      requireStep(t.b0<t.d0&&t.b1<t.d1,'process-wall');
      sections.push(t);
    }
    if(v<s.x1)sections.push(segment(s,v,s.x1));
  }
  return {geometry:{...g,sections},contacts};
}
export function stockProfile(design,allowance=0){
  requireStep(!design.block&&!design.relief,'process-round');
  number(allowance);
  // Leave a cylindrical preform around unwrought gear teeth.
  const sections=design.sections.map(s=>({...s,d0:s.d0+2*allowance,d1:s.d1+2*allowance,
    b0:Math.max(0,s.b0-2*allowance),b1:Math.max(0,s.b1-2*allowance)}));
  return {length:design.length,sections};
}
function canContain(g,target){
  requireStep(Math.abs(g.length-target.length)<1e-7,'process-length');
  const contacts=[];
  for(const a of g.sections)for(const b of target.sections){
    const l=Math.max(a.x0,b.x0),r=Math.min(a.x1,b.x1);
    if(r<=l)continue;
    for(const inner of [false,true]){
      const gap=x=>(at(a,x,inner)-at(b,x,inner))*(inner?-1:1);
      const u=gap(l),v=gap(r);
      requireStep(Math.min(u,v)>=-eps,'process-small');
      if(Math.max(u,v)>eps)contacts.push({x0:l,x1:r,inner,bite:Math.max(0,u/2),bite1:Math.max(0,v/2)});
    }
  }
  return contacts;
}
export const holes=['drill','expand','ream','bore','hone'];
export const cuts=['turn','finish','step','groove','grind','chamfer','part','face','gear','profile',...holes];
export const mills=['plane','slot','ledge','pocket','spot','flatGrind'];
export function lathe(part,op){
  const g=part.actual,{type}=op,L=g.length;
  let inner=holes.includes(type);
  requireStep(!g.block&&(!g.gear||inner),'process-round');
  requireStep(op.clamped!==false,'process-clamp');
  const rpm=number(op.rpm??600,1,100000),feed=number(op.feed??(type==='finish'?.08:.2),.001,15);
  const radius=number(op.radius??.8,.01,20),rake=number(op.rake??8,-30,45);
  const clearance=number(op.clearance??7,1,30),lead=number(op.lead??90,10,120);
  let x0=0,x1=L,bite=0,travel=0,geometry,remainder=0,contacts=[];
  if(type==='gear'){
    const {module,z,angle=20}=op;
    requireStep(g.sections.length===1&&g.sections[0].b0===g.sections[0].b1,'process-simple');
    geometry=gear(number(module,.05),number(z,3,400),number(angle,10,35),L,g.sections[0].b0);
    contacts=canContain(g,geometry);
    travel=z*L;
  }else if(type==='profile'){
    geometry=stockProfile(part.design,op.allowance??0);
    contacts=canContain(g,geometry);
  }else if(type==='part'||type==='face'){
    x0=type==='part'?number(op.x,.01,L):L-number(op.depth,.001,L-.01);
    const stop=type==='part'?x0+number(op.width??2,.01,L-x0):L;
    geometry=trim(g,x0);
    if(stop<L)remainder=properties(g).volume-properties(trim(g,stop)).volume;
    bite=stop-x0;
    travel=(diameter(g,x0)-diameter(g,x0,true))/2;
  }else{
    x0=number(inner?0:op.x0??0,0,L);
    x1=number(inner?op.depth??L:op.x1??L,x0+.001,L);
    const original=inner?diameter(g,(x0+x1)/2,true):turnReference(g,x0,x1);
    if(inner&&type!=='drill')requireStep(g.sections.every(s=>s.x0>=x1||Math.min(s.b0,s.b1)>0),'process-pilot');
    let tool;
    if(type==='chamfer'){
      // Keep the seat diameter at the root of the chamfer.
      const width=number(op.width??1,.001,x1-x0),depth=number(op.depth??width,.001);
      x0=x1-width;
      const root=diameter(g,x0);
      tool=x=>root-2*depth*(x-x0)/width;
    }else{
      const target=number(op.diameter??original+(inner?2:-2)*number(op.depth,.001),.001);
      tool=()=>target;
    }
    ({geometry,contacts}=clip(g,x0,x1,tool,inner));
  }
  // Sample in actual contact, favouring the section with the greatest radial
  // infeed. Integral of linear diameter over each land gives spindle distance.
  let station=Math.min(geometry.length,(x0+x1)/2),sweep=0,longest=0;
  for(const c of contacts){
    const peak=Math.max(c.bite,c.bite1),width=c.x1-c.x0,x=(c.x0+c.x1)/2;
    if(peak>bite||peak===bite&&width>longest){
      station=x;inner=c.inner;bite=peak;longest=width;
    }
    if(type!=='gear')travel+=width;
    sweep+=width*diameter(c.inner?geometry:g,x,c.inner);
  }
  const beforeDiameter=diameter(g,station,inner);
  const after=diameter(geometry,station,inner);
  const cuttingSpeed=Math.PI*(inner?after:beforeDiameter)*rpm/1000;
  const seconds=60*travel/(feed*rpm);
  // Ideal cusp only. Grinding, drilling and reaming do not use the turning model.
  const point=['turn','finish','step','bore','face','profile'].includes(type)&&feed<2*radius;
  const ra=point?1000*feed**2/(32*radius):null;
  const kc=op.kc==null?null:number(op.kc,1,100000);
  const force=kc&&bite&&point&&type!=='face'?kc*feed*bite:null;
  const cutDistance=contacts.length&&type!=='gear'?Math.PI*sweep/(1000*feed):cuttingSpeed*seconds/60;
  return {geometry,x0,x1,inner,station,contacts,travel,bite,seconds,rpm,feed,cuttingSpeed,ra,force,
    power:force===null?null:force*cuttingSpeed/60,radius,rake,clearance,lead,beforeDiameter,
    diameter:after,offcutVolume:remainder,cutDistance,chipThickness:feed*Math.sin(Math.PI*lead/180)};
}

// Flat end mills sweep disks along a set of parallel line segments. A cell
// centre must be inside this union to be removed. Overlaps use max depth.
export function mill(part,op){
  const g=part.actual,{type}=op;
  requireStep(g.block,'process-block');
  const {width:W,height:H}=g.block,L=g.length;
  const {nx}=g.relief??{nx:128},ny=g.relief?.ny>1?g.relief.ny:128;
  const depths=Array.from({length:nx*ny},(_,i)=>g.relief?.depths[i%(nx*g.relief.ny)]??0);
  const r=number(op.tool??Math.min(W,L)/5,Math.max(W/ny,L/nx),2*Math.max(L,W))/2;
  const depth=number(op.depth,.001,H);
  const plane=type==='plane'||type==='flatGrind';
  const x0=plane?0:number(op.x0??0,0,L),y0=plane?-W/2:number(op.y0??0,-W/2,W/2);
  let a=x0,b=x0,c=y0,d=y0;
  if(type!=='spot')b=plane?L:number(op.x1??L,x0,L);
  if(plane){d=W/2}
  else if(type==='ledge'||type==='pocket'){
    const y1=type==='ledge'?W/2:number(op.y1,y0+2*r,W/2);
    requireStep(b-a>=2*r,'process-tool');
    a+=r;b-=r;c+=r;d=y1-r;
    if(type==='ledge'){requireStep(y0+r<=W/2,'process-tool');b+=r;d=W/2}
  }
  const passes=Math.ceil((d-c)/(1.5*r));
  requireStep(passes<=256,'process-tool');
  const step=passes?(d-c)/passes:0,paths=[];
  for(let row=0;row<=passes;row++)paths.push([row%2?b:a,c+row*step,row%2?a:b]);
  let changed=0;
  const centerCuts=[];
  for(let j=0;j<ny;j++){
    const y=(j+.5)*W/ny-W/2;
    const row=step?Math.min(passes,Math.max(0,Math.round((y-c)/step))):0;
    const line=c+row*step;
    const link=Math.floor((y-c)/(step||1));
    const join=step&&link>=0&&link<passes?(link%2?a:b):Infinity;
    for(let i=0;i<nx;i++){
      const x=(i+.5)*L/nx,k=j*nx+i;
      const distance=Math.min((x-join)**2,Math.max(0,a-x,x-b)**2+(y-line)**2);
      if(distance<=r*r+eps&&depths[k]<depth){
        if(j===Math.floor(ny/2)){
          const x0=i*L/nx,x1=(i+1)*L/nx,bite=depth-depths[k],prev=centerCuts.at(-1);
          if(prev?.x1===x0&&prev.bite===bite)prev.x1=x1;
          else centerCuts.push({x0,x1,bite,bite1:bite,inner:false});
        }
        depths[k]=depth;changed++;
      }
    }
  }
  requireStep(changed>0,'process-empty');
  const feed=number(op.feed??.08,.001,5),rpm=number(op.rpm??800,1,100000),teeth=number(op.teeth??4,1,24);
  requireStep(Number.isInteger(teeth),'process-tool');
  const stepDown=number(op.stepDown??depth,.001,H),levels=Math.ceil(depth/stepDown);
  requireStep(levels<=1000,'process-tool');
  const travel=((b-a)*(passes+1)+(d-c))*levels+depth;
  return {geometry:{...g,relief:{nx,ny,depths}},x0:Math.max(0,a-r),x1:Math.min(L,b+r),inner:false,
    rpm,feed,paths,teeth,travel,levels,centerCuts,seconds:60*travel/(rpm*feed*teeth),ra:null,
    tool:2*r,depth,cellWidth:L/nx,cellHeight:W/ny,cuttingSpeed:Math.PI*2*r*rpm/1000};
}
