import {advance,createField,diagnostics,initial} from './fields-transport.js';
import {equilibrium,slowCooled} from './science.js';
import {grainSites} from './metallogenesis.js';
import {diameter,heights} from './tech-geometry.js';
import {number,requireStep} from './tech-process-cut.js';

export function initialStructure(part){
  const {family,composition}=part.material;
  const C=composition.C??0;
  const phase=family==='castIron'?'graphite':family==='steel'?'ferritePearlite':family;
  return {phase,hardness:1,porosity:0,caseDepth:0,coldWork:0,
    pearlite:family==='steel'?slowCooled(C).pearliteFraction??0:0,grainCount:62};
}
// Empiria's passive heat equation is solved on a representative square,
// not on a reconstructed continuum field. Each sample records three depths.
export function coolingTrace(part,peak,cooling){
  const g=part.actual,x=g.length/2,n=16;
  const bore=diameter(g,x,true);
  const width=g.block?g.block.height:(diameter(g,x)-bore)/(bore?2:1);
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
    s.caseCuts=[];s.local=null;s.deformed=null;
    s.caseDepth=skin?number(op.depth??1,.001,span/2):0;
    s.coldWork=0;
    s.grainCount=88;
  }else if(['quenched','tempered'].includes(s.phase)&&steel&&peak>=350&&peak<=650){
    s.phase='tempered';s.hardness=1+(s.hardness-1)*(1-(peak-300)/600);
  }else if(peak>=({aluminium:300,copper:450}[family]??650)){
    Object.assign(s,initialStructure(part),{local:null,deformed:null,caseCuts:[],porosity:s.porosity,grainCount:cooling==='furnace'?38:85});
  }
  return {temperature:peak,cooling,trace,balance,span,phase:s.phase,equilibrium:eq?.regionId??null,
    austenite,beforeHardness:before,hardness:s.hardness,caseDepth:s.caseDepth};
}
// The axial section is the outer half of a solid bar or the full tube wall.
// A plate is sliced at transverse coordinate Y=0, including the weld bead.
export function column(g,location){
  const x=number(location,0,1)*g.length;
  if(g.block){
    const bounds=heights(g,x,0);
    return bounds?{x,top:bounds[1],bottom:bounds[0],thickness:bounds[1]-bounds[0],through:true}:null;
  }
  const top=diameter(g,x)/2,bottom=diameter(g,x,true)/2;
  return {x,top,bottom,thickness:top-bottom,through:bottom>0};
}
export function structureSampler(part){
  const initial=initialStructure(part),s={...initial,...part.structure},seam=s.weld;
  const last=part.thermal.at(-1),trace=last?.trace;
  const recent=trace?.at(-1);
  return function sample(location=.5,depth=.1){
    const section=column(part.actual,location);
    requireStep(section,'process-void');
    const {x,thickness,through}=section;
    const distance=thickness*number(depth,0,1);
    const dx=seam?Math.abs(x-seam.seam):Infinity,haz=!!seam&&dx<=seam.haz;
    const relative=through?Math.min(depth,1-depth)*2:depth;
    const k=relative<.25?1:relative<.7?2:3;
    // Internal shoulders use the right-hand land. Only the final end face
    // belongs to the preceding interval. Taper infeed varies linearly.
    const contains=z=>x>=z.x0&&(x<z.x1||x===part.actual.length&&x===z.x1);
    const local=s.local?.zones?s.local.zones.findLast(contains):s.local&&contains(s.local)?s.local:null;
    const cold=local?Math.exp(-(local.inner?thickness-distance:distance)/.4)*local.strain:0;
    const removed=(s.caseCuts??[]).reduce((sum,z)=>{
      if(!contains(z))return sum;
      const f=z.x1===z.x0?0:(x-z.x0)/(z.x1-z.x0);
      return sum+z.bite*(1-f)+(z.bite1??z.bite)*f;
    },0);
    const caseDepth=Math.max(0,s.caseDepth-removed);
    const core=s.caseDepth>0&&(caseDepth===0||distance>caseDepth);
    const phase=core?initial.phase:s.phase;
    const remote=s.deformed&&(x<s.deformed.x0||x>s.deformed.x1);
    const localPeak=haz?20+(seam.temperature-20)*Math.exp(-((dx/seam.haz)**2)-depth):null;
    const temperatureScale=last?.type==='weld'?(haz?(localPeak-20)/(seam.temperature-20):0):1;
    const localTrace=last?.type==='weld'?trace.map(row=>[row[0],20+(row[k]-20)*temperatureScale]):null;
    let phaseHardness=core||remote?1:s.hardness;
    if(!core&&phase==='quenched'&&!s.caseDepth&&recent){
      const dT=recent[k]-recent[1],delta=Math.max(1,trace[0][1]-recent[1]);
      phaseHardness=1+(phaseHardness-1)*(1-Math.max(0,dT)/delta);
    }
    return {...s,coldWork:remote?0:s.coldWork,localTrace,caseDepth,location,x,depth,distance,phase,haz,cold,localPeak,temperature:part.temperature,
      sampledTemperature:recent?20+(recent[k]-20)*temperatureScale:null,hardness:phaseHardness+cold,defects:[...part.defects]};
  };
}
export function sampleStructure(part,location=.5,depth=.1){
  return structureSampler(part)(location,depth);
}

