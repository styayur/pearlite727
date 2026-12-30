import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Workshop, byId, tick} from '../dist/workshop.js';
import {encodeScene, decodeScene} from '../dist/storage.js';
import {createReferenceItem, isReference, holdCurve, holdTemperatures,
  durationOf, fractionAt, fractionOf, displaySeconds, startHold, pauseHold, resumeHold, stopHold,
  stepKinetics, validKinetics, kineticsState, modelStatus, steelSummary, dataIdentity,
  playbackChoices, referenceDensity, referenceInfo, kineticsVersion, noTransformation,
  cctReferenceCurves, holdCurves} from '../dist/kinetics.js';
import {constituents} from '../dist/material-sections.js';
import {topics, anchorFor, searchTopics} from '../dist/guide.js';
import {references} from '../dist/guide-content.js';
import {entryChapter, specimenIntro} from '../dist/guide-context.js';
import {validMicro, fieldSignature, createSampler} from '../dist/metallogenesis.js';

const fixture = JSON.parse(readFileSync(new URL('./fixtures/kinetics-mc22.json', import.meta.url), 'utf8'));
// Workshop.run replaces the scene with a structured clone, so tests always
// re-read the live item instead of holding a pre-command reference.
const supply = () => {
  const w = new Workshop();
  const id = w.run('supply', {kind: 'reference'});
  return {w, id, live: () => byId(w.scene, id)};
};
const clone = item => structuredClone(item);

test('dist data reproduces the fixture identity, composition and austenitization exactly', () => {
  assert.equal(referenceInfo.id, fixture.steel);
  assert.match(referenceInfo.name, /MC-2-2/);
  assert.deepEqual(referenceInfo.composition, fixture.compositionWtPct);
  assert.equal(referenceInfo.austenitizationC, fixture.austenitization.temperatureC);
  assert.equal(referenceInfo.austenitizationSeconds, fixture.austenitization.seconds);
  assert.equal(referenceInfo.priorAusteniteGrainSizeUm, fixture.austenitization.priorGrainSizeUm);
  assert.equal(referenceInfo.license, 'CC BY 4.0');
  assert.match(referenceInfo.datasetDoi, /10\.5281\/zenodo\.15487157/);
  assert.match(referenceInfo.paperDoi, /10\.1016\/j\.mtla\.2025\.102637/);
  assert.equal(referenceInfo.datasetVersion, 'v1.0');
  assert.equal(referenceInfo.accessed, '2026-12-05');
  assert.equal(kineticsVersion, 'kinetics-1');
});

test('dist hold curves carry the fixture points with rounding, and nothing else from the dataset', () => {
  for (const temperature of holdTemperatures) {
    const source = fixture.curves[String(temperature)], runtime = holdCurve(temperature);
    assert.ok(runtime, temperature);
    assert.equal(runtime.temperature, temperature);
    assert.equal(runtime.label, source.label);
    assert.equal(runtime.durationSeconds, +source.durationSeconds.toFixed(2));
    assert.equal(runtime.fMaxObserved, source.fMaxObserved);
    assert.equal(runtime.points.length, source.points.length * 2);
    assert.equal(runtime.points.length % 2, 0);
    for (let i = 0; i < runtime.points.length; i += 2) {
      const j = i / 2, original = source.points[j];
      assert.ok(Math.abs(runtime.points[i] - +original[0].toFixed(2)) < 1e-9, temperature + ' t ' + j);
      assert.ok(Math.abs(runtime.points[i + 1] - +original[1].toFixed(5)) < 1e-9, temperature + ' f ' + j);
    }
  }
  assert.deepEqual(holdTemperatures, [425, 450, 475, 500, 525, 530, 540]);
  assert.equal(noTransformation.temperature, 540);
  assert.equal(noTransformation.durationSeconds, 10797.98);
  assert.ok(noTransformation.points.every((v, i) => i % 2 === 0 || v === 0));
  for (const rate of [1.0, 0.5]) {
    const curve = cctReferenceCurves.find(c => c.rate === rate);
    assert.ok(curve, rate);
    assert.ok(curve.points.length % 3 === 0);
  }
  // The runtime module never redistributes raw signals or paper model outputs.
  const moduleText = readFileSync(new URL('../dist/kinetics-data.js', import.meta.url), 'utf8');
  assert.match(moduleText, /数据身份：measured（第三方）/);
  assert.doesNotMatch(moduleText, /dilatation signal|raw signal/);
  assert.equal(modelStatus.status, 'reference-only');
  assert.equal(modelStatus.heldOut.length, 6);
});

