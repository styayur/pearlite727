// Assembly retains node numbers. Separate, scaled reduction leaves original
// equations intact so constrained reactions can be evaluated after the solve.
export function ensure(ok,code='domain'){
  if(!ok)throw new RangeError('fem/'+code);
}
export function value(x,a=-1e22,b=1e22){
  ensure(Number.isFinite(x)&&x>=a&&x<=b);
  return x;
}
export function integer(x,a,b){
  ensure(Number.isInteger(x)&&x>=a&&x<=b,'count');
  return x;
}
export const zeros=n=>new Float64Array(n);
export const sparse=n=>Array.from({length:integer(n,1,16000)},()=>new Map());
export const dot=(x,y)=>x.reduce((s,v,i)=>s+v*y[i],0);
export const times=(A,x)=>A.map(row=>dot(row,x));
export function mul(K,x){
  return K.map(row=>{
    let s=0;
    for(const [j,k] of row)s+=k*x[j];
    return s;
  });
}
export function add(K,i,j,k){
  ensure(Number.isFinite(k),'nonfinite');
  if(k)K[i].set(j,(K[i].get(j)??0)+k);
}
export function assemble(K,dofs,local){
  for(let i=0;i<dofs.length;i++)for(let j=0;j<dofs.length;j++)
    add(K,dofs[i],dofs[j],local[i][j]);
}
export function prescribe(fixed,i,u=0){
  ensure(!fixed.has(i)||fixed.get(i)===u,'conflict');
  fixed.set(i,value(u));
}
export function inspect(K,dofs){
  return dofs.map(i=>dofs.map(j=>K[i].get(j)??0));
}
export function system(K,F,fixed){
  const n=K.length;
  ensure(F.length===n&&F.every(Number.isFinite),'nonfinite');
  const ids=[],number=new Int32Array(n).fill(-1),u=zeros(n);
  for(const [k,v] of fixed)u[integer(k,0,n-1)]=value(v);
  for(let i=0;i<n;i++)if(!fixed.has(i)){
    number[i]=ids.length;
    ids.push(i);
  }
  const m=ids.length,diag=zeros(m),b=zeros(m);
  let band=0,nnz=0;
  ids.forEach((i,a)=>{
    const d=K[i].get(i);
    ensure(d>0&&Number.isFinite(d),'singular');
    diag[a]=1/Math.sqrt(d);
    let z=F[i];
    for(const [j,k] of K[i]){
      ensure(Number.isFinite(k)&&j>=0&&j<n,'nonfinite');
      ensure(Math.abs(k-(K[j].get(i)??0))<=1e-10*Math.max(1,Math.abs(k),d),'asymmetric');
      const c=number[j];
      if(c<0)z-=k*u[j];
      else if(k){band=Math.max(band,Math.abs(a-c));nnz++}
    }
    b[a]=z*diag[a];
  });
  ensure(b.every(Number.isFinite),'nonfinite');
  return {K,ids,number,u,diag,b,m,band,nnz};
}
// Banded lower Cholesky of D Kff D. An apparently almost-zero pivot after
// congruent scaling can represent a rigid mode or ill-conditioned supports.
export function factor({K,ids,number,diag,m,band}){
  const size=(band+1)*m;
  ensure(size<=3000000&&size*band<=220000000,'budget');
  const A=zeros(size),s=band+1;
  let pivot=1;
  for(let i=0;i<m;i++){
    const row=i*s+i;
    for(const [k,v] of K[ids[i]]){
      const j=number[k];
      if(v&&j>=0&&j<=i)A[row-j]=diag[i]*v*diag[j];
    }
    const start=Math.max(0,i-band);
    for(let j=start;j<=i;j++){
      const other=j*s+j;
      let v=A[row-j];
      for(let k=start;k<j;k++)v-=A[row-k]*A[other-k];
      if(i===j){
        ensure(v>2e-13&&Number.isFinite(v),'singular');
        pivot=Math.min(pivot,v);
        A[row-j]=Math.sqrt(v);
      }else A[row-j]=v/A[j*s];
    }
  }
  function solve(b){
    const x=Float64Array.from(b);
    for(let i=0;i<m;i++){
      let v=x[i];
      for(let j=Math.max(0,i-band);j<i;j++)v-=A[i*s+i-j]*x[j];
      x[i]=v/A[i*s];
    }
    for(let i=m-1;i>=0;i--){
      let v=x[i];
      for(let j=i+1;j<=Math.min(i+band,m-1);j++)v-=A[j*s+j-i]*x[j];
      x[i]=v/A[i*s];
    }
    return x;
  }
  return {solve,bytes:A.byteLength,pivot};
}
export function solve(K,F,fixed=new Map(),method='band'){
  const sys=system(K,F,fixed),{u,b,diag,ids,band,nnz}=sys;
  const op=method==='cg'?iterate(sys):factor(sys);
  const q=op.solve(b);
  for(let i=0;i<ids.length;i++)u[ids[i]]=diag[i]*q[i];
  const Ku=mul(K,u),residual=Ku.map((v,i)=>v-F[i]);
  const reaction=residual.map((v,i)=>fixed.has(i)?v:0);
  const err=Math.max(0,...ids.map(i=>Math.abs(residual[i])));
  ensure(u.every(Number.isFinite)&&Ku.every(Number.isFinite),'nonfinite');
  const scale=Math.max(1,...F.map(Math.abs),...Ku.map(Math.abs));
  ensure(err<2e-5*scale,'residual');
  return {u:Array.from(u),reaction,energy:dot(Ku,u)/2,error:err,
    stats:{method,free:ids.length,band,nnz,bytes:op.bytes,pivot:op.pivot??null,iterations:op.iterations??0}};
}

