import test from 'node:test';
import assert from 'node:assert/strict';
import { CONST, PHASES, equilibrium, slowCooled, pureIronState, reactions } from '../dist/science.js';

const almost = (actual, expected, tolerance = 1e-10) => assert.ok(Math.abs(actual - expected) < tolerance, `${actual} != ${expected}`);
const part = (result, id) => result.phases.find(p => p.id === id)?.fraction ?? 0;

test('eutectoid steel separates 100% pearlite from its two constituent phases', () => {
  const r = slowCooled(0.76);
  assert.equal(r.pearliteFraction, 1);
  almost(part(r, 'alpha'), 0.8889891696750903);
  almost(part(r, 'cementite'), 0.11101083032490976);
  assert.equal(PHASES.pearlite, undefined, 'pearlite must not become an independent phase');
  assert.equal(r.temperatureSide, 'just-below');
});

test('0.40 wt%C gives a different microconstituent fraction and phase fraction', () => {
  const r = slowCooled(0.40);
  almost(r.pearliteFraction, 0.5121951219512195);
  almost(r.proeutectoidFerriteFraction, 0.4878048780487805);
  almost(part(r, 'alpha'), 0.9431407942238267);
  almost(part(r, 'cementite'), 0.05685920577617329);
});

test('1.20 wt%C includes proeutectoid cementite', () => {
  const r = slowCooled(1.20);
  almost(r.pearliteFraction, 0.9255499153976311);
  almost(r.proeutectoidCementiteFraction, 0.07445008460236885);
  almost(part(r, 'cementite'), 0.17719614921780988);
});

test('eutectic composition just below 1147°C obeys phase mass balance', () => {
  const r = equilibrium(4.30, 1147 - 1e-6);
  almost(part(r, 'gamma'), 0.52317880794702, 1e-8);
  almost(part(r, 'cementite'), 0.4768211920529801, 1e-8);
});

test('exact three-phase temperatures do not invent a uniquely determined fraction', () => {
  for (const [c, t] of [[0.76, 727], [0.4, 727], [4.3, 1147], [3, 1147], [0.16, 1493]]) {
    const r = equilibrium(c, t);
    assert.equal(r.invariant, true);
    assert.equal(r.fractionsIndeterminate, true);
    assert.equal(r.phases.length, 3);
    assert.ok(r.phases.every(p => p.fraction === null));
  }
  assert.equal(equilibrium(0.022, 727).phases.length, 1, 'outer endpoint is single ferrite');
  assert.equal(equilibrium(6.67, 1147).phases.length, 1, 'outer endpoint is single cementite');
});

test('pure-iron sequence and Curie transition retain the proper crystal lattice', () => {
  assert.equal(pureIronState(1600).id, 'liquid');
  assert.equal(pureIronState(1500).id, 'delta');
  assert.equal(pureIronState(1000).id, 'gamma');
  assert.equal(pureIronState(800).id, 'alpha');
  assert.equal(pureIronState(20).id, 'alpha');
  assert.equal(pureIronState(770).lattice, 'BCC');
  assert.equal(pureIronState(770).magnetic, '居里转变');
  for (const t of [912, 1394, 1538]) assert.equal(pureIronState(t).id, 'transition');
});

test('representative high-temperature fields are explicitly present', () => {
  assert.equal(equilibrium(0.02, 1450).regionId, 'delta');
  assert.equal(equilibrium(0.07, 1450).regionId, 'delta+gamma');
  assert.equal(equilibrium(1.5, 1400).regionId, 'gamma+liquid');
  assert.equal(equilibrium(0.15, 1510).regionId, 'delta+liquid');
  assert.equal(equilibrium(0.4, 900).regionId, 'gamma');
  assert.equal(equilibrium(0.4, 800).regionId, 'alpha+gamma');
});

test('every supported, determinate sample conserves total mass and carbon', () => {
  const carbon = [0, 0.005, 0.008, 0.022, 0.05, 0.09, 0.16, 0.40, 0.53, 0.76, 1.2, 2.14, 3, 4.3, 5, 6.67];
  const temperatures = [20, 300, 726.999, 727, 727.001, 770, 800, 900, 912, 1000, 1146.999, 1147, 1147.001, 1200, 1394, 1400, 1450, 1492.999, 1493, 1493.001, 1510, 1538, 1600];
  let checked = 0;
  for (const c of carbon) for (const t of temperatures) {
    const r = equilibrium(c, t);
    if (!r.supported || r.fractionsIndeterminate) continue;
    assert.ok(r.phases.length > 0, `${c}, ${t}`);
    assert.ok(r.phases.every(p => p.fraction >= 0 && p.fraction <= 1 && Number.isFinite(p.carbon)), `${c}, ${t}`);
    almost(r.phases.reduce((s, p) => s + p.fraction, 0), 1);
    almost(r.phases.reduce((s, p) => s + p.fraction * p.carbon, 0), c);
    checked++;
  }
  assert.ok(checked > 250);
});

test('microconstituent bookkeeping also conserves phase mass and carbon', () => {
  for (const c of [0, 0.01, 0.022, 0.1, 0.4, 0.76, 1.2, 2.14]) {
    const r = slowCooled(c);
    almost(r.constituents.reduce((s, p) => s + p.fraction, 0), 1);
    almost(r.phases.reduce((s, p) => s + p.fraction, 0), 1);
    almost(r.phases.reduce((s, p) => s + p.fraction * p.carbon, 0), c);
  }
});

test('unsupported regions and invalid inputs remain explicit and contain no NaN', () => {
  for (const [c, t] of [[-1, 800], [7, 800], [0.4, -20], [NaN, 800], [0.4, Infinity], [5, 1601]]) {
    const r = equilibrium(c, t);
    assert.equal(r.supported, false);
    assert.deepEqual(r.phases, []);
    assert.equal(r.approximate, true);
  }
  assert.equal(slowCooled(3).supported, false);
  assert.deepEqual(slowCooled(3).constituents, []);
  assert.equal(equilibrium(5, 800).supported, true, 'low-temperature high-carbon phase field is covered');
  assert.equal(equilibrium(5, 1200).regionId, 'liquid');
  assert.equal(equilibrium(5, 1600).regionId, 'liquid');
  assert.equal(slowCooled(NaN).supported, false);
});

test('reaction metadata retains source URLs and separates parent/product compositions', () => {
  assert.equal(reactions.length, 3);
  const p = reactions.find(r => r.id === 'peritectic');
  assert.equal(p.carbon, CONST.C_GAMMA_PERITECTIC);
  assert.deepEqual(p.reactants.map(r => r.carbon), [0.53, 0.09]);
  assert.ok(reactions.every(r => r.sourceUrls.every(u => u.startsWith('https://'))));
});
