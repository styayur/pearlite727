// Illustrative simple cubic array. Lengths are in units of the lattice
// parameter. A screw or edge is centred between rows to avoid the singularity.
import {add,sub} from './crystal.js';

export const defects=['vacancy','interstitial','substitution','edge','screw','circuit','boundary','glide','barrier'];
const tau=2*Math.PI;
export const dislocated=id=>['edge','screw','circuit','barrier','glide'].includes(id);

export function displacement(x,y,screw,theta=Math.atan2(y,x)){
  const r2=x*x+y*y,nu=.3;
  if(!(r2>0))throw RangeError('core');
  if(screw)return [0,0,theta/tau];
  return [(theta+x*y/(2*(1-nu)*r2))/tau,
    -((1-2*nu)*Math.log(r2)/(4*(1-nu))+(x*x-y*y)/(4*(1-nu)*r2))/tau,0];
}

// Follow the counterclockwise material circuit on a continuous branch of
// atan2. The displacement jump end minus start is b in this convention.
export function circuit(core,screw,enclose=true){
  const row=[];
  const center=enclose?0:2.5,r=enclose?2.5:1;
  let previous;
  for(let k=0;k<=20;k++){
    const side=Math.floor(k/5),t=k%5/5;
    const [x,y]=[[-r+2*r*t,-r],[r,-r+2*r*t],[r-2*r*t,r],[-r,r-2*r*t],[-r,-r]][side];
    const u=x+center;
    let theta=Math.atan2(y,u);
    if(previous!=null){
      while(theta-previous>Math.PI)theta-=tau;
      while(theta-previous< -Math.PI)theta+=tau;
    }
    previous=theta;
    row.push(add(add(core,[u,y,2]),displacement(u,y,screw,theta)));
  }
  return {row,closure:sub(row.at(-1),row[0]).map(v=>Math.abs(v)<1e-12?0:v)};
}

export function defectScene(id,step,{enclose=true,remove=false,screwCircuit=false}={}){
  if(!defects.includes(id)||!Number.isInteger(step)||step<0||step>20)throw RangeError('defect');
  const atoms=[],lines=[],point=step/20;
  const screw=id==='screw'||id==='circuit'&&screwCircuit;
  const x0=id==='glide'||id==='barrier'?-2.5+point*5:-.5;
  const pinned=id==='barrier'&&!remove&&x0>=.5;
  const core=[pinned ? .5 : x0,.5,0];
  const place=(p,kind='host')=>atoms.push({p,kind});
  if(id==='boundary'){
    // Two rigid grains clipped at the interface. No interfacial relaxation.
    for(const s of [-1,1]){
      const a=s*(4+point*14)*Math.PI/180;
      for(let i=-6;i<=6;i++)for(let j=-6;j<=6;j++){
        const x=i*Math.cos(a)-j*Math.sin(a),y=i*Math.sin(a)+j*Math.cos(a);
        if(x*s<.35||x*s>4.6||Math.abs(y)>4.6)continue;
        for(let k=-1;k<=1;k++)place([x,y,k],s<0?'host':'other');
      }
    }
    lines.push({from:[0,-4.7,1.2],to:[0,4.7,1.2],kind:'core'});
    return {atoms,lines,angle:8+point*28};
  }
  const singular=dislocated(id);
  for(let x=-4;x<=4;x++)for(let y=-4;y<=4;y++)for(let z=-1;z<=1;z++){
    if(!singular&&z!==0)continue;
    if(singular){
      const offset=displacement(x-core[0],y-core[1],screw);
      place(add([x,y,z],offset),z===1?'host':'lower');
    }else if(id==='vacancy'&&y===0&&(x===0||x===1)){
      if(x===0)place([1-point,0,0],'moving');
    }else if(id==='substitution'&&x===0&&y===0){
      place([0,0,0],'solute');
    }else{
      const r=Math.hypot(x,y)||1;
      const strain=id==='substitution' ? .21*point/(r*r*r):0;
      place([x*(1+strain),y*(1+strain),z]);
    }
  }
  if(id==='vacancy')place([step<10?0:1,0,0],'vacant');
  if(id==='interstitial')place([-.5+point,.5,.25],'interstitial');
  if(id==='barrier'&&!remove)place([1,.5,1.3],'obstacle');
  if(!singular)return {atoms,lines};
  const {row,closure}=circuit(core,screw,enclose);
  const count=['circuit','edge','screw'].includes(id)?step:20;
  for(let i=0;i<count;i++)lines.push({from:row[i],to:row[i+1],kind:'path'});
  if(count===20&&enclose)lines.push({from:row[0],to:row[20],kind:'jump'});
  lines.push({from:add(core,[0,0,-2]),to:add(core,[0,0,2]),kind:'core'});
  return {atoms,lines,core,pinned,closure:count===20?closure:null,
    screw,head:row[count]};
}

