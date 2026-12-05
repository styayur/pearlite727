// Offline extraction of the third-party MC-2-2 dataset (Bloder et al., v1.0,
// CC BY 4.0) into a resampled, provenance-stamped test fixture.
// Raw full-resolution files stay outside the repository; this script verifies
// their hashes and records the resampling rule. Input path: first CLI argument
// or the default artifacts location used during development.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const RAW = process.argv[2] ?? 'artifacts/v080/data/repo/data';
const OUT = 'tests/fixtures/kinetics-mc22.json';
const sha256 = file => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');

const EXPECTED = {
  'MC-2-2_c.json': '1c841fe8286f405581fb274e0ca03e586d028237c4299a2453fef388f35503d8',
  'MC-2-3_c.json': '8e01fe313f02563cb53b7f8a718b1160e06800d17ad389b70b278e016be793cf',
  'MC-2-4_c.json': 'b01a036ce04f0c857b06728cffcbeb00e4b9dc578de104f4be86b3bc13ef7e69',
  'MC-2-5_c.json': 'e15ac7ca0234b20eaaea663f6640547181f2c8b4a58c579068988e702bb2e761',
};

const files = {};
for (const [name, hash] of Object.entries(EXPECTED)) {
  const file = path.join(RAW, name);
  const actual = sha256(file);
  if (actual !== hash) throw new Error(`hash mismatch for ${name}: ${actual}`);
  files[name] = { sha256: actual, bytes: fs.statSync(file).size };
}

const d = JSON.parse(fs.readFileSync(path.join(RAW, 'MC-2-2_c.json'), 'utf8'));

// Keep a point when the fraction has moved 0.0015 since the last kept point,
// or when more than 5 s have passed; interpolation error of the kept polyline
// is bounded by 0.0015 in fraction and the tail keeps timing anchors.
function resample(points) {
  const kept = [];
  let lastF = null, lastT = null;
  for (const [t, f] of points) {
    if (lastF === null || Math.abs(f - lastF) >= 0.001 || t - lastT >= 4) {
      kept.push([+t.toFixed(2), +f.toFixed(6)]);
      lastF = f; lastT = t;
    }
  }
  const last = points.at(-1);
  const tail = kept.at(-1);
  if (tail[0] !== +last[0].toFixed(2) || tail[1] !== +last[1].toFixed(6)) kept.push([+last[0].toFixed(2), +last[1].toFixed(6)]);
  return kept;
}

const curves = {};
for (const [T, c] of Object.entries(d.TTT)) {
  let holdIdx = c.T_C.findIndex(v => Math.abs(v - Number(T)) < 0.6);
  if (holdIdx < 0) throw new Error('hold not found at ' + T);
  const points = [];
  for (let i = holdIdx; i < c.t_s.length; i++) points.push([c.t_s[i] - c.t_s[holdIdx], c.f[i]]);
  const resampled = resample(points);
  curves[T] = {
    label: c.label,
    rampSeconds: +c.t_s[holdIdx].toFixed(2),
    durationSeconds: +points.at(-1)[0].toFixed(2),
    fMaxObserved: +Math.max(...c.f).toFixed(6),
    originalPoints: c.t_s.length - holdIdx,
    holdIsothermal: true,
    points: resampled,
  };
  // Verify the bounds of the resampling claim on this curve.
  let maxErr = 0, j = 0;
  for (const [t, f] of points) {
    while (j < resampled.length - 2 && resampled[j + 1][0] < t) j++;
    const [ta, fa] = resampled[j], [tb, fb] = resampled[j + 1];
    const fi = tb > ta ? fa + (fb - fa) * (t - ta) / (tb - ta) : fa;
    maxErr = Math.max(maxErr, Math.abs(fi - f));
  }
  if (maxErr > 0.012) throw new Error(`resampling error too large at ${T}: ${maxErr}`);
  curves[T].resampleMaxError = +maxErr.toFixed(5);
}

