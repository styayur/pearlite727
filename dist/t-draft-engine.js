// Lengths in mm. Deviations and simulated inspection points in µm.
// All comparisons here are on unrounded quantities, including thermal extremes.
import {assemble} from './tech-assembly.js';
import {cylinder,validateGeometry} from './tech-geometry.js';
import {fitType} from './metrology.js';

export function check(test,message='range'){
  if(!test)throw new RangeError(message);
}
export function number(value,min,max){
  check(Number.isFinite(value)&&value>=min&&value<=max);return value;
}
export const seq=(n,f)=>Array.from({length:n},(_,i)=>f(i));
export const degrees=Math.PI/180;
const near=(x,y)=>Math.abs(x-y)<1e-8;
const zero=x=>near(x,0)?0:x;
const inside=(x,low,high)=>x>=low-1e-8&&x<=high+1e-8;
export const span=v=>Math.max(...v)-Math.min(...v);
const mean=v=>v.reduce((a,b)=>a+b,0)/v.length;
export function basicPair(){
  return {D:25,EI:0,ES:21,ei:-13,es:0,tf:20,tm:20,af:18,am:12,fh:.5,fs:.5,offset:0,press:false};
}
export function fitWidths(D){
  check(number(D,18,30)>18,'step');return [13,21,33];
}
export function grade(D,width){
  if(!(D>18&&D<=30))return null;
  const index=fitWidths(D).findIndex(v=>near(width,v));
  return index<0?null:index+6;
}
export function binding(project,part){
  return {project:project?.id??'',id:part.id,revision:part.revision,name:part.name};
}
export function same(ref,project,part){
  return !!ref&&!!part&&ref.project===(project?.id??'')&&ref.id===part.id&&ref.revision===part.revision;
}
export function current(ref,ctx){
  if(!ref)return null;
  const item=ctx.parts.find(p=>same(ref,ctx.project,p));check(item,'stale');return item;
}
export function band(D,lo,hi){
  number(lo,-10000,10000);number(hi,-10000,10000);
  check(hi>lo&&D+lo*.001>0,'band');
  return {lo,hi,min:D+lo*.001,max:D+hi*.001,width:hi-lo,grade:grade(D,hi-lo)};
}
// A shifted/deformed band can change the specification of a pair. It must
// never silently change a measured or imported diameter to meet that band.
export function fit(p,shaft=null,sleeve=null){
  const D=number(p.D,.1,5000),hole=band(D,p.EI,p.ES),rod=band(D,p.ei,p.es);
  const min=zero(p.EI-p.es),max=zero(p.ES-p.ei);
  const actual=(b,fraction)=>b.min+number(fraction,0,1)*b.width/1000;
  const sleeveD=actual(hole,p.fh),shaftD=actual(rod,p.fs);
  const a=shaft??{actual:cylinder(shaftD,80)};
  const b=sleeve??{actual:cylinder(sleeveD+12,40,sleeveD)};
  check(!a.actual.gear&&!a.actual.block&&!b.actual.block&&!a.actual.keyway&&!a.actual.holes&&!b.actual.holes,'round');
  const alpha=(part,n)=>part?number(part.material.alpha,0,.0002):number(n,0,200)/1e6;
  const am=alpha(shaft,p.am),af=alpha(sleeve,p.af);
  const Tm=number(p.tm,-80,450),Tf=number(p.tf,-80,450);
  const rec=(temperature,mateTemperature)=>assemble({id:a.id,actual:a.actual,material:{alpha:am}},
    {id:b.id,actual:b.actual,material:{alpha:af}},
    {temperature,mateTemperature,offset:p.offset,press:!!p.press});
  const cold=rec(20,20),hot=rec(Tm,Tf);
  check(!cold.problems.includes('bore')&&!hot.problems.includes('bore'),'bore');
  check(Number.isFinite(cold.bore)&&Number.isFinite(hot.bore),'overlap');
  const actuals={hole:cold.bore,shaft:cold.shaft,station:cold.station};
  const kf=1+af*(Tf-20),km=1+am*(Tm-20);
  return {D,hole,shaft:rod,min,max,type:fitType(min,max),width:zero(max-min),
    actual:actuals,holePass:inside(cold.bore,hole.min,hole.max),shaftPass:inside(cold.shaft,rod.min,rod.max),
    hotRange:[zero(1000*(hole.min*kf-rod.max*km)),zero(1000*(hole.max*kf-rod.min*km))],
    af:af*1e6,am:am*1e6,cold:zero(cold.gap*1000),hot:zero(hot.gap*1000),axial:hot.axialGap,
    maxHot:zero(hot.maxGap*1000),hotStation:hot.station,pass:hot.pass,problems:hot.problems,warnings:hot.warnings};
}

