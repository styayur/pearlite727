// Ordered, non-destructive regeneration. An invalid feature is rejected
// before the caller can replace a target, actual part or previous sketch.
import {check,cylinder,gear,base,validateGeometry,segment,minimum} from './tech-geometry.js';
import {validatePath} from './tech-sketch.js';

export const templates={
  shaft:{length:80,d:20},stepped:{length:80,d:20,land:30,shoulder:26},
  sleeve:{length:48,d:32,bore:20},blind:{length:48,d:32,bore:20,depth:35},
  flange:{length:20,d:50,bore:20,land:8,shoulder:72},gear:{module:2,z:20,angle:20,length:12,bore:12},
  bearing:{length:24,d:30,bore:20.04},base:{length:80,width:45,height:18},
  revolve:{entity:0},extrude:{entity:0,length:20}
};
export const operations={
  groove:{x0:10,x1:15,depth:1},cut:{x0:0,x1:20,d:16},bore:{depth:20,bore:8},
  chamfer:{width:1},fillet:{r:2},keyway:{x0:3,x1:18,width:5,depth:2},
  array:{count:6,circle:34,bore:5}
};
const keys=(obj,spec)=>obj&&Object.keys(obj).length===Object.keys(spec).length&&
  Object.keys(spec).every(k=>Number.isFinite(obj[k])&&obj[k]>=0&&obj[k]<=1e5);
