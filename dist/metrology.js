// Laboratory units: lengths in mm, fit offsets explicitly in µm.
// Three teaching examples for 18 < D ≤ 30 mm only (see DATA-POLICY).
const widths={6:13,7:21,8:33};
function range(x,min,max){
  if(!Number.isFinite(x)||x<min||x>max)throw RangeError('measurement outside domain');
  return x;
}
export function fitType(min,max){
  if(!Number.isFinite(min)||!Number.isFinite(max)||min>max)throw RangeError('clearance');
  return min>=0?'clearance':max<=0?'interference':'transition';
}
export function fit({basic,basis,holeGrade,shaftGrade,offset,holeActual,shaftActual}){
  if(!['H','h'].includes(basis)||!Object.hasOwn(widths,holeGrade)||!Object.hasOwn(widths,shaftGrade)||
      !(range(basic,18,30)>18))throw RangeError('fit example');
  for(const n of [offset,holeActual,shaftActual])range(n,-100,100);
  const hw=widths[holeGrade],sw=widths[shaftGrade];
  const ei=basis==='H'?0:offset,es=basis==='h'?0:offset;
  const part=(lo,hi,actual)=>({lo,hi,width:hi-lo,min:basic+lo/1000,max:basic+hi/1000,
    size:basic+actual/1000,pass:actual>=lo&&actual<=hi});
  const hole=part(ei,ei+hw,holeActual),shaft=part(es-sw,es,shaftActual);
  const min=hole.lo-shaft.hi,max=hole.hi-shaft.lo;
  return {hole,shaft,min,max,type:fitType(min,max),gap:holeActual-shaftActual};
}

// Worst-case closure. Each member is signed and can have asymmetric limits.
export function chain(members){
  if(!Array.isArray(members)||!members.length)throw RangeError('empty chain');
  return members.reduce((acc,{min,max,sign})=>{
    if(!Number.isFinite(min)||!Number.isFinite(max)||min>max||![1,-1].includes(sign))throw RangeError('chain');
    return {min:acc.min+(sign===1?min:-max),max:acc.max+(sign===1?max:-min)};
  },{min:0,max:0});
}

export const divisions={caliper:.05,micrometer:.01,dial:.01,cmm:.001};
export function scale(instrument,reading){
  const step=divisions[instrument];
  if(!step||!Object.hasOwn(divisions,instrument))throw RangeError('instrument');
  // Exact half divisions round toward positive infinity, including below zero.
  const units=range(reading,-1,50)*Math.round(1/step);
  const ticks=Math.round(units+2*Number.EPSILON*Math.max(1,Math.abs(units)));
  const cycle=instrument==='micrometer'?50:instrument==='caliper'?20:100;
  const main=Math.floor(ticks/cycle)*cycle*step;
  return {main,tick:((ticks%cycle)+cycle)%cycle,step,reading:Number((ticks*step).toFixed(4))};
}
export function gauge(kind,actual,lower,upper){
  if(!['plug','ring'].includes(kind)||![actual,lower,upper].every(n=>Number.isFinite(n)&&n>0)||lower>=upper)throw RangeError('limits');
  // Ideal rigid GO and NO-GO, disregarding wear and gauge-maker tolerances.
  const go=kind==='plug'?actual>=lower:actual<=upper;
  const noGo=kind==='plug'?actual>upper:actual<lower;
  return {go,noGo,pass:go&&!noGo};
}
export function circleThrough(points){
  if(!Array.isArray(points)||points.length!==3||points.some(p=>!Array.isArray(p)||p.length!==2||!p.every(Number.isFinite)))throw RangeError('contacts');
  const [[x,y],[u,v],[m,n]]=points;
  const a=u-x,b=v-y,c=m-x,d=n-y,det=2*(a*d-b*c);
  if(Math.abs(det)<1e-9)throw RangeError('collinear contacts');
  const h=((a*a+b*b)*d-(c*c+d*d)*b)/det,k=(a*(c*c+d*d)-c*(a*a+b*b))/det;
  return {x:x+h,y:y+k,diameter:2*Math.hypot(h,k)};
}
export function summarize(readings,step){
  const n=readings.length;
  if(!n||!readings.every(Number.isFinite)||!Number.isFinite(step)||step<=0)throw RangeError('samples');
  const mean=readings.reduce((a,b)=>a+b,0)/n;
  const uA=n>1?Math.sqrt(readings.reduce((s,x)=>s+(x-mean)**2,0)/(n*(n-1))):null;
  const uB=step/Math.sqrt(12);
  return {n,mean,uA,uB,uc:uA===null?null:Math.hypot(uA,uB)};
}

export function seeded(seed){
  if(!Number.isInteger(seed)||seed<0||seed>0xffffffff)throw RangeError('seed');
  let state=seed;
  return ()=>{
    state=(Math.imul(1664525,state)+1013904223)>>>0;
    return (state+.5)/4294967296;
  };
}
