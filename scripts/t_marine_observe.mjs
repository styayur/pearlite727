// Observations from the shipped model only. Independent references are in
// t_marine_validate.py, with no calls back to JS after reading this data.
import {bearing,slider,cycle,shaft,network,propeller,fourBar,cam} from '../dist/t-marine-model.js';
import {performance} from 'node:perf_hooks';
const reports={},pick=(r,keys)=>Object.fromEntries(keys.split(' ').map(k=>[k,r[k]]));
function sample(k,p,model,keys,f=()=>({})){
  const a=model(p);
  (reports[k]??=[]).push({p,got:{...pick(a,keys),...f(a)}});
}
for(const ecc of [0,.1,.55,.8,.93,.95])for(const sectors of [16,32,64,128,256,512,1024,2048])
  sample('film',{diameter:80,clearance:.12,viscosity:.043,rpm:920,ratio:.42,mode:'given',temp:40,ecc,sectors,axial:32},bearing,
    'hMin pMax gridMax capacity fx fy drag',a=>({mid:a.field[sectors/4].pressure,quarter:a.axial[8]}));
for(const stiffness of [1000,10000,90000,1e7])for(const intervals of [4,16,64])
  sample('shaft',{diameter:100,tailDiameter:100,length:1800,tailLength:1200,propMass:90,load:1500,offset:.04,
    front:.08,bearingPosition:.46,rear:.9,temp:55,sleeveTemp:35,clearance:.15,torque:2200,stiffness,intervals},shaft,
    'critical torsional twist power extension hotClearance shaftMass balance momentResidual',a=>({
      r1:a.reactions[0],r2:a.reactions[1],r3:a.reactions[2],tip:a.field.at(-1).y}));
for(const intervals of [4,8,16,32,64])sample('taper',{length:1800,tailLength:1200,tailDiameter:110,torque:2200,intervals,
  profile:{length:1800,sections:[{x0:0,x1:1800,d0:65,d1:110,b0:0,b1:0}]}},shaft,'twist shaftMass');
for(const rod of [161,320,650,1000])for(const angle of [0,15,45,68,90,130,178,180,226,270,350,360])
  sample('slider',{radius:160,rod,angle,rpm:420,point:.4},slider,'position velocity acceleration angular angularAcc pinX pinY sliderY approx');
for(const angle of [0,15,45,90,135,180,222,299,350])for(const side of [-1,1])
  sample('bars',{angle,side,radius:45,rod:120,base:135,rocker:90,rpm:24},fourBar,'rockerW rockerA rodW rodA');
for(const angle of [15,60,85,140,170,220,273,300])
  sample('cam',{lift:15,rise:120,dwell:40,fall:120,angle,rpm:60},cam,'lift velocity acceleration');
for(const compression of [10,16,22])for(const [pressureRatio,cutoff] of [[1,2],[1.5,1.8],[2,1]])
  sample('cycle',{bore:220,radius:160,inlet:101.325,ambient:300,gamma:1.4,compression,pressureRatio,cutoff},cycle,'work efficiency thermalResidual imep');
for(const branch of ['parallel','series'])for(const valve of [.18,.5,.9,1])for(const rpm of [1200,1450,1800])
  sample('water',{rpm,valve,diameter:90,length:65,height:10,temp:20,rho:998,lift:3,suction:6,roughness:.045,bends:4,
    branch,branchLength:40,branchDiameter:65,shutoff:32,rated:12,peak:.78,inlet:101.325,outlet:101.325,npshRated:3},network,
    'flow head power eta npsh continuity splitResidual energyResidual',a=>({a:a.one.flow,b:a.two.flow}));
for(const diameter of [.3,.75,1.25])for(const rpm of [120,360,720])for(const j of [0,.36,.7,1])
  sample('prop',{rpm,diameter,speed:j*diameter*rpm/60,rho:1025,kt:.33,kq:.052,temp:20,depth:3},propeller,
    'advance torque thrust eta power sigma');
const benchmark={};
for(const [name,fn] of Object.entries({
  film64:()=>bearing({sectors:64}),film2048:()=>bearing({sectors:2048}),static8:()=>shaft({intervals:8}),
  static64:()=>shaft({intervals:64}),network:()=>network(),crank:()=>slider(),air:()=>cycle()
})){
  for(let i=0;i<6;i++)fn();
  const n=50,t=[],start=process.memoryUsage().heapUsed;
  for(let i=0;i<n;i++){const a=performance.now();fn();t.push(performance.now()-a)}
  const heapDelta=process.memoryUsage().heapUsed-start;
  t.sort((a,b)=>a-b);benchmark[name]={n,median_ms:t[25],p95_ms:t[47],heapDelta};
}
console.log(JSON.stringify({reports,benchmark,engine:process.version,peakRSSKiB:process.resourceUsage().maxRSS},(k,v)=>{
  if(typeof v==='number'&&!Number.isFinite(v))throw Error(k);
  return v;
}));