test('fractionAt replays one measured curve by linear time interpolation only', () => {
  for (const temperature of holdTemperatures) {
    const curve = holdCurve(temperature), points = curve.points;
    const lastT = points[points.length - 2], lastF = points[points.length - 1];
    assert.equal(fractionAt(temperature, 0), points[1]);
    assert.equal(fractionAt(temperature, -5), 0);
    assert.equal(fractionAt(temperature, lastT + 5000), lastF);
    for (let seconds = 0; seconds <= lastT; seconds += lastT / 500) {
      const f = fractionAt(temperature, seconds);
      assert.ok(f >= 0 && f <= Math.max(...curve.points.filter((_, i) => i % 2 === 1)) + 1e-12,
        temperature + ' out of measured range at ' + seconds);
    }
    // Interior interpolation is exact at both endpoints of a segment.
    assert.equal(fractionAt(temperature, points[2]), points[3]);
    const mid = (points[2] + points[4]) / 2;
    assert.ok(Math.abs(fractionAt(temperature, mid) - (points[3] + points[5]) / 2) < 1e-9);
  }
  // Unsupported temperatures never invent a curve; 540 is the measured control.
  for (const bad of [400, 426, 535, 545, 600]) assert.equal(holdCurve(bad), null);
  assert.equal(holdCurve(540).temperature, 540);
  assert.equal(fractionAt(540, 0), 0);
  assert.equal(fractionAt(540, 1000), 0);
  assert.equal(fractionAt(540, noTransformation.durationSeconds), 0);
  assert.equal(fractionAt(424, 1), null);
});

test('validKinetics accepts the full lifecycle and rejects every free-track contract leak', () => {
  const base = supply().live();
  assert.ok(validKinetics(base));
  startHold(base, 475, 30);
  assert.ok(validKinetics(base));
  base.kinetics.seconds = durationOf(475);
  base.kinetics.phase = 'ended';
  assert.ok(validKinetics(base));
  const rejects = mutate => {
    const item = clone(base);
    mutate(item);
    assert.throws(() => validKinetics(item));
  };
  rejects(item => { item.marks.push({u: .5, v: .5, rx: 1, rz: 1, rim: .5, depth: .1}) });
  rejects(item => { item.thermal = {temperature: 20} });
  rejects(item => { item.plastic = {revision: 1} });
  rejects(item => { item.recipe = {id: 'medium', carbon: .45} });
  rejects(item => { item.container = {kind: 'crucible', batches: []} });
  rejects(item => { item.flow = {mass: 10} });
  rejects(item => { item.fixture = 'support' });
  rejects(item => { item.provenance = {sources: []} });
  rejects(item => { item.domain = [0, 1] });
  rejects(item => { item.parent = 'p1' });
  rejects(item => { item.parts = ['p2'] });
  rejects(item => { item.kind = 'hammer' });
  rejects(item => { item.reference.steel = 'MC-2-3' });
  rejects(item => { item.reference.version = 'kinetics-0' });
  rejects(item => { item.kinetics = null });
  rejects(item => { item.kinetics.phase = 'melting' });
  rejects(item => { item.kinetics.seconds = -1 });
  rejects(item => { item.kinetics.playback = 7 });
  rejects(item => { item.kinetics.seconds = durationOf(475) + 1 });
  rejects(item => { item.kinetics.phase = 'ended'; item.kinetics.seconds = 0 });
  const fresh = clone(base);
  fresh.kinetics = {phase: 'austenitized', holdT: null, seconds: 0, playback: 30};
  assert.ok(validKinetics(fresh));
  rejects(item => { item.kinetics.holdT = 500 });
  rejects(item => { item.kinetics.seconds = 1 });
});

test('the 540 °C control runs the measured no-transformation path end to end', () => {
  const {live} = supply();
  const item = live();
  startHold(item, 540, 120);
  assert.equal(item.kinetics.holdT, 540);
  assert.ok(validKinetics(item));
  for (let i = 0; i < 100; i++) stepKinetics(item, .05);
  assert.equal(fractionOf(item), 0);
  assert.equal(item.kinetics.phase, 'holding');
  item.kinetics.seconds = durationOf(540) - .05;
  stepKinetics(item, .05);
  assert.equal(item.kinetics.phase, 'ended');
  assert.equal(item.kinetics.seconds, durationOf(540));
  assert.equal(fractionOf(item), 0);
  assert.equal(displaySeconds(item), durationOf(540));
  assert.ok(validKinetics(item));
});

