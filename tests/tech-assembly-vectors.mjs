// Production observations only. The independent reference implementation is in Python.
import {gear,gearProfile,cylinder} from '../dist/tech-geometry.js';
import {measure,stackLimits,toleranceFit} from '../dist/tech-measure.js';
import {assemble,motionAt} from '../dist/tech-assembly.js';
const piece=(actual,alpha=.000012)=>({actual,design:actual,temperature:20,material:{alpha}});
const data={pairs:[],teeth:[],temperatures:[],measures:[],chains:[],turns:[],limits:[],bolts:[]};
for(const [m,z,count,angle] of [[1,12,36,20],[1.5,23,70,20],[2,20,40,20],[2.5,32,55,25],[3,51,150,14],[4,40,120,20]]){
  const a=gear(m,z,angle),b=gear(m,count,angle);
  const n=24,profile=gearProfile(a,n);
  data.teeth.push({m,z,angle,profile:profile.slice(0,n+2).filter(([,y])=>y<0)});
  for(const rpm of [-120,0,750]){
    const r=assemble(piece(a),piece(b),{type:'gear',rpm});
    data.pairs.push({m,z,count,angle,rpm,observed:r,after:motionAt(r,.71)});
  }
}
for(const d of [10,20,42.75,80])for(const gap of [-.04,.025,.08])for(const [ts,tb] of [[20,20],[150,30],[-20,45]]){
  const a=piece(cylinder(d,50)),b=piece(cylinder(d+20,18,d+gap),.000018);
  const r=assemble(a,b,{type:'bearing',temperature:ts,mateTemperature:tb,load:240,mu:.013,rpm:780});
  data.temperatures.push({d,gap,ts,tb,observed:r});
  const o=measure(a,{type:'outer',instrument:'cmm',temperature:ts,x:7,angle:33,zero:-3,contact:5,samples:9});
  data.measures.push({d,ts,observed:o});
}
for(const [n,width] of [[2,.01],[3,.003],[4,.012],[7,.022],[9,.13]]){
  const q=Array.from({length:n},(_,j)=>({sign:j===0?1:-1,min:2+j-width*j,max:2+j+width*(j+1)}));
  data.chains.push({members:q,observed:stackLimits(q,true)});
}
for(const [feed,radius] of [[.05,.4],[.12,.8],[.2,.8],[.4,1.2]]){
  const r=measure(piece(cylinder(20,40)),{type:'roughness',feed,radius,cutoff:.8});
  data.turns.push({feed,radius,observed:r.profile});
}
for(const d of [18.001,20,25,30])for(const offset of [-6,0,6,50]){
  data.limits.push({d,offset,observed:toleranceFit(d,'H',7,6,offset)});
}
for(const d of [6,8,10,12]){
  const a=piece(cylinder(24,18,d+.5)),b=piece(cylinder(24,24,d+.5));
  data.bolts.push({d,observed:assemble(a,b,{type:'bolt',nominal:d,torque:20,k:.2})});
}
console.log(JSON.stringify(data));
