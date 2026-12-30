// Coordinates stored as fractions of direct lattice vectors. Distances in nm.
const NA=6.02214076e23;
export const add=(a,b)=>a.map((v,i)=>v+b[i]);
export const sub=(a,b)=>a.map((v,i)=>v-b[i]);
export const mul=(a,s)=>a.map(v=>v*s);
export const dot=(a,b)=>a.reduce((z,v,i)=>z+v*b[i],0);
export const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a];
export const norm=v=>Math.hypot(...v);
export const unit=v=>mul(v,1/norm(v));
export const cart=(basis,v)=>v.reduce((p,s,i)=>add(p,mul(basis[i],s)),[0,0,0]);
const site=(f,symbol='Fe',label=symbol)=>({f,symbol,label});

// Wood et al., J. Appl. Cryst. 37, 82 (2004), CIF G23753_phase_1.
// Pnma, standard axes. Invert the four operations to generate 8d.
// On the mirror y=1/4 only four distinct positions survive.
export const asymmetric=[
  site([.18406,.05714,.33293],'Fe','Fe1 · 8d'),
  site([.03362,.25,.84089],'Fe','Fe2 · 4c'),
  site([.89417,.25,.45033],'C','C · 4c')
];
function orbit({f:[x,y,z],symbol,label}){
  const half=[[x,y,z],[.5-x,-y,.5+z],[-x,.5+y,-z],[.5+x,.5-y,.5-z]];
  const all=[...half,...half.map(v=>mul(v,-1))];
  const wrap=u=>+(u-Math.floor(u)).toFixed(8);
  return [...new Map(all.map(v=>{
    const f=v.map(wrap);
    return [f.join(','),site(f,symbol,label)];
  })).values()];
}

const cubic=(a,points,plane,direction)=>({
  axes:[a,a,a],sites:points.map(p=>site(p)),plane,direction
});
const sc=[[0,0,0]],bcc=[...sc,[.5,.5,.5]],fcc=[...sc,[.5,.5,0],[.5,0,.5],[0,.5,.5]];
export const structures={
  cementite:{axes:[.508493,.673631,.451400],sites:asymmetric.flatMap(orbit),plane:[0,1,0],direction:[1,0,0]},
  alpha:cubic(1.602e-9*300**2+2.059e-6*300+.286,bcc,[1,1,0],[1,-1,1]),
  gamma:cubic(8.1593e-6*1200+.35519,fcc,[1,1,1],[1,-1,0]),
  sc:cubic(.3,sc,[1,0,0],[0,1,0]),
  bcc:cubic(.3,bcc,[1,1,0],[1,-1,1]),
  fcc:cubic(.36,fcc,[1,1,1],[1,-1,0]),
  hcp:{axes:[.3,.3,.3*Math.sqrt(8/3)],sites:[site([0,0,0]),site([2/3,1/3,.5])],plane:[0,0,1],direction:[1,0,0]}
};
export function lattice(name,axes=structures[name]?.axes){
  if(!Object.hasOwn(structures,name)||!Array.isArray(axes)||axes.length!==3||
    !axes.every(a=>Number.isFinite(a)&&a>=.2&&a<=.9))throw RangeError('cell');
  const [a,b,c]=axes,hex=name==='hcp';
  if(name!=='cementite'&&(a!==b||!hex&&a!==c))throw RangeError('metric');
  const basis=[[a,0,0],hex?[-a/2,b*Math.sqrt(3)/2,0]:[0,b,0],[0,0,c]];
  const volume=dot(basis[0],cross(basis[1],basis[2]));
  const reciprocal=basis.map((_,i)=>mul(cross(basis[(i+1)%3],basis[(i+2)%3]),1/volume));
  const sites=structures[name].sites;
  const mass=sites.reduce((s,p)=>s+(p.symbol==='C'?12.011:55.845),0);
  return {name,basis,reciprocal,sites,volume,mass,density:mass*1e21/(NA*volume)};
}

