import {createHash} from 'node:crypto';
import test from 'node:test';
import assert from 'node:assert/strict';
import {checkGraph,graph,outputs,papers} from '../dist/knowledge-map.js';
import {data,errors,evaluate,experiments,fitLine} from '../dist/evidence.js';
import {defaults,fields,simulate,cases} from '../dist/marine.js';

const close=(a,b,limit=1e-10)=>assert.ok(Math.abs(a-b)<limit,a+' vs '+b);

test('knowledge links resolve through concrete outputs, sources, units and topics',async()=>{
  const g=await graph();
  assert.equal(await graph(),g);
  assert.equal([...g.values()].filter(n=>n.kind==='term').length,108);
  assert.equal([...g.values()].filter(n=>n.kind==='formula'&&Number.isInteger(n.level)).length,25);
  assert.equal(new Set(papers.map(p=>p.id)).size,papers.length);
  assert.ok(outputs.every(o=>g.get('result/'+o.id).links.includes('unit/'+o.unit)));
  for(const p of papers){
    assert.ok(p.authors.length||p.publisher,p.id);
    assert.ok(/^\d{4}-\d\d-\d\d$/.test(p.accessed),p.id);
    if(p.doi)assert.match(p.doi,/^10\.\d{4,9}\/\S+$/);
  }
  const list=[...g.values()];
  for(const [field,bad,reason] of [['unit','s','unit mismatch'],['name',['','Label'],'Bilingual'],
    ['unit','Pa·°C','Unknown unit'],['route','atlas-1/topic-99','Unknown anchor'],
    ['route','missing','Unknown route'],['links',['ref/unknown'],'Broken edge'],
    ['links',['unit/1'],'Missing quantitative source']]){
    const copy=structuredClone(list);
    copy.find(n=>n.id==='formula/density')[field]=bad;
    assert.throws(()=>checkGraph(copy),new RegExp(reason));
  }
  assert.throws(()=>checkGraph([...list,list[0]]),/duplicate/);
  assert.throws(()=>checkGraph([...list,{...list[0],id:'unused',links:[]}]),/Orphan/);
});

test('source ledger, transcribed S552, holdout isolation and failed transfer',()=>{
  const {thermal,fatigue,hardness,tensile}=experiments();
  assert.equal(thermal.results.find(r=>r.id==='S552'&&r.x===450).y,16);
  assert.equal(hardness.length,122);
  assert.equal(tensile.length,6);
  for(const [sample,groups] of [[thermal,[42,30,6]],[fatigue,[7,4,7]]]){
    const metrics=sample.groups;
    assert.deepEqual(Object.values(metrics).map(m=>m.n),groups);
    assert.ok(metrics.hold.better);
    const rows=structuredClone(sample.results);
    rows.at(-1).id=rows[0].id;
    assert.throws(()=>evaluate(rows),/crosses/);
    rows.at(-1).id=rows.find(r=>r.role==='hold').id;
    assert.throws(()=>evaluate(rows),/crosses/);
    rows.at(-1).role='neither';
    assert.throws(()=>evaluate(rows),/Unknown/);
  }
  // Lock the observations. Derive the reference independently with uncentred
  // normal equations and reassign specimens from their original identifiers.
  for(const [key,study,hash] of [
    ['expansion',thermal,'87a81a1a45ee11b6875f5e8fe0ef032170b36956519c0fc9e87356253744d230'],
    ['fatigue',fatigue,'6d692ce1f25e33a2e6392347b5d62e3318f88e93aaf7a1d752b6e08f86c5488a']]){
    assert.equal(createHash('sha256').update(JSON.stringify(data[key])).digest('hex'),hash);
    const observations=key==='expansion'?data.expansion.flatMap(([id,...values])=>
      values.map((y,i)=>[[62.5,150,250,350,450,550][i],y,id==='S484'?'shift':+id.slice(1)>552?'hold':'fit'])):
      data.fatigue.map(([id,peak,amp,n])=>[Math.log(amp)/Math.LN10,Math.log(n)/Math.LN10,
        !id.startsWith('Pure-')?'shift':peak%20===0?'hold':'fit']);
    const fit=observations.filter(r=>r[2]==='fit'),n=fit.length;
    const sum=f=>fit.reduce((s,[x,y])=>s+f(x,y),0);
    const sx=sum(x=>x),sy=sum((x,y)=>y);
    const b=(n*sum((x,y)=>x*y)-sx*sy)/(n*sum(x=>x*x)-sx*sx);
    for(const role of ['fit','hold','shift']){
      const group=observations.filter(r=>r[2]===role);
      const mae=group.reduce((s,[x,y])=>s+Math.abs((sy-b*sx)/n+b*x-y),0)/group.length;
      close(study.groups[role].mae,mae);
    }
  }
  assert.ok(!fatigue.groups.shift.better);
  const min=Math.min(...fatigue.results.filter(r=>r.role==='fit').map(r=>r.amplitude));
  assert.equal(fatigue.results.filter(r=>r.role==='shift'&&r.amplitude<min).length,5);
  for(const record of Object.values(data.cooling)){
    assert.equal(record.samples.length,76);
    record.samples.forEach(([time,temp],i)=>{
      assert.ok(temp<=850-10*i);
      if(i)assert.ok(record.samples[i-1][0]<time);
    });
  }
  assert.throws(()=>fitLine([{x:1,y:2},{x:1,y:4}]),/Singular/);
  assert.throws(()=>errors([NaN]));
  assert.equal(errors([0,0]).rmse,0);
});

