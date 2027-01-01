// A bounded 2D geometric-constraint solver. Entity indices reference shared
// vertices of one polyline or independent entities. No input is ever mutated.
import {check,minimum} from './tech-geometry.js';
import {rebuild} from './tech-geometry-features.js';
export const entities=['point','line','circle','arc','rectangle','contour','center','construction'];
export const relations=['x','y','length','horizontal','vertical','parallel','perpendicular','angle',
  'coincident','concentric','tangent'];
export const binary=['parallel','perpendicular','coincident','concentric','tangent'];
export const dimensional=['x','y','length','angle'];
const round=e=>e.type==='circle'||e.type==='arc';
const number=n=>Number.isFinite(n)&&Math.abs(n)<=10000;
const delta=(p,q)=>[q[0]-p[0],q[1]-p[1]];
const norm=v=>Math.hypot(...v);
const cross=(a,b)=>a[0]*b[1]-a[1]*b[0];
const near=(p,q)=>norm(delta(p,q))<minimum;
const radians=Math.PI/180;
export function shaftSketch(){
  return {entities:[{type:'contour',points:[[0,10],[30,10],[30,13],[80,13]]}],
    constraints:[{kind:'x',a:0,edge:0,value:0},{kind:'y',a:0,edge:0,value:10},
      {kind:'horizontal',a:0,edge:0},{kind:'length',a:0,edge:0,value:30},
      {kind:'vertical',a:0,edge:1},{kind:'length',a:0,edge:1,value:3},
      {kind:'horizontal',a:0,edge:2},{kind:'length',a:0,edge:2,value:50}]};
}
function validateEntities(sketch){
  check(Array.isArray(sketch?.entities)&&sketch.entities.length<=48&&Array.isArray(sketch.constraints)&&
    sketch.constraints.length<=96,'size');
  let count=0;
  for(const e of sketch.entities){
    check(entities.includes(e.type)&&Array.isArray(e.points),'entity');
    const n=e.points.length;
    count+=n;
    check(count<=128&&(e.type==='contour'?n>=2&&n<=64:n===(e.type==='point'||round(e)?1:2)),'points');
    for(let i=0;i<n;i++){
      const p=e.points[i];
      check(Array.isArray(p)&&p.length===2&&p.every(number)&&(!i||!near(p,e.points[i-1])),'point');
    }
    if(round(e))check(number(e.r)&&e.r>=minimum,'radius');
    if(e.type==='arc')check(number(e.start)&&number(e.end)&&Math.abs(e.end-e.start)>1e-5&&Math.abs(e.end-e.start)<360,'arc');
    if(e.type==='rectangle')check(delta(...e.points).every(a=>Math.abs(a)>=minimum),'rectangle');
    if(e.type==='contour')validatePath(e.points);
  }
}
// Reject reversals, crossings and non-adjacent endpoint contact before making a
// solid. Near-collinear triples are deliberately treated as ambiguous.
export function validatePath(points,closed=false){
  const path=closed?[...points,points[0]]:points;
  const turn=(p,q,r)=>{
    const t=cross(delta(p,q),delta(p,r));
    return Math.abs(t)<1e-9?0:Math.sign(t);
  };
  for(let i=1;i<path.length;i++){
    const p=path[i-1],q=path[i];
    check(!near(p,q),'point');
    if(i>=2){
      const [ax,ay]=delta(path[i-2],p),[bx,by]=delta(p,q);
      check(turn(path[i-2],p,q)||ax*bx+ay*by>0,'intersection');
    }
    for(let j=1;j<i-1;j++){
      if(closed&&j===1&&i===path.length-1)continue;
      const a=path[j-1],b=path[j];
      const apart=[0,1].some(k=>Math.max(Math.min(a[k],b[k]),Math.min(p[k],q[k]))>
        Math.min(Math.max(a[k],b[k]),Math.max(p[k],q[k]))+1e-9);
      check(apart||turn(p,q,a)*turn(p,q,b)>0||turn(a,b,p)*turn(a,b,q)>0,'intersection');
    }
  }
}
function evalConstraint(es,c,orient=false){
  const {kind:k,a,b,value:v,edge:i=0,other:j=0}=c;
  check(relations.includes(k)&&Number.isInteger(a)&&es[a]&&Number.isInteger(i)&&es[a].points[i],'reference');
  if(dimensional.includes(k))check(number(v)&&(k!=='length'||v>=minimum),'dimension');
  const A=es[a],p=A.points[i];
  if(k==='x'||k==='y')return [p[k==='x'?0:1]-v];
  if(k==='length'&&round(A))return [A.r-v];
  let B,q;
  if(binary.includes(k)){
    check(Number.isInteger(b)&&es[b]&&Number.isInteger(j)&&es[b].points[j]&&(a!==b||i!==j),'reference');
    B=es[b];q=B.points[j];
    if(k==='coincident'||k==='concentric'){
      check(k==='coincident'||round(A)&&round(B),'circles');
      return delta(p,q);
    }
    if(k==='tangent'&&round(A)&&round(B))return [norm(delta(p,q))-A.r-B.r];
  }
  function vector(e,n){
    check(e.points[n+1],'segment');
    const d=delta(e.points[n],e.points[n+1]);
    check(norm(d)>1e-9,'segment');
    return d;
  }
  if(k==='tangent'){
    check(round(A)!==round(B),'circles');
    const d=round(A)?vector(B,j):vector(A,i);
    const offset=cross(d,delta(p,q))/norm(d);
    const side=c.side??(offset<0?-1:1);
    check(side===1||side===-1,'reference');
    if(orient)c.side=side;
    return [side*offset-(round(A)?A.r:B.r)];
  }
  const d=vector(A,i);
  if(k==='horizontal')return [d[1]];
  if(k==='vertical')return [d[0]];
  if(k==='length')return [norm(d)-v];
  if(k==='angle'){
    const t=Math.atan2(d[1],d[0])-v*radians;
    return [Math.atan2(Math.sin(t),Math.cos(t))];
  }
  const u=vector(B,j);
  // A sine or cosine residual alone is stationary exactly where a line
  // must rotate 90°. Use the shortest unoriented angular difference.
  const theta=Math.atan2(cross(d,u),d[0]*u[0]+d[1]*u[1])-(k==='parallel'?0:Math.PI/2);
  return [Math.atan2(Math.sin(2*theta),Math.cos(2*theta))/2];
}
const residual=s=>s.constraints.flatMap(c=>evalConstraint(s.entities,c));
function variables(s){
  const result=[];
  for(const e of s.entities){
    for(const p of e.points)result.push([p,0],[p,1]);
    if(round(e))result.push([e,'r']);
  }
  return result;
}
const inner=(a,b)=>{
  let sum=0;
  for(let i=0;i<a.length;i++)sum+=a[i]*b[i];
  return sum;
};
// Central differences, rank-revealing orthogonalization of the row space and
// minimum-norm updates in the free subspace. A backtrack protects valid input.
function step(sketch,vars,res){
  const jac=res.map(()=>new Float64Array(vars.length));
  for(let j=0;j<vars.length;j++){
    const [obj,key]=vars[j],x=obj[key],h=1e-7*Math.max(1,Math.abs(x));
    obj[key]=x+h;
    const p=residual(sketch);
    obj[key]=x-h;
    const m=residual(sketch);
    obj[key]=x;
    for(let i=0;i<jac.length;i++){
      const d=p[i]-m[i];
      const wrap=Math.round(d/Math.PI)*Math.PI;
      jac[i][j]=(Math.abs(d-wrap)<.001?d-wrap:d)/(2*h);
    }
  }
  const basis=[],change=new Float64Array(vars.length);
  for(let i=0;i<jac.length;i++){
    const row=jac[i],target=-res[i]-inner(row,change);
    for(const axis of basis){
      const factor=inner(axis,row);
      if(factor)for(let j=0;j<row.length;j++)row[j]-=factor*axis[j];
    }
    const length=Math.sqrt(inner(row,row));
    if(length<1e-8)continue;
    for(let j=0;j<row.length;j++){
      row[j]/=length;
      change[j]+=target/length*row[j];
    }
    basis.push(row);
  }
  return {change,rank:basis.length};
}
export function solveSketch(input){
  validateEntities(input);
  const sketch=structuredClone(input),vars=variables(sketch);
  for(const c of sketch.constraints)if(c.kind==='tangent')evalConstraint(sketch.entities,c,true);
  for(let iteration=0;iteration<28;iteration++){
    const res=residual(sketch),size=inner(res,res);
    const {change,rank}=step(sketch,vars,res);
    if(size<1e-20){
      check(rank===res.length,'redundant');
      for(const [obj,k] of vars)obj[k]=Math.round(obj[k]*1e9)/1e9;
      validateEntities(sketch);
      check(residual(sketch).every(r=>Math.abs(r)<1e-7),'conflict');
      return {sketch,dof:vars.length-rank,rank,iteration,status:rank<vars.length?'under':'fixed'};
    }
    const x=vars.map(([obj,k])=>obj[k]);
    let reduced=false;
    for(let factor=1;factor>=1/256;factor/=2){
      vars.forEach(([obj,k],j)=>obj[k]=x[j]+change[j]*factor);
      try{
        const next=residual(sketch);
        if(inner(next,next)<size){reduced=true;break}
      }catch{/* Try a shorter update after passing through zero length. */}
    }
    check(reduced,'conflict');
  }
  check(false,'convergence');
}
export function validateSketch(sketch){
  validateEntities(sketch);
  check(residual(sketch).every(r=>Math.abs(r)<1e-7),'conflict');
  if(sketch.recipe)rebuild(sketch.recipe,sketch);
  return sketch;
}
export function mirror(entity,axis='x'){
  const e=structuredClone(entity),k=axis==='x'?1:0;
  for(const p of e.points)p[k]*=-1;
  if(e.type==='arc'){
    e.start=(k?0:180)-e.start;e.end=(k?0:180)-e.end;
  }
  return e;
}