test('CCT reference curves carry the dataset fraction-field identity', () => {
  for (const c of cctReferenceCurves) {
    assert.ok(c.startC > 515 && c.startC < 525, 'recorded segment starts near 519 °C');
    assert.equal(c.fractionFields.total, 'f');
    assert.match(c.fractionFields.bainite, /fB = f/);
    assert.match(c.fractionFields.martensite, /fM = 0/);
    assert.equal(c.points[0], 0);
    assert.ok(Math.abs(c.points[1] - c.startC) < 0.01);
  }
});

test('hold operations enforce the single measured path from austenite', () => {
  const item = createReferenceItem();
  item.kind = 'stock'; item.parent = null; item.parts = []; item.marks = [];
  const foreign = clone(item); foreign.reference = null;
  assert.throws(() => startHold(foreign, 475, 30), /请选择实验参考钢/);
  startHold(item, 475, 30);
  assert.throws(() => startHold(item, 500, 30), /另取一件/);
  assert.throws(() => startHold({...item, kinetics: {phase: 'austenitized', holdT: null, seconds: 0, playback: 30}}, 545, 30));
  assert.throws(() => pauseHold({...item, kinetics: {phase: 'austenitized', holdT: null, seconds: 0, playback: 30}}), /保温进行中/);
  assert.throws(() => resumeHold(item), /先暂停/);
  pauseHold(item);
  assert.equal(item.kinetics.phase, 'paused');
  resumeHold(item);
  assert.equal(item.kinetics.phase, 'holding');
  stopHold(item);
  assert.equal(item.kinetics.phase, 'stopped');
  assert.throws(() => stopHold(item), /正在进行的/);
  assert.throws(() => resumeHold(item));
});

test('stepKinetics advances experiment seconds deterministically and clamps the measured end', () => {
  const {live} = supply();
  const item = live();
  startHold(item, 475, 120);
  for (let i = 0; i < 40; i++) stepKinetics(item, .05);
  assert.ok(Math.abs(item.kinetics.seconds - 240) < 1e-9);
  item.kinetics.seconds = 0;
  stepKinetics(item, .05); stepKinetics(item, .05);
  assert.equal(item.kinetics.seconds, 12);
  pauseHold(item);
  assert.equal(stepKinetics(item, .05), false);
  assert.equal(item.kinetics.seconds, 12);
  resumeHold(item);
  item.kinetics.playback = 1;
  item.kinetics.seconds = durationOf(475) - .05;
  stepKinetics(item, .05);
  assert.equal(item.kinetics.seconds, durationOf(475));
  assert.equal(item.kinetics.phase, 'ended');
  stepKinetics(item, .05);
  assert.equal(item.kinetics.seconds, durationOf(475));
  const idle = supply().live();
  assert.equal(stepKinetics(idle, .05), false);
  assert.equal(idle.kinetics.seconds, 0);
});

test('supply, command dispatch, ticking and reading form one runtime state', () => {
  const {w, id, live} = supply();
  const item = live();
  assert.ok(isReference(item));
  assert.equal(kineticsState(item).phase, 'austenitized');
  assert.equal(displaySeconds(item), null);
  assert.equal(fractionOf(item), 0);
  assert.ok(validMicro(item));
  assert.equal(item.micro.initialization, 'kinetics');
  assert.equal(item.shape, 'block');
  assert.equal(item.name, 'MC-2-2 实验参考钢');
  assert.deepEqual(constituents(item).map(c => c.id), ['gamma']);
  assert.match(constituents(item)[0].referenceCondition, /奥氏体化/);
  w.run('kinetics', {id, op: 'hold', temperature: 475, playback: 120});
  for (let i = 0; i < 60; i++) tick(w.scene);
  const held = live();
  assert.equal(held.kinetics.phase, 'holding');
  assert.equal(held.kinetics.seconds, 360);
  const fraction = fractionOf(held);
  assert.ok(fraction > 0 && fraction <= 1);
  assert.ok(Math.abs(fraction - fractionAt(475, held.kinetics.seconds)) < 1e-12);
  assert.equal(displaySeconds(held), 360);
  const phases = constituents(held).map(c => c.id);
  assert.ok(phases.includes('bainite'));
  assert.ok(phases.includes(fraction < 1 ? 'gamma' : 'bainite'));
  assert.match(constituents(held)[0].referenceCondition, /measured/);
  assert.match(entryChapter('kinetics', held), /kinetics/);
  assert.match(specimenIntro('kinetics', held, w.scene), /475 °C 等温/);
  assert.match(steelSummary(), /Si 1\.46/);
  assert.match(dataIdentity(), /zenodo\.15487157/);
  assert.match(dataIdentity(), /CC BY 4\.0/);
  assert.equal(referenceDensity, 7.8);
});

