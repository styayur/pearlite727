// Section and end views share the same member coordinates used by the kinematics.
import {diameter,gearProfile} from './tech-geometry.js';
import {stroke,disk,guide,outline,number as n} from './tech-measure-ui.js';
const green='#285d4d',copper='#8f502e',ink='#253e37',ivory='#f7f5ec',red='#962d23';
const maxD=g=>Math.max(...g.sections.flatMap(q=>[q.d0,q.d1]));
const outlineCache=new WeakMap();
function gearPath(geo){
  if(!outlineCache.has(geo)){
    const points=gearProfile(geo,8),path=new Path2D();
    for(const p of points)path.lineTo(...p);
    path.closePath();outlineCache.set(geo,path);
  }
  return outlineCache.get(geo);
}
function spoke(c,x,y,r,a,colour){
  const polar=t=>[x+Math.cos(t)*r,y+Math.sin(t)*r];
  const end=polar(a);
  stroke(c,[[x,y],end],colour,3);disk(c,...end,4,ivory,colour,2);
}
function arrow(c,x,y,r,speed){
  if(!speed)return;
  const a=speed>0?-.65:-2.5,b=speed>0?-2.5:-.65;
  c.beginPath();c.arc(x,y,r,b,a,speed<0);c.strokeStyle=ink;c.lineWidth=2;c.stroke();
  c.save();c.translate(x+r*Math.cos(a),y+r*Math.sin(a));c.rotate(a+(speed>0?1:-1)*Math.PI/2);
  stroke(c,[[0,0],[-8,-4],[-8,4]],ink,1,ink);c.restore();
}
function wheel(c,geo,q,x,y,s,a,colour,fill,rpm,reducer){
  c.save();c.translate(x,y);c.rotate(a);c.scale(s,s);
  const path=gearPath(geo);c.fillStyle=fill;c.fill(path);c.strokeStyle=colour;c.lineWidth=1.2/s;c.stroke(path);c.restore();
  c.setLineDash([6,5]);disk(c,x,y,q.pitch*s,'transparent',colour,1);c.setLineDash([]);
  const bore=diameter(geo,0,true)/2;
  const size=Math.max(3,bore*s);
  disk(c,x,y,size,reducer?'#63736a':ivory,colour);
  if(reducer)disk(c,x,y,size*.6,'#becdc0',ink);
  spoke(c,x,y,.76*q.root*s,a,colour);arrow(c,x,y,q.root*s*.63,rpm);
}
function train(c,g,h,r,pos,lift){
  const y=186;
  const span=r.center+r.first.tip+r.second.tip;
  const s=Math.min(576/span,141/Math.max(r.first.tip,r.second.tip));
  const x=336-span*s/2+r.first.tip*s-lift*.35;
  const X=x+r.center*s+lift*.7;
  if(r.type==='reducer'){
    c.fillStyle='#dae2d8';c.strokeStyle='#748b78';c.lineWidth=1.3;
    c.beginPath();c.roundRect(20,24,632,316,18);c.fill();c.stroke();
    for(const i of [37,635])for(const j of [43,322])disk(c,i,j,6,'#718c7c',ink);
  }
  wheel(c,g,r.first,x,y,s,pos.input,green,'#9fbfac',r.omega,r.type==='reducer');
  wheel(c,h,r.second,X,y,s,pos.output,copper,'#e2ba92',r.outputOmega,r.type==='reducer');
  c.setLineDash([8,4]);stroke(c,[[x-26,y],[X+26,y]],ink,1);
  c.setLineDash([]);stroke(c,[[x,343],[x,354],[X,354],[X,343]],r.pass?green:red,2);
  c.textAlign='center';c.fillStyle=ink;c.fillText('a = '+n(r.center,3)+' mm',336,380);
  c.fillText('z₁ = '+g.gear.z+'   /   z₂ = '+h.gear.z,336,27);
}
function bearings(c,g,h,r,pos,lift){
  const hMax=maxD(h),gMax=maxD(g),w=Math.max(g.length,r.offset+h.length);
  const s=Math.min(420/w,215/Math.max(hMax,gMax));
  const x=232-w*s/2,Y=175,X=x+r.offset*s;
  const edge=r.pass?copper:red;
  const shaft='#a2c3b3',bronze='#e5bc92';
  if(r.type==='shaft'||r.type==='bearing'){
    const floor=Y+hMax*s/2+24;
    stroke(c,[[X-12,floor],[X+4,Y+hMax*s*.27],[X+h.length*s-4,Y+hMax*s*.27],[X+h.length*s+12,floor]],'#7b8e83',2,'#cbd5cb');
    stroke(c,[[X-26,floor],[X+h.length*s+26,floor]],ink,3);
  }
  outline(c,g,x,Y,s,s,shaft,green);
  for(const side of [-1,1]){
    c.save();c.beginPath();c.rect(0,side===-1?0:Y,672,side===-1?Y:390-Y);c.clip();
    outline(c,h,X,Y+side*lift*.6,s,s,bronze,edge);c.restore();
  }
  if(r.key){
    const top=Y-s*(r.shaft/2-r.key.seatDepth+r.key.height)-lift*.34;
    c.fillStyle='#697387';c.strokeStyle=ink;c.fillRect(X,top,r.key.length*s,r.key.height*s);c.strokeRect(X,top,r.key.length*s,r.key.height*s);
  }
  if(r.type==='coupling'){
    const x2=X+h.length*s+lift;
    c.fillStyle='#769784';c.fillRect(x2,Y-r.shaft*s/2,Math.min(76,449-x2),r.shaft*s);
    stroke(c,[[x2,Y-hMax*s*.45],[x2,Y+hMax*s*.45]],copper,5);
  }
  c.setLineDash([6,5]);stroke(c,[[10,Y],[459,Y]],ink,1.2);c.setLineDash([]);
  const yMark=Y-Math.sin(pos.input)*g.sections.at(-1).d1*s*.38;
  stroke(c,[[x+g.length*s-18,yMark],[x+g.length*s,yMark]],green,3);
  const center=558,scale=158/Math.max(hMax,r.shaft);
  disk(c,center,Y,79,bronze,edge,2);
  disk(c,center,Y,r.bore*scale/2,ivory,copper,2);
  disk(c,center,Y,r.shaft*scale/2,shaft,r.pass?green:red,2);
  spoke(c,center,Y,64,pos.output,edge);spoke(c,center,Y,.36*r.shaft*scale,pos.input,green);
  if(r.key){
    c.save();c.translate(center,Y);c.rotate(pos.input);c.fillStyle='#596982';
    c.fillRect(-r.key.width*scale/2,-scale*(r.shaft/2-r.key.seatDepth+r.key.height),r.key.width*scale,r.key.height*scale);c.restore();
  }
  arrow(c,center,Y,95,r.omega);
  const witness=x+r.station*s;
  stroke(c,[[witness,316],[witness,Y+Math.max(hMax,gMax)*s/2+7]],r.pass?green:red,1.7);
  c.textAlign='center';c.fillStyle=ink;c.fillText('x = '+n(r.station,3)+' mm',229,350);
  c.fillText('ΔØ '+n(r.gap*1000,2)+' µm',551,350);
}
function bolt(c,g,h,r,lift){
  const s=Math.min(495/Math.max(r.length,r.grip+r.nut),220/Math.max(maxD(g),maxD(h),2*r.nominal));
  const X=74,Y=182,d=r.nominal*s;
  outline(c,g,X,Y,s,s,'#b1cbbe',green);
  outline(c,h,X+g.length*s+lift*.25,Y,s,s,'#e2bb96',copper);
  const a=X+r.grip*s+lift*.5;
  c.fillStyle='#6e827c';c.strokeStyle=ink;c.lineWidth=1.4;
  const rect=(x,y,w,height)=>{c.fillRect(x,y,w,height);c.strokeRect(x,y,w,height)};
  rect(X-lift*.3,Y-d/2,r.length*s,d);rect(X-d*.6-lift*.3,Y-.85*d,d*.6,d*1.7);
  c.fillStyle='#758389';rect(a-r.washer*s,Y-d,r.washer*s,2*d);
  c.fillStyle='#a99272';rect(a+lift*.25,Y-.85*d,r.nut*s,1.7*d);
  const end=X+r.length*s-lift*.3;
  for(let j=0;j<200&&j*r.pitch*s<=r.length*s*.35;j++){
    const x=end-j*r.pitch*s;stroke(c,[[x,Y-d/2],[x-r.pitch*s*.45,Y+d/2]],ink,1);
  }
  c.setLineDash([7,4]);stroke(c,[[18,Y],[651,Y]],ink,1);c.setLineDash([]);
  c.textAlign='center';c.fillStyle=ink;c.fillText('M'+n(r.nominal)+' × '+n(r.pitch)+'    L = '+n(r.length)+' mm',336,355);
}
function fixture(c,g,h,r,pos,lift){
  const distance=r.fixed?.x??0,turn=r.fixed?.rz??0;
  const s=Math.min(245/Math.max(g.length,h.length,Math.abs(distance)+h.length),134/Math.max(maxD(g),maxD(h)));
  const y=turn?76:187,X=270+distance*s+lift+30*pos.slide;
  outline(c,g,270-g.length*s,y,s,s,'#9bbbad',green);
  c.save();c.translate(X,y);c.rotate(turn);
  outline(c,h,0,0,s,s,'#d9b28a',r.pass?copper:red);c.restore();
  disk(c,270,y,6,ivory,green);
  spoke(c,X,y,21,pos.output,r.pass?copper:red);
  c.fillStyle=ink;c.textAlign='center';c.fillText('DOF = '+r.dof,336,356);
}
export function renderAssembly(c,g,h,r,pos,exploded=false){
  guide(c,0,0,672,390);c.font=(c.canvas.clientWidth<450?'600 26px':'600 19px')+' system-ui';const lift=exploded?62:0;
  if(!h||!r||!r.members.length){
    const s=Math.min(516/g.length,228/maxD(g));outline(c,g,336-g.length*s/2,185,s,s,'#9bbbad',green);return;
  }
  if(['gear','reducer'].includes(r.type))train(c,g,h,r,pos,lift);
  else if(r.type==='bolt')bolt(c,g,h,r,lift);
  else if(r.type==='joint')fixture(c,g,h,r,pos,lift);
  else bearings(c,g,h,r,pos,lift);
}
