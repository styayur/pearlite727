// Two project parts plus dependent fixtures. Axial coordinates in mm, angles in radians internally.
import {validateGeometry,gearRadii,diameter} from './tech-geometry.js';

export const systems=['shaft','bearing','key','coupling','gear','reducer','bolt','joint'];
export const joints=['coaxial','coincident','parallel','perpendicular','distance','fixed','revolute','prismatic'];
const pi=Math.PI,rad=pi/180,eps=1e-8;
const zero=v=>Math.abs(v)<eps?0:v;
function num(v,min,max){
  if(!Number.isFinite(v)||v<min||v>max)throw RangeError('range');
  return v;
}
const clamp=v=>Math.min(1,Math.max(-1,v));
const inv=a=>Math.tan(a)-a;
const unique=values=>[...new Set(values)];

// Exact coordinate constraints in a local planar fixture. T is the relative translation and R the rotations.
// Each row fixes a single coordinate. Detect coincident rows, inconsistent values and residual DOF.
export function solveJoints(specs){
  if(!Array.isArray(specs)||!specs.length||specs.length>16)throw RangeError('joint');
  const axes=['x','y','z','rx','ry','rz'];
  const fixed={},constraints=[],problems=[],warnings=[];
  for(const spec of specs){
    const id=typeof spec==='string'?spec:spec?.kind;
    if(!joints.includes(id))throw RangeError('joint');
    const rule={coaxial:{y:0,z:0,ry:0,rz:0},coincident:{x:0,ry:0,rz:0},parallel:{ry:0,rz:0},
      perpendicular:{rz:pi/2},distance:{x:id==='distance'?num(spec?.distance??0,-1e5,1e5):0},
      fixed:{x:0,y:0,z:0,rx:0,ry:0,rz:0},revolute:{x:0,y:0,z:0,ry:0,rz:0},
      prismatic:{y:0,z:0,rx:0,ry:0,rz:0}}[id];
    const added=[],repeated=[],conflict=[];
    for(const [axis,v] of Object.entries(rule)){
      if(!Object.hasOwn(fixed,axis)){fixed[axis]=v;added.push(axis)}
      else if(Math.abs(fixed[axis]-v)<eps)repeated.push(axis);
      else conflict.push(axis);
    }
    if(conflict.length)problems.push('conflict');
    if(repeated.length)warnings.push('redundant');
    constraints.push({kind:id,added,repeated,conflict});
  }
  const free=axes.filter(k=>!Object.hasOwn(fixed,k));
  return {fixed,free,dof:free.length,rank:6-free.length,constraints,problems:unique(problems),warnings:unique(warnings)};
}
function accessory(id,parent,ratio,extra={}){
  return {id,parent,ratio,...extra};
}
function drive(part,mate,op,r){
  const g=part.actual,h=mate.actual;
  if(!g.gear||!h.gear){r.problems.push('gears');return}
  const a=g.gear,b=h.gear;
  if(Math.abs(a.module-b.module)>eps||Math.abs(a.angle-b.angle)>eps)r.problems.push('pitch');
  const first=gearRadii(g),second=gearRadii(h);
  const reference=first.pitch+second.pitch,center=num(op.center??reference,1e-5,1e6);
  const pressure=a.angle*rad,working=Math.acos(clamp((first.base+second.base)/center));
  const basePitch=pi*a.module*Math.cos(pressure);
  const relief=num(op.backlash??0,0,pi*a.module/3);
  const backlash=zero(2*center*(inv(working)-inv(pressure))+relief*center/reference);
  const approach=q=>Math.sqrt(Math.max(0,q.tip*q.tip-q.base*q.base));
  const line=approach(first)+approach(second)-center*Math.sin(working);
  const contactRatio=zero(Math.max(0,line/basePitch));
  const tipGap=zero(center-Math.max(first.root+second.tip,second.root+first.tip));
  if(center<first.base+second.base-eps||backlash<0||tipGap<0)r.problems.push('interference');
  if(contactRatio<1-eps||center>=first.tip+second.tip)r.problems.push('mesh');
  if(backlash>=basePitch/Math.cos(working))r.problems.push('backlash');
  if(Math.max(approach(first),approach(second))>center*Math.sin(working)+eps)r.problems.push('profile');
  const minTeeth=Math.ceil(2/Math.sin(pressure)**2-1e-10);
  if(Math.min(a.z,b.z)<minTeeth)r.warnings.push('undercut');
  const ratio=b.z/a.z;
  Object.assign(r,{first,second,center,reference,working:working/rad,basePitch,backlash,tipGap,
    contactRatio,minTeeth,ratio,outputRatio:-1/ratio,phase:pi-pi/b.z,dof:1});
  r.constraints=[{kind:'revolute',body:0},{kind:'revolute',body:1},{kind:'mesh',teeth:[a.z,b.z]}];
  r.members=[accessory('input','frame',1),accessory('output','frame',-1/ratio)];
  if(r.type==='reducer'){
    for(const [i,rot] of [1,-1/ratio].entries()){
      const body=i?'output':'input',shaft=body+'Shaft',geo=i?h:g;
      const bore=diameter(geo,0,true);
      // An integral shaft is a separate teaching support when no bore exists.
      const d=bore||Math.min((i?second:first).root*.6,12);
      if(!bore)r.warnings.push('integral');
      r.members[i].parent=shaft;
      r.members.push(accessory(shaft,'frame',rot,{diameter:d}),accessory(body+'Left','frame',0),accessory(body+'Right','frame',0));
      r.constraints.push({kind:'fixed',body:i,parent:shaft},{kind:'coaxial',body:shaft});
    }
  }
}

