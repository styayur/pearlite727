// Orthogonal cells or angular strips; no constructive-solid library or display
// tolerance participates in dimensional measurement.
import {check,gearProfile,validateGeometry} from './tech-geometry.js';

const tau=2*Math.PI;
export const difference=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
export const cross=([x,y,z],[u,v,w])=>[y*w-z*v,z*u-x*w,x*v-y*u];
export const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const range=(n,f)=>Array.from({length:n},(_,i)=>f(i));
const unit=(x,r,a)=>[x,r*Math.cos(a),r*Math.sin(a)];
const orient=(a,b,c)=>(b[1]-a[1])*(c[2]-a[2])-(b[2]-a[2])*(c[1]-a[1]);

// All arcs are shared by index. A radius-zero ring naturally collapses to one
// vertex. Singular caps are never "closed" by fictitious zero-area facets.
function builder(){
  const vertices=[],faces=[],index=new Map();
  const point=p=>{
    const k=p.map(x=>Math.round(x*1e8)).join(',');
    if(!index.has(k)){
      index.set(k,vertices.length);
      vertices.push(p);
    }
    return index.get(k);
  };
  function tri(a,b,c){
    if(a!==b&&a!==c&&b!==c)faces.push([a,b,c]);
  }
  function panel(a,b,c,d){tri(a,b,c);tri(a,c,d)}
  function bridge(left,right,flip=false){
    for(let i=0,j=left.length-1;i<left.length;j=i++){
      if(flip)panel(left[i],left[j],right[j],right[i]);
      else panel(left[j],left[i],right[i],right[j]);
    }
  }
  // Ear clipping applies only to simple end polygons, cut radially through
  // each bore centre before entering this routine. Abort on an ambiguous ear.
  function cap(ids,flip){
    const s=ids.slice();
    while(s.length>2){
      let found=false;
      for(let i=0;i<s.length;i++){
        const a=s.at(i-1),b=s[i],c=s[(i+1)%s.length];
        const A=vertices[a],B=vertices[b],C=vertices[c];
        if(orient(A,B,C)<=1e-12)continue;
        if(s.some(j=>j!==a&&j!==b&&j!==c&&orient(A,B,vertices[j])>=-1e-12&&
          orient(B,C,vertices[j])>=-1e-12&&orient(C,A,vertices[j])>=-1e-12))continue;
        if(flip)tri(c,b,a);else tri(a,b,c);
        s.splice(i,1);found=true;break;
      }
      check(found,'triangulation');
    }
  }
  return {point,tri,panel,bridge,cap,mesh:{vertices,faces}};
}
function cells(g,B){
  const {nx:N,ny:M,depths}=g.relief??{nx:1,ny:1,depths:[0]};
  const {width,height}=g.block,dx=g.length/N,dy=width/M,bottom=-height/2;
  // Merge only globally identical adjacent rows / columns. Exact plateaus
  // stay coplanar, with no T-junctions or decimation of measured elevations.
  function cuts(size,count,stride,step){
    const marks=[0];
    for(let i=1;i<size;i++)for(let j=0;j<count;j++){
      const k=i*stride+j*step;
      if(depths[k]!==depths[k-stride]){marks.push(i);break}
    }
    return [...marks,size];
  }
  const xs=cuts(N,M,1,N),ys=cuts(M,N,N,1),nx=xs.length-1,ny=ys.length-1;
  const level=(i,j)=>i<0||j<0||i>=nx||j>=ny?bottom:height/2-depths[ys[j]*N+xs[i]];
  const point=(i,j,z)=>B.point([xs[i]*dx,ys[j]*dy-width/2,z]);
  // Split corner edges at every neighbouring height to avoid T-junctions.
  const edge=(i,j,lo,hi)=>[...new Set([lo,hi,level(i,j),level(i-1,j),level(i,j-1),level(i-1,j-1)])]
    .filter(t=>t>=lo&&t<=hi).sort((a,b)=>a-b).map(t=>point(i,j,t));
  function wall(i,j,u,v,lo,hi){
    if(hi<=lo)return;
    const a=edge(i,j,lo,hi),b=edge(u,v,lo,hi);
    for(let k=1;k<b.length;k++)B.tri(a[0],b[k-1],b[k]);
    for(let k=1;k<a.length;k++)B.tri(a[k-1],b.at(-1),a[k]);
  }
  for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
    const z=level(i,j);
    if(z===bottom)continue;
    B.panel(point(i,j,z),point(i+1,j,z),point(i+1,j+1,z),point(i,j+1,z));
    B.panel(point(i,j,bottom),point(i,j+1,bottom),point(i+1,j+1,bottom),point(i+1,j,bottom));
    wall(i,j,i+1,j,level(i,j-1),z);
    wall(i+1,j,i+1,j+1,level(i+1,j),z);
    wall(i+1,j+1,i,j+1,level(i,j+1),z);
    wall(i,j+1,i,j,level(i-1,j),z);
  }
}
function turned(g,B,n){
  const k=g.holes?.length??1,m=Math.max(4,Math.ceil(n/k)),N=k*m;
  const gear=g.gear?gearProfile(g,n<64?4:12):null;
  const angles=gear?gear.map(([y,z])=>Math.atan2(z,y)):range(N,i=>i*tau/N);
  const key=g.keyway;
  let first,last,foot;
  if(key){
    const R=g.sections.find(s=>s.x1>key.x0).d0/2;
    const a=Math.asin(key.width/(2*R));
    first=Math.PI/2-a;last=Math.PI/2+a;foot=R-key.depth;
    for(const angle of [first,last])if(angles.every(x=>Math.abs(x-angle)>1e-9))angles.push(angle);
    angles.sort((a,b)=>a-b);
  }
  function ring(x,d,outer=false){
    return outer&&gear?gear.map(([y,z])=>B.point([x,y,z])):angles.map(a=>B.point(unit(x,d/2,a)));
  }
  const slot=(x,d)=>{
    const full=ring(x,d),i=angles.findIndex(a=>Math.abs(a-first)<1e-9),j=angles.findIndex(a=>Math.abs(a-last)<1e-9);
    const low=[B.point([x,key.width/2,foot]),B.point([x,-key.width/2,foot])];
    return {loop:[...full.slice(0,i+1),...low,...full.slice(j)],waste:[...full.slice(i,j+1),...low.reverse()]};
  };
  const count=2*Math.max(6,Math.ceil(n/6));
  const drill=(x,i)=>{
    const h=g.holes[i];
    return range(count,j=>{
      const a=tau*(i/k+j/count);
      return B.point([x,h.y+h.r*Math.cos(a),h.z+h.r*Math.sin(a)]);
    });
  };
  function end(x,outside,inside,flip){
    if(!g.holes){
      B.bridge(outside,inside,flip);
      return;
    }
    const half=count/2;
    for(let i=0;i<k;i++){
      const next=(i+1)%k,front=drill(x,i),back=drill(x,next);
      const arc=loop=>range(m+1,j=>loop[(m*i+j)%N]);
      B.cap([...arc(outside),back[0],...back.slice(half).reverse(),
        ...new Set(arc(inside).reverse()),...front.slice(0,half+1).reverse()],flip);
    }
  }
  let outer,inner;
  for(const s of g.sections){
    const a=ring(s.x0,s.d0,true),b=ring(s.x0,s.b0);
    if(!outer)end(s.x0,a,b,true);
    else{
      B.bridge(outer,a);
      B.bridge(inner,b,true);
    }
    outer=ring(s.x1,s.d1,true);inner=ring(s.x1,s.b1);
    B.bridge(b,inner,true);
    if(key&&key.x0>=s.x0&&key.x1<=s.x1){
      const left=slot(key.x0,s.d0),right=slot(key.x1,s.d1);
      B.bridge(a,ring(key.x0,s.d0));
      B.bridge(left.loop,right.loop);
      B.bridge(ring(key.x1,s.d1),outer);
      B.cap(left.waste,false);B.cap(right.waste,true);
    }else B.bridge(a,outer);
  }
  end(g.length,outer,inner,false);
  g.holes?.forEach((_,i)=>B.bridge(drill(0,i),drill(g.length,i),true));
}
export function geometryMesh(g,n=96){
  validateGeometry(g);
  check(Number.isInteger(n)&&n>=12&&n<=360);
  const B=builder();
  if(g.block)cells(g,B);
  else turned(g,B,n);
  return B.mesh;
}
export function auditMesh({vertices,faces}){
  let signed=0,area=0,bad=0,open=0,winding=0,multiple=0;
  const edges=new Map();
  const pair=(a,b)=>{
    const key=Math.min(a,b)*vertices.length+Math.max(a,b);
    let edge=edges.get(key);
    if(!edge){edge={count:0,sum:0};edges.set(key,edge)}
    edge.count++;edge.sum+=a<b?1:-1;
  };
  for(const [i,j,k] of faces){
    const a=vertices[i],b=vertices[j],c=vertices[k];
    const n=cross(difference(b,a),difference(c,a)),size=Math.hypot(...n);
    if(!(size>1e-15))bad++;
    signed+=dot(a,n)/6;area+=size/2;
    pair(i,j);pair(j,k);pair(k,i);
  }
  for(const {count,sum} of edges.values()){
    if(count===1)open++;
    else if(count>2)multiple++;
    else if(sum)winding++;
  }
  return {closed:open+multiple+bad===0,oriented:!winding&&signed>0,open,multiple,bad,winding,
    volume:signed,area,vertices:vertices.length,faces:faces.length};
}
export function collisionProxy(g){
  validateGeometry(g);
  if(g.block){
    const {width,height}=g.block;
    const top=height/2-Math.min(...(g.relief?.depths??[0]));
    return {type:'box',min:[0,-width/2,-height/2],max:[g.length,width/2,top]};
  }
  return {type:'cylinders',segments:g.sections.map(s=>({x0:s.x0,x1:s.x1,radius:Math.max(s.d0,s.d1)/2}))};
}
