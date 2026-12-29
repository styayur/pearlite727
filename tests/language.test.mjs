import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {terms} from '../dist/terms.js';
import {phaseTerms} from '../dist/phase-dictionary.js';
import {words} from '../dist/engineering-terms.js';
import {handbook} from '../dist/guide-en.js';
import {language,english} from '../dist/i18n.js';
import {topics,searchTopics} from '../dist/guide.js';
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
  const pairs=Object.values(words);
  for(const [zh,en] of [...Object.entries(phaseTerms),...pairs]){
    assert.ok(zh.trim() && en.trim(),zh);
    assert.doesNotMatch(en,/\p{Script=Han}/u,zh);
  }
  const translated={...terms,...phaseTerms,...Object.fromEntries(pairs)};
  for(const f of readdirSync('dist').filter(f=>f.endsWith('.js')&&!['terms.js','guide-content.js','kinetics-data.js','phase-workbench.js','i18n.js'].includes(f))) {
    const source=readFileSync('dist/'+f,'utf8');
    for(const line of source.split('\n')) {
      if(line.trim().startsWith('//'))continue;
      for(const [,s] of line.matchAll(/['"\x60}]([^'"\x60$\n{}]*?\p{Script=Han}[^'"\x60$\n{}]*?)(?=['"\x60$])/gu)) {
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