export const chainDefault=()=>[
  {sign:1,L:80,minus:-.05,plus:.05,actual:80.02},
  {sign:-1,L:50,minus:-.03,plus:.02,actual:49.99},
  {sign:-1,L:29.8,minus:-.02,plus:.04,actual:29.82}
];
export function stack(rows,rss=false){
  check(Array.isArray(rows)&&rows.length>=2&&rows.length<=12,'chain');
  let nominal=0,min=0,max=0,actual=0;
  const members=rows.map(({sign,L,minus,plus,actual:v})=>{
    check(sign===1||sign===-1,'chain');
    number(L,.0001,1e5);number(minus,-1e5,1e5);number(plus,-1e5,1e5);number(v,.0001,1e5);
    check(L+minus>0&&plus>=minus,'chain');
    const a=sign*(L+minus),b=sign*(L+plus);
    nominal+=sign*L;min+=Math.min(a,b);max+=Math.max(a,b);actual+=sign*v;
    return {atMin:sign===1?L+minus:L+plus,atMax:sign===1?L+plus:L+minus,
      pass:inside(v,L+minus,L+plus),span:plus-minus,contribution:sign*v};
  });
  const center=(min+max)/2,half=Math.hypot(...members.map(r=>r.span/2));
  return {nominal:zero(nominal),min:zero(min),max:zero(max),width:max-min,actual:zero(actual),pass:inside(actual,min,max),
    members,statistical:rss?{center,sigma:half/3,min:center-half,max:center+half}:null};
}
export function traceStats(trace){
  check(Array.isArray(trace)&&trace.length>=3&&trace.length<=4096,'trace');
  trace.forEach(x=>number(x,-1e6,1e6));
  const center=mean(trace),h=trace.map(z=>z-center);
  return {center,ra:mean(h.map(Math.abs)),rq:Math.sqrt(mean(h.map(z=>z*z))),height:span(h)};
}
// Synthetic profile with zero-valued DC term on complete periods. The
// optional symmetric box filter suppresses long waves, not an ISO filter.
export function rough({a,w,cycles,window,length}){
  number(a,0,100);number(w,0,100);number(length,.001,100);
  check(Number.isInteger(cycles)&&Number.isInteger(window));
  number(cycles,1,32);number(window,0,64);
  const n=512;
  const trace=seq(n,i=>a*Math.sin(2*Math.PI*cycles*i/n)+w*Math.sin(2*Math.PI*i/n));
  const z=window?trace.map((x,i)=>x-mean(seq(2*window+1,j=>trace[(i+j-window+n)%n]))):trace;
  return {trace,z,dx:length/n,...traceStats(z)};
}
export function uncertainty({samples,step,uCal,offset,angle,lower,upper,k}){
  check(Array.isArray(samples)&&samples.length>=2&&samples.length<=50,'sample');
  samples.forEach(x=>number(x,-1e5,1e5));
  number(step,.000001,10);number(uCal,0,10);number(offset,-1000,1000);number(angle,-10000,10000);number(k,1,4);
  check(number(upper,-1e5,1e5)>number(lower,-1e5,1e5),'limits');
  const average=mean(samples),n=samples.length;
  const s=Math.sqrt(samples.reduce((t,x)=>t+(x-average)**2,0)/(n-1));
  const error=offset*Math.tan(angle*1e-6),corrected=average-error;
  const uA=s/Math.sqrt(n),uB=step/Math.sqrt(12),u=Math.hypot(uA,uB,uCal),U=k*u;
  const decision=corrected-U>=lower&&corrected+U<=upper?'accept':
    corrected+U<lower||corrected-U>upper?'reject':'review';
  return {n,average,s,error,corrected,uA,uB,u,U,decision,guard:[lower+U,upper-U]};
}

