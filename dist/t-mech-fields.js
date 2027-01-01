// mm, N, MPa. Strain vectors use engineering shear γxy = 2 εxy.
import {ensure,integer,value,sparse,zeros,dot,times,assemble,inspect,solve} from './t-mech-linear.js';

const square=x=>x*x;
export function checkElastic(E,nu){
  value(E,.001,1e8);value(nu,-.95,.499);
}
export function planeD(E,nu,state){
  checkElastic(E,nu);
  ensure(['stress','strain'].includes(state));
  const a=state==='stress'?E/(1-nu*nu):E*(1-nu)/((1+nu)*(1-2*nu));
  const b=a*(state==='stress'?nu:nu/(1-nu));
  return [[a,b,0],[b,a,0],[0,0,E/(2*(1+nu))]];
}
export function triangle(p,D,t){
  value(t,1e-6,1e6);
  const [[x,y],[X,Y],[u,v]]=p;
  const det=(X-x)*(v-y)-(Y-y)*(u-x);
  const metric=p.reduce((s,[a,b],i)=>s+square(a-p[(i+1)%3][0])+square(b-p[(i+1)%3][1]),0);
  const quality=2*Math.sqrt(3)*det/metric;
  ensure(quality>1e-4&&Number.isFinite(quality),'triangle');
  const a=(Y-v)/det,b=(v-y)/det,c=(y-Y)/det;
  const d=(u-X)/det,e=(x-u)/det,f=(X-x)/det;
  const B=[[a,0,b,0,c,0],[0,d,0,e,0,f],[d,a,e,b,f,c]];
  const DB=D.map(row=>B[0].map((_,j)=>row.reduce((s,w,l)=>s+w*B[l][j],0)));
  const k=B[0].map((_,i)=>B[0].map((_,j)=>det/2*t*(B[0][i]*DB[0][j]+B[1][i]*DB[1][j]+B[2][i]*DB[2][j])));
  return {B,k,area:det/2,quality};
}