export function indices(value){
  const v=String(value).trim().replaceAll('−','-').split(/[\s,，]+/);
  if(v.length!==3||!v.every(x=>/^[+-]?[0-6]$/.test(x))||!v.some(Number))throw RangeError('indices');
  return v.map(Number);
}
export function orientation(cell,hkl,uvw){
  const normal=cart(cell.reciprocal,hkl),vector=cart(cell.basis,uvw);
  if(!norm(normal)||!norm(vector))throw RangeError('indices');
  return {normal:unit(normal),direction:unit(vector),spacing:1/norm(normal),
    inPlane:dot(hkl,uvw)===0,angle:180/Math.PI*Math.asin(Math.min(1,Math.abs(dot(unit(normal),unit(vector)))))};
}

// Draw shared boundary sites once per physical position, but count each
// contribution to the finite block with weight 1/2 per exposed face.
export function supercell(cell,n=1){
  if(!Number.isInteger(n)||n<1||n>3)throw RangeError('copies');
  const atoms=[];
  for(let i=0;i<=n;i++)for(let j=0;j<=n;j++)for(let k=0;k<=n;k++){
    cell.sites.forEach(({f,label,symbol},index)=>{
      const point=add(f,[i,j,k]);
      if(point.every(u=>u<=n))atoms.push({point,index,label,symbol,
        weight:2**-point.filter(t=>t===0||t===n).length});
    });
  }
  return atoms;
}

// Periodic neighbour search independent of the displayed copy count.
// The Fe–C threshold is a geometric probe, not a bonding criterion.
export function coordination(cell,index,cutoff=.225){
  const home=cell.sites[index];
  if(!home||!Number.isFinite(cutoff)||cutoff<=0||cutoff>.35)throw RangeError('probe');
  const near=[];
  const n=cell.name==='cementite'?Math.ceil(cutoff/Math.min(...cell.basis.map(norm))):1;
  for(let i=-n;i<=n;i++)for(let j=-n;j<=n;j++)for(let k=-n;k<=n;k++){
    for(const site of cell.sites){
      if(home===site&&!i&&!j&&!k)continue;
      if(cell.name==='cementite'&&home.symbol===site.symbol)continue;
      const offset=sub(add(site.f,[i,j,k]),home.f);
      const distance=norm(cart(cell.basis,offset));
      near.push({offset,distance,symbol:site.symbol,label:site.label});
    }
  }
  near.sort((a,b)=>a.distance-b.distance);
  const shortest=near[0].distance;
  const limit=cell.name==='cementite'?cutoff:shortest+1e-7;
  return {shortest,limit,neighbours:near.filter(p=>p.distance<=limit)};
}

export function edges(n=1){
  const list=[];
  for(let i=0;i<=n;i++)for(let j=0;j<=n;j++){
    list.push([[0,i,j],[n,i,j]],[[i,0,j],[i,n,j]],[[i,j,0],[i,j,n]]);
  }
  return list;
}
// Intersect h·f=q with all twelve outer edges. Sort in the actual plane,
// so oblique hexagonal cells and signed indices use the same geometry.
export function section(cell,hkl,n,fraction=.5){
  if(!Number.isFinite(fraction)||fraction<0||fraction>1)throw RangeError('offset');
  const span=hkl.map(x=>x*n),lo=span.reduce((s,x)=>s+Math.min(x,0),0);
  const hi=span.reduce((s,x)=>s+Math.max(x,0),0);
  const q=lo+fraction*(hi-lo),points=[];
  for(const [a,b] of edges().map(ep=>ep.map(v=>mul(v,n)))){
    const u=dot(a,hkl),v=dot(b,hkl);
    if(u===v)continue;
    const t=(q-u)/(v-u);
    if(t<0||t>1)continue;
    const p=add(a,mul(sub(b,a),t));
    if(points.every(other=>norm(sub(p,other))>1e-9))points.push(p);
  }
  if(points.length>2){
    const center=mul(points.reduce(add),1/points.length);
    const delta=p=>cart(cell.basis,sub(p,center));
    const x=unit(delta(points[0])),y=cross(unit(cart(cell.reciprocal,hkl)),x);
    const phase=p=>Math.atan2(dot(y,delta(p)),dot(x,delta(p)));
    points.sort((a,b)=>phase(a)-phase(b));
  }
  return {q,points};
}
