import {missionCommand} from '../dist/tech-missions.js';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {freshProject,activePart,apply,engineering,validateProject,fork} from '../dist/tech-project.js';
import {linkSample,validateLink,observations,verifyStudy,projectIndex,verifyResearch} from '../dist/cohesion.js';
import {packProject,unpackProject,report} from '../dist/tech-archive.js';
import {sampleStructure} from '../dist/tech-structure.js';
import {pack,unpack,active,fresh,addSpecimen,record} from '../dist/project.js';
import {hydrate} from '../dist/specimens.js';
import {openZip,text} from '../dist/archive.js';

async function specimen(p,where=.4){
  const a=activePart(p),sample=sampleStructure(a,where,.23),link=await linkSample(p,a,sample);
  const lab=fresh(),s=active(lab);s.engineering=link;
  const study={kind:'Research',link,created:link.at,projectName:lab.title,projectId:p.id,partId:a.id,revision:a.revision,
    summary:{sample,code:s.code,specimen:s.id,research:lab.id,observations:observations(s)}};
  return {lab,s,study,link};
}
test('two specimens, multiple drawings and route variants keep immutable historical states when re-imported',async()=>{
  const p=freshProject();
  for(const x of [.3,.83])apply(p,'study',(await specimen(p,x)).study);
  for(const d of [29,28]){
    apply(p,'design',{geometry:structuredClone(activePart(p).design)});
    apply(p,'route',{ops:[{type:'turn',diameter:d,x1:15}]});
    apply(p,'saveRoute',{name:'Ø'+d});
  }
  apply(p,'branch',{index:0});
  const copy=fork(await unpackProject(await packProject(p))),index=projectIndex(copy);
  assert.equal(copy.parent,p.id);
  assert.equal(index.routes.length,2);
  assert.equal(index.workpieces[0].drawings.length,3);
  assert.equal(index.workpieces[1].parent.id,p.parts[0].id);
  assert.equal(new Set(index.analyses.map(v=>v.specimen)).size,2);
  assert.deepEqual(index.analyses.map(v=>v.reference.x),[.3*80,.83*80]);
  assert.equal(report(copy,[activePart(copy)]).index.analyses.length,0);
});
test('reused revision after undo cannot accept a study for a different cut',async()=>{
  const w=engineering();
  w.run('process',{type:'turn',diameter:28,x1:15});
  const {study}=await specimen(w.scene);
  w.undo();w.run('process',{type:'turn',diameter:27,x1:15});
  assert.equal(activePart(w.scene).revision,study.revision);
  await assert.rejects(verifyStudy(w.scene,study));
  const other=fork(w.scene);
  assert.throws(()=>apply(other,'study',study));
  assert.equal(other.studies.length,0);
});
test('ZIP metadata consent, specimen copy and nested identity validation',async()=>{
  const p=freshProject(),{lab,s,study,link}=await specimen(p);
  const raw=await pack(lab,{metadata:true,raw:true,annotations:true});
  const copy=(await unpack(raw)).project;
  assert.deepEqual(active(copy).engineering,link);
  verifyResearch(study,copy,(a,b)=>JSON.stringify(a)===JSON.stringify(b));
  active(copy).engineering.partId=crypto.randomUUID();
  assert.throws(()=>verifyResearch(study,copy,()=>true));
  assert.deepEqual(addSpecimen(lab,'linked',{from:s.id}).engineering,link);
  assert.equal(addSpecimen(lab,'independent',{from:s.id,linked:false}).engineering,undefined);
  const privateZip=await pack(lab);
  const a=openZip(new Uint8Array(await privateZip.arrayBuffer()));
  assert.ok(!text(await a.read('manifest.json')).includes(p.id));
  assert.ok((await unpack(privateZip)).project.specimens.every(s=>!s.engineering));
});
test('reject invalid link offsets, inconsistent process state and nested result substitution',async()=>{
  const p=freshProject(),{study,link}=await specimen(p);
  for(const bad of [{x:Infinity},{depth:1.01},{carbon:101},{location:-1},{stateSha256:'xyz'},{confidence:'L4'},{unit:'cm'}])
    assert.throws(()=>validateLink({...link,...bad}));
  apply(p,'study',study);
  p.studies[0].summary.sample.hardness+=.05;
  assert.throws(()=>validateProject(p));
  p.studies[0].summary.sample=study.summary.sample;
  p.studies[0].link.stateSha256='1'.repeat(64);
  await assert.rejects(packProject(p));
});
test('v0.17.0 research projects migrate as copies, future software is rejected',()=>{
  const old=structuredClone(fresh());
  record(old,'fields',{model:'fields-1'});
  old.software=active(old).experiments[0].record.software='0.17.0';
  const next=hydrate(old);
  assert.notEqual(old.software,next.software);
  assert.equal(next.records.fields.software,old.software);
  assert.throws(()=>hydrate({...old,software:'999.0.0'}));
});
test('older study kept along a fork chain, unrelated parent and cycles rejected',async()=>{
  const p=freshProject(),{study}=await specimen(p);
  apply(p,'study',study);
  const first=fork(p),second=fork(first);
  assert.deepEqual(second.ancestors,[p.id,first.id]);
  assert.deepEqual((await unpackProject(await packProject(second))).studies,p.studies);
  const bad=structuredClone(second);
  bad.studies[0].projectId=bad.studies[0].link.projectId=crypto.randomUUID();
  assert.throws(()=>validateProject(bad));
  second.ancestors.unshift(second.id);
  assert.throws(()=>validateProject(second));
});

test('single-workpiece JSON omits peer keys, joint and multi-part task contents',()=>{
  const w=engineering(undefined,missionCommand);
  w.run('mission',{index:0,fault:false,start:true,finish:true});
  const p=w.scene,a=p.parts.find(v=>v.id===p.assemblies[0].partId);
  const subset=report(p,[a]),full=report(p);
  assert.equal(full.assemblies.length,1);
  assert.equal(full.missions.length,1);
  assert.equal(subset.assemblies.length,0);
  assert.equal(subset.missions.length,0);
  assert.equal(JSON.stringify(subset).includes(p.assemblies[0].mateId),false);
  assert.equal(full.parts.find(v=>v.id===a.id).history.find(h=>h.action==='assemble').op.mateId,p.assemblies[0].mateId);
});
test('workshop downloads keep type inert for imported blobs and preserve exact bytes',async()=>{
  const {attachment}=await import('../dist/tech-ui.js');
  const note='<svg><text>试样</text></svg>';
  for(const input of [note,new Blob([note],{type:'text/html'}),new Blob([note],{type:'image/svg+xml'})]){
    const body=attachment(input);
    assert.equal(body.type,'application/octet-stream');
    assert.equal(await body.text(),note);
  }
  const bytes=new Uint8Array([0,1,255,0,128]);
  assert.deepEqual(new Uint8Array(await attachment(bytes).arrayBuffer()),bytes);
});
test('legacy free-text summaries round-trip without fabricated specimen or project identities',async()=>{
  const p=freshProject('legacy');
  apply(p,'study',{kind:'Research',created:p.created,revision:0,projectId:p.id,
    partId:p.active,projectName:'notes',summary:{source:'user',note:'工序记录'}});
  const copy=await unpackProject(await packProject(p));
  assert.deepEqual(copy,p);
  const [item]=projectIndex(copy).analyses;
  assert.equal(item.specimen,null);
  assert.equal(item.project,null);
  assert.deepEqual(item.experiments,[]);
});
