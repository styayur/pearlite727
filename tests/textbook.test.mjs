import test from 'node:test';
import assert from 'node:assert/strict';
import {topics} from '../dist/guide-content.js';
import {sources,loadChapter,citation,bibtex} from '../dist/guide-atlas.js';
import {exercises,evidenceLevel} from '../dist/guide-atlas-models.js';
import proofs from '../dist/guide-atlas-derivations.json' with {type:'json'};
import extension from '../dist/textbook-sources.json' with {type:'json'};
import paths from '../dist/textbook-routes.json' with {type:'json'};
import {generate,grade,variants} from '../dist/textbook-problems.js';

const counts=[7,8,8,10,8,9,9,10,9,10,10,10];
const ids=counts.map((_,i)=>'atlas-'+(i+1));
const chapters=await Promise.all(ids.map(id=>loadChapter(id)));
function pair([zh,en,...excess]){
  assert.equal(excess.length,0);
  assert.match(zh,/\p{Script=Han}/u);
  assert.match(en,/[A-Za-z]/);
  assert.doesNotMatch(en,/\p{Script=Han}/u);
  assert.doesNotMatch(zh+en,/\b(?:undefined|NaN|TODO)\b|�/);
}
function route(target){
  const [id,section,...rest]=target.split('/');
  assert.ok(topics.some(t=>t.id===id),target);
  assert.equal(rest.length,0);
  if(!section)return;
  const items=chapters[ids.indexOf(id)];
  assert.ok(items,target);
  if(section==='practice')return;
  if(/^topic-[1-9]\d?$/.test(section)){
    assert.ok(items[Number(section.slice(6))-1],target);
  }else assert.ok(exercises.some(m=>m.chapter===id&&'model-'+m.id===section),target);
}

test('108 original locations have independent bilingual undergraduate and research explanations',()=>{
  const paragraphs=new Set();
  assert.deepEqual(chapters.map(c=>c.length),counts);
  chapters.forEach((items,i)=>{
    assert.equal(items.book.id,ids[i]);
    for(const t of items){
      for(const key of ['term','intuition','mechanism','study','limit','inquiry']){
        pair(t[key]);
        if(key==='study'||key==='inquiry'){
          for(const content of t[key]){
            assert.ok(!paragraphs.has(content),content);
            paragraphs.add(content);
          }
        }
      }
    }
    for(const key of ['evidence','investigate'])pair(items.book[key]);
    const available=new Set([...items,...exercises.filter(m=>m.chapter===ids[i])].flatMap(t=>t.refs));
    assert.ok(items.book.refs.length>=2);
    for(const key of items.book.refs)assert.ok(available.has(key),ids[i]+' '+key);
  });
  assert.equal(paragraphs.size,432);
});

test('Each original mathematical activity retains a full derivation, classification and limiting cases',()=>{
  assert.equal(Object.keys(proofs).length,25);
  for(const m of exercises){
    for(const key of ['question','symbols','assume','derive','worked','dimensions','limits','pitfall','category','evidence'])
      pair(proofs[m.id][key]);
  }
  assert.deepEqual(exercises.filter(m=>evidenceLevel(m.id)===1).map(m=>m.id),['hall','jmak','miner']);
  assert.equal(exercises.filter(m=>evidenceLevel(m.id)===2).length,22);
  assert.throws(()=>evidenceLevel('unknown'),RangeError);
  assert.match(proofs.arrhenius.evidence[1],/Assumed D₀ and Q/);
  const fit=exercises.find(m=>m.id==='hall');
  assert.ok(fit.refs.includes('ms-takaki'));
  assert.equal(fit.min,4);
  assert.equal(fit.max,100);
  for(const [d,sigma] of [[4,400],[9,300],[16,250],[25,220],[36,200],[100,160]])assert.equal(fit.value(d),sigma);
  assert.match(proofs.hall.assume[1],/low-carbon ferritic steel/);
  assert.match(proofs.hall.assume[1],/Takaki/);
});