// Rasterize to a private buffer first. Cancellation leaves the previous
// labelled image untouched. Cache only the 1-D squared distance contributions.
export function* micrographRows(canvas,part,location=.5,depth=.1){
  const s=sampleStructure(part,location,depth),ctx=canvas.getContext('2d');
  const w=canvas.width,h=canvas.height,H=h-Math.max(22,Math.round(h*.09));
  requireStep(w>=32&&h>=32&&w<=4096&&h<=4096&&w*h<=4194304,'process-range');
  const sites=grainSites(part.seed,Math.round(s.grainCount*(s.haz?.6:1)));
  const stretch=1+Math.min(2,s.coldWork+s.cold),offset=1.4*location+.31*depth;
  const image=ctx.createImageData(w,H),data=image.data,n=sites.length;
  const weights=new Float64Array(w*n),dy=new Float64Array(n);
  for(const p of sites){
    const u=(p.x+offset)%1;
    for(let x=0;x<w;x++){
      const d=Math.abs(x/w-u);
      weights[x*n+p.id]=(Math.min(d,1-d)/stretch)**2;
    }
  }
  const needle=['quenched','tempered'].includes(s.phase);
  const pore=s.porosity/(Math.PI*n*stretch);
  for(let y=0;y<H;y++){
    const v=y/H;
    for(const p of sites){
      const d=Math.abs(v-(p.y+depth)%1);
      dy[p.id]=Math.min(d,1-d)**2;
    }
    for(let x=0;x<w;x++){
      let best=Infinity,second=Infinity,nearest=0;
      for(let j=0;j<n;j++){
        const dist=weights[x*n+j]+dy[j];
        if(dist<best){second=best;best=dist;nearest=j}
        else if(dist<second)second=dist;
      }
      const site=sites[nearest],u=x/w;
      const [a,b]=site.direction,line=Math.sin((a*u+b*v)*365);
      let tone=site.rank<s.pearlite?(line>.16?78:180):221;
      if(needle){
        // Crossing packets distinguish laths from pearlite lamellae.
        const cross=Math.sin((b*u-a*v)*530+site.id),packet=Math.sin((a*u-b*v)*73);
        tone=(packet>0?line:cross)>.75?62:173+22*cross;
      }
      if(s.phase==='tempered')tone+=25;
      if(s.phase==='graphite'&&Math.abs(a*(u-.5)+b*(v-.5))%0.083<.007)tone=32;
      if(Math.sqrt(second)-Math.sqrt(best)<.003)tone=56;
      if(best<pore)tone=18;
      const i=(y*w+x)*4;
      data[i]=tone*site.tone;data[i+1]=tone*site.tone;data[i+2]=tone*site.tone*.94;data[i+3]=255;
    }
    if(y%16===15)yield (y+1)/H;
  }
  ctx.putImageData(image,0,0);
  ctx.fillStyle='#243632';ctx.fillRect(0,H,w,h-H);
  ctx.font='bold '+Math.max(10,Math.floor((h-H)*.58))+'px sans-serif';
  ctx.textBaseline='middle';ctx.fillStyle='#ffffff';
  ctx.fillText(['模拟金相','SIMULATION'].join(' · ')+'   x/L '+location.toFixed(2)+'   d '+depth.toFixed(2),7,(H+h)/2,w-14);
  return s;
}
export function renderMicrograph(...args){
  const rows=micrographRows(...args);
  let result;
  do result=rows.next();while(!result.done);
  return result.value;
}