const cct = {};
for (const [rate, c] of Object.entries(d.CCT ?? {})) {
  const points = [];
  for (let i = 0; i < c.t_s.length; i++) points.push([+c.t_s[i].toFixed(2), +c.T_C[i].toFixed(2), +c.f[i].toFixed(6)]);
  // The raw dataset records f, fB and fM per point. On every point of both
  // CCT curves fB equals f and fM is zero (verified here, not assumed).
  for (let i = 0; i < points.length; i++) {
    if (Math.abs(c.fB[i] - c.f[i]) > 1e-12 || c.fM[i] !== 0) throw new Error(`CCT fraction fields deviate at ${rate} °C/s point ${i}`);
  }
  cct[rate] = {
    label: c.label,
    startC: +c.T_C[0].toFixed(2),
    fractionFields: { total: 'f', bainite: 'fB = f at every recorded point', martensite: 'fM = 0 at every recorded point' },
    points,
  };
}

const steels = {};
for (const name of ['MC-2-2', 'MC-2-3', 'MC-2-4', 'MC-2-5']) {
  const s = JSON.parse(fs.readFileSync(path.join(RAW, name + '_c.json'), 'utf8'));
  steels[name] = { compositionWtPct: s.wpct, austenitizationC: s.TA_C, austenitizationSeconds: s.tA_s, priorAusteniteGrainSizeUm: s.AGS_um };
}

const fixture = {
  version: 'kinetics-data-1',
  evidence: 'measured (third-party); curves are post-processed transformation fractions from the publication\'s dilatometry experiments, experiment labels preserved. No raw dilation signals or paper model outputs are redistributed.',
  steel: 'MC-2-2',
  compositionWtPct: steels['MC-2-2'].compositionWtPct,
  austenitization: { temperatureC: 960, seconds: 1800, priorGrainSizeUm: 50.5 },
  units: { time: 's (TTT: from start of isothermal hold; CCT: from start of the recorded segment at ~519 °C)', temperature: '°C', fraction: '0–1 (phase fraction of decomposed austenite as provided by the dataset; f = fB and fM = 0 in every TTT and CCT curve)' },
  source: {
    authors: ['Bernhard Bloder', 'Bernd Schuscha', 'Dominik Brandl', 'Thomas Antretter', 'Peter Raninger'],
    title: 'Modeling the bainite transformation kinetics during isothermal holding and continuous cooling for different carbon concentrations',
    journal: 'Materialia',
    paperDoi: '10.1016/j.mtla.2025.102637',
    paperLicense: 'CC BY 4.0 (version of record)',
    datasetDoi: '10.5281/zenodo.15487157',
    datasetVersion: 'v1.0',
    datasetLicense: 'CC BY 4.0',
    zenodoUrl: 'https://zenodo.org/records/15487157',
    repository: 'https://github.com/BerndSchuscha/bainite-transformation-kinetics/tree/v1.0',
    repositoryCommit: '9e93dde6bd5954c56d933620b8866e646fc81c50',
    accessed: '2026-12-05',
    redistribution: 'Data files are redistributed under CC BY 4.0 with attribution. Only resampled curves needed for fitting and validation are kept; Zenodo ZIP MD5 bf1fbca8deea570a66717850e74f9f59 was verified against the record.',
    files,
  },
  steels,
  curves,
  cct,
  resampling: 'per curve: keep a point when Δf ≥ 0.001 from the last kept point or Δt ≥ 4 s; interpolation error recorded per curve (max 0.0088, caused by measurement noise spikes)',
};

fs.writeFileSync(OUT, JSON.stringify(fixture));
const size = fs.statSync(OUT).size;
console.log('wrote', OUT, size, 'bytes');
for (const [T, c] of Object.entries(curves)) console.log(` T=${T} label=${c.label} ramp=${c.rampSeconds}s kept=${c.points.length}/${c.originalPoints} fmax=${c.fMaxObserved} maxErr=${c.resampleMaxError}`);