export const frameDefault=()=>({kind:'position',value:.04,system:'iso',datum:'A',modifier:'none',
  feature:'shaft',lo:24.96,hi:25,size:24.98,dx:14,dy:7,tilt:4,lobe:8});
export function validateFrame(f){
  const material=['none','M','L'].includes(f.modifier);
  check(['iso','gb','asme'].includes(f.system)&&['A','B','C'].includes(f.datum)&&material,'frame');
  check(['position','round','runout','total','flat','line','cylinder','parallel','perp'].includes(f.kind),'frame');
  check(f.modifier==='none'||f.kind==='position','modifier');
  check(f.system!=='asme'||f.modifier==='none','modifier');
  check(['shaft','bore'].includes(f.feature),'frame');
  number(f.lo,.001,99999);number(f.hi,.001,1e5);number(f.size,.001,1e5);
  check(f.hi>f.lo,'limits');number(f.value,.001,50);
  for(const e of [f.dx,f.dy,f.tilt,f.lobe])number(e,-10000,10000);
  return f;
}
export function inspectFrame(f){
  validateFrame(f);
  const {kind,dx,dy,tilt,lobe,size}=f,isHole=f.feature==='bore';
  const mmc=isHole?f.lo:f.hi,lmc=isHole?f.hi:f.lo;
  const sizePass=inside(size,f.lo,f.hi);
  const from=f.modifier==='M'?mmc:lmc;
  const bonus=f.modifier==='none'||!sizePass?0:1000*Math.abs(size-from);
  const allowed=f.value*1000+bonus;
  const boundary=f.modifier==='none'?null:from+((f.modifier==='M')===isHole?-1:1)*f.value;
  // Parallel slices of a model with linear axial drift. Form cases use a
  // symmetric model on a prescribed ideal reference, not a general fit.
  const slices=seq(9,i=>{
    const u=i/8-.5;
    const points=seq(72,j=>{
      const a=j*5*degrees;
      return (dx+u*tilt)*Math.cos(a)+dy*Math.sin(a)+lobe*Math.cos(3*a)+u*tilt;
    });
    return {u,x:dx+u*tilt,y:dy,distance:Math.hypot(dx+u*tilt,dy),radial:points};
  });
  const profile=seq(49,i=>lobe*(1-(i/24-1)**2));
  const peak=Math.max(...slices.map(s=>s.distance));
  const errors={position:2*peak,perp:Math.abs(tilt),parallel:Math.abs(tilt),flat:Math.abs(lobe),
    line:span(profile),round:2*Math.abs(lobe),cylinder:2*Math.abs(lobe)+Math.abs(tilt),
    runout:span(slices[4].radial),total:span(slices.flatMap(s=>s.radial))};
  const error=errors[kind];
  return {mmc,lmc,boundary,sizePass,error,allowed,bonus,pass:(kind!=='position'||sizePass)&&error<=allowed+1e-8,
    profile,slices:slices.map(({u,x,y,distance,radial})=>({u,x,y,distance,span:span(radial)})),trace:slices[4].radial};
}

export function rotational(g){
  validateGeometry(g);
  check(!g.block&&!g.gear&&!g.holes&&!g.keyway&&!g.relief,'profile');
  check(g.sections.length<=20,'segments');
  return g;
}
