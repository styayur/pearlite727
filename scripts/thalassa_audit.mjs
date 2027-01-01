// Public, offline audit of stable atlas anchors and the engineering extension.
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {strict as assert} from 'node:assert';
import {atlasIndex} from '../dist/guide-atlas-index.js';
import {loadChapter} from '../dist/guide-atlas-content.js';
import {exercises} from '../dist/guide-atlas-models.js';
import {application} from '../dist/atlas-paths.js';
import {variants} from '../dist/textbook-problems.js';
import {library,tracks,assignments,grade} from '../dist/t-course.js';

const folder=process.argv[2]||'artifacts/audit';
mkdirSync(folder,{recursive:true});
function save(file,data){writeFileSync(join(folder,file+'.json'),JSON.stringify(data,null,2)+'\n')}
const {lessons,ratings,sources,errors}=await library();
assert.deepEqual(errors,[]);
const unique=a=>{const ids=new Set(a.map(x=>x.id));assert.equal(a.length,ids.size);return ids};
const ids=unique(lessons),refs=unique(sources);
unique(ratings);
const labs='fits drawing fem stress bearing shaft diesel flow materials failure evidence voyage'.split(' ');
const complete=text=>typeof text==='string'?!!text.trim():Array.isArray(text)&&text.length===2&&text.every(a=>typeof a==='string'&&a.trim())&&!/\p{Script=Han}/u.test(text[1]);
const bilingual=text=>complete(text)&&Array.isArray(text);
const count=(a,f)=>Object.fromEntries(Object.entries(Object.groupBy(a,f)).map(([k,v])=>[k,v.length]));
const paths=count(lessons,l=>l.course);
assert.deepEqual(Object.keys(paths).sort(),Object.keys(tracks).sort());
assert.ok(paths.fits>=9&&paths.drawing>=10);
const preserved=[];
for(const chapter of atlasIndex){
  const items=await loadChapter(chapter.id);
  assert.deepEqual(items.map(a=>a.term),chapter.terms);
  for(const [i,t] of items.entries()){
    for(const k of ['term','intuition','mechanism','study','inquiry','limit'])assert.ok(bilingual(t[k]),chapter.id+'/'+i+'/'+k);
    const {formula,lesson}=application(chapter.id,i),exercise=exercises.find(x=>x.id===formula);
    assert.ok(exercise&&ids.has(lesson)&&t.refs.length);
    preserved.push({route:chapter.id+'/topic-'+(i+1),term:t.term,refs:t.refs,relation:exercise.chapter+'/model-'+formula,
      task:'read/'+lesson,lab:lessons.find(l=>l.id===lesson).lab});
  }
}
assert.equal(preserved.length,108);
const checks=[];
for(const l of lessons){
  assert.doesNotMatch(JSON.stringify(l),/[，。]\|/,l.id+' unseparated translations');
  const req=(v,msg)=>assert.ok(v,l.id+' · '+msg);
  req(labs.includes(l.lab),'route '+l.lab);
  for(const rel of l.related??[])req(ids.has(rel),'related '+rel);
  for(const k of ['title','lead','mistake','boundary'])req(bilingual(l[k]),k);
  req(l.sections.length&&l.refs.length&&l.refs.every(a=>refs.has(a)),'references');
  for(const s of l.sections){
    req(complete(s.title)&&bilingual(s.text),'section');
    if(s.formula)req(complete(s.variables),'variables');
  }
  req(l.example.steps.length&&[l.example.question,l.example.answer,...l.example.steps].every(complete),'example');
  const types=[];
  for(const a of assignments(l)){
    req([a.prompt,a.hint,a.rubric,a.solution].every(complete),'exercise');
    if(a.options)req(a.options.every(complete)&&a.options[a.correct]&&grade(a,{answer:String(a.correct)})==='right','choice');
    if(a.value!=null){
      req(Number.isFinite(a.value)&&a.tolerance>0&&a.unit,'numeric');
      req(grade(a,{answer:a.value.toPrecision(12),unit:a.unit})==='right','correct numeric answer');
      req(grade(a,{answer:a.value.toPrecision(12),unit:'invalid'})==='unit','unit');
    }
    types.push(a.type);
  }
  checks.push({id:l.id,course:l.course,title:l.title,sections:l.sections.length,formulas:l.sections.filter(a=>a.formula).length,
    examples:1,exercises:types,links:l.related??[],lab:l.route||l.lab,refs:l.refs});
}
for(const s of sources){
  for(const key of ['title','author','year','scope','url','license','checked'])assert.ok(s[key],s.id+'/'+key);
  assert.match(s.url,/^https?:\/\//);
}
const byType=count(lessons.flatMap(assignments),q=>q.type);
for(const key of 'concept choice calculate read complete fault fit chain structure experiment design'.split(' '))assert.ok(byType[key],key);
const old=JSON.parse(readFileSync(join(folder,'model-confidence.json')));
const legacy=old.legacy??old,base=legacy.byLevel.map((n,i)=>n+legacy.workshop.byLevel[i]);
const newOutputs=ratings.map(r=>{
  assert.ok(r.scope&&r.output&&labs.includes(r.lab.split('/')[0])&&/^L[0-4]$/.test(r.level),r.id);
  return {...r,material:r.material??'Specified geometry or teaching specimens',dataset:r.dataset??'User parameters and analytic examples'};
});
const additions=base.map((_,i)=>ratings.filter(r=>r.level==='L'+i).length);
const totals=base.map((n,i)=>n+additions[i]);
const list=JSON.parse(readFileSync(join(folder,'academic-sources.json')));
const older=list.legacy??list;
const index=sources.map(s=>({...s,edition:s.edition??null,doi:s.doi??null,usedIn:lessons.filter(a=>a.refs.includes(s.id)).map(a=>a.id)}));
const summary={atlasChapters:atlasIndex.length,topics:preserved.length,legacyFormulas:exercises.length,
  legacyTasks:(await Promise.all(atlasIndex.map(a=>loadChapter(a.id)))).reduce((a,b)=>a+b.book.questions.length,0),
  legacyNumericalFamilies:atlasIndex.length,variantsPerFamily:variants,lessons:lessons.length,paths,
  sections:checks.reduce((v,l)=>v+l.sections,0),equationSections:checks.reduce((v,l)=>v+l.formulas,0),
  examples:lessons.length,tasks:lessons.flatMap(assignments).length,byType,autoGraded:lessons.flatMap(assignments).filter(a=>a.value!=null||a.correct!=null).length,
  newCitations:sources.length,legacyCitations:older.sources.length,totalDOIs:new Set([...older.sources,...sources].map(s=>s.doi?.toLowerCase()).filter(Boolean)).size,
  base,additions,totals};
save('handbook-coverage',{summary,preserved,checks});
save('academic-sources',{legacy:older,sources:index});
save('model-confidence',{legacy,base,additions,totals,outputs:totals.reduce((a,b)=>a+b,0),newOutputs});
console.log(summary);
