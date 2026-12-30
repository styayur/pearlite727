import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {terms} from '../dist/terms.js';
import {phaseTerms} from '../dist/phase-dictionary.js';
import {words} from '../dist/engineering-terms.js';
import {handbook} from '../dist/guide-en.js';
import {language,english} from '../dist/i18n.js';
import {topics,searchTopics} from '../dist/guide.js';
import {generate,variants} from '../dist/textbook-problems.js';
import {labs} from '../dist/lab-directory.js';
import {references} from '../dist/guide-content.js';

test('language precedence, bilingual index and complete paragraph pairs',()=>{
  assert.equal(language('bilingual','en'),'bi');
  assert.equal(language('en','bi'),'en');
  assert.equal(language('invalid','zh'),'zh');
  assert.ok(searchTopics('Proeutectoid ferrite').some(t=>t.id==='proeutectoid-ferrite'));
  for(const t of topics) {
    assert.equal(handbook[t.id].length,t.paragraphs===topics.find(x=>x.paragraphs===t.paragraphs&&x!==t)?.paragraphs &&
      topics.indexOf(t)>topics.findIndex(x=>x.paragraphs===t.paragraphs)?2:t.paragraphs.length+2,t.id);
    for(const s of [t.title,t.intro,t.group,...t.paragraphs])assert.doesNotMatch(english(s),/\p{Script=Han}/u,s);
  }
  for(const [name] of Object.values(references))assert.doesNotMatch(english(name),/\p{Script=Han}/u);
});
test('Chinese interface literals must have a complete English entry or explicit parallel rendering',()=>{
  const missing=[];
  const generated=[];
  for(let n=1;n<=12;n++)for(let i=0;i<variants;i++){
    const q=generate('atlas-'+n,i);
    for(const field of ['prompt','first','next','solution','error']){
      const [zh,en]=q[field];
      assert.ok(zh.trim()&&en.trim(),q.id);
      assert.doesNotMatch(en,/\p{Script=Han}/u,q.id);
      generated.push(zh);
    }
  }
  for(const lab of labs){
    assert.match(lab.keywords,/\p{Script=Han}/u);
    assert.match(lab.keywords,/[a-z]{3}/i);
  }
  const pairs=Object.values(words);
  for(const [zh,en] of [...Object.entries(phaseTerms),...pairs]){
    assert.ok(zh.trim() && en.trim(),zh);
    assert.doesNotMatch(en,/\p{Script=Han}/u,zh);
  }
  const translated={...terms,...phaseTerms,...Object.fromEntries(pairs)};
  for(const f of readdirSync('dist').filter(f=>f.endsWith('.js')&&!['terms.js','guide-content.js','kinetics-data.js','phase-workbench.js','i18n.js'].includes(f))) {
    const source=readFileSync('dist/'+f,'utf8');
    // Bilingual pairs occur in both dictionaries and direct pair(zh, en)
    // calls. Validate the adjacent English argument at each occurrence,
    // including wrapped calls, without opting whole modules out of the scan.
    let offset=0;
    for(const line of source.split('\n')) {
      const start=offset;
      offset+=line.length+1;
      if(line.trim().startsWith('//'))continue;
      for(const match of line.matchAll(/['"\x60}]([^'"\x60$\n{}]*?\p{Script=Han}[^'"\x60$\n{}]*?)(?=['"\x60$])/gu)) {
        const [whole,s]=match;
        const after=source.slice(start+match.index+whole.length);
        const adjacent=after.match(/^['"]\s*,\s*(['"])((?:\\.|(?!\1)[^\n])*)\1/);
        if(adjacent && /[a-z]/i.test(adjacent[2]) && !/\p{Script=Han}/u.test(adjacent[2]))continue;
        if(f==='textbook-problems.js'&&generated.some(v=>v.includes(s)))continue;
        if(f==='lab-directory.js'&&labs.some(l=>l.keywords===s))continue;
        if(!s.includes('<')&&!Object.hasOwn(f==='engineering-terms.js'||f==='phase-dictionary.js'?translated:terms,s.trim()))missing.push([f,s]);
      }
    }
  }
  assert.deepEqual(missing,[]);
  for(const [zh,en] of Object.entries(terms)) {
    assert.ok(en.trim(),zh);
    assert.doesNotMatch(en,/\p{Script=Han}/u,zh);
  }
});
