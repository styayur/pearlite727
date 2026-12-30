import test from 'node:test';
import assert from 'node:assert/strict';
import {loadChapter,sources,citation,bibtex} from '../dist/guide-atlas.js';
import {exercises} from '../dist/guide-atlas-models.js';
import {atlasIndex} from '../dist/guide-atlas-index.js';
import derivations from '../dist/guide-atlas-derivations.json' with {type:'json'};
import labels from '../dist/guide-atlas-labels.json' with {type:'json'};
import {searchTopics,anchorFor,matchingSection,searchExcerpt} from '../dist/guide.js';

const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<=Math.max(1e-20,Math.abs(expected)*1e-7),
  actual+' vs '+expected);
const atlasTopics=Object.fromEntries(await Promise.all(atlasIndex.map(async({id})=>[id,await loadChapter(id)])));
const refs=new Set(sources.map(r=>r.id));
function checkPair([zh,en]) {
  assert.match(zh,/\p{Script=Han}/u);
  assert.match(en,/[a-z]/i);
  assert.doesNotMatch(en,/\p{Script=Han}/u);
}
test('Twelve independent chapter routes, bilingual search and all material topics have related reading and claims',()=>{
  assert.equal(atlasIndex.length,12);
  assert.deepEqual(Object.values(atlasTopics).map(x=>x.length),[7,8,8,10,8,9,9,10,9,10,10,10]);
  for(const [key,pair] of Object.entries(labels)) {
    if(key==='levels')pair.forEach(checkPair);
    else checkPair(pair);
  }
  const names=new Set();
  for(const chapter of atlasIndex) {
    assert.equal(anchorFor(chapter.id),chapter.id);
    assert.deepEqual(chapter.terms,atlasTopics[chapter.id].map(t=>t.term),'Refresh the topic index for '+chapter.id);
    assert.ok(exercises.some(m=>m.chapter===chapter.id));
    for(const topic of atlasTopics[chapter.id]) {
      assert.ok(!names.has(topic.term[1]));
      names.add(topic.term[1]);
      for(const key of ['term','intuition','mechanism','limit'])checkPair(topic[key]);
      assert.ok(topic.mechanism[0].length>25&&topic.mechanism[1].length>65,topic.term);
      assert.equal(anchorFor(topic.related),topic.related);
      assert.ok(topic.refs.length&&topic.refs.every(id=>refs.has(id)),topic.term);
    }
  }
  for(const [word,id] of [['密勒指数',1],['Burgers',2],['Gibbs',3],['eutectoid',4],['JMAK',5],['淬透性',6],
    ['creep',7],['titanium',8],['焊接',9],['铣削',10],['uncertainty',11],['marine',12]])
    assert.ok(searchTopics(word).some(t=>t.id==='atlas-'+id),word);
});
test('Sources retain titles, claim boundaries, editions, licence and machine-readable citation fields',()=>{
  assert.equal(refs.size,sources.length);
  for(const r of sources){
    for(const key of ['id','title','authors','year','publisher','edition','doi','url','accessed','license','chapter','page','supportedClaims','dataScope','limitations'])
      assert.ok(Object.hasOwn(r,key),r.id+' '+key);
    assert.equal(new URL(r.url).protocol,'https:');
    if(r.doi)assert.match(r.doi,/^10\.\d{4,}\/\S+$/);
    assert.ok(Array.isArray(r.authors)&&r.supportedClaims.length>0);
    assert.match(r.accessed,/^\d{4}-\d\d-\d\d$/);
    assert.ok(citation(r).includes(r.title)&&citation(r).includes(r.url));
    assert.ok(bibtex([r]).includes('pearlite-'+r.id+','));
    assert.doesNotMatch(bibtex([r]),/undefined|null/);
  }
  assert.equal(bibtex(sources).match(/@misc\{/g).length,sources.length);
  const paper=sources.find(r=>r.id==='paper'),data=sources.find(r=>r.id==='data');
  assert.notEqual(paper.doi,data.doi);
  assert.equal(paper.year,2026);
  assert.equal(data.edition,'v1.0');
});
test('Formula examples retain independent reference values, assumptions, worked steps and input guards',()=>{
  const examples={packing:0.680174762,density:7.878342,flux:0.000005,fick:0.01,arrhenius:6.62690e-10,hall:220,
    phase:0,balance:.9,lever:.5799458,nucleus:4,jmak:.63212056,diffusion:60,stress:100,strain:.01,hooke:100,
    true:330,expand:.06,hardness:206.05597,mixture:37,rolling:125,cut:94.24778,chain:9.85,fit:10,uncertainty:5,miner:.45};
  assert.deepEqual(Object.keys(examples),exercises.map(e=>e.id));
  assert.deepEqual(Object.keys(derivations),Object.keys(examples));
  for(const m of exercises){
    for(const pair of Object.values(derivations[m.id]))checkPair(pair);
    assert.ok(m.refs.every(id=>refs.has(id)));
    near(m.value(m.start),examples[m.id]);
    for(const v of [m.min,m.max])assert.ok(Number.isFinite(m.value(v)));
    for(const v of [NaN,Infinity,m.min-m.step,m.max+m.step])assert.throws(()=>m.value(v),RangeError);
  }
});
test('Counterfactuals respect shared sites, tie-line mass balance, diffusion direction and fit sign',()=>{
  const m=Object.fromEntries(exercises.map(e=>[e.id,e.value]));
  near(m.packing(4),.74048049);
  assert.throws(()=>m.packing(3));
  assert.throws(()=>m.phase(2.5));
  for(const wt of [.022,.1,.45,.62,.76]){
    const gamma=m.lever(wt);
    near(.022*(1-gamma)+.76*gamma,wt);
  }
  near(m.phase(2),1);
  near(m.flux(0),0);
  near(m.flux(50),-5e-6);
  near(m.diffusion(7200),120);
  near(m.jmak(0),0);
  near(m.jmak(8.3255461),.5);
  near(m.fit(25.005),-5);
  near(m.fit(25),0);
  near(m.uncertainty(0),3);
});

test('Term hits retain the section ordinal and the route allowlist rejects unknown inputs', async()=>{
  for(const chapter of atlasIndex) {
    for(const [i,[zh,en]] of chapter.terms.entries()) {
      assert.ok(searchTopics(zh).includes(chapter));
      assert.ok(searchTopics(en).includes(chapter));
      const match=matchingSection(chapter,en);
      assert.equal(match.id,chapter.id+'/topic-'+(i+1));
      assert.ok(match.excerpt.includes(zh));
    }
  }
  const phase=searchTopics('Acm').find(t=>t.id==='phase-diagram');
  assert.match(searchExcerpt(phase,'Acm'),/acm/i);
  assert.equal(matchingSection(phase,''),null);
  await assert.rejects(loadChapter('../index'),RangeError);
});
