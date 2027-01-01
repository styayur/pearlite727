// All stresses in MPa. Displayed normal strains and engineering shears are
// in microstrain. Off-diagonals of the tensor contain HALF the shear.
import {ensure,value,eigen,times,dot} from './t-mech-linear.js';
import {rosette} from './personal-math.js';
export const stressDefaults={case:'stress',E:210000,nu:.3,alpha:.000012,dT:0,yield:355,
  xx:90,yy:-30,zz:20,xy:35,xz:15,yz:0,ax:400,ay:-100,az:0,gxy:300,gxz:0,gyz:0,
  a:300,b:240,c:-90,angleA:0,angleB:45,angleC:90,theta:22,phi:0,
  L:600,D:40,d:10,F:-400,T:80,N:1000,position:.25,fibre:25,section:'round',width:20,height:40};
export const cases=['stress','strain','spatial','prescribed','rosette','thermal','shaft'];
const radians=d=>d*Math.PI/180;
const matrix=(a,b,c,d,e,f)=>[[a,d,e],[d,b,f],[e,f,c]];
export function section({section,D,d,width,height}){
  if(section==='round'){
    value(D,.01,1e5);value(d,0,D*.9999);
    const A=Math.PI*(D**2-d**2)/4,I=Math.PI*(D**4-d**4)/64;
    return {A,I,Iy:I,J:2*I};
  }
  ensure(section==='rectangle');value(width,.01,1e5);value(height,.01,1e5);
  const I=width*height**3/12,Iy=height*width**3/12;
  return {A:height*width,I,Iy,J:I+Iy};
}
export function frame(theta,phi){
  const a=radians(theta),b=radians(phi),c=Math.cos(a),s=Math.sin(a),u=Math.cos(b),v=Math.sin(b);
  return [[c*u,s*u,v],[-s,c,0],[-c*v,-s*v,u]];
}
export function rotate(S,Q){
  return Q.map(n=>Q.map(m=>dot(n,times(S,m))));
}
export function tensor(input={}){
  const p={...stressDefaults,...input};
  for(const key of Object.keys(stressDefaults))if(typeof stressDefaults[key]==='number')value(p[key],-1e12,1e12);
  const {E,nu,dT,alpha,theta,phi}=p;
  value(E,.001,1e8);value(nu,-.95,.499);value(p.yield,.001,1e8);
  value(alpha,0,1e-3);value(dT,-2000,3000);value(theta,-360,360);value(phi,-90,90);
  ensure(cases.includes(p.case));
  const G=E/(2*(1+nu)),lambda=E*nu/((1+nu)*(1-2*nu)),thermal=p.case==='rosette'?0:alpha*dT;
  let S,point=null,gauges=null;
  switch(p.case){
    case 'stress':S=matrix(p.xx,p.yy,0,p.xy,0,0);break;
    case 'strain':S=matrix(p.xx,p.yy,nu*(p.xx+p.yy)-E*thermal,p.xy,0,0);break;
    case 'spatial':S=matrix(p.xx,p.yy,p.zz,p.xy,p.xz,p.yz);break;
    case 'prescribed':{
      const e=matrix(p.ax,p.ay,p.az,p.gxy/2,p.gxz/2,p.gyz/2);
      const volume=(p.ax+p.ay+p.az)*1e-6-3*thermal;
      S=e.map((row,i)=>row.map((v,j)=>2*G*v*1e-6+(i===j?lambda*volume-2*G*thermal:0)));
      break;
    }
    case 'thermal':S=matrix(-E*thermal,0,0,0,0,0);break;
    case 'rosette':{
      // Temperature-compensated readings are mechanical strains.
      gauges=rosette([p.a,p.b,p.c],[p.angleA,p.angleB,p.angleC],E,nu);
      const {ex,ey,gxy}=gauges,D=E*1e-6/(1-nu*nu);
      S=matrix(D*(ex+nu*ey),D*(ey+nu*ex),0,G*gxy*1e-6,0,0);break;
    }
    case 'shaft':{
      value(p.L,.01,1e6);value(p.position,0,1);
      const {A,I,Iy,J}=section(p),x=p.L*p.position,m=p.F*(p.L-x),a=radians(p.fibre);
      const y=p.section==='round'?p.D*Math.cos(a)/2:p.height/2;
      const z=p.section==='round'?p.D*Math.sin(a)/2:0;
      ensure(p.section==='round'||p.T===0,'torsion');
      const s=p.N/A-m*y/I,t=1000*p.T/J;
      S=matrix(s,0,0,-t*z,t*y,0);
      point={x,y,z,A,I,Iy,J,m};
      break;
    }
  }
  const trace=S[0][0]+S[1][1]+S[2][2];
  const strain=S.map((row,i)=>row.map((s,j)=>1e6*(s/(2*G)+(i===j?thermal-nu*trace/E:0))));
  const triad=frame(theta,phi),principal=eigen(S).reverse(),values=principal.map(v=>v.value);
  const [a,b,c]=values;
  const vm=Math.hypot(a-b,b-c,c-a)/Math.sqrt(2),tresca=a-c;
  const repeated=Math.min(Math.abs(a-b),Math.abs(b-c))<=1e-9*Math.max(1,Math.abs(a),Math.abs(c));
  const local=rotate(S,triad),localStrain=rotate(strain,triad);
  const traction=times(S,triad[0]),shear=Math.hypot(local[0][1],local[0][2]);
  const energy=S.reduce((sum,row,i)=>sum+row.reduce((s,v,j)=>s+v*(strain[i][j]*1e-6-(i===j?thermal:0)),0),0)/2;
  const outputs={normal:local[0][0],shear,vm,tresca,energy,values,repeated,
    maxStrain:Math.max(...strain.flat().map(Math.abs)),trace,mean:trace/3,
    ratioVM:vm/p.yield,ratioTresca:tresca/p.yield};
  ensure([...S.flat(),...strain.flat(),vm,tresca,energy].every(Number.isFinite),'nonfinite');
  return {S,strain,local,localStrain,traction,principal,triad,outputs,point,gauges};
}

// Recover readings from the compensated strain tensor, not a figure or a
// rounded printed stress. Do not carry the report's patient/project notes.
export function fromReport(doc,index=0){
  const {settings,result}=doc??{},kind=settings?.template;
  const z=result?.points?.[index],r=settings?.params;
  ensure(Array.isArray(result?.points)&&Number.isSafeInteger(index)&&index>=0&&
    z&&Number.isSafeInteger(z.id)&&z.id>=0&&r&&['rosette','bending','torsion'].includes(kind),'report');
  let inputs;
  if(kind==='rosette'){
    const {E,nu,angleA,angleB,angleC}=r;
    const {ex,ey,gxy}=z.mohr??{};
    const [a,b,c]=[angleA,angleB,angleC].map(q=>{
      const t=radians(value(q));
      return value(ex)*Math.cos(t)**2+value(ey)*Math.sin(t)**2+value(gxy)*Math.sin(2*t)/2;
    });
    inputs={case:'rosette',a,b,c,angleA,angleB,angleC,E,nu};
  }else inputs={case:'stress',xx:kind==='bending'?value(z.y):0,yy:0,xy:kind==='torsion'?value(z.y):0};
  tensor(inputs);
  return {inputs,source:{template:kind,index:index+1,row:value(z.id)}};
}