// For the wide ring ordering around a hole, avoid n × bandwidth storage.
// Jacobi scaling is already applied in system(), so this is CG on D K D.
function iterate({K,ids,number,diag,m,nnz}){
  const row=new Int32Array(m+1),col=new Int32Array(nnz),data=zeros(nnz);
  let h=0;
  ids.forEach((i,a)=>{
    for(const [j,k] of K[i]){
      const c=number[j];
      if(c>=0&&k){col[h]=c;data[h++]=diag[a]*k*diag[c]}
    }
    row[a+1]=h;
  });
  const solver={bytes:row.byteLength+col.byteLength+data.byteLength,iterations:0,solve};
  function solve(b){
    const x=zeros(m),p=b.slice(),r=b.slice(),v=zeros(m);
    let rr=dot(r,r);
    if(rr===0)return x;
    const limit=rr*1e-20;
    const max=Math.min(5000,3*m+32,Math.floor(420e6/Math.max(1,nnz)));
    for(let it=0;it<max;it++){
      for(let i=0;i<m;i++){
        let z=0;
        for(let j=row[i];j<row[i+1];j++)z+=data[j]*p[col[j]];
        v[i]=z;
      }
      const pv=dot(p,v);
      ensure(pv>0&&Number.isFinite(pv),'singular');
      const step=rr/pv;
      let next=0;
      for(let i=0;i<m;i++){
        x[i]+=step*p[i];r[i]-=step*v[i];next+=r[i]*r[i];
      }
      solver.iterations=it+1;
      if(next<=limit)return x;
      const beta=next/rr;
      for(let i=0;i<m;i++)p[i]=r[i]+beta*p[i];
      rr=next;
    }
    ensure(false,'iterations');
  }
  return solver;
}

// Cyclic orthogonal Jacobi rotations. Used for physical stress tensors and
// tiny, mass-whitened beam models only. Column j of V is eigenvector j.
export function eigen(A){
  const n=integer(A.length,1,84),V=Array.from({length:n},(_,i)=>Float64Array.from({length:n},(_,j)=>+(i===j)));
  const M=A.map(r=>Float64Array.from(r));
  let scale=0;
  for(let i=0;i<n;i++){
    ensure(M[i].length===n&&M[i].every(Number.isFinite),'nonfinite');
    for(let j=0;j<n;j++)scale=Math.max(scale,Math.abs(M[i][j]));
  }
  const tol=scale*Number.EPSILON*.6;
  for(let pass=0;pass<65;pass++){
    let changed=false;
    for(let i=0;i<n;i++)for(let j=i+1;j<n;j++){
      const off=M[i][j];
      if(Math.abs(off)<=tol)continue;
      changed=true;
      const tau=(M[j][j]-M[i][i])/(2*off);
      const t=(tau>=0?1:-1)/(Math.abs(tau)+Math.hypot(tau,1)),c=1/Math.hypot(1,t),s=t*c;
      M[i][i]-=off*t;M[j][j]+=off*t;
      M[i][j]=M[j][i]=0;
      for(let k=0;k<n;k++){
        if(k!==i&&k!==j){
          const a=M[k][i],b=M[k][j];
          M[i][k]=M[k][i]=a*c-b*s;M[j][k]=M[k][j]=a*s+b*c;
        }
        const a=V[k][i],b=V[k][j];
        V[k][i]=a*c-b*s;V[k][j]=a*s+b*c;
      }
    }
    if(!changed)return M.map((row,i)=>({value:row[i],v:V.map(r=>r[i])})).sort((a,b)=>a.value-b.value);
  }
  ensure(false,'iterations');
}
