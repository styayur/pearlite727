import {test} from 'node:test';
import assert from 'node:assert/strict';
import {loadChapter,sources} from '../dist/guide-atlas.js';
import {atlasIndex} from '../dist/guide-atlas-index.js';
import {exercises} from '../dist/guide-atlas-models.js';
import {catalog,knowledge} from '../dist/phase-knowledge.js';
import {defaults,simulate,version} from '../dist/engineering.js';
import {heat} from '../dist/engineering-models.js';
import {mechanisms,reference,makeReport,replay,exportReport} from '../dist/dossier-report.js';
import {archive,checkBook} from '../dist/dossier.js';
import {Workshop} from '../dist/workshop.js';
import {encodeScene,decodeScene} from '../dist/storage.js';
import {holdCurves,noTransformation} from '../dist/kinetics.js';

const time='2026-12-30T00:00:00.000Z';
const near=(actual,target,rel=1e-10)=>assert.ok(
  Math.abs(actual-target)<=Math.max(1e-21,Math.abs(target)*rel),actual+' vs '+target);

test('The complete bibliography is reachable from topics, with distinct quench and impact evidence',async()=>{
  const chapters=await Promise.all(atlasIndex.map(ch=>loadChapter(ch.id)));
  const topics=chapters.flat();
  const used=new Set([...topics,...exercises].flatMap(t=>t.refs));
  assert.deepEqual(used,new Set(sources.map(r=>r.id)));
  const topic=term=>topics.find(t=>t.term[0]===term);
  assert.ok(topic('韧性').refs.includes('impact'));
  assert.ok(topic('淬透性与淬硬性').refs.includes('jominy'));
  assert.equal(sources.find(s=>s.id==='impact').doi,'10.6028/NIST.TN.2158');
  assert.ok(!sources.some(r=>r.url.includes('lab5_background_s07_4140')));
  for(const item of catalog)for(const id of knowledge(item).references)assert.ok(used.has(id));
  for(const key of mechanisms)assert.ok(used.has(reference(key).id));
});

test('MathML uses structural fractions, powers and indices with textual alternatives',()=>{
  const count={mfrac:2,msup:2,msub:2,msqrt:1};
  function check([name,...nodes]){
    if(['mi','mn','mo'].includes(name)){
      assert.equal(nodes.length,1);
      assert.equal(typeof nodes[0],'string');
      return;
    }
    if(name==='mrow')assert.ok(nodes.length>1);
    else assert.equal(nodes.length,count[name],name);
    nodes.forEach(check);
  }
  for(const m of exercises){
    check(m.formula);
    assert.ok(m.plain.startsWith(m.lhs+' = '));
  }
  const formula=id=>exercises.find(m=>m.id===id).formula.flat(Infinity);
  assert.equal(formula('lever').filter(x=>x==='msub').length,5);
  assert.equal(formula('fick').filter(x=>x==='mfrac').length,2);
  assert.ok(formula('arrhenius').includes('msup'));
});

test('Alternate worked points check units, limits and independently derived values for every study',()=>{
  // Each row specifies a second example, independent of the default-value checks.
  // Cell volume is in m³ below, q/R uses kJ/mol, and fit is worked in µm.
  const checks={
    packing:[4,Math.PI/(3*Math.SQRT2),''],
    density:[.3,2*.055845/6.02214076e23/(3e-10)**3/1000,'g/cm³'],
    flux:[25,-2.5e-6,'mol/(m²·s)'],fick:[-5e7,-.005,'mol/(m³·s)'],
    arrhenius:[800,1e-5/Math.exp(80/(.008314462618*800)),'m²/s'],
    hall:[36,150,'MPa'],phase:[1,2,''],balance:[2,4,'g'],
    lever:[.391,.5,''],nucleus:[40,10,'nm'],jmak:[20,1-Math.exp(-4),''],
    diffusion:[200,20,'µm'],stress:[500,25,'MPa'],strain:[55,.1,''],
    hooke:[-250,-50,'MPa'],true:[.2,360,'MPa'],expand:[-25,-.03,'mm'],
    hardness:[.5,2*Math.sin(68*Math.PI/180)*98.07/(9.80665*.25),'HV',1e-4],
    mixture:[.75,53.5,'GPa'],rolling:[6.25,160,'mm'],cut:[500,15*Math.PI,'m/min'],
    chain:[20.05,10,'mm'],fit:[25.013,-13,'µm'],uncertainty:[7.2,7.8,'µm'],
    miner:[75000,1,'']
  };
  assert.deepEqual(Object.keys(checks),exercises.map(m=>m.id));
  for(const study of exercises){
    const [input,answer,unit,tolerance]=checks[study.id];
    assert.equal(study.yUnit,unit,study.id);
    near(study.value(input),answer,tolerance);
  }
  for(const temp of [525,530]){
    const curve=holdCurves.find(c=>c.temperature===temp);
    assert.ok(curve.points.filter((_,i)=>i%2).every(f=>f<.5));
  }
  assert.equal(noTransformation.temperature,540);
  assert.equal(noTransformation.durationSeconds,10797.98);
  assert.ok(noTransformation.points.filter((_,i)=>i%2).every(f=>f===0));
});

test('Inherited martensite cannot turn an unresolved heating operation into a verified shaft',()=>{
  const p={...defaults('shaft'),condition:'martensite'};
  for(const settings of [{peakT:760},{peakT:727},{peakT:600},{hold:0},{hold:1}]){
    const run=simulate('shaft',{...p,...settings});
    assert.equal(run.pass,false);
    assert.ok(run.problems.includes('unresolvedHeating'));
    assert.deepEqual(run.operations,[]);
  }
  const fresh=simulate('shaft',p);
  assert.equal(fresh.pass,true);
  assert.equal(fresh.state.temperT,500);
  const prior={...fresh.state,pearlite:.6};
  const quenched=heat(prior,p).next;
  assert.equal(quenched.temperT,null);
  assert.equal(quenched.pearlite,null);
  assert.equal(prior.temperT,500);
  assert.equal(heat(prior,{...p,cycle:'induction'}).next.pearlite,.6);
});

test('A Praxis archive preserves historical results and warns before a current-model branch',()=>{
  const scene=new Workshop().scene;
  const params={...defaults('shaft'),condition:'martensite',peakT:760};
  archive(scene,{id:'shaft',params,time});
  const historical=scene.casebook.runs[0];
  historical.model='praxis-engineering-1';
  const restored=decodeScene(encodeScene(scene));
  assert.equal(replay(restored.casebook.runs[0]).pass,true);
  assert.match(makeReport(historical).run.observations[0],/旧模型/);
  archive(restored,{id:'shaft',params:historical.params,time});
  const book=decodeScene(encodeScene(restored)).casebook;
  checkBook(book);
  assert.equal(book.runs[1].model,version);
  assert.equal(version,'legibility-engineering-2');
  assert.equal(replay(book.runs[1]).pass,false);
  for(const format of ['json','csv','md','html','svg']){
    assert.match(exportReport(book.runs[0],format),/旧模型/);
    assert.match(exportReport(book.runs[1],format),/不能确认完全奥氏体化/);
  }
  book.runs[0].model='unknown';
  assert.throws(()=>checkBook(book));
});