function buildMesh({shape,L,H,r,n}){
  integer(n,2,22);value(L,.01,1e6);value(H,.01,1e6);
  ensure(['plain','hole','notch'].includes(shape));
  const nodes=[],cells=[];
  function quad(a,b,c,d,flip){
    if(flip)cells.push([a,b,d],[d,b,c]);
    else cells.push([a,b,c],[a,c,d]);
  }
  const nx=2*n;
  if(shape==='hole'){
    value(r,Math.min(L,H)*.005,Math.min(L,H)*.47);
    // 8n rays run from a polygon on the circle to the four rectangle edges.
    // Quadratic spacing resolves the steep hoop gradient near the free edge.
    const m=4*nx;
    for(let layer=0;layer<=n;layer++){
      const f=layer/n,s=f*(.25+.75*f);
      for(let j=0;j<m;j++){
        const side=Math.floor(j/nx),i=j%nx;
        const u=2*i/nx-1;
        const x=[L/2,-u*L/2,-L/2,u*L/2][side],y=[u*H/2,H/2,-u*H/2,-H/2][side];
        const scale=r/Math.hypot(x,y);
        nodes.push([x*(s+(1-s)*scale),y*(s+(1-s)*scale)]);
      }
      if(layer===n)break;
      for(let j=0;j<m;j++){
        const a=layer*m+j,b=layer*m+(j+1)%m;
        quad(a,a+m,b+m,b,(j+layer)%2);
      }
    }
  }else{
    const ids=new Map();
    const id=(i,j)=>{
      const k=(nx+1)*j+i;
      if(!ids.has(k)){ids.set(k,nodes.length);nodes.push([L*(i/nx-.5),H*(j/nx-.5)])}
      return ids.get(k);
    };
    ensure(shape!=='notch'||n%4===0,'notch');
    for(let j=0;j<nx;j++)for(let i=0;i<nx;i++){
      if(shape==='notch'&&i>=.375*nx&&i<.625*nx&&(j<.25*nx||j>=.75*nx))continue;
      quad(id(i,j),id(i+1,j),id(i+1,j+1),id(i,j+1),(i+j)%2);
    }
  }
  return {nodes,cells};
}
function traced(K,F,ans,fixed,dofs,k,extra={}){
  return {k,dofs,global:inspect(K,dofs),rhs:dofs.map(i=>F[i]),
    solution:dofs.map(i=>ans.u[i]),fixed:[...fixed],...extra};
}
export function plate(p){
  const {shape,L,H,t,E,nu,state,traction,method='auto'}=p;
  value(traction,-1e6,1e6);ensure(['auto','cg','band'].includes(method));
  const D=planeD(E,nu,state),{nodes,cells}=buildMesh(p);
  const K=sparse(nodes.length*2),F=zeros(K.length);
  const selected=integer(p.element??0,0,cells.length-1);
  let quality=1;
  const dofs=ids=>ids.flatMap(i=>[2*i,2*i+1]);
  cells.forEach(ids=>{
    const z=triangle(ids.map(i=>nodes[i]),D,t);
    quality=Math.min(quality,z.quality);
    assemble(K,dofs(ids),z.k);
  });
  // Self-equilibrated end tractions. Fix only the three rigid modes.
  const end=sign=>nodes.map(([x,y],i)=>({x,y,i})).filter(v=>Math.abs(v.x-sign*L/2)<L*1e-9).sort((a,b)=>a.y-b.y);
  const left=end(-1),right=end(1);
  for(const group of [left,right])for(let j=1;j<group.length;j++){
    const a=group[j-1],b=group[j],force=(b.y-a.y)*traction*t*(group===left?-1:1)/2;
    F[2*a.i]+=force;F[2*b.i]+=force;
  }
  const l=left[(left.length-1)/2].i,h=right[(right.length-1)/2].i;
  const fixed=new Map([[l*2,0],[l*2+1,0],[h*2+1,0]]);
  if(p.unsupported)throw new RangeError('fem/singular');
  const useCG=shape==='hole'&&p.n>=8;
  const ans=solve(K,F,fixed,method==='auto'?(useCG?'cg':'band'):method);
  let peak=-Infinity,vmMax=0,peakElement=0,internal=0;
  const field=cells.map((ids,i)=>{
    const {B,area}=triangle(ids.map(j=>nodes[j]),D,t);
    const e=times(B,dofs(ids).map(a=>ans.u[a]));
    const s=times(D,e),[x,y,z]=s,c=state==='strain'?nu*(x+y):0;
    const vm=Math.sqrt(.5*((x-y)**2+(x-c)**2+(y-c)**2)+3*z*z);
    const first=Math.max(c,(x+y)/2+Math.hypot((x-y)/2,z));
    internal+=area*t*dot(s,e)/2;
    if(first>peak){peak=first;peakElement=i}
    vmMax=Math.max(vmMax,vm);
    return {sx:x,sy:y,sz:c,txy:z,ex:e[0],ey:e[1],gxy:e[2],vm,first};
  });
  const {B,k}=triangle(cells[selected].map(i=>nodes[i]),D,t);
  const maxDisplacement=Math.max(...nodes.map((_,i)=>Math.hypot(ans.u[2*i],ans.u[2*i+1])));
  const coeff=traction>0?peak/traction:null;
  const total=ans.reaction.reduce((s,v,i)=>s+Math.abs(v),0);
  return {kind:'plate',nodes,cells,field,u:ans.u,peakElement,stats:ans.stats,
    trace:traced(K,F,ans,fixed,dofs(cells[selected]),k,{B,D}),
    outputs:{peak,vmMax,coeff,maxDisplacement,quality,energy:internal,
      energyGap:Math.abs(internal-dot(F,ans.u)/2),reactionNorm:total,error:ans.error,
      nodeCount:nodes.length,count:cells.length}};
}

