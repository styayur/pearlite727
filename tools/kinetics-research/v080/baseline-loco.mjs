// v0.8.0 offline nearest-neighbor baseline LOCO (historical rehost, logic
// unchanged). Input: tracked fixture resample. Output: results/baseline-loco.json.
// Run from the repository root: node tools/kinetics-research/v080/baseline-loco.mjs
import fs from 'node:fs';
const fixture = JSON.parse(fs.readFileSync('tests/fixtures/kinetics-mc22.json', 'utf8'));
const curves = {};
for (const [T, c] of Object.entries(fixture.curves)) curves[T] = c.points;
const temps = Object.keys(curves).map(Number).filter(T => T !== 540).sort((a, b) => a - b);
// Nearest-measured-temperature neighbor baseline: predict held curve with the
// measured curve at the nearest other temperature (no fitting, no leakage).
const out = {};
for (const held of temps) {
  const others = temps.filter(t => t !== held);
  const near = others.reduce((best, t) => Math.abs(t - held) < Math.abs(best - held) ? t : best, others[0]);
  const pts = curves[held];
  let mae = 0, maxd = 0;
  const last = curves[near].at(-1);
  for (const [t, f] of pts) {
    // neighbor curve evaluated at same hold-relative time; clamped to its end value
    let g;
    const src = curves[near];
    if (t <= src[0][0]) g = 0;
    else if (t >= src.at(-1)[0]) g = src.at(-1)[1];
    else {
      let i = 1; while (src[i][0] < t) i++;
      const [t0, f0] = src[i - 1], [t1, f1] = src[i];
      g = f0 + (f1 - f0) * (t - t0) / (t1 - t0);
    }
    const d = Math.abs(g - f); mae += d; maxd = Math.max(maxd, d);
  }
  out[held] = { neighbor: near, mae: mae / pts.length, maxDev: maxd };
  console.log(`baseline held T=${held} via T=${near}: MAE=${(mae / pts.length).toFixed(4)} max=${maxd.toFixed(4)}`);
}
fs.writeFileSync('tools/kinetics-research/v080/results/baseline-loco.json', JSON.stringify(out, null, 1));
