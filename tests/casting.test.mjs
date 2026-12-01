import test from 'node:test';
import assert from 'node:assert/strict';
import { castInMold, castingMolds } from '../dist/casting.js';
import { stockMass } from '../dist/contact.js';
import { density, startThermal, stepThermal } from '../dist/materials.js';
import { encodeScene, decodeScene } from '../dist/storage.js';
import { applyCommand, byId, freshScene } from '../dist/workshop.js';

function finish(item) {
  for (let i = 0; i < 1000 && item.thermal.process; ++i) stepThermal(item);
  assert.equal(item.thermal.process, null);
}

test('a cut through a dent pours its integrated mass into a fixed mold and resumes cooling after reload', () => {
  const scene = freshScene();
  applyCommand(scene, 'punch', {id:'p3'});
  applyCommand(scene, 'take', {id:'p3'});
  applyCommand(scene, 'strike', {id:'p2', u:.49, v:.13});
  const id = applyCommand(scene, 'cut', {id:'p2', fraction:.46});
  const piece = byId(scene, id);
  const grams = stockMass(piece), priorSeed = piece.thermal.grainSeed;
  assert.ok(Math.abs(grams - piece.size.reduce((a,b) => a*b) * density(piece.recipe)) > 1e-6);
  assert.ok(piece.marks.length && piece.thermal.coldWork > 0);
  startThermal(piece, 'heat', {target:1150});
  finish(piece);
  assert.deepEqual(piece.marks, []);
  assert.equal(piece.thermal.coldWork, 0);
  assert.equal(piece.domain, undefined);
  assert.ok(Math.abs(stockMass(piece) - grams) < 1e-9);
  const priorRows = structuredClone(piece.thermal.history), priorLog = structuredClone(piece.history);
  const priorCount = scene.items.length;
  assert.equal(castInMold(piece, 'rod'), id);
  assert.equal(scene.items.length, priorCount);
  assert.deepEqual(piece.thermal.history, priorRows);
  assert.deepEqual(piece.history.slice(0,-1), priorLog);
  assert.equal(piece.history.at(-1).action, '浇铸');
  assert.equal(piece.origin, 'p2');
  assert.equal(piece.thermal.coldWork, 0);
  assert.notEqual(piece.thermal.grainSeed, priorSeed);
  assert.equal(piece.domain, undefined);
  assert.deepEqual(piece.marks, []);
  assert.equal(piece.size[0], castingMolds.rod.length);
  assert.equal(piece.size[2], castingMolds.rod.width);
  assert.ok(Math.abs(stockMass(piece) - grams) < 1e-9);
  assert.equal(piece.thermal.solidFraction, 0);
  assert.throws(() => castInMold(piece, 'block'));
  const restored = byId(decodeScene(encodeScene(scene)), id);
  finish(restored);
  finish(piece);
  assert.deepEqual(restored, piece);
  assert.equal(piece.thermal.solidFraction, 1);
  assert.equal(piece.thermal.temperature, 20);
  assert.equal(piece.recipe.id, 'copper');
  assert.deepEqual(piece.marks, []);
});

test('ordinary pure iron remelting resets the previous grain field at melt completion and cools without casting', () => {
  const scene = freshScene();
  const id = applyCommand(scene, 'create', {material:'iron', shape:'block', position:[0,0]});
  const piece = byId(scene, id);
  startThermal(piece, 'heat', {target:1580});
  finish(piece);
  startThermal(piece, 'slow');
  finish(piece);
  assert.ok(piece.thermal.lastSolidification.nuclei > 0);
  const prior = piece.thermal.grainSeed;
  startThermal(piece, 'heat', {target:1580});
  finish(piece);
  assert.equal(piece.thermal.lastSolidification, null);
  assert.equal(piece.thermal.grainSize, null);
  assert.equal(piece.thermal.nuclei, null);
  assert.notEqual(piece.thermal.grainSeed, prior);
  startThermal(piece, 'slow');
  finish(piece);
  assert.equal(piece.thermal.lastSolidification.seed, piece.thermal.grainSeed);
  assert.deepEqual(byId(decodeScene(encodeScene(scene)), id), piece);
});

test('invalid pours reject the whole batch before changing geometry, history or heat process', () => {
  const scene = freshScene(), item = byId(scene, 'p2');
  const reject = (mold, message) => {
    const before = structuredClone(item);
    assert.throws(() => castInMold(item, mold), message);
    assert.deepEqual(item, before);
  };
  reject('block', /熔清/);
  startThermal(item, 'heat', {target:1300});
  while (item.thermal.solidFraction === 1) stepThermal(item);
  reject('block', /熔清/);
  while (item.thermal.solidFraction > 0) stepThermal(item);
  reject('block', /过程结束/);
  finish(item);
  reject('__proto__', /模具/);
  item.size = [10, 10, 10];
  reject('sheet', /超过/);
  item.size = [1, 1, 1];
  reject('rod', /不足/);
  item.stored = true;
  reject('rod', /独立/);
  item.stored = false;
  item.parent = 'p9';
  reject('rod', /独立/);
});

test('a fully molten custom steel punch fills the cavity to capacity and cools as stock of the same composition', () => {
  const scene = freshScene();
  const id = applyCommand(scene, 'create', {material:'low', carbon:.47, shape:'block', size:[5, 4, 3], position:[0,0]});
  const item = byId(scene, id);
  applyCommand(scene, 'punch', {id});
  const recipe = structuredClone(item.recipe);
  startThermal(item, 'heat', {target:1600});
  finish(item);
  castInMold(item, 'rod');
  assert.ok(Math.abs(item.size[1] - castingMolds.rod.depth) < 1e-12);
  assert.equal(item.kind, 'stock');
  assert.equal(item.name, recipe.name);
  assert.deepEqual(item.recipe, recipe);
  assert.equal(item.thermal.solidFraction, 0);
  finish(item);
  assert.equal(item.thermal.structure, 'slow-cooled');
  assert.equal(item.thermal.solidFraction, 1);
});
