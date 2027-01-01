import {test} from 'node:test';
import assert from 'node:assert/strict';
import {bytes,text,openZip,digest,zip} from '../dist/archive.js';
import {pack,unpack} from '../dist/t-archive.js';
import {library,grade,assignments} from '../dist/t-course.js';
import {loss,screen,alloys,mechanisms} from '../dist/t-materials.js';
import {pairs,readPairs,errors,coefficient} from '../dist/t-evidence.js';
import {inputs,cases,evidence,trial} from '../dist/t-cases.js';
import {initial,advance} from '../dist/t-voyage.js';
import {freshProject,validateProject} from '../dist/tech-project.js';
import {packProject} from '../dist/tech-archive.js';

const close=(a,b)=>assert.ok(Math.abs(a-b)<=1e-9*Math.max(1,Math.abs(b)),a+' / '+b);

test('exact grading keeps dimensions and precision distinct, including bilingual choices',async()=>{
  const lib=await library();assert.deepEqual(lib.errors,[]);
  const a={unit:'μm',value:0.02,tolerance:1e-5};
  assert.equal(grade(a,{answer:'.0200',unit:'µm'}),'right');
  assert.equal(grade(a,{answer:'0x10',unit:'μm'}),'number');
  assert.equal(grade(a,{answer:'2.00e-2',unit:'mm'}),'unit');
  assert.equal(grade(a,{answer:'.02',unit:'μm'}),'digits');
  assert.equal(grade(a,{answer:'2.00e-2',unit:'μm'}),'right');
  const all=lib.lessons.flatMap(assignments);
  assert.ok(all.some(a=>a.options)&&all.some(a=>a.type==='experiment'));
  for(const a of all.filter(a=>a.options)){
    for(const idx of a.options.keys())assert.equal(grade(a,{answer:String(idx)})==='right',idx===a.correct);
  }
});

test('Faraday dimensions, pinhole and galvanic screening cover all paths without assigning measured rates',()=>{
  const p={metal:'Fe',area:50,days:1,exposed:100,current:1},a=loss(p);
  close(a.mass,55.845*86.4/(2*96485.33212));
  close(a.depth*1000,loss({...p,exposed:.1}).depth);
  close(loss({...p,current:0}).depth,0);
  for(const diff of [{days:-1},{exposed:0},{area:NaN},{metal:'toString'},{current:Infinity}])assert.throws(()=>loss({...p,...diff}));
  const seen=new Set();
  for(const [id] of alloys)for(const side of ['sea','flow','exhaust','oil'])for(const work of ['cycling','tension','contact','quiet']){
    for(const k of screen(id,side,work))seen.add(k);
  }
  assert.equal(seen.size,11);assert.equal(alloys.length,12);
  assert.deepEqual(seen,new Set(mechanisms.map(m=>m[0])));
});

test('SVA transcribed 10KQ, holdout without extrapolation and dimension rejection',()=>{
  for(const k of ['KT','KQ']){
    const sample=pairs(k);
    assert.equal(sample.length,14);assert.equal(sample.at(-1).ref,null);
    assert.equal(errors(sample).n,13);
    assert.throws(()=>coefficient(-.1,k));
    assert.throws(()=>coefficient(1.6769,k));
  }
  close(coefficient(.16,'KQ'),.19412);
  close(coefficient(.08,'KT'),(.9545+.8929)/2);
  const v='x,observed,predicted,unit\n1,2,3,N\n2,4,5,N';
  close(errors(readPairs(v,'force')).bias,1);
  for(const bad of [v.replace(',N',',kN'),v.replace('1,',' ,'),v.replace('1,','=1,'),v.replace('1,','Infinity,'),v.split('\n')[0]])assert.throws(()=>readPairs(bad,'force'));
});

test('eight cases accept contrary evidence in any order and retain unresolved alternatives',()=>{
  assert.equal(cases.length,8);
  for(const c of cases){
    const untested=evidence(c,[]);
    assert.ok(untested.every(v=>!v.support&&!v.against));
    const steps=c.checks.map((a,i)=>({i,accept:true}));
    const score=evidence(c,steps);
    assert.deepEqual(evidence(c,steps.reverse()),score);
    assert.ok(score.filter(v=>v.support>0).length>=2);
    assert.deepEqual(evidence(c,steps.map(({i})=>({i,accept:false}))),untested);
    assert.throws(()=>evidence(c,[steps[0],steps[0]]));
    assert.notEqual(trial(c,inputs(c)).value,trial(c,inputs(c,'trial')).value);
    assert.throws(()=>trial(c,{}));
  }
});

