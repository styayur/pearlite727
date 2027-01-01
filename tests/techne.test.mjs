import {test} from 'node:test';
import assert from 'node:assert/strict';
import {activePart,engineering,fork,fromBench,validateProject} from '../dist/tech-project.js';
import {missionCommand,plan} from '../dist/tech-missions.js';
import {packProject,report,unpackProject} from '../dist/tech-archive.js';
import {digest,openZip,text,zip} from '../dist/archive.js';
import {freshScene} from '../dist/workshop.js';
import {externalTransfer} from '../dist/tech-observations.js';
import data from '../dist/tech-evidence.json' with {type:'json'};

const run=(w,index,fault=false,config={})=>w.run('mission',{index,fault,config,start:true,finish:true});
for(const [index,reason] of ['size','mesh','gap','pores','notch','balance'].entries()){
  test('M'+(index+1)+' retains '+reason+' fault, remakes on fresh stock, reproduces all stations',async()=>{
    const w=engineering(undefined,missionCommand);
    for(const [i,step] of plan(index,{},true).steps.entries()){
      w.run('mission',{index,fault:true,start:i===0});
      assert.equal(w.scene.missions.at(-1).log.at(-1).action,step.action);
    }
    const bad=w.scene.missions[0];
    assert.equal(bad.result.pass,false);assert.equal(bad.result.reason,reason);
    run(w,index);
    const good=w.scene.missions[1];
    assert.equal(good.result.pass,true);
    assert.ok(good.ids.every(id=>!bad.ids.includes(id)));
    for(const a of w.scene.parts)assert.ok(Math.abs(a.mass+a.chips-a.stockMass)<1e-6);
    const copy=await unpackProject(await packProject(w.scene));
    assert.deepEqual(copy,JSON.parse(JSON.stringify(w.scene)));
    w.undo();assert.equal(w.scene.missions.length,1);
    w.redo();assert.equal(w.scene.missions.length,2);
  });
}
test('routes commit together, invalidate dependent values and allow branching from an earlier step',()=>{
  const w=engineering(undefined,missionCommand);
  run(w,0);
  const saved=activePart(w.scene);
  const turn={type:'turn',diameter:19,x1:15};
  w.run('route',{ops:[turn,{type:'turn',diameter:25,x1:15}]});
  const unchanged=w.scene;
  assert.throws(()=>w.run('execute'));
  assert.equal(w.scene,unchanged);
  w.run('route',{ops:[turn]});w.run('saveRoute',{name:'A'});w.run('execute');
  assert.ok(activePart(w.scene).measurements.every(v=>v.stale));
  assert.ok(w.scene.assemblies.every(a=>a.stale));
  validateProject(w.scene);
  w.run('branch',{index:saved.history.length-1});
  const b=activePart(w.scene);
  assert.equal(b.parent.id,saved.id);
  assert.deepEqual(b.actual,saved.actual);
  assert.notEqual(b.id,saved.id);
  const copy=fork(w.scene);assert.equal(copy.parent,w.scene.id);
  assert.notEqual(copy.id,w.scene.id);
});
test('compare routes with different blank, feed, working time and utilization',()=>{
  const w=engineering(undefined,missionCommand);
  run(w,0);run(w,0,false,{blank:36,feed:.25});
  const [a,b]=w.scene.missions.map(m=>m.metrics[0]);
  assert.ok(a.utilization>b.utilization);assert.notEqual(a.seconds,b.seconds);assert.equal(a.diameter,b.diameter);
  run(w,2,false,{mu:.21,feed:.18,hot:40,load:950});
  assert.equal(w.scene.missions.at(-1).result.reason,'friction');
  assert.equal(w.scene.missions.at(-1).result.pass,false);
  run(w,2,false,{mu:.012,feed:.08,hot:40,load:950});
  assert.equal(w.scene.missions.at(-1).result.pass,true);
});
test('stock transfer leaves the physical bench unmodified and equal volume preserves mass',()=>{
  const scene=freshScene(),part=scene.items.find(i=>i.kind==='stock'&&i.recipe&&i.thermal.solidFraction===1);
  const snapshot=structuredClone(part);
  const w=engineering();
  w.run('create',fromBench(part));
  const b=activePart(w.scene);
  assert.ok(Math.abs(b.mass-b.source.mass)<1e-7);
  assert.deepEqual(part,snapshot);
  assert.throws(()=>fromBench({...part,parent:'tool'}));
});
test('a new digest does not make a forged measurement or active assembly valid',async()=>{
  const w=engineering(undefined,missionCommand);
  run(w,0);
  const blob=await packProject(w.scene);
  const z=openZip(new Uint8Array(await blob.arrayBuffer()));
  async function rewrite(edit){
    const files={},p=structuredClone(w.scene);
    for(const k of z.names)if(k!=='SHA256SUMS')files[k]=text(await z.read(k));
    edit(p,files);
    files['project.json']=JSON.stringify(p);
    files['report.json']=JSON.stringify(report(p));
    const hashes=await Promise.all(Object.entries(files).map(async([name,body])=>await digest(body)+'  '+name));
    return unpackProject(zip({...files,SHA256SUMS:hashes.join('\n')+'\n'}));
  }
  await assert.rejects(rewrite(p=>activePart(p).measurements[0].value=20.3),/measurement/);
  await assert.rejects(rewrite(p=>p.assemblies[0].gap=1),/Reassemble/);
  await assert.rejects(rewrite(p=>p.missions[0].log[1].op.type='grind'));
  await assert.rejects(rewrite((_,files)=>files['extra.xlsm']='macro'));
  await assert.rejects(rewrite(p=>p.missions[0].index=20));
  const inert=await rewrite((_,files)=>files['reference.py']='throw Error("untrusted")');
  assert.equal(inert.id,w.scene.id);
  await assert.rejects(unpackProject({size:49*1024**2}),/Oversize/);
  await assert.rejects(packProject(w.scene,{signal:AbortSignal.abort()}),{name:'AbortError'});
});
test('fixed out-of-domain comparison is retained even though both metrics fail',()=>{
  const samples=externalTransfer();
  assert.equal(samples.length,9);
  for(const [key,metrics] of [['predicted','linear'],['baseline','baseline']]){
    const delta=samples.map(s=>s[key]-s.observed);
    const mae=delta.reduce((n,x)=>n+Math.abs(x),0)/delta.length;
    const rmse=Math.hypot(...delta)/Math.sqrt(delta.length);
    assert.ok(Math.abs(data.expansion[metrics].mae-mae)<1e-8);
    assert.ok(Math.abs(data.expansion[metrics].rmse-rmse)<1e-8);
  }
  assert.ok(data.expansion.linear.mae>data.expansion.baseline.mae);
  assert.ok(data.expansion.linear.rmse>data.expansion.baseline.rmse);
  assert.equal(data.milling.cases.reduce((n,c)=>n+c.valid,0),146);
});
test('centroidal section properties use mm^4, exclude a cut profile and reproduce nominal torsion',async()=>{
  const {areaMoments}=await import('../dist/tech-section.js');
  const {base,cylinder,gear}=await import('../dist/tech-geometry.js');
  assert.equal(areaMoments(gear(2,20)),null);
  assert.equal(areaMoments(base(28,24,12)).Iy,3456);
  assert.ok(Math.abs(areaMoments(cylinder(20,30,10)).Jp-Math.PI*(1e4-625)/2)<1e-9);
  const w=engineering(undefined,missionCommand);
  run(w,4);
  assert.ok(Math.abs(w.scene.missions[0].result.tau-16*210000/(Math.PI*42**3))<1e-10);
  assert.throws(()=>run(w,3,false,{hot:2000}));
});
test('exercise cutoffs remain inclusive without accepting a measurable excess',()=>{
  const w=engineering(undefined,missionCommand);
  for(const [i,config,pass] of [[4,{fillet:1.26},true],[4,{fillet:1.2599},false],
      [5,{porosity:.02},true],[5,{porosity:.020001},false]]){
    run(w,i,false,config);
    assert.equal(w.scene.missions.at(-1).result.pass,pass);
  }
  run(w,2,true,{clearance:.25});
  assert.equal(w.scene.missions.at(-1).result.pass,true);
});
test('engineering claims have a unique scope and do not promote theoretical outputs',async()=>{
  const {engineeringClaims}=await import('../dist/tech-confidence.js');
  const {existsSync}=await import('node:fs');
  assert.equal(new Set(engineeringClaims.map(c=>c.id)).size,engineeringClaims.length);
  for(const c of engineeringClaims){
    assert.ok(c.zh&&c.en&&c.formula&&[0,1,2].includes(c.level));
    assert.ok(existsSync(new URL('../'+c.reference,import.meta.url)));
  }
});
