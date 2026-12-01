import test from 'node:test';
import assert from 'node:assert/strict';
import { presets, recipe, density, initialThermal, startThermal, stepThermal, validateThermal,
  resistance, applyColdWork, constituents } from '../dist/materials.js';
import { simulateCooling } from '../dist/thermal.js';
import { applyCommand, byId, freshScene } from '../dist/workshop.js';
import { mass, surfaceOffset } from '../dist/contact.js';
import { decodeScene, encodeScene } from '../dist/storage.js';
import { sectionAtlas } from '../dist/bench-mesh.js';

function stock(id, carbon) {
  const r = recipe(id, carbon), seed = 37;
  return { id: 'p1', recipe: r, seed, marks: [], thermal: initialThermal(r, seed) };
}
function finish(item) {
  let n = 0;
  while (item.thermal.process) {
    assert.ok(n++ < 500, '处理须在有限步内结束');
    assert.equal(stepThermal(item), true);
    validateThermal(item);
  }
  return item;
}
function run(item, mode, options) {
  startThermal(item, mode, options);
  return finish(item);
}
const ids = item => constituents(item).map(row => row.id);

test('slow-cooled composition neighbourhoods and same-geometry net contact depth', () => {
  for (const {id, carbon} of presets.filter(p => p.family === 'steel')) {
    const expected = resistance(stock(id));
    for (const source of ['low', 'medium', 'high']) {
      const base = resistance(stock(source, carbon));
      assert.equal(base, expected);
      const left = resistance(stock(source, carbon - 0.0001));
      const right = resistance(stock(source, carbon + 0.0001));
      assert.ok(left < base && base < right && right - left < 0.0002);
    }
  }
  for (const c of [0, 0.0001, 0.022]) assert.equal(resistance(stock('low', c)), resistance(stock('iron')));
  for (const c of [2.1401, 4.3, 6.67]) assert.equal(resistance(stock('low', c)), 1);
  assert.ok(resistance(stock('high', 2.14)) > 1.55);
  const scene = freshScene();
  const hammer = applyCommand(scene, 'assemble', {id:'p1', other:'p3'});
  applyCommand(scene, 'take', {id:hammer});
  const depths = {};
  for (const {id: material} of presets) {
    const id = applyCommand(scene, 'create', {material, shape:'block', size:[6,2,3], position:[4,4]});
    applyCommand(scene, 'strike', {id, u:0.5, v:0.5});
    const item = byId(scene, id);
    depths[material] = -surfaceOffset(item, 0.5, 0.5);
    assert.ok(depths[material] > 0 && depths[material] < item.marks[0].depth);
  }
  assert.ok(depths.aluminium > 2 * depths.high);
});

test('tempering integrates the thermal path across saves, reheating and renewed austenitization', () => {
  const scene = freshScene(), start = byId(scene, 'p1');
  run(start, 'heat', {target:850});
  run(start, 'quench');
  const responses = [], images = [];
  for (const target of [350, 500, 650]) {
    const path = structuredClone(scene), item = byId(path, 'p1');
    startThermal(item, 'temper', {target});
    while (item.thermal.process.hold < 8) stepThermal(item);
    const resumed = byId(decodeScene(encodeScene(path)), 'p1');
    finish(item);
    finish(resumed);
    assert.deepEqual(resumed, item);
    const q = item.thermal.temperProgress;
    assert.ok(q > 0 && q < 1);
    assert.equal(resistance(item), 2.5 - q);
    responses.push(resistance(item));
    const features = constituents(item);
    assert.equal(features[0].id, 'tempered');
    assert.ok(features[0].name.includes(q.toFixed(3)));
    images.push(sectionAtlas(item, features).pixels);
    run(item, 'heat', {target:300});
    assert.equal(item.thermal.temperProgress, q);
    run(item, 'heat', {target:450});
    assert.ok(item.thermal.temperProgress > q);
    const beforeRepeat = item.thermal.temperProgress;
    run(item, 'temper', {target:500});
    assert.ok(item.thermal.temperProgress > beforeRepeat && item.thermal.temperProgress <= 1);
    run(item, 'heat', {target:850});
    assert.equal(item.thermal.temperProgress, 0);
    run(item, 'quench');
    assert.equal(resistance(item), 2.5);
    run(item, 'heat', {target:1600});
    assert.equal(item.thermal.structure, 'liquid');
    assert.equal(item.thermal.legacyTemperProgress, null);
  }
  assert.ok(responses[0] > responses[1] && responses[1] > responses[2]);
  assert.notDeepEqual(images[0], images[1]);
  assert.notDeepEqual(images[1], images[2]);
});