function voyage(d=50){
  let p=freshProject(),s=initial();s.config.diameter=d;
  for(let i=0;i<20;i++){
    if(i===9||i===19){
      assert.deepEqual(s.observations,[]);assert.equal(s.proposal,'');
      assert.throws(()=>advance(p,s));s.observations=[1,2];s.proposal='Measure under duty';
    }
    const before=p;
    ({p,s}=advance(p,s));
    assert.equal(p.sequence,before.sequence+1);
  }
  assert.throws(()=>advance(p,s));
  return {project:p,labs:{voyage:s},sleeve:s.runs[1].bush,reports:[]};
}
test('stock, heat history, drawings, branch identities and actual dimensions survive the complete voyage',async()=>{
  for(const d of [40,50,65]){
    const book=voyage(d);
    const {project:p,labs:{voyage:s}}=await unpack(await pack(book));
    validateProject(p);assert.equal(p.parts.length,5);
    assert.equal(s.runs.length,2);assert.equal(p.assemblies.length,2);
    for(const r of s.runs){
      assert.ok(r.log.every((a,i)=>a.step===i&&a.shaft===r.shaft));
      const shaft=p.parts.find(a=>a.id===r.shaft);
      assert.equal(shaft.thermal.length,1);
      close(shaft.stockMass,shaft.mass+shaft.chips);
      close(shaft.actual.sections[0].d0,d);
      close(r.fem.end,12000/206000*240*4/Math.PI*(1/d**2+1/(d+6)**2));
      assert.equal(r.investigation.release,false);
    }
    assert.ok(s.runs[0].line.hot<0&&s.runs[1].line.hot>0);
    const old=await unpack(await packProject(p));
    assert.equal(old.project.id,p.id);
    assert.deepEqual(old.reports,[]);
  }
});
test('outer integrity, rehashed nested corruption, untrusted state and surplus entries are rejected',async()=>{
  const raw=await pack(voyage());
  const z=openZip(new Uint8Array(await raw.arrayBuffer()));
  const files={};
  for(const n of z.names.filter(k=>k!=='SHA256SUMS'))files[n]=await z.read(n);
  async function rehash(changes){
    const data={...files,...changes};
    const sums=await Promise.all(Object.entries(data).map(async([k,b])=>await digest(b)+'  '+k));
    await assert.rejects(unpack(zip({...data,SHA256SUMS:sums.join('\n')+'\n'})));
  }
  const broken=files['workshop.zip'].slice();broken[150]^=1;
  await rehash({'workshop.zip':broken});
  await rehash({'labs.json':bytes('{"courses":{"__proto__":{}}}')});
  const labs=JSON.parse(text(files['labs.json']));labs.voyage.runs[0].shaft='alien';
  await rehash({'labs.json':JSON.stringify(labs)});
  await rehash({'labs.json':bytes('{"unknown":{}}')});
  await rehash({'run.js':'void 0'});
});

test('old measurements remain exportable after machining, impossible revisions fail closed',async()=>{
  const {p,s}=advance(freshProject(),initial());
  const {id,revision}=p.parts.find(q=>q.id===s.runs[0].shaft);
  const record={project:p.id,station:'voyage',selection:[{id,revision}],at:new Date().toISOString(),
    data:{title:'Shaft',level:'L2',method:'voyage',inputs:s.config,outputs:s.runs}};
  const next=advance(p,s),b={project:next.p,labs:{voyage:next.s},sleeve:null,reports:[record]};
  assert.deepEqual((await unpack(await pack(b))).reports,[record]);
  for(const v of [-1,1.5,99,'1',null]){
    record.selection[0].revision=v;
    await assert.rejects(pack(b));
  }
});
test('case domain exits and water density survive reporting',()=>{
  const oil=trial(cases[0],{oilFlow:.05,roughness:7,temp:110});
  assert.ok(oil.outOfRange&&oil.largeViscosityChange);
  assert.equal(trial(cases[6],inputs(cases[6])).density_kg_m3,1025);
  assert.equal(trial(cases[7],{distance:-.1,wear:0,lash:.02}).interference,true);
  assert.equal(trial(cases[7],inputs(cases[7])).interference,false);
});
