// Observations only. Independent geometry integrals are in scripts/geometry_transfer_validate.py.
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {cpus,arch,platform} from 'node:os';
import {Workshop,byId} from '../dist/workshop.js';
import {encodeScene,decodeScene} from '../dist/storage.js';
import {stockMass} from '../dist/contact.js';
import {engineering,activePart,fromBench} from '../dist/tech-project.js';
import {sampleStructure} from '../dist/tech-structure.js';
import {partPacket,benchEnvelope} from '../dist/geometry-transfer.js';
import {properties} from '../dist/tech-geometry.js';
import {auditMesh,geometryMesh} from '../dist/tech-geometry-mesh.js';
const dir=process.argv[2];
const fixture=name=>decodeScene(readFileSync(join(dir,name+'.json'),'utf8')).items[0];
const pairs=[['plate',new Workshop().scene.items[0]]];
for(const name of ['stepped','shaft','hole','marked'])pairs.push([name,fixture(name)]);
for(const mode of ['side','press']){
  const b=new Workshop(),id=b.run('supply',{kind:'punch',material:'medium'});
  b.run('workMode',{id,mode:mode==='press'?mode:'contact'});
  b.run('strike',{id:'p1',u:.35,v:.52,...(mode==='side'?{axis:2,sign:-1,point:[.35,.4,0]}:{})});
  pairs.push([mode,byId(b.scene,'p1')]);
}
const report={when:new Date().toISOString(),node:process.version,cpu:cpus()[0].model,arch:arch(),platform:platform(),cases:[]};
const summary=(ms)=>{
  const a=ms.slice().sort((x,y)=>x-y);
  return {count:a.length,p50:a[Math.ceil(a.length*.5)-1],p95:a[Math.ceil(a.length*.95)-1],max:a.at(-1)};
};
const read=p=>({mass:p.mass,volume:properties(p.actual).volume,dims:benchEnvelope(p.actual).map(v=>10*v),
  properties:properties(p.actual),surface:p.surface,composition:p.material.composition,
  sample:sampleStructure(p,.48,.2),size:new TextEncoder().encode(JSON.stringify(p)).length});
for(const [name,item] of pairs){
  const spec=()=>fromBench(item,{allowApproximation:true});
  globalThis.gc?.();
  const start=process.memoryUsage().heapUsed,timings=[];
  let a;
  for(let i=0;i<35;i++){
    const t=performance.now();a=spec();
    if(i>=5)timings.push(performance.now()-t);
  }
  const transient=process.memoryUsage().heapUsed-start;
  let w=engineering();w.run('create',a);
  const x=activePart(w.scene),first=read(x);
  const trial={name,source:item,benchMass:stockMass(item),method:a.source.method,approximate:a.source.approximate,
    mapping:a.source.errors,body:x.actual,initial:first,mesh:auditMesh(geometryMesh(x.actual,96)),
    timingMs:summary(timings),transientHeapDelta:transient,cycles:[]};
  const elapsed=[];
  for(let k=1;k<=10;k++){
    const p=activePart(w.scene),timer=performance.now();
    const packet=partPacket(w.scene,p);
    const b=new Workshop(),id=b.run('receivePart',{transfer:packet});
    const raw=encodeScene(b.scene),copy=byId(decodeScene(raw),id);
    const n=engineering();n.run('create',fromBench(copy));
    const q=activePart(n.scene);
    elapsed.push(performance.now()-timer);
    const now=read(q);
    trial.cycles.push({k,sceneBytes:new TextEncoder().encode(raw).length,partBytes:now.size,
      sameGeometry:JSON.stringify(q.actual)===JSON.stringify(x.actual),
      sameState:JSON.stringify(now.sample)===JSON.stringify(first.sample),sameSurface:JSON.stringify(now.surface)===JSON.stringify(first.surface),
      sameComposition:JSON.stringify(now.composition)===JSON.stringify(first.composition),
      mass:now.mass,volume:now.volume,centroid:[now.properties.cx,now.properties.cy,now.properties.cz]});
    w=n;
  }
  trial.roundTripMs=summary(elapsed);
  report.cases.push(trial);
}
console.log(JSON.stringify(report));