// Axisymmetric radial elements with hoop strain u/r. The in-plane law is
// reused in (radial, hoop) coordinates. End state controls axial strain.
export function tube(p){
  const {a,b,E,nu,n,alpha,dT,state,fit=false}=p;
  integer(n,1,256);checkElastic(E,nu);
  value(a,.01,1e5);value(b,a*1.0001,1e6);value(alpha,0,1e-3);value(dT,-2000,3000);
  let pi=value(p.pi,0,1e6),po=value(p.po,0,1e6),clearance=null;
  if(fit){
    ensure(state==='stress'&&po===0,'fit');
    const {shaftE,shaftNu,interference,coreT,coreAlpha}=p;
    checkElastic(shaftE,shaftNu);value(interference,-.05*a,.05*a);
    value(coreT,-2000,3000);value(coreAlpha,0,1e-3);
    const overlap=interference/2+a*(coreAlpha*coreT-alpha*dT);
    const compliance=a*((1-shaftNu)/shaftE+((a*a+b*b)/(b*b-a*a)+nu)/E);
    pi=Math.max(0,overlap/compliance);clearance=Math.max(0,-overlap);
  }
  const D=planeD(E,nu,state).slice(0,2).map(row=>row.slice(0,2));
  const free=alpha*dT*(state==='stress'?1:1+nu),h=(b-a)/n;
  const x=Array.from({length:n+1},(_,i)=>a+h*i);
  const K=sparse(n+1),F=zeros(n+1),id=integer(p.element??0,0,n-1);
  const B=(r,i)=>[[-1/h,1/h],[(x[i+1]-r)/h/r,(r-x[i])/h/r]];
  let info;
  F[0]=2*Math.PI*a*pi;F[n]=-2*Math.PI*b*po;
  for(let i=0;i<n;i++){
    const k=[[0,0],[0,0]],g=[0,0];
    for(const [z,w] of [[-.861136311594053,.347854845137454],[.861136311594053,.347854845137454],
      [-.339981043584856,.652145154862546],[.339981043584856,.652145154862546]]){
      const r=x[i]+h*(1+z)/2,scale=Math.PI*r*w*h,m=B(r,i);
      for(let j=0;j<2;j++){
        const Db=times(D,[m[0][j],m[1][j]]);
        g[j]+=scale*free*(Db[0]+Db[1]);
        for(let l=0;l<2;l++)k[l][j]+=scale*(Db[0]*m[0][l]+Db[1]*m[1][l]);
      }
    }
    assemble(K,[i,i+1],k);F[i]+=g[0];F[i+1]+=g[1];
    if(i===id)info={k,g};
  }
  const fixed=new Map(),ans=solve(K,F,fixed);
  const A=(pi*a*a-po*b*b)/(b*b-a*a),C=a*a*b*b*(pi-po)/(b*b-a*a);
  const exact=r=>r*(free+((state==='stress'?1-nu:(1+nu)*(1-2*nu))*A+(1+nu)*C/(r*r))/E);
  const field=x.slice(0,-1).map((v,i)=>{
    const r=v+h/2,[er,et]=times(B(r,i),ans.u.slice(i,i+2));
    const [sr,st]=times(D,[er-free,et-free]);
    return {r,sr,st,sz:state==='stress'?0:nu*(sr+st)-E*alpha*dT,er,et,
      exactR:A-C/r**2,exactT:A+C/r**2};
  });
  return {kind:'tube',x,u:ans.u,field,stats:ans.stats,exact:x.map(exact),
    trace:traced(K,F,ans,fixed,[id,id+1],info.k,{g:info.g,B:B(x[id]+h/2,id),D}),
    outputs:{pi,po,clearance,inner:ans.u[0],outer:ans.u[n],exactInner:exact(a),
      wallHoop:A+C/a**2,midHoop:field[0].st,maxError:Math.max(...x.map((r,i)=>Math.abs(ans.u[i]-exact(r)))),
      error:ans.error,count:n}};
}
