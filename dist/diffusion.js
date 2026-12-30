// One-dimensional, cell-centred finite volumes. Concentrations in wt% C,
// length in m, time in s, D in m²/s. Constant density is a scenario input.
export const rho=7600;
export const length=.003;
export const baseRun={boundary:'surface',mode:'thermal',temperature:1248,
  initial:.2,surface:.9,right:.1,threshold:.45,representative:.7,
  manual:20,hours:4,cells:80,ratio:.25};

function bound(v,min,max){
  if(!Number.isFinite(v)||v<min||v>max)throw RangeError('domain');
  return v;
}

// Park et al. (2012), Table 3 A1. One representative C is held constant.
export function diffusivity(T,C){
  bound(T,1183,1400);bound(C,0,1);
  return 1e-4*(.07+.06*C)*Math.exp(-32000/(1.99*T));
}
export function diffusionChecks(){
  // Table 2, fitted in a decarburized layer. Two temperatures, two
  // different initial cast-iron compositions, not four independent heats.
  const data=[[1248,.7,3.89,1.89],[1248,.7,4.35,1.81],[1373,.95,3.89,8.66],[1373,.95,4.35,7.76]];
  const rows=data.map(([T,C,bulk,value])=>{
    const model=diffusivity(T,C),reported=value*1e-11;
    return {T,C,bulk,model,reported,residual:model-reported};
  });
  const scores=predict=>{
    const diff=rows.map(row=>predict(row)-row.reported);
    const mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
    return {mae:mean(diff.map(Math.abs)),rmse:Math.sqrt(mean(diff.map(x=>x*x))),
      bias:mean(diff),relative:mean(diff.map((x,i)=>Math.abs(x)/rows[i].reported))};
  };
  return {rows,fit:scores(row=>row.model),fixed:scores(row=>diffusivity(row.T,.5))};
}

// Long runs use the eigenvectors of the very same explicit FV update.
// Subtract the steady field so the remaining faces have homogeneous BCs.
// Power the update by an integer number of steps, NOT exp(-D k² t).
// Also sum each boundary flux by a finite geometric series, independently
// of the final inventory. Keep direct stepping as a strict extrema fallback.
function propagate(first,r,steps,leftFixed,rightFixed,surface,right){
  const n=first.length;
  const mean=first.reduce((sum,v)=>sum+v,0)/n;
  const slope=rightFixed?(right-surface)/n:0;
  const state=Float64Array.from(first,(_,i)=>leftFixed?surface+(i+.5)*slope:mean);
  const lo=Math.min(...first,leftFixed?surface:Infinity,rightFixed?right:Infinity);
  const hi=Math.max(...first,leftFixed?surface:-Infinity,rightFixed?right:-Infinity);
  if(lo===hi)return {state:first.slice(),left:0,right:0};
  const delta=first.map((v,i)=>v-state[i]);
  const basis=new Float64Array(n);
  let left=-steps*r*slope,rightNet=-left;
  // Sealed: kπ/N (k=0 is the retained mean). Fixed/sealed: (k+½)π/N.
  // Fixed/fixed: (k+1)π/N, including the alternating mode.
  for(let k=leftFixed?0:1;k<n;k++){
    const theta=Math.PI*(k+(rightFixed?1:leftFixed ? .5:0))/n;
    let num=0,den=0;
    for(let i=0;i<n;i++){
      const x=(i+.5)*theta,y=leftFixed?Math.sin(x):Math.cos(x);
      basis[i]=y;num+=delta[i]*y;den+=y*y;
    }
    const amplitude=num/den;
    const loss=4*r*Math.sin(theta/2)**2;
    const decay=loss<1?Math.exp(steps*Math.log1p(-loss)):Math.pow(1-loss,steps);
    const sum=amplitude*(1-decay)/loss;
    if(leftFixed)left-=2*r*sum*basis[0];
    if(rightFixed)rightNet-=2*r*sum*basis[n-1];
    const coefficient=amplitude*decay;
    for(let i=0;i<n;i++)state[i]+=coefficient*basis[i];
  }
  if(!state.every(v=>v>=lo&&v<=hi))return null;
  return {state,left,right:rightNet};
}

