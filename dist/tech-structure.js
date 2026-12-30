import {advance,createField,diagnostics,initial} from './fields-transport.js';
import {equilibrium,slowCooled} from './science.js';
import {grainSites} from './metallogenesis.js';
import {diameter} from './tech-geometry.js';
import {number,requireStep} from './tech-process-cut.js';

export function initialStructure(part){
  const {family,composition}=part.material;
  const C=composition.C??0;
  const phase=family==='castIron'?'graphite':family==='steel'?'ferritePearlite':family;
  return {phase,hardness:1,porosity:0,caseDepth:0,coldWork:0,
    pearlite:family==='steel'?slowCooled(C).pearliteFraction??0:0,grainCount:62};
}
// Empiria's passive heat equation is solved on a representative square,
/* not on a reconstructed continuum field. Each sample records three depths. */
export function coolingTrace(part,peak,cooling){
  const g=part.actual,x=g.length/2,n=16;
  const width=g.block?g.block.height:diameter(g,x)-diameter(g,x,true);
  const h={water:6500,oil:1500,air:80,furnace:15}[cooling];
  requireStep(Number.isFinite(h),'process-cooling');
  const state=createField('heat',{...initial.heat,n,h,shape:'uniform',high:peak+273.15,
    length:Math.max(.01,Math.min(1000,width)),reservoir:293.15,rho:part.material.density*1000});
  const trace=[];
  for(let i=0;i<=12;i++){
    const row=n*n/2;
    trace.push([state.time,...[0,3,7].map(k=>state.u[row+k]-273.15)]);
    if(i<12)advance(state,12);
  }
  return {trace,balance:diagnostics(state).balance,span:state.p.length};
}
export function heat(part,op){
  const {family,composition}=part.material,s=part.structure;
  const peak=number(op.temperature??850,25,1250),cooling=op.cooling??(op.type==='harden'?'water':'air');
  const steel=family==='steel',C=composition.C??0;
  requireStep(peak<({aluminium:650,copper:900,castIron:1100}[family]??1300),'process-temperature');
  const eq=steel?equilibrium(C,peak):null;
  const austenite=eq?.phases.find(v=>v.id==='gamma')?.fraction??0;
  const quench=steel&&austenite>.5&&['water','oil'].includes(cooling);
  const skin=op.type==='harden';
  requireStep(!skin||quench,'process-quench');
  const {trace,balance,span}=coolingTrace(part,peak,cooling);
  const before=s.hardness;
  if(quench){
    s.phase='quenched';
    s.hardness=1+Math.min(C/.6,1)*austenite*(cooling==='water'?1.4:1);
    s.caseCuts=[];s.local=null;
    s.caseDepth=skin?number(op.depth??1,.001,span/2):0;
    s.coldWork=0;
    s.grainCount=88;
  }else if(['quenched','tempered'].includes(s.phase)&&steel&&peak>=350&&peak<=650){
    s.phase='tempered';s.hardness=1+(s.hardness-1)*(1-(peak-300)/600);
  }else if(peak>=({aluminium:300,copper:450}[family]??650)){
    Object.assign(s,initialStructure(part),{local:null,caseCuts:[],porosity:s.porosity,grainCount:cooling==='furnace'?38:85});
  }
  return {temperature:peak,cooling,trace,balance,span,phase:s.phase,equilibrium:eq?.regionId??null,
    austenite,beforeHardness:before,hardness:s.hardness,caseDepth:s.caseDepth};
}
export function sampleStructure(part,location=.5,depth=.1){
  number(location,0,1);number(depth,0,1);
  const g=part.actual,x=location*g.length,s={...initialStructure(part),...part.structure};
  const D=diameter(g,x),b=diameter(g,x,true);
  const distance=(D-b)*depth/(b?4:2);
  const seam=s.weld;
  const dx=seam?Math.abs(x-seam.seam):Infinity;
  const haz=!!seam&&dx<=seam.haz;
  const last=part.thermal.at(-1);
  const trace=last?.trace;
  const recent=trace?.at(-1),k=depth<.25?1:depth<.7?2:3;
  const local=s.local&&x>=s.local.x0&&x<=s.local.x1;
  const cold=local?Math.exp(-(s.local.inner?(D-b)/2-distance:distance)/.4)*(s.local?.strain??0):0;
  const removed=(s.caseCuts??[]).reduce((sum,z)=>sum+(x>=z.x0&&x<=z.x1?z.bite:0),0);
  const caseDepth=Math.max(0,s.caseDepth-removed);
  const core=s.caseDepth>0&&(caseDepth===0||distance>caseDepth);
  const phase=core?initialStructure(part).phase:s.phase;
  const localPeak=haz?20+(seam.temperature-20)*Math.exp(-((dx/seam.haz)**2)-depth):null;
  let phaseHardness=core?1:s.hardness;
  if(!core&&phase==='quenched'&&!s.caseDepth&&recent){
    const dT=recent[k]-recent[1],delta=Math.max(1,trace[0][1]-recent[1]);
    phaseHardness=1+(phaseHardness-1)*(1-Math.max(0,dT)/delta);
  }
  return {...s,caseDepth,location,x,depth,distance,phase,haz,cold,localPeak,temperature:part.temperature,
    sampledTemperature:recent?recent[k]:null,hardness:phaseHardness+cold,defects:[...part.defects]};
}

