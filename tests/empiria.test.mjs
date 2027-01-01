import test from 'node:test';
import assert from 'node:assert/strict';
import {readTable,delimited} from '../dist/tabular.js';
import {zip,openZip,bytes,text,digest} from '../dist/archive.js';
import {pack,unpack,fresh,record,branch,migrateObservations} from '../dist/project.js';
import {study,isolate,regression,saturating,bootstrap,crossValidate,metrics,propagated,explore} from '../dist/calibration.js';
import {experiments,data,fitLine} from '../dist/evidence.js';
import {observations,registry,citations,filterRecords,labInput} from '../dist/datasets.js';
import {analyze,setupFor,demoRows} from '../dist/personal-model.js';
import {replay} from '../dist/personal-table.js';
import {regress} from '../dist/personal-math.js';

const near=(a,b,e=1e-9)=>assert.ok(Math.abs(a-b)<e,a+' vs '+b);
const block=s=>new Blob([s]);
test('quoted CSV, multiline and escaped quotes, decimal comma, TSV, space and Unicode',async()=>{
  const {rows,sha256}=await readTable('A,B\r\n"Z,1","a""b\nc"\n1,2');
  assert.deepEqual(rows,[['A','B'],['Z,1','a"b\nc'],['1','2']]);
  assert.equal(sha256.length,64);
  assert.deepEqual(await delimited('i;L\n1;2,2',{decimal:','}),[['i','L'],['1','2,2']]);
  assert.deepEqual((await readTable('T\tN\nα\t2')).rows[1],['α','2']);
  assert.deepEqual(await delimited('x y\n1   2'),[['x','y'],['1','2']]);
  assert.deepEqual((await readTable(new Blob([new Uint8Array([255,254,65,0,9,0,66,0])]))).rows,[['A','B']]);
  assert.deepEqual((await readTable('[{"x":1,"y":2},{"x":4}]')).rows,[['x','y'],['1','2'],['4','']]);
});
test('table limits, malformed files, unsafe workbook paths and cancellation',async()=>{
  for(const v of ['x\n"unterminated','a,'.repeat(257),'a'.repeat(32769),'\0bad','[{"x":{"b":1}}]',block('PKbroken')])
    await assert.rejects(readTable(v));
  await assert.rejects(readTable('1,2',{delimiter:',',decimal:','}));
  const c=new AbortController();
  await assert.rejects(readTable('x,y\n1,2',{signal:c.signal,progress:n=>{if(n>.01)c.abort()}}),{name:'AbortError'});
  for(const k of ['../x','a/../../x','/abc','x\\path','C:/x'])assert.throws(()=>zip({[k]:'x'}));
  assert.throws(()=>openZip(new Uint8Array(32)));
  const raw=new Uint8Array(await zip({'a':'abcd','b':'two'}).arrayBuffer());
  assert.throws(()=>openZip(raw,{entries:1}));
  await assert.rejects(openZip(raw).read('a',3));
  raw[31]^=1;
  await assert.rejects(openZip(raw).read('a'));
});
test('registry covers published, derived and reference-only sources, including negative filters',async()=>{
  assert.equal(new Set(registry.map(r=>r.id)).size,10);
  for(const r of registry){
    assert.ok(r.authors.length&&r.year&&r.license&&r.url.startsWith('https://'));
    const rows=await observations(r.id);
    if(rows.length)assert.ok(r.redistribute&&r.sha256.length===64&&rows.every(row=>row.length===rows[0].length));
    assert.ok(citations(r,'bib').includes(r.title)&&citations(r,'ris').includes(r.authors[0]));
  }
  assert.equal((await observations('impact')).length,30);
  assert.equal((await observations('tension')).length,12849);
  assert.equal(filterRecords({search:'腐蚀'}).some(r=>r.id==='corrosion'),true);
  assert.equal(filterRecords({material:'IN625',search:'benzing'}).length,1);
  assert.equal(filterRecords({temperature:99999}).length,0);
});
test('WLS agrees with independent frequency weighting and analytical propagation',()=>{
  const rows=[{x:1,y:2,w:2},{x:4,y:9,w:3},{x:5,y:15,w:1}];
  const fit=regression(rows),check=fitLine(rows.flatMap(r=>Array(r.w).fill(r)));
  near(fit.a,check.intercept);near(fit.b,check.slope);
  assert.ok(fit.interval(2).prediction>fit.interval(2).confidence);
  near(propagated(2,-3,2,1,1),1);
  near(propagated(2,-3,2,1),5);
  assert.throws(()=>propagated(1,1,2,3,-1.1));
  assert.throws(()=>regression(rows.map(r=>({...r,w:0}))));
  const fixed=rows.map(r=>({...r,x:.1}));
  assert.throws(()=>fitLine(fixed));assert.throws(()=>regression(fixed));assert.equal(regress(fixed),null);
  assert.equal(metrics(rows.map(r=>({...r,y:.1,residual:.1}))).r2,null);
});
test('variable projection recovers an exponential without touching the holdout',()=>{
  const fit=saturating(Array.from({length:21},(_,x)=>({x,y:7-2*Math.exp(-.25*x)})));
  near(fit.k,.25,1e-7);near(fit.predict(3),7-2*Math.exp(-.75),1e-7);
});
test('split by specimen, group exclusion, bootstrap reproducibility and scope of failed transfer',()=>{
  assert.throws(()=>isolate([{id:'a',batch:1,role:'fit'},{id:'b',batch:1,role:'hold'}],['batch']));
  for(const key of ['thermal','fatigue']){
    const result=study(key),{train,points,boot,cv,groups}=result;
    assert.equal(cv.folds,new Set(train.map(r=>r.id)).size);
    assert.deepEqual(boot,bootstrap(train));
    assert.throws(()=>bootstrap(points));assert.throws(()=>crossValidate(points));
    const id=train[0].id;
    assert.equal(explore(result,{omitted:id}).n,train.filter(r=>r.id!==id).length);
    assert.equal(groups.hold.n,points.filter(r=>r.role==='hold').length);
    if(key==='fatigue'){
      assert.equal(groups.shift.outside,5);
      assert.ok(points.filter(r=>r.role==='shift').every(r=>r.residual>0));
      assert.ok(groups.shift.mae>groups.shift.baseline.mae);
    }
  }
});
test('source order survives sorting, crosshead cannot be substituted for a strain gauge',async()=>{
  const raw=(await observations('tension')).map(r=>r.map(String));
  const params={...labInput(registry[0],raw).params,uniform:true},initial=setupFor('tension',raw[0],params);
  const run=steps=>analyze(replay({raw,header:0,initial,steps}));
  const a=run([]),b=run([{op:'sort',col:1,desc:true}]);
  assert.deepEqual(a.proof,b.proof);assert.deepEqual(a.extra,b.extra);
  assert.ok(a.extra.length<raw.length-1&&a.proof?.y>0);
  initial.columns[0]=3;
  assert.throws(()=>run([]),/Crosshead/);
  assert.equal(setupFor('tension',['Crosshead (mm)','Force (N)']).params.mode,'crosshead');
  const values=demoRows('measure');
  values.push(['100','99999']);
  const result=analyze(replay({raw:values,header:0,initial:setupFor('measure',values[0])}));
  assert.ok(result.flagged.includes(values.length)&&!result.excluded.length);
});
test('project branch isolation, privacy defaults, citations and full round trip',async()=>{
  const p=fresh('PRIVATE'),d=registry[1],input=labInput(d,await observations('impact'));
  p.notes='PRIVATE';
  record(p,'personal',{model:'personal-1',catalogue:d.id,sha256:d.sha256,source:'PRIVATE',
    software:'0.16.0',origin:'public',header:0,cursor:0,decimal:'.',
    initial:{...setupFor('measure',input.rows[0]),title:'PRIVATE',annotation:'PRIVATE'},
    raw:input.rows.map(r=>r.map(String)),steps:[],summary:{n:29},report:{title:'PRIVATE'}});
  const copy=branch(p,'copy');copy.records.personal.state.raw.pop();
  assert.equal(p.records.personal.state.raw.length,30);
  assert.equal(copy.parent,p.id);
  const reduced=await pack(p);
  assert.ok(!(await reduced.text()).includes('PRIVATE')&&(await reduced.text()).includes(d.title));
  assert.deepEqual((await unpack(reduced)).incomplete,['personal']);
  const {project:q}=await unpack(await pack(p,{raw:true,metadata:true,annotations:true}));
  assert.deepEqual(q.records.personal.state,p.records.personal.state);
  assert.notEqual(q.id,p.id);assert.equal(q.parent,p.id);
});
test('refuse tampered entries, incompatible versions, extra scripts and altered canonical data',async()=>{
  const p=fresh(),r=registry[0];
  record(p,'datasets',{id:r.id,model:'empiria-sources-1',sha256:r.sha256,version:r.edition});
  const raw=await pack(p),a=openZip(new Uint8Array(await raw.arrayBuffer())),parts={};
  for(const k of a.names)if(k!=='SHA256SUMS')parts[k]=text(await a.read(k));
  async function changed(file,body){
    const v={...parts,[file]:body};
    const lines=await Promise.all(Object.keys(v).map(async k=>await digest(v[k])+'  '+k));
    await assert.rejects(unpack(zip({...v,SHA256SUMS:lines.join('\n')+'\n'})));
  }
  await changed('manifest.json',JSON.stringify({...JSON.parse(parts['manifest.json']),software:'999.0.0'}));
  await changed('models/versions.json','{}');
  await changed('processed/datasets.json',parts['processed/datasets.json'].replace(r.sha256,'a'.repeat(64)));
  await changed('untrusted.js','throw Error()');
  await assert.rejects(unpack(zip({...parts,SHA256SUMS:text(await a.read('SHA256SUMS')),'README.md':'changed'})));
});
test('Episteme import uses real observations and rejects changed values or roles',async()=>{
  const sample=experiments().thermal;
  const file=()=>block(JSON.stringify({source:{id:'ep-heat'},observations:sample,version:data.version}));
  const p=await migrateObservations(file());
  assert.equal(p.records.calibration.state.kind,'thermal');
  sample.results[0].y+=.01;
  await assert.rejects(migrateObservations(file()));
});