export function solve(options={},{allowPowers=true}={}){
  const p={...baseRun,...options};
  const {boundary,mode,temperature,representative,initial,surface,right,hours,cells:n,ratio}=p;
  if(!['surface','closed','cosine','reservoirs'].includes(boundary)||
    !['thermal','manual'].includes(mode)||!Number.isInteger(n)||n%2!==0)throw RangeError('scheme');
  bound(n,10,160);bound(ratio,.05,1/3);
  for(const c of [initial,surface,right,p.threshold])bound(c,0,1);
  const D=mode==='thermal'?diffusivity(temperature,representative):bound(p.manual,.01,150)*1e-12;
  const t=3600*bound(hours,0,12),dx=length/n;
  const steps=Math.ceil(D*t/(ratio*dx**2)),dt=steps?t/steps:0,r=D*dt/dx**2;
  // A fixed boundary is dx/2 from its end cell, so that cell has
  // coefficients (1-3r, r, 2r). Reject unstable inputs before iterating.
  if(r>1/3+1e-13)throw RangeError('stability');
  const mass=w=>rho*w/100;
  const leftFixed=boundary==='surface'||boundary==='reservoirs',rightFixed=boundary==='reservoirs';
  const m=(surface+initial)/2;
  const k=Math.PI/(2*n),amp=(surface-initial)/2*Math.sin(k)/k;
  let u=Float64Array.from({length:n},(_,i)=>{
    if(boundary==='closed')return i<n/2?surface:initial;
    if(boundary==='cosine')return m+amp*Math.cos(Math.PI*(i+.5)/n);
    return initial;
  });
  const first=u.slice(),sum=a=>mass(a.reduce((s,v)=>s+v,0))*dx;
  let v=new Float64Array(n),leftMass=0,rightMass=0;
  const powered=allowPowers&&steps*n>4e6?propagate(first,r,steps,leftFixed,rightFixed,surface,right):null;
  if(powered){
    u=powered.state;
    leftMass=mass(powered.left)*dx;
    rightMass=mass(powered.right)*dx;
  }else for(let j=0;j<steps;j++){
    // Each face transfer is used once by each adjacent cell, with opposite sign.
    let incoming=leftFixed?2*r*(surface-u[0]):0;
    leftMass+=mass(incoming)*dx;
    for(let i=0;i<n-1;i++){
      const outgoing=r*(u[i]-u[i+1]);
      v[i]=u[i]+(incoming-outgoing);
      incoming=outgoing;
    }
    const outgoing=rightFixed?2*r*(u[n-1]-right):0;
    rightMass-=mass(outgoing)*dx;
    v[n-1]=u[n-1]+(incoming-outgoing);
    const temp=u;u=v;v=temp;
  }
  const faces=Array.from({length:n+1},(_,i)=>{
    const a=i?u[i-1]:leftFixed?surface:u[0];
    const b=i<n?u[i]:rightFixed?right:u[n-1];
    const gradient=mass(b-a)/((i===0||i===n)?dx/2:dx);
    return {x:i*dx,gradient,flux:-D*gradient,wt:i===0?a:i===n?b:(a+b)/2};
  });
  const initialMass=sum(first),finalMass=sum(u);
  const residual=finalMass-initialMass-leftMass-rightMass;
  const depth=boundary==='surface'?penetration(u,surface,initial,p.threshold,dx,t):null;
  return {p,u,first,D,t,n,dx,dt,r,steps,powered:!!powered,initialMass,finalMass,leftMass,rightMass,residual,
    faces,depth,minimum:Math.min(...u),maximum:Math.max(...u)};
}

// Interpolate between cell centres and the prescribed surface. An uncrossed
// threshold at the far wall is reported as a lower bound on the penetration.
function penetration(u,surface,initial,threshold,dx,t){
  if(threshold<=initial||surface<=threshold)return {reason:'noThreshold'};
  if(!t)return {metres:0};
  let x=0,c=surface;
  for(let i=0;i<u.length;i++){
    const next=(i+.5)*dx;
    if(u[i]<=threshold)return {metres:x+(next-x)*(c-threshold)/(c-u[i])};
    c=u[i];x=next;
  }
  return {reason:'pastWall',metres:length};
}

// Independent Neumann eigenfunction solution, averaged over each cell.
// The factor sinc(pi/(2N)) converts point values to cell means.
export function cosineError(n,ratio,tScale=.1){
  const D=5e-11,t=tScale*length**2/D;
  const run=solve({boundary:'cosine',mode:'manual',manual:D*1e12,hours:t/3600,
    cells:n,ratio,surface:1,initial:0});
  const sinc=Math.sin(Math.PI/(2*n))/(Math.PI/(2*n));
  const ref=Array.from({length:n},(_,i)=>.5+.5*sinc*Math.cos(Math.PI*(i+.5)/n)*Math.exp(-(Math.PI**2)*tScale));
  const error=Math.max(...ref.map((v,i)=>Math.abs(v-run.u[i])));
  const discreteDecay=Math.exp(-4*n*n*Math.sin(Math.PI/(2*n))**2*tScale);
  const timeError=Math.max(...run.first.map((v,i)=>Math.abs(.5+(v-.5)*discreteDecay-run.u[i])));
  return {n,ratio,dt:run.dt,steps:run.steps,error,timeError,massError:Math.abs(run.residual),min:run.minimum};
}

// Fixed concentration at x=0, zero flux at L. Exact finite-slab series for
// average concentrations, only used for smooth positive-time benchmarks.
export function slabError(n,ratio,tScale=.1){
  bound(tScale,.001,.2);
  const run=solve({boundary:'surface',mode:'manual',manual:50,hours:tScale*length**2/5e-11/3600,
    cells:n,ratio,surface:1,initial:0});
  const ref=Array.from({length:n},(_,i)=>{
    let c=1;
    for(let j=0;j<80;j++){
      const mu=(j+.5)*Math.PI;
      c-=2*n/(mu*mu)*(Math.cos(mu*i/n)-Math.cos(mu*(i+1)/n))*Math.exp(-mu*mu*tScale);
    }
    return c;
  });
  return {...run,error:Math.max(...ref.map((v,i)=>Math.abs(v-run.u[i])))};
}

export function audit(){
  const grids=[20,40,80,160].map(n=>{
    const cosine=cosineError(n,.25),slab=slabError(n,.25);
    return {...cosine,slab:slab.error,openResidual:Math.abs(slab.residual)};
  });
  const times=[.3,.15,.075].map(ratio=>cosineError(80,ratio));
  return {grids,times};
}