test('material identity, composition basis and room-temperature mass references', () => {
  assert.deepEqual(presets.map(p => p.id), ['iron', 'low', 'medium', 'high', 'copper', 'aluminium']);
  assert.deepEqual(presets.map(p => density(recipe(p.id))), [7.87, 7.8, 7.8, 7.8, 8.96, 2.7]);
  assert.equal(recipe('copper').carbon, null);
  for (const c of [null, -1, 6.671, NaN, '0.4', Infinity]) assert.throws(() => recipe('low', c));
  for (const id of ['copper', 'aluminium', 'iron']) assert.throws(() => recipe(id, 0.3));
  assert.equal(recipe('low', 0.76).basis, 'wt%');
  const eutectoid = stock('medium', 0.76);
  assert.deepEqual(ids(eutectoid), ['pearlite']);
  assert.equal(constituents(eutectoid)[0].kind, 'structure');
  assert.equal(constituents(eutectoid)[0].fraction, null);
  assert.equal(constituents(eutectoid)[0].referenceMassFraction, 1);
  const high = stock('high', 5.2);
  run(high, 'heat', { target: 1250 });
  assert.equal(high.thermal.solidFraction, null);
  assert.deepEqual(ids(high), ['unresolved']);
  assert.ok(resistance(high) > 0);
  assert.throws(() => applyColdWork(high, 0.1));
});

test('same medium-carbon recipe and temperature retain distinct cooling and reheating histories', () => {
  const a = stock('medium'), b = stock('medium');
  for (const item of [a, b]) {
    run(item, 'heat', { target: 850 });
    assert.deepEqual(ids(item), ['gamma']);
  }
  run(a, 'slow');
  run(b, 'quench');
  assert.equal(a.thermal.temperature, b.thermal.temperature);
  assert.deepEqual(ids(a), ['proeutectoid-ferrite', 'pearlite']);
  assert.deepEqual(ids(b), ['martensite']);
  const hard = resistance(b);
  assert.ok(hard > resistance(a));
  assert.throws(() => startThermal(a, 'temper'));
  run(b, 'temper', { target: 500 });
  assert.equal(b.thermal.temperature, 20);
  assert.deepEqual(ids(b), ['tempered']);
  assert.ok(hard > resistance(b) && resistance(b) > resistance(a));
  run(b, 'heat', { target: 850 });
  run(b, 'slow');
  assert.deepEqual(ids(a), ids(b));
  assert.equal(resistance(a), resistance(b));
  run(a, 'heat', { target: 500 });
  run(a, 'quench');
  assert.deepEqual(ids(a), ['proeutectoid-ferrite', 'pearlite']);
  const outside = stock('high');
  run(outside, 'heat', { target: 925 });
  run(outside, 'quench');
  assert.deepEqual(ids(outside), ['unresolved']);
});

