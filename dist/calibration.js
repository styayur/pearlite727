import {experiments,errors} from './evidence.js';
import {t975} from './personal-math.js';

const mean=a=>a.reduce((s,v)=>s+v,0)/a.length;
const check=b=>{if(!b)throw new RangeError('Invalid observations, weights, split or rank')};
const groupBy=(rows,key)=>{
  const groups=new Map();
  for(const r of rows){
    const k=key(r);
    if(!groups.has(k))groups.set(k,[]);
    groups.get(k).push(r);
  }
  return [...groups.values()];
};
export function isolate(rows,groupKeys=['id']){
  for(const key of groupKeys){
    const seen=new Map();
    for(const r of rows){
      check(r[key]!=null&&r[key]!==''&&['fit','hold','shift'].includes(r.role));
      check(!seen.has(r[key])||seen.get(r[key])===r.role);
      seen.set(r[key],r.role);
    }
  }
}
// Relative precision w=1/u². Absolute residual scale estimated on the fit only.
export function regression(rows){
  check(rows.length>=3&&rows.every(r=>Number.isFinite(r.x)&&Number.isFinite(r.y)&&
    Number.isFinite(r.w??1)&&(r.w??1)>0));
  const sum=f=>rows.reduce((s,r)=>s+(r.w??1)*f(r),0);
  const total=sum(()=>1),x0=sum(r=>r.x)/total,y0=sum(r=>r.y)/total;
  const xx=sum(r=>(r.x-x0)**2);
  check(rows.some(r=>r.x!==rows[0].x)&&xx>0&&Number.isFinite(xx));
  const b=sum(r=>(r.x-x0)*(r.y-y0))/xx,a=y0-b*x0;
  const predict=x=>y0+b*(x-x0);
  const sse=sum(r=>(predict(r.x)-r.y)**2),variance=sse/(rows.length-2);
  const half=t975(rows.length-2)*Math.sqrt(variance);
  check([a,b,variance,half].every(Number.isFinite));
  function interval(x,w=1){
    check(Number.isFinite(x)&&Number.isFinite(w)&&w>0);
    const leverage=1/total+(x-x0)**2/xx;
    return {value:predict(x),confidence:half*Math.sqrt(leverage),prediction:half*Math.sqrt(leverage+1/w)};
  }
  return {a,b,sse,predict,interval,halfA:interval(0).confidence,halfB:half/Math.sqrt(xx),x0,y0};
}
// Variable projection: for a fixed decay rate k, a and b are linear.
// Search a bounded, dimensionless rate k·range on a logarithmic mesh.
export function saturating(rows){
  const xs=rows.map(r=>r.x),min=Math.min(...xs),range=Math.max(...xs)-min;
  check(range>0&&rows.length>=4);
  const trial=log=>{
    const k=Math.exp(log)/range,basis=x=>-Math.expm1(-k*(x-min));
    const line=regression(rows.map(r=>({...r,x:basis(r.x)})));
    return {a:line.a,b:line.b,min,k,log,sse:line.sse,predict:x=>line.predict(basis(x))};
  };
  let best=trial(-5);
  for(let j=-49;j<=30;j++){
    const model=trial(j/10);
    if(model.sse<best.sse)best=model;
  }
  let lo=Math.max(-5,best.log-.1),hi=Math.min(3,best.log+.1);
  for(let i=0;i<36;i++){
    const a=trial((2*lo+hi)/3),b=trial((lo+2*hi)/3);
    if(a.sse<b.sse)hi=b.log;else lo=a.log;
  }
  const local=trial((lo+hi)/2);
  return best.sse<local.sse?best:local;
}
export function propagated(dx,dy,ux,uy,rho=0){
  check([dx,dy,ux,uy,rho].every(Number.isFinite)&&ux>=0&&uy>=0&&Math.abs(rho)<=1);
  return Math.hypot(dx*ux+rho*dy*uy,Math.sqrt(1-rho**2)*dy*uy);
}
export function bootstrap(rows,seed=727,count=600){
  check(rows.every(r=>r.role==='fit')&&Number.isInteger(seed)&&Number.isInteger(count)&&count>=50&&count<=5000);
  const groups=groupBy(rows,r=>r.id),values=[];
  let state=seed>>>0;
  const next=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
  for(let i=0;i<count;i++){
    const resampled=groups.flatMap(()=>groups[Math.floor(next()*groups.length)]);
    if(new Set(resampled.map(r=>r.x)).size>1)values.push(regression(resampled).b);
  }
  check(values.length>=count*.8);
  values.sort((a,b)=>a-b);
  return {seed,count,valid:values.length,low:values[Math.floor(.025*values.length)],high:values[Math.ceil(.975*values.length)-1]};
}
export function crossValidate(rows,fit=regression){
  check(rows.every(r=>r.role==='fit'));
  const groups=groupBy(rows,r=>r.id);
  check(groups.length>=3);
  const residuals=[];
  for(const group of groups){
    const model=fit(rows.filter(r=>r.id!==group[0].id));
    for(const r of group)residuals.push(model.predict(r.x)-r.y);
  }
  return {...errors(residuals),folds:groups.length};
}
export function metrics(rows){
  const y0=mean(rows.map(r=>r.y)),sst=rows.reduce((s,r)=>s+(r.y-y0)**2,0);
  const e=errors(rows.map(r=>r.residual));
  return {...e,n:rows.length,r2:sst>0&&rows.some(r=>r.y!==rows[0].y)?1-rows.length*e.rmse**2/sst:null};
}
export function study(kind){
  check(['fatigue','thermal'].includes(kind));
  const frozen=experiments()[kind],rows=frozen.results;
  isolate(rows);
  if(kind==='fatigue'){
    isolate(rows.filter(r=>r.id.startsWith('Pure-')),['max']);
    for(const r of rows)check(r.role===(r.id.startsWith('6 days-')?'shift':[500,520,540,560].includes(r.max)?'hold':'fit'));
  }
  const train=rows.filter(r=>r.role==='fit'),line=regression(train);
  const domain=[Math.min(...train.map(r=>r.x)),Math.max(...train.map(r=>r.x))];
  const points=rows.map(r=>({...r,...line.interval(r.x),outside:r.x<domain[0]||r.x>domain[1]}));
  const groups={};
  for(const role of ['fit','hold','shift']){
    const data=points.filter(r=>r.role===role);
    groups[role]={...metrics(data),outside:data.filter(r=>r.outside).length,baseline:metrics(data.map(r=>({...r,residual:line.y0-r.y})))};
  }
  const nonlinear=saturating(train);
  return {kind,train,points,groups,domain,line,nonlinear,
    boot:bootstrap(train),cv:crossValidate(train),cvNonlinear:crossValidate(train,saturating)};
}
export function explore(study,{omitted='',precision=1,dx=0}={}){
  check(Number.isFinite(precision)&&precision>=.1&&precision<=10&&Number.isFinite(dx)&&dx>=0);
  const rows=study.train.filter(r=>r.id!==omitted).map(r=>({...r,w:r.x>study.line.x0?precision:1}));
  const fit=regression(rows);
  return {n:rows.length,a:fit.a,b:fit.b,shift:fit.b-study.line.b,ux:propagated(fit.b,1,dx,0)};
}
