// Statistics for one sample of independent, equally weighted observations.
// If t = sqrt(ν) tan θ, its central probability is the ratio of two
// integrals of cos^(ν−1) θ. Integrate by parts, then invert monotonically.
export function t975(df) {
  if (!Number.isSafeInteger(df)||df<1) throw new RangeError('df');
  if (df>200) {
    // Cornish–Fisher expansion through ν⁻³ for the upper 97.5th percentile.
    const z=1.959963984540054;
    return z+(z**3+z)/(4*df)+(5*z**5+16*z**3+3*z)/(96*df**2)+
      (3*z**7+19*z**5+17*z**3-15*z)/(384*df**3);
  }
  function integral(angle) {
    const sin=Math.sin(angle),cos=Math.cos(angle);
    let i=df%2===1?0:1,y=i?sin:angle;
    for (i+=2;i<df;i+=2) y=(sin*cos**(i-1)+(i-1)*y)/i;
    return y;
  }
  let lo=0,hi=Math.PI/2;
  const target=.95*integral(hi);
  for(let i=0;i<54;i++){
    const mid=(lo+hi)/2;
    if(integral(mid)<target)lo=mid;
    else hi=mid;
  }
  return Math.sqrt(df)*Math.tan((lo+hi)/2);
}

export function statistics(values,{uB=0,k=2,rho=0}={}) {
  const n=values.length;
  if(!n||![uB,k,rho,...values].every(Number.isFinite)||uB<0||k<=0||Math.abs(rho)>1)
    throw new RangeError('n, uB, k, ρ');
  const sorted=[...values].sort((a,b)=>a-b);
  const quantile=p=>{
    const h=(n-1)*p,j=Math.floor(h);
    return sorted[j]+(h-j)*((sorted[j+1]??sorted[j])-sorted[j]);
  };
  const origin=values[0];
  const mean=origin+values.reduce((s,y)=>s+(y-origin),0)/n;
  const summary={n,mean,min:sorted[0],max:sorted.at(-1),range:sorted.at(-1)-sorted[0],
    q1:quantile(.25),median:quantile(.5),q3:quantile(.75),uB,k,rho,df:n-1};
  if(!Object.values(summary).every(Number.isFinite)) throw new RangeError('Y');
  if(n===1)return summary;
  const variance=values.reduce((s,v)=>s+(v-mean)**2,0)/(n-1);
  const sd=Math.sqrt(variance),uA=sd/Math.sqrt(n);
  const uc=Math.hypot(uA+rho*uB,Math.sqrt(1-rho*rho)*uB);
  const half=t975(n-1)*uA;
  const U=k*uc;
  if(![variance,mean-half,mean+half,U].every(Number.isFinite))throw new RangeError('U');
  return {...summary,variance,sd,cv:mean&&Number.isFinite(100*sd/Math.abs(mean))?100*sd/Math.abs(mean):null,
    se:uA,uA,uc,U,lower:mean-half,upper:mean+half};
}

// Two significant digits in U. Round the mean to the same place.
// Retain trailing zeros, including in scientific notation.
export function express({mean,U,k}) {
  if(!Number.isFinite(U))return '—';
  if(!U)return mean+' ± 0 (k = '+k+')';
  const rounded=Number(U.toPrecision(2));
  const power=Math.floor(Math.log10(rounded));
  const e=power>=2||power< -5?power:0;
  const decimals=1-power+e;
  const fmt=x=>Number((x/10**e).toFixed(decimals)).toFixed(decimals);
  return '('+fmt(mean)+' ± '+fmt(rounded)+')'+(e?' × 10^'+e:'')+' (k = '+k+')';
}