test('marine assumptions, safety domains and source coverage for all eight components',()=>{
  assert.equal(cases.length,8);
  for(const c of cases){
    const id=c.id,p=defaults(id);
    const r=simulate(id,p);
    assert.ok(r.sources.length>=2&&r.sources.every(k=>papers.some(p=>p.id===k)));
    assert.equal(r.blocked,false);
    assert.equal(simulate(id,{...p,environment:1,process:1}).value,r.value);
    assert.throws(()=>simulate(id,{...p,process:2}),RangeError);
    assert.throws(()=>simulate(id,{...p,missing:4}),RangeError);
    for(const key in c.values){
      const [,,,lo,hi,step]=fields[key];
      for(const value of [lo,hi]){
        const out=simulate(id,{...p,[key]:value});
        assert.ok(out.blocked?out.value===null:Number.isFinite(out.value));
        assert.ok(out.extra.every(item=>Number.isFinite(item.value)));
        assert.ok(out.reason.length===2);
      }
      for(const x of [NaN,Infinity,lo-step,lo+step*.5,hi+step])
        assert.throws(()=>simulate(id,{...p,[key]:x}),RangeError);
    }
  }
});
test('section mechanics, positive and negative thermal clearance, pressure, current and cavitation',()=>{
  const trial=(id,p={})=>simulate(id,{...defaults(id),...p});
  const a=trial('crank'),b=trial('crank',{diameter:320});
  close(a.value/b.value,8);
  close(a.extra[0].value/b.extra[0].value,8);
  assert.equal(trial('crank',{torque:0,moment:0}).condition,2);
  close(trial('liner').value,.3927);
  close(trial('valve').value,4900);
  close(trial('propeller').value/trial('propeller',{speed:24}).value,4);
  close(trial('pump',{area:7.5}).extra.at(-1).value,7.5);
  close(trial('tube').value,91.2);
  assert.equal(trial('tube',{wall:2,loss:2}).value,null);
  assert.ok(trial('tube',{wall:1,loss:2}).blocked);
  close(trial('stern').extra[1].value,145000/(240*450));
  for(const id of ['ring','stern']){
    const result=trial(id,{gap:0,alpha:8,rise:83,linerAlpha:8.3,mateRise:80});
    assert.equal(result.value,0);
    assert.equal(result.condition,1);
    assert.ok(trial(id,{gap:0,rise:220,mateRise:0}).value<0);
    close(trial(id,{gap:.3,rise:0,mateRise:0}).value,.3);
  }
});
