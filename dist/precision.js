import {seeded} from './metrology.js';

// Independent error streams keep the same blanks when only inspection changes.
// All offsets and standard deviations here are in µm. Costs are seconds of
// occupied equipment time, not currency or empirical process capabilities.
export const processes={turn:{sigma:12,time:18},finish:{sigma:5,time:32},grind:{sigma:2,time:70}};
export const inspection={caliper:{step:50,sigma:10,time:3},micrometer:{step:10,sigma:2,time:9},comparator:{step:1,sigma:1,time:22}};
export const spec={hole:[0,21],shaft:[-18,-5],gap:[5,39]};
const within=(x,[lo,hi])=>x>=lo&&x<=hi;
const normal=rng=>Math.sqrt(-2*Math.log(rng()))*Math.cos(2*Math.PI*rng());
function validate(p){
  if(!Object.hasOwn(processes,p.process)||!Object.hasOwn(inspection,p.instrument)||
     !Number.isInteger(p.n)||p.n<1||p.n>2000||!Number.isFinite(p.bias)||Math.abs(p.bias)>50)
    throw RangeError('batch');
  seeded(p.seed);
}
export function manufacture(p){
  validate(p);
  const process=processes[p.process],rng=seeded(p.seed);
  const parts=[];
  for(const kind of ['hole','shaft']){
    const [lo,hi]=spec[kind];
    for(let i=0;i<p.n;i++){
      const actual=(lo+hi)/2+(kind==='shaft'?p.bias:0)+normal(rng)*process.sigma;
      parts.push({kind,index:i,actual,good:within(actual,spec[kind])});
    }
  }
  return {p:{...p},parts,time:parts.length*process.time,good:parts.filter(x=>x.good).length};
}
export function measure(batch){
  const {p}=batch;
  validate(p);
  const tool=inspection[p.instrument],rng=seeded((p.seed^0x91a1)>>>0);
  const parts=batch.parts.map(part=>{
    const reading=tool.step*Math.round((part.actual+normal(rng)*tool.sigma)/tool.step);
    return {...part,reading,accept:within(reading,spec[part.kind])};
  });
  return {...batch,parts,time:batch.time+parts.length*tool.time,
    accepted:parts.filter(x=>x.accept).length,falseAccept:parts.filter(x=>x.accept&&!x.good).length,
    falseReject:parts.filter(x=>!x.accept&&x.good).length};
}
export function assemble(batch){
  if(!Number.isInteger(batch.accepted))throw Error('Inspect before assembly');
  const rng=seeded((batch.p.seed^0xf202)>>>0);
  function draw(kind){
    const a=batch.parts.filter(x=>x.kind===kind&&x.accept);
    for(let i=a.length-1;i>0;i--){
      const j=Math.floor(rng()*(i+1));
      [a[i],a[j]]=[a[j],a[i]];
    }
    return a;
  }
  const holes=draw('hole'),shafts=draw('shaft');
  const pairs=holes.slice(0,shafts.length).map((h,i)=>{
    const s=shafts[i],gap=h.actual-s.actual;
    return {hole:h.index,shaft:s.index,gap,pass:within(gap,spec.gap)};
  });
  const success=pairs.filter(x=>x.pass).length;
  const time=batch.time+pairs.length*6;
  return {...batch,pairs,success,time,remaining:batch.accepted-2*pairs.length,
    cost:success?time/success:null,rate:pairs.length?success/pairs.length:null};
}
export function histogram(values){
  const counts=new Array(14).fill(0);
  for(const v of values)counts[Math.max(0,Math.min(13,Math.floor((v+30)/5)+1))]++;
  return counts;
}
