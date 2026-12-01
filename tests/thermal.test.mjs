import test from 'node:test';
import assert from 'node:assert/strict';
import { simulateCooling, coolingSweep } from '../dist/thermal.js';

test('heat removed equals sensible heat loss plus latent heat at every step', () => {
  for (const cooling of [0.25, 1, 4]) {
    for (const nucleation of ['heterogeneous', 'homogeneous']) {
      const result = simulateCooling({ cooling, nucleation, seed: 727 });
      const e = result.stats.energy;
      assert.ok(Math.abs(e.residual) < 1e-7, JSON.stringify({ cooling, nucleation, e }));
      assert.ok(e.maxResidual < 1e-7);
      assert.ok(Math.abs(e.heatRemoved - (-e.sensibleHeatChange + e.latentHeatReleased)) < 1e-7);
      assert.equal(result.stats.completed, true);
      assert.equal(result.stats.finalSolidFraction, 1);
    }
  }
});

test('sample times and solid fraction are ordered and bounded', () => {
  const result = simulateCooling({ cooling: 1.5, seed: 42, treatment: 'inoculation' });
  assert.ok(result.samples.length >= 200 && result.samples.length <= 500);
  let lastT = -1, lastSolid = 0, lastNuclei = 0;
  for (const sample of result.samples) {
    assert.ok(Number.isFinite(sample.T));
    assert.ok(sample.t > lastT);
    assert.ok(sample.solidFraction >= 0 && sample.solidFraction <= 1);
    assert.ok(sample.solidFraction >= lastSolid);
    assert.ok(Number.isInteger(sample.nuclei) && sample.nuclei >= lastNuclei);
    lastT = sample.t;
    lastSolid = sample.solidFraction;
    lastNuclei = sample.nuclei;
  }
  assert.equal(result.samples[0].solidFraction, 0);
  assert.equal(result.samples.at(-1).solidFraction, 1);
});

test('identical inputs reproduce the experiment without global random state', () => {
  const options = { cooling: 2, nucleation: 'homogeneous', seed: 19 };
  assert.deepEqual(simulateCooling(options), simulateCooling(options));
  assert.notEqual(simulateCooling({ ...options, seed: 20 }).stats.nucleationTemperature,
    simulateCooling(options).stats.nucleationTemperature);
});

test('undercooling precedes solidification and released heat can cause recalescence', () => {
  const homogeneous = simulateCooling({ nucleation: 'homogeneous' });
  const heterogeneous = simulateCooling({ nucleation: 'heterogeneous' });
  assert.ok(homogeneous.stats.nucleationTemperature < 1538);
  assert.ok(homogeneous.stats.undercooling > heterogeneous.stats.undercooling);
  assert.ok(homogeneous.stats.recalescence > 20);
  assert.ok(homogeneous.samples.some((sample, i, samples) =>
    i > 0 && sample.T > samples[i - 1].T && sample.solidFraction > samples[i - 1].solidFraction));
});

test('unmodelled treatments preserve baseline physics and declare their status', () => {
  const baseline = simulateCooling({ seed: 11 });
  for (const treatment of ['vibration', 'ultrasound', 'em']) {
    const result = simulateCooling({ seed: 11, treatment });
    assert.equal(result.treatmentApplied, false);
    assert.deepEqual(result.samples, baseline.samples);
    assert.deepEqual(result.stats, baseline.stats);
    assert.ok(result.notes.some(note => note.includes('未添加设备效果增益')));
  }
  const inoculated = simulateCooling({ nucleation: 'homogeneous', treatment: 'inoculation' });
  assert.equal(inoculated.inputs.effectiveNucleation, 'heterogeneous');
  assert.equal(inoculated.modelLevel, 'illustrative');
  assert.match(inoculated.units.characteristicGrainSize, /非μm/);
});

test('sweep preserves model identity and changes heat transfer, not a forced cooling slope', () => {
  const sweep = coolingSweep({ coolingValues: [0.5, 1, 2], seed: 727 });
  assert.equal(sweep.length, 3);
  assert.ok(sweep.every(point => point.modelLevel === 'illustrative'));
  assert.ok(sweep[0].completeSolidificationTime > sweep[2].completeSolidificationTime);
  const result = simulateCooling({ cooling: 1 });
  const coolingSlopes = result.samples.slice(1).map((s, i) =>
    (s.T - result.samples[i].T) / (s.t - result.samples[i].t));
  assert.ok(Math.max(...coolingSlopes) - Math.min(...coolingSlopes) > 1);
  assert.throws(() => simulateCooling({ cooling: 0 }), /cooling/);
  assert.throws(() => simulateCooling({ nucleation: 'anything' }), /nucleation/);
});
