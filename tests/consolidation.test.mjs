import {test} from 'node:test';
import assert from 'node:assert/strict';
import {digest,openZip,text,zip} from '../dist/archive.js';
import {active,addExperiment,addSpecimen,branch,capacity,editSpecimen,fresh,importTables,
  moveExperiment,pack,record,renameExperiment,selectExperiment,selectSpecimen,summary,unpack} from '../dist/project.js';
import {hydrate} from '../dist/specimens.js';

const file=(name,content='i,D (mm)\n1,3\n2,5')=>new File([content],name);
const full={metadata:true,raw:true,annotations:true};
const bytes=async blob=>new Uint8Array(await blob.arrayBuffer());
const archive=async blob=>openZip(await bytes(blob));
const seed=()=>importTables(fresh('PRIVATE project'),[file('PRIVATE-A.csv'),file('PRIVATE-B.tsv','D (mm)\n7\n11')]);
async function rewrite(blob,change){
  const z=await archive(blob),parts={};
  for(const path of z.names)if(path!=='SHA256SUMS')parts[path]=text(await z.read(path));
  const manifest=JSON.parse(parts['manifest.json']);
  change(manifest,parts);
  parts['manifest.json']=JSON.stringify(manifest);
  const hashes=await Promise.all(Object.entries(parts).map(async([name,body])=>await digest(body)+'  '+name));
  return zip({...parts,SHA256SUMS:hashes.join('\n')+'\n'});
}
test('three specimens, independent analysis branches, unique codes and atomic move',async()=>{
  const p=await seed(),a=active(p);
  const [first,last]=summary(p);
  assert.equal(first.record.state.summary.stats.mean,4);
  assert.equal(last.record.state.summary.stats.mean,9);
  assert.equal(p.records.personal.state.initial.params.repeats,false);
  assert.deepEqual(p.records.personal.state.initial.columns,[-1,0]);
  editSpecimen(p,a.id,{code:'A',tags:'steel',treatment:'as cast',status:'control'});
  const b=addSpecimen(p,'B',{from:a.id,treatment:'quenched'});
  assert.equal(b.parent,a.id);assert.equal(b.tags,'steel');
  assert.equal(b.experiments[1].parent,last.id);
  assert.equal(b.experiments[1].record.parent,last.record.id);
  p.records.personal.state.steps.push({op:'edit',col:0,id:2,value:'1'});
  assert.deepEqual(last.record.state.steps,[]);
  const c=addSpecimen(p,'C',{from:b.id,linked:false});
  assert.equal(c.parent,null);assert.equal(c.experiments[0].parent,null);
  assert.notEqual(c.experiments[0].record.id,first.record.id);
  const saved=JSON.stringify(p);
  assert.throws(()=>editSpecimen(p,b.id,{code:' A '}));
  assert.throws(()=>addSpecimen(p,'A'));
  assert.throws(()=>moveExperiment(p,last.id,'missing'));
  assert.throws(()=>addExperiment(p,'metal','wrong',first.id));
  assert.equal(JSON.stringify(p),saved);
  const plan=addExperiment(p,'personal','Plan',first.id);
  renameExperiment(p,plan.id,'Repeat');
  assert.equal(plan.parent,first.id);
  moveExperiment(p,plan.id,b.id);
  assert.equal(active(p),b);assert.equal(p.records.personal,plan.record);
  assert.equal(summary(p).length,7);
  selectSpecimen(p,c.id);assert.equal(p.records.personal,c.experiments[1].record);
  selectExperiment(p,first.id);assert.equal(active(p),a);
  assert.equal(p.records.personal,first.record);
  const copy=branch(p,'Question');
  assert.equal(copy.parent,p.id);
  copy.records.personal.state.raw[1][1]='-3';
  assert.equal(first.record.state.raw[1][1],'3');
  assert.ok(!Object.hasOwn(JSON.parse(JSON.stringify(p)),'records'));
  assert.deepEqual(hydrate(JSON.parse(JSON.stringify(p))).records,p.records);
});
test('batch import is all-or-nothing on malformed input, cancellation or excessive size',async()=>{
  const p=await seed(),before=JSON.stringify(p),progress=[];
  await assert.rejects(importTables(p,[file('ok.csv'),file('bad.csv','a\nb')]),/bad.csv/);
  await assert.rejects(importTables(p,[{name:'large.csv',size:16*1024**2+1}]),/16 MiB/);
  const cancel=new AbortController();
  await assert.rejects(importTables(p,[file('ok.csv'),file('stop.csv')],{signal:cancel.signal,
    progress:n=>{progress.push(n);if(n>.5)cancel.abort()}}),{name:'AbortError'});
  assert.ok(progress.includes(.5));
  assert.equal(JSON.stringify(p),before);
  const limits=await capacity(p);
  assert.equal(limits.limit,64*1024**2);
  assert.equal(limits.bytes,Buffer.byteLength(before));
  for(let n=2;n<120;n++)addExperiment(p,'personal');
  assert.throws(()=>addExperiment(p,'metal'),/120/);
  assert.throws(()=>addSpecimen(p,'B',{from:p.specimen}),/120/);
  assert.equal(summary(p).length,120);assert.equal(p.specimens.length,1);
});
test('replacement of raw table creates a separate record, edits retain identity',async()=>{
  const p=await seed(),r=p.records.personal;
  const next=structuredClone(r.state);
  next.report={title:'A'};
  record(p,'personal',next);
  assert.equal(p.records.personal.id,r.id);
  const replacement={...next,id:crypto.randomUUID(),report:{}};
  record(p,'personal',replacement);
  assert.equal(summary(p).length,3);assert.notEqual(p.records.personal.id,r.id);
  assert.equal(summary(p)[1].record.state.report.title,'A');
  const sample={...next,id:crypto.randomUUID(),origin:'simulation',example:true,report:{}};
  record(p,'personal',sample);
  record(p,'personal',{...sample,id:crypto.randomUUID()});
  assert.equal(summary(p).length,4);
});
test('full, partial and single-specimen packages retain the right scope and no private labels by default',async()=>{
  const p=await seed(),first=active(p);
  editSpecimen(p,first.id,{code:'PRIVATE-1',treatment:'PRIVATE',tags:'PRIVATE steel',status:'PRIVATE'});
  p.notes='PRIVATE note';p.references='PRIVATE citation';
  const state=p.records.personal.state;
  state.initial.title='PRIVATE chart';state.initial.annotation='PRIVATE annotation';
  state.report={conclusion:'PRIVATE report'};
  state.steps=[{op:'setup',value:structuredClone(state.initial)}];state.cursor=1;
  const b=addSpecimen(p,'PRIVATE-2',{from:first.id});
  addExperiment(p,'metal','PRIVATE field');
  const z=await pack(p,full),a=await archive(z),m=JSON.parse(text(await a.read('manifest.json')));
  assert.equal(m.format,'empiria-zip/2');assert.equal(m.schema,'pearlite-project/2');
  assert.equal(Object.keys(m.records).length,4);
  assert.deepEqual(JSON.parse(text(await a.read('data/personal.json'))),state.raw);
  const {project:q,incomplete}=await unpack(z);
  assert.deepEqual(incomplete,[]);assert.equal(q.parent,p.id);
  assert.deepEqual(q.specimens,p.specimens);
  const single=await pack(p,{...full,specimen:first.id});
  const one=(await unpack(single)).project;
  assert.deepEqual(one.specimens,[first]);assert.equal(one.specimen,first.id);
  assert.equal(one.notes,'');assert.equal(one.references,'');
  assert.ok(!(await single.text()).includes('PRIVATE-2'));
  await assert.rejects(pack(p,{...full,figure:new Uint8Array(),specimen:first.id}));
  assert.equal(active(p),b);
  for(const raw of [false,true]){
    const reduced=await pack(p,{raw});
    assert.ok(!(await reduced.text()).includes('PRIVATE'));
    const result=await unpack(reduced);
    assert.equal(result.incomplete.length,raw?0:4);
    assert.equal(summary(result.project).filter(v=>v.incomplete).length,raw?0:4);
    if(!raw){
      assert.equal(result.project.records.personal,undefined);
      const reexport=(await unpack(await pack(result.project,full))).project;
      assert.equal(summary(reexport)[0].record.state.summary.stats.mean,4);
    }
  }
});
test('reject damaged associations, invalid data from secondary records and unknown files despite matching hashes',async()=>{
  const p=await seed();
  addSpecimen(p,'B',{from:p.specimen});
  const z=await pack(p,full);
  for(const mutate of [
    m=>m.specimens[1].id=m.specimens[0].id,
    m=>m.specimens[1].code=m.specimens[0].code,
    m=>m.specimens[0].active.personal=m.specimens[1].active.personal,
    m=>m.specimens[0].experiments[0].record='personal',
    m=>m.records['personal-1'].id=m.records.personal.id,
    m=>m.records['personal-1'].software='999.0.0',
    m=>m.records['personal-1'].stateFile='processed/personal.json',
    (m,f)=>f['processed/personal-1.json']='{"__proto__":{}}',
    (m,f)=>f['data/personal-1.json']='[["altered"]]',
    (m,f)=>f['processed/personal-200.json']='{}',
    (m,f)=>f['results/personal-1.json']='{}',
    (m,f)=>f['extra.js']='alert()',
    m=>m.schema='pearlite-project/1'
  ])await assert.rejects(unpack(await rewrite(z,mutate)));
  const cancel=new AbortController();
  await assert.rejects(unpack(z,{signal:cancel.signal,progress:n=>{if(n>.5)cancel.abort()}}),{name:'AbortError'});
});
test('v1 IDB row migration is non-destructive, unknown versions and duplicate IDs rejected',async()=>{
  const q=await seed(),r=structuredClone(q.records.personal);
  r.software=r.state.software='0.16.0';
  const old={id:q.id,software:'0.16.0',schema:'pearlite-project/1',notes:'notes',references:'doi',created:q.created,
    updated:q.updated,records:{personal:r},parent:null,title:'Empiria'};
  const before=JSON.stringify(old),p=hydrate(old);
  assert.equal(p.id,q.id);assert.equal(p.updated,q.updated);assert.equal(p.specimens.length,1);
  assert.deepEqual(p.records.personal,r);assert.equal(JSON.stringify(old),before);
  assert.throws(()=>hydrate({...old,software:'0.17.0'}));
  assert.throws(()=>hydrate({...old,schema:'pearlite-project/0'}));
  const copy=JSON.parse(JSON.stringify(p));copy.specimens[0].id=p.id;
  assert.throws(()=>hydrate(copy));
});
test('annotation-only archives retain field identity and hash for relinking, reduced output retains provenance',async()=>{
  const p=fresh(),id=crypto.randomUUID(),sha256=await digest('image digest fixture');
  const source='synthetic';
  const field={id,source,sha256,width:10,height:10,type:'image/png',history:[
    {tool:'line',id:1,points:[[1,1],[4,5]]}],cursor:1,analysis:null};
  record(p,'metal',{model:'metallography-1',fields:[field],images:{},current:id,excludeEdges:true,
    metadata:{[id]:{name:'PRIVATE',notes:{1:'PRIVATE'}}},summary:[{source,sha256}]});
  const archive=await pack(p,{annotations:true});
  const preserved=(await unpack(archive)).project.records.metal.state;
  assert.deepEqual(preserved.fields,[field]);
  assert.equal(preserved.metadata,undefined);assert.equal(preserved.images,undefined);
  assert.ok(!(await archive.text()).includes('PRIVATE'));
  const reduced=(await unpack(await pack(p))).project;
  assert.equal(reduced.records.metal,undefined);
  assert.equal(summary(reduced)[0].record.state.summary[0].source,source);
  const a=await seed();
  a.records.personal.state.origin='simulation';
  const after=(await unpack(await pack(a))).project;
  assert.equal(summary(after)[1].record.state.origin,'simulation');
  assert.equal(summary(after)[1].record.state.sha256,a.records.personal.state.sha256);
});