test('pure elements melt with their own plateau; copper and aluminium stay idle until acted on', () => {
  for (const id of ['copper', 'aluminium']) {
    const item = stock(id);
    assert.equal(stepThermal(item), false);
    assert.deepEqual(ids(item), [id]);
    const melting = presets.find(p => p.id === id).meltingPoint;
    applyColdWork(item, 0.4);
    item.marks.push({ depth: 0.1 });
    startThermal(item, 'heat', { target: melting + 35.123 });
    let observedCoexistence = false;
    for (let step = 0; item.thermal.process; step++) {
      assert.ok(step < 100);
      stepThermal(item);
      validateThermal(item);
      if (item.thermal.solidFraction > 0 && item.thermal.solidFraction < 1) {
        assert.equal(item.thermal.temperature, melting);
        assert.deepEqual(ids(item), [id, 'liquid']);
        assert.equal(item.marks.length, 1);
        observedCoexistence = true;
      }
    }
    assert.ok(observedCoexistence);
    assert.equal(item.thermal.coldWork, 0);
    assert.deepEqual(ids(item), ['liquid']);
    run(item, 'quench');
    assert.deepEqual(ids(item), [id]);
    assert.equal(item.thermal.nuclei, null);
    assert.equal(item.marks.length, 0);
    assert.throws(() => startThermal(item, 'temper'));
  }
});

test('pure-iron annealing relieves prior work without changing geometry or inventing steel products', () => {
  const iron = stock('iron');
  applyColdWork(iron, 0.8);
  iron.marks.push({ depth: 0.2 });
  const worked = resistance(iron);
  run(iron, 'heat', { target: 770 });
  assert.deepEqual(ids(iron), ['alpha']);
  run(iron, 'slow');
  assert.ok(resistance(iron) < worked);
  assert.deepEqual(iron.marks, [{ depth: 0.2 }]);
  run(iron, 'heat', { target: 1200 });
  assert.deepEqual(ids(iron), ['gamma']);
  run(iron, 'heat', { target: 1500 });
  assert.deepEqual(ids(iron), ['delta']);
  run(iron, 'quench');
  assert.deepEqual(ids(iron), ['alpha']);
});

test('pure-iron solidification resumes from the item melt temperature and round-trips mid-growth', () => {
  const iron = stock('iron');
  run(iron, 'heat', { target: 1561 });
  const opts = { cooling: 1.5, nucleation: 'homogeneous', treatment: 'inoculation' };
  const meltSeed = iron.thermal.grainSeed;
  const solver = simulateCooling({ ...opts, seed: meltSeed });
  startThermal(iron, 'slow', opts);
  assert.equal(iron.thermal.temperature, 1561);
  for (let n = 0; !(iron.thermal.solidFraction > 0 && iron.thermal.solidFraction < 1); n++) {
    assert.ok(n < 100);
    stepThermal(iron);
    validateThermal(iron);
  }
  const copy = JSON.parse(JSON.stringify(iron));
  validateThermal(copy);
  finish(iron);
  finish(copy);
  assert.deepEqual(copy, iron);
  assert.equal(iron.thermal.lastSolidification.effectiveNucleation, 'heterogeneous');
  assert.equal(iron.thermal.nuclei, solver.stats.finalNuclei);
  assert.equal(iron.thermal.grainSize, solver.stats.characteristicGrainSize);
  assert.ok(iron.thermal.history.some(p => p.tau !== null && p.solidFraction < 1));
  run(iron, 'heat', { target: 1580 });
  assert.notEqual(iron.thermal.grainSeed, meltSeed);
  assert.equal(iron.thermal.grainSize, null);
  assert.equal(iron.thermal.nuclei, null);
  assert.deepEqual(ids(iron), ['liquid']);
});

test('imports reject invalid units, unbounded data and forged process or state; bad starts are atomic', () => {
  const item = stock('low'), saved = JSON.stringify(item);
  for (const opt of [{ target: NaN }, { target: 1601 }, { cooling: Infinity }, { treatment: 'magic' }]) {
    assert.throws(() => startThermal(item, 'heat', opt));
    assert.equal(JSON.stringify(item), saved);
  }
  for (const edit of [s => { s.solidFraction = -1; }, s => { s.temperature = 999; },
    s => { s.structure = 'martensite'; }, s => { s.process = {}; }, s => { s.nuclei = 1024; },
    s => { s.history = Array(193).fill(s.history[0]); }, s => { s.version = 'old'; }]) {
    const bad = JSON.parse(saved);
    edit(bad.thermal);
    assert.throws(() => validateThermal(bad));
  }
});