test('Textbook bibliography resolves in both directions, including the added worked evidence',()=>{
  for(const record of extension){
    assert.equal(sources.filter(r=>r.id===record.id).length,1);
    assert.match(record.url,/^https:\/\//);
    assert.ok(citation(record).includes(record.url));
    assert.ok(bibtex([record]).includes(record.url));
    assert.equal(record.redistributable,false);
    assert.ok(record.supportedClaims.length);
    assert.ok(record.usedIn.length);
    for(const use of record.usedIn){
      route(use);
      const [id,section]=use.split('/');
      if(section?.startsWith('topic-'))assert.ok(chapters[ids.indexOf(id)][Number(section.slice(6))-1].refs.includes(record.id));
      else if(section?.startsWith('model-'))assert.ok(exercises.find(m=>m.id===section.slice(6)).refs.includes(record.id));
    }
  }
});

test('Four independent qualitative tasks plus a numerical problem family per chapter',()=>{
  const prompts=new Set();
  for(const {book} of chapters){
    assert.deepEqual(book.questions.map(t=>t.kind),['concept','graph','lab','decision']);
    assert.ok(book.questions[1].route.startsWith(book.id+'/model-'));
    for(const q of book.questions){
      route(q.route);
      for(const key of ['prompt','first','next','solution','error'])pair(q[key]);
      assert.notDeepEqual(q.first,q.next);
      assert.ok(!prompts.has(q.prompt[1]));
      prompts.add(q.prompt[1]);
    }
  }
  assert.equal(prompts.size,48);
});

// Independently tabulated SI conversions and inverse solutions in the units shown.
const key=[
  [.212132034356,.207846096908,.25,.296984848098,.381051177665,.5],
  [5e-6,-2.5e-6,8e-6,-50,25,-80],
  [.9,.2,.52,.45,.16,.65],
  [10,4,2.5,40,100,160],
  [22.1199216929,63.2120558829,98.1684361111,4.72380727077,8.32554611158,12.6863624118],
  [40,60,100,200,1800,7200],
  [37.5,87.5,187.5,500,2000,3600],
  [17.2,30.4,40.3,25,50,70],
  [166.666666667,125,105.263157895,8,7.14285714286,6.25],
  [37.6991118431,84.8230016469,150.796447372,477.464829276,954.929658551,1591.54943092],
  [5,6.7082039325,9.48683298051,2.64575131106,4,9.53939201417],
  [.4,.65,1.05,20000,50000,75000]
];
const units=[['nm','nm'],['mol/(m²·s)','mol/m³'],['g','wt% C'],['nm','MJ/m³'],['%','s'],['µm','s'],
  ['MPa','N'],['GPa','%'],['mm','mm'],['m/min','r/min'],['µm','µm'],['1','cycles']];
test('72 forward and inverse cases agree with a separate key, tolerances and unit checks',()=>{
  assert.equal(variants,6);
  const unique=new Set();
  for(const [i,id] of ids.entries())for(let v=0;v<variants;v++){
    const q=generate(id,v),x=key[i][v];
    assert.deepEqual(q,generate(id,v));
    assert.equal(q.kind,'calculation');
    assert.equal(q.unit,units[i][Number(v>=3)]);
    route(q.route);
    for(const name of ['prompt','first','next','error'])pair(q[name]);
    assert.ok(Math.abs(q.value/x-1)<1e-10,q.id+' '+q.value+' '+x);
    assert.equal(grade(q,x.toPrecision(3)),'match',q.id);
    assert.equal(grade(q,x.toExponential(6)),'match');
    assert.equal(grade(q,x*1.01),'retry');
    assert.equal(grade(q,-x),'retry');
    for(const [lang,a] of q.solution.entries()){
      const suffix=q.unit==='1'?'':q.unit==='cycles'&&!lang?' 次':' '+q.unit;
      assert.ok(a.replaceAll('\u00a0',' ').endsWith(x.toPrecision(3)+suffix));
    }
    for(const raw of ['',' ','1.2.3','0x4','1,000','Infinity','NaN','1e999','5mm','3'.repeat(65)])assert.equal(grade(q,raw),'invalid');
    unique.add(q.prompt[1]);
  }
  assert.equal(unique.size,72);
  for(const i of [-1,6,.5,'1',NaN])assert.throws(()=>generate('atlas-1',i),RangeError);
  for(const id of ['atlas-13','atlas-01','atlas','../'])assert.throws(()=>generate(id),RangeError);
  assert.equal(grade(generate('atlas-3'),'.9005'),'match');
  assert.equal(grade(generate('atlas-3'),'.900501'),'retry');
});

test('Seven paths reuse valid handbook pages and actual activities, without a chapter preload',()=>{
  assert.deepEqual(paths.map(p=>p.id),['intro','major','process','metrology','iron','mechanics','marine']);
  const covered=new Set();
  for(const p of paths){
    pair(p.title);
    pair(p.goal);
    assert.ok(p.steps.length>=6);
    assert.equal(new Set(p.steps.map(s=>s.target)).size,p.steps.length);
    for(const step of p.steps){
      pair(step.task);
      route(step.target);
      covered.add(step.target.split('/')[0]);
    }
    assert.ok(p.steps.at(-1).target.endsWith('/practice'));
  }
  for(const id of ids)assert.ok(covered.has(id));
});
