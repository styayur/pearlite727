import {equilibrium,slowCooled} from './science.js';
function bounded(value,lo,hi,integral=false){
  if(!Number.isFinite(value)||value<lo||value>hi||integral&&!Number.isInteger(value))throw RangeError('grain input');
  return value;
}

// Homogeneous solidification of a fictitious one-component melt, SI.
export function nucleus(deltaT,gamma=.2,latent=1.9e9,Tm=1811){
  bounded(deltaT,0,300);bounded(gamma,.05,.55);bounded(latent,1e8,1e10);bounded(Tm,500,3000);
  const driving=latent*deltaT/Tm;
  const energy=radius=>{
    if(!Number.isFinite(radius)||radius<0)throw RangeError('radius');
    return 4*Math.PI*radius**2*(gamma-radius*driving/3);
  };
  return {driving,critical:driving?2*gamma/driving:null,
    barrier:driving?16*Math.PI*gamma**3/(3*driving**2):null,energy};
}

// Low-carbon ferritic steel teaching window in µm. Refuse extrapolation.
export function hallPetch(d){
  bounded(d,1,100);
  return 100+600/Math.sqrt(d); // MPa, Takaki et al. 2014
}
export function forestResistance(rho,G=80e9,b=.248e-9,alpha=.3){
  bounded(rho,0,1e16);bounded(G,1e9,500e9);bounded(b,1e-11,1e-9);bounded(alpha,0,1);
  return alpha*G*b*Math.sqrt(rho)/1e6; // shear MPa
}
export function bypassResistance(spacing,G=80e9,b=.248e-9){
  bounded(spacing,10,1000);bounded(G,1e9,500e9);bounded(b,1e-11,1e-9);
  return G*b/(spacing*1e-9)/1e6; // shear MPa for line tension Gb²/2
}
export function sizeMisfit(solute,host=124){
  bounded(solute,75,200);bounded(host,75,200);
  return (solute-host)/host;
}
export function heatRoute(carbon,temperature){
  bounded(carbon,.05,1.2);bounded(temperature,700,1000);
  const state=equilibrium(carbon,temperature);
  const gamma=state.phases.find(p=>p.symbol==='γ');
  const pearlite=slowCooled(carbon).pearliteFraction;
  return {state,gamma:state.invariant?null:gamma?.fraction??0,pearlite};
}

// A periodic 2-D square lattice, eight neighbours with equal bond weights.
// Seeded draws are deterministic so saved inputs and sweep count suffice.
export const side=96;
const count=side**2;
const at=(x,y)=>((x+side)%side)+((y+side)%side)*side;
const neighbours=Array.from({length:count},(_,i)=>{
  const x=i%side,y=Math.floor(i/side);
  return [at(x-1,y),at(x+1,y),at(x,y-1),at(x,y+1),
    at(x-1,y-1),at(x+1,y+1),at(x+1,y-1),at(x-1,y+1)];
});
const wrap=(u,v)=>Math.min(Math.abs(u-v),side-Math.abs(u-v));
function random(seed){
  let state=seed;
  return n=>{
    state=(Math.imul(1664525,state)+1013904223)>>>0;
    return Math.floor(state/4294967296*n);
  };
}
export function grainStats(labels,stored=0){
  const seen=new Int32Array(count),stack=new Uint16Array(count),areas=[0],cells=[];
  let links=0,old=0,filled=0;
  for(let i=0;i<count;i++){
    if(labels[i]>0)old++;
    if(labels[i]!==0)filled++;
    for(const j of neighbours[i])if(labels[j]!==labels[i])links++;
    if(!labels[i]||seen[i])continue;
    // Count components, not unique orientations. A shrinking grain can split.
    const group=areas.length;
    let n=1,total=0;
    stack[0]=i;seen[i]=group;
    while(n){
      const k=stack[--n];
      total++;
      for(const j of neighbours[k])if(!seen[j]&&labels[j]===labels[i]){
        stack[n++]=j;seen[j]=group;
      }
    }
    cells.push(i);areas.push(total);
  }
  const number=areas.length-1;
  const diameter=number?areas.reduce((sum,a)=>sum+2*Math.sqrt(a/Math.PI),0)/number:0;
  return {seen,cells,areas,diameter,number,bonds:links/2,energy:links/2+stored*old,
    filled:filled/count,renewed:(filled-old)/count};
}

export function createGrains({kind='solidify',seeds=45,seed=727,stored=4,sites=8,active=true}={}){
  if(!['solidify','coarsen','recrystallize'].includes(kind))throw RangeError('mode');
  bounded(seeds,1,120,true);bounded(seed,1,9999,true);bounded(stored,0,8,true);bounded(sites,1,32,true);
  const rand=random(seed);
  const labels=new Int16Array(count),distances=new Float64Array(count);
  const initial=new Int16Array(count);
  const origins=[];
  while(origins.length<seeds){
    const i=rand(count);
    if(!origins.includes(i))origins.push(i);
  }
  // Simultaneous isotropic fronts, one lattice step per update. The closest
  // nucleus wins. Fixed seed order breaks equal-distance ties.
  distances.fill(Infinity);
  origins.forEach((position,j)=>{
    const x=position%side,y=Math.floor(position/side);
    for(let i=0;i<count;i++){
      const d=wrap(i%side,x)**2+wrap(Math.floor(i/side),y)**2;
      if(d<distances[i]){distances[i]=d;initial[i]=j+1}
    }
  });
  if(kind==='solidify'){
    if(active)for(const i of origins)labels[i]=initial[i];
  }else labels.set(initial);
  const rx=kind==='recrystallize';
  if(rx){
    // Discrete nuclei of radius two. Reject touching embryos.
    const centers=[];
    for(let k=0;k<2000&&centers.length<sites;k++){
      const i=rand(count),x=i%side,y=Math.floor(i/side);
      if(centers.some(([u,v])=>wrap(x,u)**2+wrap(y,v)**2<=25))continue;
      centers.push([x,y]);
      for(let dx=-2;dx<=2;dx++)for(let dy=-2;dy<=2;dy++)
        if(dx*dx+dy*dy<=4)labels[at(x+dx,y+dy)]=-centers.length;
    }
    if(centers.length!==sites)throw RangeError('nuclei');
  }
  let step=0,moves=0;
  const stats=()=>({...grainStats(labels,rx?stored:0),step,moves});
  return {labels,stats,advance(){
    moves=0;step++;
    if(kind==='solidify'){
      if(active)for(let i=0;i<count;i++)if(!labels[i]&&distances[i]<=step*step){labels[i]=initial[i];moves++}
      return;
    }
    for(let k=0;k<count;k++){
      const i=rand(count),from=labels[i],around=neighbours[i],to=labels[around[rand(8)]];
      if(from===to||rx&&to>0)continue;
      // ΔH = change in unlike bonds plus loss of stored energy. Old sites
      // can be replaced by recrystallized sites, never the reverse.
      let change=rx&&from>0?-stored:0;
      for(const j of around)change+=(labels[j]!==to)-(labels[j]!==from);
      if(change<=0){labels[i]=to;moves++}
    }
  }};
}