// Draw a deterministic labelled field. The mark is rasterized in the PNG.
export function renderMicrograph(canvas,part,location=.5,depth=.1){
  const s=sampleStructure(part,location,depth),ctx=canvas.getContext('2d');
  const w=canvas.width,h=canvas.height,W=w,H=h-Math.max(20,Math.round(h*.08));
  requireStep(w>=32&&h>=32&&w*h<=4194304,'process-range');
  const sites=grainSites(part.seed,Math.round(s.grainCount*(s.haz?.6:1)));
  const stretch=1+Math.min(2,s.coldWork+s.cold),offset=1.4*location+.31*depth;
  const image=ctx.createImageData(W,H),data=image.data;
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    let best=Infinity,second=Infinity,site;
    const u=x/W,v=y/H;
    for(const p of sites){
      let dx=Math.abs(u-(p.x+offset)%1),dy=Math.abs(v-(p.y+depth)%1);
      dx=Math.min(dx,1-dx)/stretch;dy=Math.min(dy,1-dy);
      const dist=dx*dx+dy*dy;
      if(dist<best){second=best;best=dist;site=p}
      else if(dist<second)second=dist;
    }
    const [a,b]=site.direction;
    const line=Math.sin((a*u+b*v)*420);
    const needle=['quenched','tempered'].includes(s.phase);
    let tone=needle?(line>.35?90:165):site.rank<s.pearlite?(line>.16?78:180):221;
    if(s.phase==='graphite'&&Math.abs(a*(u-.5)+b*(v-.5))%0.083<.007)tone=32;
    if(Math.sqrt(second)-Math.sqrt(best)<.003)tone=56;
    if(s.porosity>0&&best<s.porosity/(Math.PI*sites.length*stretch))tone=18;
    const i=(y*w+x)*4;
    data[i]=tone*site.tone;data[i+1]=tone*site.tone;data[i+2]=tone*site.tone*.94;data[i+3]=255;
  }
  ctx.putImageData(image,0,0);
  ctx.fillStyle='#243632';ctx.fillRect(0,H,w,h-H);
  ctx.font='bold '+Math.max(10,Math.floor((h-H)*.58))+'px sans-serif';
  ctx.textBaseline='middle';ctx.fillStyle='#ffffff';
  ctx.fillText('模拟金相 · SIMULATION   x/L '+location.toFixed(2)+'   d '+depth.toFixed(2),7,(H+h)/2,w-14);
  return s;
}
