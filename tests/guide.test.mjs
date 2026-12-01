import test from 'node:test';
import assert from 'node:assert/strict';
import { topics, anchorFor, searchTopics } from '../dist/guide.js';
import { references } from '../dist/guide-content.js';

const find = id => topics.find(topic => topic.id === id);

test('actions and observed constituents resolve to reading material and stable canonical hashes', () => {
  const actions = 'take drop move store retrieve copy create recipe heat slow quench temper shape assemble disassemble replace punch strike section cut inspect phase structure curve settings time undo restart save load export import guide scene tool process material contact'.split(' ');
  const constituents = 'alpha gamma delta cementite proeutectoid-ferrite proeutectoid-cementite primary-austenite-products primary-cementite liquid copper aluminium unresolved quenching tempered martensite pearlite ledeburite'.split(' ');
  for (const key of [...actions, ...constituents]) {
    const target = anchorFor(key);
    assert.ok(find(target), key);
    if (key !== 'guide') assert.notEqual(target, 'index', key);
    assert.equal(anchorFor('#guide/' + target), target, key);
  }
  for (const [key, diagram] of Object.entries({phase:'phase',curve:'curve',alpha:'bcc',gamma:'fcc',delta:'delta',cementite:'compound',pearlite:'pearlite',ledeburite:'ledeburite',liquid:'solid',copper:'fcc',aluminium:'fcc'})) {
    assert.equal(find(anchorFor(key)).figure, diagram, key);
  }
  for (const unknown of ['__proto__','constructor','unknown',null]) assert.equal(anchorFor(unknown), 'index');
});

test('offline chapters contain their own material, and reading links and source keys resolve', () => {
  assert.equal(new Set(topics.map(t => t.id)).size, topics.length);
  for (const t of topics) {
    assert.equal(anchorFor(t.id), t.id, t.id);
    assert.ok(t.intro && t.paragraphs.length && t.related.length, t.id);
    for (const id of t.related) assert.ok(find(id), t.id + ' → ' + id);
    for (const key of t.sources) assert.equal(new URL(references[key][1]).protocol, 'https:');
  }
  assert.ok(searchTopics('归一化 形核').some(t => t.id === 'solidification'));
  assert.ok(searchTopics('ｆｃｃ').some(t => t.id === 'structures'));
  assert.deepEqual(searchTopics('绝对不可能存在的章节'), []);
});