export function recipe(kind='stepped'){
  check(Object.hasOwn(templates,kind),'template');
  return {kind,params:{...templates[kind]},features:[]};
}
export function revolve(points){
  check(Array.isArray(points)&&points.length>=2,'profile');
  validatePath(points);
  const sections=[],start=points[0][0],length=points.at(-1)[0]-start;
  for(let i=1;i<points.length;i++){
    const [x,d]=points[i-1],[u,D]=points[i];
    check(u>=x&&d>0&&D>0,'profile');
    if(u-x<minimum){
      check(Math.abs(u-x)<1e-8&&i>1&&i<points.length-1,'profile');
    }else sections.push(segment(x-start,u-start,d*2,D*2));
  }
  return validateGeometry({sections,length});
}
function extrusion(e,L){
  if(e?.type==='circle')return cylinder(e.r*2,L);
  if(e?.type==='rectangle'){
    const [[x,y],[u,v]]=e.points;
    return base(L,Math.abs(u-x),Math.abs(v-y));
  }
  // Contours are extruded vertically into the same depth field as milling.
  // The solid is defined by a cell-centre test (96 × 96), not by a B-rep.
  check(e?.type==='contour'&&e.points.length>=3,'extrusion');
  let ps=e.points;
  if(ps.every(([x,y],i)=>y>0&&(!i||x>=ps[i-1][0]))){
    ps=[...ps,[ps.at(-1)[0],0],[ps[0][0],0]];
  }
  validatePath(ps,true);
  const axis=k=>ps.map(p=>p[k]),xmin=Math.min(...axis(0)),ymin=Math.min(...axis(1));
  const dx=Math.max(...axis(0))-xmin,dy=Math.max(...axis(1))-ymin;
  const block=base(dx,dy,L),nx=96,ny=96,depths=[];
  for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
    const x=xmin+(i+.5)*dx/nx,y=ymin+(j+.5)*dy/ny;
    let inside=false,a=ps.at(-1);
    for(const b of ps){
      if((a[1]>y)!==(b[1]>y)&&x<a[0]+(b[0]-a[0])*(y-a[1])/(b[1]-a[1]))inside=!inside;
      a=b;
    }
    depths.push(inside?0:L);
  }
  return {...block,relief:{nx,ny,depths}};
}
function initial(kind,p,sketch){
  const {d,length:L,bore:b=0,depth,shoulder,land}=p;
  if(kind==='gear')return gear(p.module,p.z,p.angle,L,b);
  if(kind==='base')return base(L,p.width,p.height);
  if(kind==='stepped'||kind==='flange'){
    check(shoulder>d,'shoulder');
    const [left,right]=kind==='stepped'?[d,shoulder]:[shoulder,d];
    return {length:L,sections:[segment(0,land,left,left,b),segment(land,L,right,right,b)]};
  }
  if(kind==='blind'){
    check(b>0,'bore');
    return {length:L,sections:[segment(0,depth,d,d,b),segment(depth,L,d)]};
  }
  if(kind==='sleeve'||kind==='bearing')check(b>0,'bore');
  if(kind==='bearing'){
    // Central oil groove on a plain sliding bearing.
    return {length:L,sections:[segment(0,.45*L,d,d,b),segment(.45*L,.55*L,d,d,b+1),segment(.55*L,L,d,d,b)]};
  }
  if(kind==='revolve'||kind==='extrude'){
    check(Number.isInteger(p.entity)&&sketch?.entities[p.entity],'reference');
    const e=sketch.entities[p.entity];
    if(kind==='extrude')return extrusion(e,L);
    check(['line','contour'].includes(e.type),'profile');
    return revolve(e.points);
  }
  return cylinder(d,L,b);
}
const interpolate=(s,x,a,b)=>s[a]+(s[b]-s[a])*(x-s.x0)/(s.x1-s.x0);
function split(g,cuts){
  const sections=[];
  for(const s of g.sections){
    const ends=[s.x0,...cuts.filter(x=>x>s.x0&&x<s.x1),s.x1];
    for(let i=1;i<ends.length;i++){
      const a=ends[i-1],b=ends[i];
      sections.push(segment(a,b,interpolate(s,a,'d0','d1'),interpolate(s,b,'d0','d1'),
        interpolate(s,a,'b0','b1'),interpolate(s,b,'b0','b1')));
    }
  }
  return {...g,sections};
}
export function feature(g,op){
  const {kind,params:p}=op;
  check(Object.hasOwn(operations,kind)&&keys(p,operations[kind]),'feature');
  check(!g.block&&!g.gear,'combination');
  if(kind==='array'){
    check(!g.holes&&Number.isInteger(p.count)&&p.count>=2&&p.count<=32&&p.circle>0,'array');
    const holes=Array.from({length:p.count},(_,i)=>{
      const a=2*Math.PI*i/p.count;
      return {r:p.bore/2,y:p.circle/2*Math.cos(a),z:p.circle/2*Math.sin(a)};
    });
    return validateGeometry({...g,holes});
  }
  if(kind==='keyway'){
    check(!g.keyway,'combination');
    return validateGeometry({...g,keyway:{...p}});
  }
  if(kind==='fillet'||kind==='chamfer'){
    const s=g.sections.at(-1),r=p.r??p.width,L=g.length,n=kind==='fillet'?16:1;
    check(r>0&&s.d0===s.d1&&L-r>s.x0,'corner');
    const ds=Array.from({length:n+1},(_,i)=>{
      const a=i/n*Math.PI/2;
      return [L-r+r*Math.sin(a),s.d1-2*r*(1-Math.cos(a))];
    });
    ds[n]=[L,s.d1-2*r];
    const next=split(g,ds.slice(0,-1).map(p=>p[0]));
    next.sections.slice(-n).forEach((t,i)=>{t.d0=ds[i][1];t.d1=ds[i+1][1]});
    return validateGeometry(next);
  }
  const left=p.x0??0,right=p.x1??p.depth;
  check(right>left&&right<=g.length,'interval');
  const next=split(g,[left,right]);
  for(const s of next.sections){
    if(s.x0<left||s.x1>right)continue;
    if(kind==='bore'){
      check(p.bore>Math.max(s.b0,s.b1),'removal');
      s.b0=s.b1=p.bore;
    }else if(kind==='cut'){
      check(p.d<Math.min(s.d0,s.d1),'removal');
      s.d0=s.d1=p.d;
    }else{
      check(p.depth>=minimum,'removal');
      s.d0-=2*p.depth;s.d1-=2*p.depth;
    }
  }
  return validateGeometry(next);
}
export function rebuild(plan,sketch){
  const {kind,params,features}=plan;
  check(Object.hasOwn(templates,kind)&&keys(params,templates[kind])&&
    Array.isArray(features)&&features.length<=32,'recipe');
  let g=validateGeometry(initial(kind,params,sketch));
  for(const op of features)g=feature(g,op);
  return g;
}