test('pause freezes experiment time across ticks and store stops the advance', () => {
  const {w, id, live} = supply();
  w.run('kinetics', {id, op: 'hold', temperature: 450, playback: 30});
  for (let i = 0; i < 10; i++) tick(w.scene);
  const frozen = live().kinetics.seconds;
  assert.ok(frozen > 0);
  w.run('kinetics', {id, op: 'pause'});
  assert.equal(live().kinetics.phase, 'paused');
  for (let i = 0; i < 20; i++) tick(w.scene);
  assert.equal(live().kinetics.seconds, frozen);
  w.run('kinetics', {id, op: 'resume'});
  for (let i = 0; i < 10; i++) tick(w.scene);
  assert.ok(live().kinetics.seconds > frozen);
  w.run('store', {id});
  const stored = live().kinetics.seconds;
  for (let i = 0; i < 20; i++) tick(w.scene);
  assert.equal(live().kinetics.seconds, stored);
  w.run('retrieve', {id});
  for (let i = 0; i < 10; i++) tick(w.scene);
  assert.ok(live().kinetics.seconds > stored);
  w.run('kinetics', {id, op: 'stop'});
  const stopped = live().kinetics.seconds;
  for (let i = 0; i < 10; i++) tick(w.scene);
  assert.equal(live().kinetics.seconds, stopped);
});

test('the free track never accepts a reference steel and vice versa', () => {
  const {w, id} = supply();
  for (const [action, p] of [
    ['heat', {id, options: {target: 900}}],
    ['slow', {id, options: {target: 20}}],
    ['quench', {id, options: {target: 20}}],
    ['temper', {id, options: {target: 500}}],
    ['strike', {id}],
    ['cut', {id, u: .5}],
    ['shape', {id, shape: 'rod', size: [6, 1, 1]}],
    ['punch', {id}],
  ]) {
    const before = encodeScene(w.scene);
    assert.throws(() => w.run(action, p), undefined, action);
    assert.equal(encodeScene(w.scene), before, action + ' must be atomic');
  }
  assert.throws(() => w.run('kinetics', {id: 'p1', op: 'hold', temperature: 475, playback: 30}));
  const stock = byId(w.scene, 'p2');
  assert.throws(() => w.run('kinetics', {id: stock.id, op: 'hold'}));
  // A second reference steel stays independent of the first.
  const other = w.run('supply', {kind: 'reference'});
  assert.notEqual(other, id);
  w.run('kinetics', {id: other, op: 'hold', temperature: 425, playback: 120});
  assert.equal(byId(w.scene, id).kinetics.phase, 'austenitized');
  assert.equal(byId(w.scene, other).kinetics.holdT, 425);
});

test('copying a reference steel preserves the micro field identity and kinetics contract', () => {
  const {w, id, live} = supply();
  w.run('kinetics', {id, op: 'hold', temperature: 500, playback: 30});
  for (let i = 0; i < 40; i++) tick(w.scene);
  const copyId = w.run('copy', {id});
  const copy = byId(w.scene, copyId);
  const source = live();
  assert.ok(isReference(copy));
  assert.ok(validKinetics(copy));
  assert.equal(copy.kinetics.phase, 'holding');
  assert.equal(copy.kinetics.holdT, 500);
  assert.equal(copy.micro.initialization, 'kinetics');
  assert.notEqual(copy.id, id);
  assert.equal(copy.micro.owner, copy.id);
  assert.equal(copy.micro.seed, source.micro.seed);
});

