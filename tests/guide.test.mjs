import test from 'node:test';
import assert from 'node:assert/strict';
import { topics, anchorFor, searchTopics } from '../dist/guide.js';
import { references } from '../dist/guide-content.js';
import { entryChapter, specimenIntro } from '../dist/guide-context.js';
import { applyCommand, byId, freshScene } from '../dist/workshop.js';
import { startThermal, stepThermal } from '../dist/materials.js';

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

test('copper heating opens on the selected copper state throughout the melt, even from the old normalized key', () => {
  const scene = freshScene(), item = byId(scene, 'p2');
  for (const key of ['heat', 'heating', 'process', 'slow'])
    assert.equal(entryChapter(key, item), 'copper-thermal');
  const read = () => specimenIntro('copper-thermal', item, scene);
  assert.match(read(), /^铜片.*20 °C.*完全固态/);
  startThermal(item, 'heat', {target:1150});
  while (item.thermal.solidFraction === 1 && item.thermal.process) stepThermal(item);
  assert.match(read(), /1084.62 °C.*固液共存/);
  while (item.thermal.process) stepThermal(item);
  assert.match(read(), /1150 °C.*完全液态/);
  assert.equal(entryChapter('liquid', item), 'melting');
  assert.equal(entryChapter('#guide/solidification', null), 'solidification');
  assert.equal(entryChapter('heat', {recipe:{id:'aluminium', carbon:null}}), 'aluminium-thermal');
  assert.equal(entryChapter('process', {recipe:{id:'low', carbon:0}}), 'iron-thermal');
  assert.equal(entryChapter('process', byId(scene, 'p1')), 'heating');
});

test('handling, collision, inventory, tools, sections and mold selection have stable contextual readings', () => {
  const scene = freshScene(), hammer = applyCommand(scene, 'assemble', {id:'p1', other:'p3'});
  const root = byId(scene, hammer), handle = byId(scene, 'p3'), copper = byId(scene, 'p2');
  for (const [key, chapter] of Object.entries({
    held:'handling', rotate:'handling', release:'handling', physics:'collision', collision:'collision',
    supply:'inventory', collection:'storage', part:'assembly', hammer:'assembly', section:'section', cast:'melting',
    foundry:'foundry',
  })) assert.equal(anchorFor(key), chapter);
  assert.equal(entryChapter('inspect', root), 'assembly');
  assert.match(specimenIntro('assembly', root, scene), /锤头是中碳钢，柄是低碳钢/);
  assert.match(specimenIntro('heating', handle, scene), /柄使用低碳钢/);
  applyCommand(scene, 'take', {id:hammer});
  assert.match(specimenIntro('collision', handle, scene), /柄正拿在手中/);
  assert.match(specimenIntro('contact', copper, scene), /铜表面已记录 0 处.*手中的锤/);
  applyCommand(scene, 'section', {id:handle.id});
  assert.match(specimenIntro('section', handle, scene), /柄，剖面已经打开/);
  assert.match(specimenIntro('inventory', {kind:'punch'}), /直接取用压头/);
  assert.match(specimenIntro('materials', {recipe:copper.recipe}), /铜/);
  applyCommand(scene, 'store', {id:copper.id});
  assert.match(specimenIntro('storage', copper, scene), /个人收藏/);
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