export function regress(points,min=-Infinity,max=Infinity) {
  const subset=points.filter(p=>p.x>=min&&p.x<=max);
  const n=subset.length;
  if(n<2)return null;
  const average=key=>subset.reduce((s,p)=>s+p[key],0)/n;
  const xbar=average('x'),ybar=average('y');
  let xx=0,xy=0,yy=0,lo=Infinity,hi=-Infinity;
  for(const {x,y} of subset){
    xx+=(x-xbar)**2;xy+=(x-xbar)*(y-ybar);yy+=(y-ybar)**2;
    lo=Math.min(lo,x);hi=Math.max(hi,x);
  }
  if(lo===hi||!xx||![xx,xy,yy].every(Number.isFinite))return null;
  const slope=xy/xx,intercept=ybar-slope*xbar;
  if(![slope,intercept].every(Number.isFinite))return null;
  const mse=subset.reduce((v,p)=>v+(p.y-(p.x*slope+intercept))**2,0)/n;
  return {n,lo,hi,slope,intercept,rmse:Math.sqrt(mse),r2:yy&&subset.some(p=>p.y!==subset[0].y)?1-n*mse/yy:null};
}

// Solve εθ = mean + a cos 2θ + b sin 2θ by pivoted elimination.
// Angles are counter-clockwise from +x. Input and output strains use µε.
export function rosette(readings,angles,E,nu) {
  if(angles.length!==3||readings.length!==3||![...angles,...readings,E,nu].every(Number.isFinite)
    ||E<=0||nu<=-1||nu>=.5)throw new RangeError('θ, E, ν');
  const a=angles.map((v,i)=>{
    const r=v*Math.PI/90;
    return [1,Math.cos(r),Math.sin(r),readings[i]];
  });
  for(let i=0;i<3;i++){
    for(let j=i+1;j<3;j++)if(Math.abs(a[j][i])>Math.abs(a[i][i]))[a[i],a[j]]=[a[j],a[i]];
    const pivot=a[i][i];
    if(Math.abs(pivot)<1e-7)throw new RangeError('θA ≈ θB ≈ θC (mod 180°)');
    for(let k=i;k<4;k++)a[i][k]/=pivot;
    for(let j=0;j<3;j++)if(i!==j){
      const mult=a[j][i];
      for(let k=i;k<4;k++)a[j][k]-=mult*a[i][k];
    }
  }
  const [m,b,c]=a.map(row=>row[3]),r=Math.hypot(b,c);
  const center=E*m*1e-6/(1-nu),radius=E*r*1e-6/(1+nu);
  return {ex:m+b,ey:m-b,gxy:2*c,e1:m+r,e2:m-r,
    angle:r>Number.EPSILON*Math.max(1,Math.abs(m))*16?Math.atan2(c,b)*90/Math.PI:null,
    s1:center+radius,s2:center-radius,center,radius};
}

export function tension(points,{fitMin,fitMax,offset,L0,Lu,mode,uniform}) {
  if(!points.length||!(L0>0)||Lu!=null&&!(Lu>=L0)||!(offset>0)||fitMax<=fitMin)throw new RangeError('L₀, Lᵤ, Δε, ε₁ < ε₂');
  const peak=points.reduce((a,b)=>a.y>=b.y?a:b);
  const result={Rm:peak.y,peakRow:peak.id,A:Lu!=null?100*(Lu/L0-1):null};
  if(mode==='crosshead')return result;
  const fit=regress(points,fitMin,fitMax);
  const valid=fit?.slope>0&&fit.hi<=peak.x;
  const curve=[];
  let proof=null;
  for(let i=0;i<points.length;i++){
    const p=points[i],previous=points[i-1];
    if(uniform)curve.push({id:p.id,x:Math.log1p(p.x),y:p.y*(1+p.x)});
    if(!proof&&valid&&previous&&previous.x>=fit.hi&&p.x>previous.x){
      const delta=({x,y})=>y-(fit.slope*(x-offset)+fit.intercept);
      const d0=delta(previous),d1=delta(p);
      if(d0>0&&d1<=0){
        const fraction=d0/(d0-d1);
        proof={x:previous.x+fraction*(p.x-previous.x),y:previous.y+fraction*(p.y-previous.y)};
      }
    }
    if(p===peak)break;
  }
  return {...result,E:valid?fit.slope:null,fit:valid?fit:null,Rp:proof?.y??null,proof,curve};
}
