// A short, narrow high land in the production geometry. Compare the production
// segment sweep with uniform sampling to expose both the speed/accuracy tradeoff
// and the blind spots of sampling on a precision seat.
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {arch,cpus,platform,loadavg} from 'node:os';
import {assemble} from '../dist/tech-assembly.js';
import {cylinder,diameter} from '../dist/tech-geometry.js';
const mate={actual:cylinder(32,100,20.01)};
function seat(count){
  const high=37.123,end=37.125;
  const left=Math.floor((count-1)/2),right=count-left-1;
  const edges=[...Array.from({length:left+1},(_,i)=>high*i/left),
    ...Array.from({length:right+1},(_,i)=>end+(100-end)*i/right)];
  return {actual:{length:100,sections:edges.slice(0,-1).map((x0,i)=>{
    const d=i===left?20.02:20;
    return {x0,x1:edges[i+1],d0:d,d1:d,b0:0,b1:0};
  })}};
}
function timed(fn,repeats){
  for(let j=0;j<12;j++)fn();
  globalThis.gc?.();
  const initial=process.memoryUsage().heapUsed;
  const times=[];let result;
  for(let i=0;i<repeats;i++){
    const start=performance.now();
    result=fn();
    times.push(performance.now()-start);
  }
  const deltaBytes=process.memoryUsage().heapUsed-initial;
  times.sort((a,b)=>a-b);
  return {gap:result,absoluteError:Math.abs(result+.01),interferenceFound:result<0,
    p50ms:times[Math.ceil(repeats*.5)-1],p95ms:times[Math.ceil(repeats*.95)-1],repeats,deltaBytes};
}
const rows=[];
for(const count of [3,64,256,512]){
  const part=seat(count),runs=[];
  const exact=timed(()=>assemble(part,mate,{}).gap,100);
  assert.ok(exact.absoluteError<1e-10&&exact.interferenceFound);
  for(const n of [64,1024]){
    const q=timed(()=>{
      let min=Infinity;
      for(let k=0;k<=n;k++)min=Math.min(min,20.01-diameter(part.actual,k*100/n));
      return min;
    },30);
    assert.ok(!q.interferenceFound);
    runs.push({stations:n+1,...q});
  }
  rows.push({count,exact,runs});
}
console.log(JSON.stringify({node:process.version,cpu:cpus()[0]?.model,arch:arch(),platform:platform(),load:loadavg(),rows,
  fixture:'100 mm, OD 20 mm, bore 20.01 mm, high land [37.123,37.125] mm at OD 20.02 mm. True minimum gap -0.01 mm.',
  note:'Durations include validation in the assembly solver. Sampling only evaluates gap. Heap deltas are transient observations and may include collections.'},null,2));