test('custom quenching window includes both endpoints and requires a prior single-gamma state', () => {
  for (const carbon of [0.3999, 0.4, 0.5, 0.5001]) {
    const item = stock('low', carbon);
    run(item, 'heat', { target: 850 });
    run(item, 'quench');
    assert.deepEqual(ids(item), [carbon >= 0.4 && carbon <= 0.5 ? 'martensite' : 'unresolved']);
  }
  for (const target of [750, 1600]) {
    const item = stock('high', 0.47);
    run(item, 'heat', { target });
    assert.ok(!ids(item).every(id => id === 'gamma'));
    run(item, 'quench');
    assert.deepEqual(ids(item), ['unresolved']);
    assert.throws(() => startThermal(item, 'temper'));
  }
  const forged = stock('medium');
  forged.thermal.structure = forged.thermal.history[0].structure = 'martensite';
  assert.throws(() => validateThermal(forged));
});

test('a cut through an off-centre impression conserves integrated mass and preserves quenched material on both faces', () => {
  const scene = freshScene(), cut = 0.46;
  const id = applyCommand(scene, 'create', { material: 'low', carbon: 0.47, size: [6, 2, 3],
    shape: 'block', position: [2, 3] });
  const parent = byId(scene, id), tool = scene.items.find(p => p.id !== id && p.kind === 'stock');
  run(parent, 'heat', { target: 850 });
  run(parent, 'quench');
  const initialMass = mass(scene, parent);
  applyCommand(scene, 'punch', { id: tool.id });
  applyCommand(scene, 'take', { id: tool.id });
  applyCommand(scene, 'strike', { id, u: 0.49, v: 0.13 });
  assert.ok(parent.marks[0].depth > 0 && parent.thermal.coldWork > 0);
  assert.ok(Math.abs(mass(scene, parent) - initialMass) < 1e-9);
  applyCommand(scene, 'cut', { id, fraction: cut });
  const restored = decodeScene(encodeScene(scene));
  const children = restored.items.filter(p => p.origin === id);
  assert.equal(children.length, 2);
  const [left, right] = children;
  for (const child of children) {
    assert.deepEqual(child.thermal, parent.thermal);
    assert.deepEqual(child.recipe, parent.recipe);
    assert.deepEqual(ids(child), ['martensite']);
    assert.equal(child.marks.length, 1);
  }
  for (const v of [0, 0.13, 0.25, 0.5, 1]) {
    const expected = surfaceOffset(parent, cut, v);
    assert.ok(Math.abs(surfaceOffset(left, 1, v) - expected) < 1e-10);
    assert.ok(Math.abs(surfaceOffset(right, 0, v) - expected) < 1e-10);
  }
  const leftMass = mass(restored, left);
  assert.ok(Math.abs(leftMass - initialMass * cut) > 1e-4, '单件质量须计入分到其表面的压痕与隆起');
  assert.ok(Math.abs(leftMass + mass(restored, right) - initialMass) < 1e-9);
  // Independent midpoint quadrature over the parent face on the left of
  // the cut catches opposite-sign integration errors that cancel in the sum.
  const [length, height, width] = parent.size, cells = 160;
  let heights = 0;
  for (let i = 0; i < cells; i++) for (let j = 0; j < cells; j++)
    heights += height + surfaceOffset(parent, cut * (i + 0.5) / cells, (j + 0.5) / cells);
  const measured = heights / cells ** 2 * length * cut * width * density(parent.recipe);
  assert.ok(Math.abs(leftMass - measured) < 0.0002);
});
