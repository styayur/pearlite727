// Cell-centred finite volumes. The two material zones have equal storage
// coefficients but may have very different conductivities or diffusivities.
import {R} from './thermodynamics.js';

export const units={
  diffusion:{length:'mm',value:'kg/m³',time:'s',flux:'kg/(m²·s)',total:'kg/m'},
  heat:{length:'mm',value:'K',time:'s',flux:'W/m²',total:'J/m'},
  phase:{length:'1',value:'1',time:'1',flux:'1',total:'1'}
};
const grid={n:48,cfl:.85,seed:727,dimension:2};
export const initial={
  diffusion:{...grid,shape:'disk',boundary:'sealed',length:1,low:1,high:9,reservoir:0,ratio:.3,
    T:1220,D0:2e-5,Q:130000},
  heat:{...grid,shape:'uniform',boundary:'film',length:40,low:300,high:1050,reservoir:298,ratio:1,
    k:32,rho:7800,cp:510,h:2200},
  phase:{...grid,shape:'noise',boundary:'periodic',length:1,low:-.12,high:.12,kappa:.0006,W:1}
};
export const domains={
  n:[8,128],cfl:[.01,1],seed:[0,2147483647],dimension:[1,2],length:[.01,1000],ratio:[.01,100],
  T:[350,2000],D0:[1e-8,.01],Q:[5000,250000],k:[.1,500],rho:[100,24000],cp:[10,5000],h:[0,50000],
  kappa:[.00001,.02],W:[.1,5]
};
export function limits(kind,key){
  if(['low','high','reservoir'].includes(key))return kind==='phase'?[-1,1]:kind==='heat'?[1,3500]:[0,100];
  return domains[key];
}
export const boundaries={heat:['film','sealed','fixed','periodic'],diffusion:['sealed','fixed','periodic'],phase:['periodic','sealed']};
export const shapes=['uniform','couple','disk','wave','noise'];
const inRange=(v,[a,b])=>Number.isFinite(v)&&v>=a&&v<=b;
export function validate(kind,p){
  if(!Object.hasOwn(initial,kind)||!p||typeof p!=='object')throw new RangeError('kind');
  if(!shapes.includes(p.shape)||!boundaries[kind].includes(p.boundary))throw new RangeError('shape or boundary');
  if((kind==='phase'&&p.length!==1)||(kind!=='heat'&&p.dimension!==2))throw new RangeError('dimension');
  for(const k of Object.keys(initial[kind])){
    if(k==='shape'||k==='boundary')continue;
    if(!inRange(p[k],limits(kind,k))||(['seed','n','dimension'].includes(k)&&!Number.isInteger(p[k])))
      throw new RangeError(k);
  }
  for(const k of Object.keys(p))if(!Object.hasOwn(initial[kind],k))throw new RangeError(k);
}
function makeField(kind,p,ny,paint){
  const {n,low,high}=p,field=new Float64Array(n*ny);
  if(paint!=null){
    if(!Array.isArray(paint)||paint.length!==field.length)throw new RangeError('field size');
    for(let i=0;i<field.length;i++){
      if(!inRange(paint[i],limits(kind,'low')))throw new RangeError('field value');
      field[i]=paint[i];
    }
    return field;
  }
  let seed=p.seed;
  for(let i=0;i<field.length;i++){
    const x=(i%n+.5)/n,y=(Math.floor(i/n)+.5)/ny;
    let f=1;
    if(p.shape==='wave')f=.5+.5*Math.cos(2*Math.PI*x)*(ny>1?Math.cos(2*Math.PI*y):1);
    if(p.shape==='couple')f=+(x<.5);
    if(p.shape==='disk')f=+((x-.5)**2+(y-.5)**2<.045);
    if(p.shape==='noise'){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      f=seed/4294967296;
    }
    field[i]=low+f*(high-low);
  }
  return field;
}
function sum(a){
  let s=0;
  for(const x of a)s+=x;
  return s;
}
export function createField(kind,parameters=initial[kind],paint=null){
  validate(kind,parameters);
  const p={...parameters};
  const {n,dimension,boundary}=p,ny=dimension===1?1:n;
  const heat=kind==='heat',phase=kind==='phase';
  const length=p.length*(phase?1:.001),dx=length/n,volume=dx**dimension;
  const capacity=heat?p.cp*p.rho:1;
  const D=heat?p.k/capacity:phase?p.kappa:p.D0*Math.exp(-p.Q/(R*p.T));
  const start=makeField(kind,p,ny,paint);
  const u=start.slice(),count=u.length;
  const rate=new Float64Array(count),exchange=new Float64Array(count);
  const progress=heat?new Float64Array(count):null;
  const right=new Float64Array(count),down=new Float64Array(count);
  const Dcell=x=>x<Math.floor(n/2)||phase?D:D*p.ratio;
  let bound=0;
  for(let i=0;i<count;i++){
    const x=i%n,y=Math.floor(i/n),a=Dcell(x),b=Dcell((x+1)%n);
    if(x<n-1||boundary==='periodic')right[i]=2*a*b/(a+b);
    if(ny>1&&(y<ny-1||boundary==='periodic'))down[i]=a;
    const faces=+(x===0||x===n-1)+(ny>1&&+(y===0||y===ny-1));
    // Face value at half a cell; film resistance in series with that half.
    if(boundary==='fixed')exchange[i]=faces*2*a;
    if(boundary==='film'&&p.h>0)exchange[i]=faces*dx/(capacity/p.h+dx/(2*a));
  }
  for(let i=0;i<count;i++){
    const left=i%n?i-1:i+n-1,up=i>=n?i-n:i+count-n;
    bound=Math.max(bound,(right[i]+right[left]+down[i]+down[up]+exchange[i])/(dx*dx));
  }
  // Include the largest local derivative in the Allen–Cahn monotonicity
  // bound, so both [-1,1] and discrete energy descent hold without clipping.
  if(phase)bound+=2*p.W;
  const dt=p.cfl/bound;
  if(!(dt>0&&Number.isFinite(dt)))throw new RangeError('time step');
  const total=sum(u)*volume*capacity;
  return {kind,p,ny,D,dx,volume,dt,capacity,start,u,progress,right,down,exchange,rate,
    total,steps:0,time:0,transferred:0};
}
const east=(i,n)=>i%n===n-1?i-n+1:i+1;
const south=(i,n,count)=>i+n>=count?i+n-count:i+n;
export function advance(s,steps=1,signal){
  if(!Number.isSafeInteger(steps)||steps<0||steps>100000||s.steps+steps>10000000)
    throw new RangeError('steps');
  const {p,kind,dt,dx,volume,capacity,u,right,down,rate,progress,exchange}=s;
  const {n}=p,r=dt/(dx*dx),count=u.length;
  for(let j=0;j<steps;j++){
    if(signal?.aborted)return false;
    let net=0;
    rate.fill(0);
    for(let i=0;i<count;i++){
      const a=east(i,n),b=south(i,n,count);
      const x=right[i]*(u[a]-u[i]),y=down[i]*(u[b]-u[i]);
      const boundary=exchange[i]?(p.reservoir-u[i])*exchange[i]:0;
      rate[i]+=x+y+boundary;
      rate[a]-=x;
      rate[b]-=y;
      net+=boundary;
    }
    for(let i=0;i<count;i++){
      const v=u[i];
      const change=kind==='phase'?dt*p.W*v*(1-v*v):0;
      rate[i]=v+r*rate[i]+change;
      if(!Number.isFinite(rate[i]))throw new Error('Non-finite state');
    }
    // Passive, normalised first-order teaching kinetics. No latent heat.
    if(progress)for(let i=0;i<count;i++){
      const k=.55*Math.exp(-(((u[i]-780)/120)**2));
      progress[i]+=(1-progress[i])*(-Math.expm1(-k*dt));
    }
    u.set(rate);
    s.transferred+=net*r*volume*capacity;
    s.time=++s.steps*dt;
  }
  return true;
}
export function diagnostics(s){
  const {u,p,kind,dx,volume,total,capacity,transferred}=s;
  const integral=sum(u)*volume*capacity,mean=sum(u)/u.length;
  let local=0,gradient=0,low=Infinity,high=-Infinity;
  for(let i=0;i<u.length;i++){
    low=Math.min(low,u[i]);high=Math.max(high,u[i]);
    if(kind==='phase'){
      local+=p.W/4*(1-u[i]**2)**2*volume;
      gradient+=(s.right[i]*(u[i]-u[east(i,p.n)])**2+
        s.down[i]*(u[i]-u[south(i,p.n,u.length)])**2)*volume/(2*dx*dx);
    }
  }
  if(kind==='phase')return {mean,low,high,local,gradient,energy:local+gradient};
  const output={mean,low,high,integral,transferred,balance:integral-total-transferred};
  if(s.progress)output.converted=sum(s.progress)/u.length;
  return output;
}
// Report the flux on the positive face. Boundary entries use outward orientation.
export function probe(s,x,y){
  const {p,u,dx,capacity,ny}=s,n=p.n;
  if(!Number.isInteger(x)||!Number.isInteger(y)||x<0||x>=n||y<0||y>=ny)throw new RangeError('probe');
  const i=y*n+x,value=u[i];
  const point={x:(x+.5)*dx,y:ny===1?null:(y+.5)*dx,value};
  if(s.kind==='phase')return {...point,local:p.W/4*(1-value**2)**2};
  const exposed=+(x===0||x===n-1)+(ny>1&&+(y===0||y===ny-1));
  const outer=exposed?s.exchange[i]/exposed*(value-p.reservoir):0;
  const q=(weight,j)=>capacity*(weight?weight*(value-u[j]):outer)/dx;
  point.qx=q(s.right[i],east(i,n));
  if(ny>1)point.qy=q(s.down[i],south(i,n,u.length));
  if(s.progress)point.converted=s.progress[i];
  return point;
}

// Save an exact checkpoint so large projects reopen without a synchronous replay.
// The initial field and step count remain available for independent recomputation.
export function checkpoint(s){
  const {kind,p,start,u,progress,steps,transferred}=s;
  return {kind,p:{...p},start:[...start],u:[...u],progress:progress?[...progress]:null,steps,transferred};
}
export function resume(record){
  const {kind,p,start,u,progress,steps,transferred}=record;
  const s=createField(kind,p,start);
  const [lo,hi]=limits(kind,'low');
  if(!Number.isInteger(steps)||!inRange(steps,[0,10000000])||!inRange(transferred,[-1e16,1e16])||
    !Array.isArray(u)||u.length!==s.u.length||!u.every(v=>inRange(v,[lo-1e-8,hi+1e-8])))
    throw new RangeError('checkpoint');
  if(s.progress){
    if(!Array.isArray(progress)||progress.length!==u.length||!progress.every(v=>inRange(v,[0,1])))
      throw new RangeError('progress');
    s.progress.set(progress);
  }
  s.u.set(u);s.steps=steps;s.time=steps*s.dt;s.transferred=transferred;
  return s;
}