test('saves round-trip kinetics state and old versions can never carry a reference steel', () => {
  const {w, id, live} = supply();
  w.run('kinetics', {id, op: 'hold', temperature: 525, playback: 5});
  for (let i = 0; i < 30; i++) tick(w.scene);
  const saved = live().kinetics;
  const restored = decodeScene(encodeScene(w.scene));
  const revived = new Workshop(restored);
  assert.deepEqual(byId(revived.scene, id).kinetics, saved);
  assert.deepEqual(byId(revived.scene, id).reference, {steel: 'MC-2-2', version: 'kinetics-1'});
  assert.ok(validKinetics(byId(revived.scene, id)));
  for (let i = 0; i < 10; i++) tick(revived.scene);
  assert.equal(byId(revived.scene, id).kinetics.seconds, saved.seconds + 2.5);
  const doc = JSON.parse(encodeScene(w.scene));
  assert.equal(doc.version, 9);
  assert.equal(doc.scene.modelVersion, 'workshop-8');
  doc.version = doc.scene.version = 8;
  doc.model = doc.scene.modelVersion = 'workshop-7';
  assert.deepEqual(byId(decodeScene(JSON.stringify(doc)),id).kinetics,saved);
  for (const version of [2, 3, 4, 5, 6, 7]) {
    const forged = JSON.parse(encodeScene(w.scene));
    forged.version = forged.scene.version = version;
    forged.model = forged.scene.modelVersion = version >= 6 ? 'workshop-6' : 'workshop-5';
    assert.throws(() => decodeScene(JSON.stringify(forged)), undefined, 'v' + version);
  }
  // Malformed kinetics payloads reject the whole save atomically.
  for (const mutate of [
    scene => { scene.items.find(p => p.reference).kinetics.playback = 9 },
    scene => { scene.items.find(p => p.reference).kinetics.holdT = 545 },
    scene => { scene.items.find(p => p.reference).thermal = {temperature: 20} },
    scene => { scene.items.find(p => p.reference).micro.owner = 'p999' },
  ]) {
    const bad = JSON.parse(encodeScene(w.scene));
    mutate(bad.scene);
    assert.throws(() => decodeScene(JSON.stringify(bad)));
  }
});

test('the quantized fraction drives micro field rebuilds, a frozen clock never does', () => {
  const {w, id, live} = supply();
  w.run('kinetics', {id, op: 'hold', temperature: 475, playback: 120});
  for (let i = 0; i < 5; i++) tick(w.scene);
  const early = fieldSignature(live());
  for (let i = 0; i < 5; i++) tick(w.scene);
  assert.equal(live().kinetics.seconds, 60);
  const advanced = fieldSignature(live());
  assert.notEqual(early, advanced);
  w.run('kinetics', {id, op: 'pause'});
  const frozen = fieldSignature(live());
  for (let i = 0; i < 50; i++) tick(w.scene);
  assert.equal(fieldSignature(live()), frozen);
  const sample = createSampler(live());
  const point = sample([.5, .5, .5]);
  assert.equal(point.phase, fractionOf(live()) > 0 ? 'bainite' : 'gamma');
});

test('the handbook resolves kinetics chapters, sources and search terms offline', () => {
  assert.equal(anchorFor('kinetics'), 'kinetics');
  const topic = topics.find(t => t.id === 'kinetics');
  assert.ok(topic);
  assert.equal(topic.figure, 'kinetics');
  for (const key of topic.sources) assert.ok(references[key], key);
  assert.match(references.kinetics[1], /zenodo/);
  assert.match(references['kinetics-paper'][1], /mtla\.2025\.102637/);
  assert.ok(searchTopics('贝氏体').some(t => t.id === 'kinetics'));
  assert.ok(searchTopics('MC-2-2').some(t => t.id === 'kinetics'));
  assert.ok(topic.paragraphs.some(p => p.includes('留出验证')));
  assert.ok(topic.paragraphs.some(p => p.includes('0.054 超出 0.05 门槛')));
  assert.ok(topic.paragraphs.some(p => p.includes('0.07–0.17')));
  assert.ok(topic.paragraphs.some(p => p.includes('475 °C 留出 0.058 仍未过门槛')));
  assert.ok(topic.paragraphs.some(p => p.includes('全路径 MAE 0.094–0.118')));
  assert.ok(topic.paragraphs.some(p => p.includes('在记录条件与实验时长（约 3 小时）内未观察到转变')));
  assert.ok(topic.paragraphs.some(p => p.includes('fB = f、fM = 0')));
  const {w, live} = supply();
  assert.equal(entryChapter('kinetics', live()), 'kinetics');
  assert.match(specimenIntro('kinetics', live(), w.scene), /MC-2-2 参考钢/);
});

test('playback choices and scene speed multiply the real experiment clock only', () => {
  assert.deepEqual(playbackChoices, [1, 5, 30, 120]);
  const {w, id, live} = supply();
  w.run('kinetics', {id, op: 'hold', temperature: 450, playback: 1});
  for (let i = 0; i < 20; i++) tick(w.scene);
  assert.ok(Math.abs(live().kinetics.seconds - 1) < 1e-9);
  w.run('time', {speed: 4});
  for (let i = 0; i < 10; i++) tick(w.scene);
  assert.ok(Math.abs(live().kinetics.seconds - 3) < 1e-9);
});