// On each overlap the gap is affine. Check both ends using the two sides of every shoulder.
function clearance(g,h,offset,sg=1,sh=1){
  const start=offset*sg;
  let min=Infinity,max=-Infinity,station=null,shaft=null,bore=null,n=0,unbored=false;
  let i=0,j=0;
  while(i<g.sections.length&&j<h.sections.length){
    const p=g.sections[i],q=h.sections[j];
    const a=p.x0*sg,b=p.x1*sg,c=start+q.x0*sh,d=start+q.x1*sh;
    const lo=Math.max(a,c),hi=Math.min(b,d);
    if(hi>lo+1e-10)for(const x of [lo,hi]){
      const outer=sg*(p.d0+(p.d1-p.d0)*(x-a)/(b-a));
      const inner=sh*(q.b0+(q.b1-q.b0)*(x-c)/(d-c));
      const gap=zero(inner-outer);
      if(inner<=eps)unbored=true;
      if(gap<min){min=gap;station=x;shaft=outer;bore=inner}
      max=Math.max(max,gap);n++;
    }
    if(b<=d)i++;
    if(d<=b)j++;
  }
  if(!n)return null;
  return {min,max,station,shaft,bore,points:n,unbored,axial:zero((g.length-offset)*sg-h.length*sh)};
}
function support(part,mate,op,r){
  const g=part.actual,h=mate.actual;
  if(g.block||h.block||g.gear){r.problems.push('round');return}
  const offset=num(op.offset??0,0,g.length),sg=1+num(part.material?.alpha??12e-6,0,.0002)*(r.temperature-20);
  const sh=1+num(mate.material?.alpha??12e-6,0,.0002)*(r.mateTemperature-20);
  const cold=clearance(g,h,offset),hot=clearance(g,h,offset,sg,sh);
  if(!cold||!hot){r.problems.push('overlap');return}
  const target=part.design&&mate.design?clearance(part.design,mate.design,offset):null;
  const seating=g.sections.find(q=>Math.abs(q.x1-offset)<eps);
  const rightEnd=offset*sg+h.length*sh;
  const stop=g.sections.find(q=>q.x0*sg>=rightEnd-eps&&q.d0*sg>h.sections.at(-1).b1*sh+eps);
  const shoulderGap=stop?zero(stop.x0*sg-rightEnd):null;
  const shoulder=shoulderGap===0||!!seating&&seating.d1*sg>h.sections[0].b0*sh+eps;
  if(op.shoulder&&!shoulder)r.problems.push('shoulder');
  if(hot.unbored)r.problems.push('bore');
  if(hot.axial<0)r.problems.push('overhang');
  const press=!!op.press;
  if(press){
    if(hot.max>=0)r.problems.push('loose');
    if(-hot.min>num(op.maxPress??.08,0,5))r.problems.push('pressLimit');
    r.warnings.push('elasticity');
  }else if(hot.min<=0)r.problems.push('interference');
  if(hot.max>num(op.maxGap??.25,0,10000)&&!press)r.warnings.push('loose');
  const linked=press||['key','coupling'].includes(r.type);
  const mateRatio=linked?1:0;
  Object.assign(r,{coldGap:cold.min,hotGap:hot.min,designGap:target&&!target.unbored?target.min:null,gap:hot.min,
    radialGap:hot.min/2,axialGap:hot.axial,maxGap:hot.max,shaft:hot.shaft,bore:hot.bore,station:hot.station,
    points:hot.points,offset,shoulder,shoulderGap,press,dof:1,outputRatio:mateRatio,ratio:linked?1:null});
  r.members=[accessory('shaft','frame',1),accessory('hub',linked?'shaft':'frame',mateRatio)];
  r.constraints=[{kind:'coaxial'},{kind:'distance',distance:offset},{kind:linked?'fixed':'revolute'}];
  if(r.type==='key'){
    const slot=g.keyway,width=num(op.keyWidth??slot?.width??6,.01,10000);
    const height=num(op.keyHeight??6,.01,10000),length=num(op.keyLength??h.length,.01,1e5);
    if(!slot&&!op.virtualSeat)r.problems.push('keyway');
    const seatDepth=slot?.depth??height/2;
    if(!slot&&op.virtualSeat)r.warnings.push('virtual');
    const wall=Math.min(...h.sections.flatMap(q=>[q.d0-q.b0,q.d1-q.b1]))/2;
    if(width>=cold.shaft||height<=seatDepth||height-seatDepth>=wall||length>h.length+eps||
       seatDepth>=(cold.shaft-diameter(g,offset,true))/2||
       (slot&&(Math.abs(width-slot.width)>eps||offset<slot.x0-eps||offset+length>slot.x1+eps)))r.problems.push('keySize');
    r.key={width,height,length,seatDepth};
    r.members.push(accessory('key','shaft',1));r.constraints.push({kind:'key'});
  }
  if(r.type==='coupling'){
    r.members.push(accessory('driven','hub',1));r.constraints.push({kind:'fixed',body:'driven'});
  }
  if(r.type==='bearing'||r.type==='shaft'){
    const load=num(op.load??500,0,1e7),mu=num(op.mu??.01,0,2);
    const velocity=press?0:pi*hot.shaft*Math.abs(r.rpm)/60000;
    Object.assign(r,{load,mu,pressure:load/(hot.shaft*h.length*sh),velocity,power:mu*load*velocity});
    r.members.push(accessory('support','frame',0));
  }
}
function fasten(part,mate,op,r){
  const d=num(op.nominal??10,.1,1000),pitch=num(op.pitch??1.5,.05,d*.5);
  const torque=num(op.torque??20,0,1e6),k=num(op.k??.2,.03,1);
  const washer=num(op.washer??2,.05,100),nut=num(op.nut??.8*d,.1,2*d);
  const grip=part.actual.length+mate.actual.length+washer;
  const length=num(op.length??grip+nut+2*pitch,.1,5e5);
  const minBore=Math.min(...[part,mate].flatMap(p=>p.actual.sections.flatMap(q=>[q.b0,q.b1])));
  const engagement=Math.max(0,Math.min(nut,length-grip));
  if(minBore<d-eps)r.problems.push('boltBore');
  if(engagement<nut-eps)r.problems.push('engagement');
  if(Math.abs(num(op.nutPitch??pitch,.01,1e3)-pitch)>eps)r.problems.push('pitchMismatch');
  if(Math.abs(num(op.nutDiameter??d,.1,1000)-d)>eps)r.problems.push('sizeMismatch');
  if(minBore>=2*d||d>=Math.min(diameter(part.actual,0),diameter(mate.actual,mate.actual.length)))r.problems.push('washer');
  Object.assign(r,{nominal:d,pitch,torque,k,length,nut,washer,grip,engagement,turns:engagement/pitch,
    preload:1000*torque/(k*d),dof:0,rpm:0,outputRatio:0});
  r.constraints=[{kind:'coaxial'},{kind:'coincident'},{kind:'thread',pitch}];
  r.members=['first','second','bolt','washer','nut'].map(id=>accessory(id,id==='first'?'frame':'first',0));
}
function fixture(op,r){
  const joint=op.joint??'revolute',extra=op.extra??'none';
  const specs=[{kind:joint,distance:op.distance??0}];
  if(extra!=='none')specs.push({kind:extra,distance:op.extraDistance??0});
  const {constraints,problems,warnings,free,dof,fixed,rank}=solveJoints(specs);
  const axis=joint==='prismatic'?'x':'rx';
  if((joint==='revolute'||joint==='prismatic')&&!free.includes(axis))problems.push('locked');
  if(dof>1)warnings.push('free');
  if((fixed.x??0)<0&&joint!=='perpendicular')problems.push('interference');
  const rotation=free.includes('rx')?1:0;
  Object.assign(r,{constraints,problems,warnings,free,dof,fixed,rank,outputRatio:rotation,
    members:[accessory('first','frame',0),accessory('second','first',rotation)]});
}
export function assemble(part,mate,op={}){
  if(!part||!mate||part===mate||part.id!=null&&part.id===mate.id)throw RangeError('mate');
  validateGeometry(part.actual);validateGeometry(mate.actual);
  const type=op.type??'shaft';
  if(!systems.includes(type))throw RangeError('system');
  const r={type,model:'tech-assembly-1',rpm:num(op.rpm??600,-100000,100000),
    temperature:num(op.temperature??part.temperature??20,-80,450),mateTemperature:num(op.mateTemperature??mate.temperature??20,-80,450),
    members:[],problems:[],warnings:[],constraints:[],dof:0,phase:0,ratio:null,outputRatio:0};
  if(['gear','reducer'].includes(type))drive(part,mate,op,r);
  else if(type==='bolt')fasten(part,mate,op,r);
  else if(type==='joint')fixture(op,r);
  else support(part,mate,op,r);
  if(type!=='joint'&&op.extra&&op.extra!=='none'){
    const specs=[{kind:'revolute'},{kind:op.extra,distance:op.extraDistance??0}];
    const check=solveJoints(specs);
    r.constraints.push(check.constraints[1]);r.problems.push(...check.problems);r.warnings.push(...check.warnings);
    if(!check.free.includes('rx'))r.problems.push('locked');
  }
  r.problems=unique(r.problems);r.warnings=unique(r.warnings);
  r.pass=!r.problems.length;
  r.movable=r.pass&&r.dof>0;
  r.outputRpm=r.movable?zero(r.rpm*r.outputRatio):0;
  r.omega=r.movable?r.rpm*pi/30:0;r.outputOmega=r.outputRpm*pi/30;
  if(!r.pass){
    if(Object.hasOwn(r,'power')){r.power=null;r.velocity=null;r.pressure=null}
    if(Object.hasOwn(r,'preload'))r.preload=null;
  }
  return r;
}
export function motionAt(r,seconds){
  num(seconds,0,1e12);
  return poseAt(r,r.omega*seconds);
}
export function poseAt(r,angle){
  const a=r.movable?num(angle,-1e17,1e17):0;
  const slide=r.type==='joint'&&r.free?.includes('x')?(1-Math.cos(a))/2:0;
  return {input:a,output:r.phase+a*r.outputRatio,slide,angles:r.members.map(v=>(v.id==='output'?r.phase:0)+v.ratio*a)};
}
