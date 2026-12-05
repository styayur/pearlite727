// v0.8.1 bounded kinetics research, stage 2: one-shot final validation on the
// two measured CCT curves (1.0 and 0.5 °C/s). These curves were never used by
// any fitting, family selection or threshold choice in stage 1. The ODE is
// integrated along each curve's MEASURED temperature profile from the measured
// initial fraction; predicted and measured transformation trajectories are
// compared point-by-point.
//
// Frozen gates (declared with the stage-1 protocol, before this run):
//   per CCT curve: full-path MAE <= 0.05, plateau error <= 0.05,
//   onset t02 absolute error <= 10 s, t50 relative error <= 20%.
//   Simple baseline: constant p = measured initial fraction (no change).
// calibrated-model additionally requires the stage-1 interior-CV gate:
//   held 450 and 475 each MAE <= 0.05 and better than the nearest-neighbor
//   baseline (0.0981 / 0.1556).
//
// Run ONCE after stage 1: node tools/kinetics-research/v081/validate-cct.mjs
import fs from 'node:fs';
const fixture = JSON.parse(fs.readFileSync('tests/fixtures/kinetics-mc22.json', 'utf8'));
const fit = JSON.parse(fs.readFileSync('tools/kinetics-research/v081/results/fit.json', 'utf8'));

const sig = x => 1 / (1 + Math.exp(-x));
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
function unpack(theta) {
  const [b0, b1, b2, d0, d1, d2, Tc, w] = theta;
  const m = theta.length > 8 ? clamp(theta[8], 0, 2) : 0;
  const p0 = theta.length > 8 ? Math.exp(clamp(theta[9], -9.9, -2.3)) : 0;
  return {
    m, p0,
    Tc: clamp(Tc, 480, 535), w: Math.max(0.5, w),
    k: T => Math.exp(b0 + b1 * (T - 475) + b2 * sig((T - clamp(Tc, 480, 535)) / Math.max(0.5, w))),
    F: T => clamp(d0 + d1 * (T - 475) + d2 * sig((T - clamp(Tc, 480, 535)) / Math.max(0.5, w)), 0.001, 1),
  };
}
function dpdt(p, T, u) { return u.k(T) * Math.max(u.F(T) - p, 0) * Math.pow(p + u.p0, u.m); }

function predictCct(path, u) {
  // path: [[t, T, f], ...] measured. T(t) linear between samples.
  const Tfun = t => {
    let lo = 0, hi = path.length - 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (path[mid][0] <= t) lo = mid; else hi = mid; }
    const [t0, T0] = path[lo], [t1, T1] = path[hi];
    return t1 > t0 ? T0 + (T1 - T0) * (t - t0) / (t1 - t0) : T0;
  };
  const times = path.map(p => p[0]);
  const out = [];
  let t = 0, p = path[0][2];
  const DT = 0.25;
  for (const tEnd of times) {
    while (t < tEnd - 1e-12) {
      const h = Math.min(DT, tEnd - t);
      const k1 = dpdt(p, Tfun(t), u);
      const k2 = dpdt(p + h / 2 * k1, Tfun(t + h / 2), u);
      const k3 = dpdt(p + h / 2 * k2, Tfun(t + h / 2), u);
      const k4 = dpdt(p + h * k3, Tfun(t + h), u);
      p = Math.min(1, p + h / 6 * (k1 + 2 * k2 + 2 * k3 + k4));
      t += h;
    }
    out.push(p);
  }
  return out;
}

const fam = fit.selected;
const theta = fit.families[fam].final.theta;
const u = unpack(theta);
const report = { family: fam, theta, cct: {} };
let passAll = true;
for (const [rate, c] of Object.entries(fixture.cct)) {
  const path = c.points;
  const pred = predictCct(path, u);
  let mae = 0, maxd = 0;
  for (let i = 0; i < path.length; i++) { const d = Math.abs(pred[i] - path[i][2]); mae += d; maxd = Math.max(maxd, d); }
  mae /= path.length;
  const fEnd = path.at(-1)[2];
  const timeTo = (arr, fT) => { for (let i = 0; i < arr.length; i++) if (arr[i] >= fT) return path[i][0]; return null; };
  const fArr = path.map(p => p[2]);
  const t02m = timeTo(fArr, 0.02), t02p = timeTo(pred, 0.02);
  const t50m = timeTo(fArr, fEnd / 2), t50p = timeTo(pred, fEnd / 2);
  const plateauErr = Math.abs(pred.at(-1) - fEnd);
  let baseMae = 0;
  for (const p of path) baseMae += Math.abs(path[0][2] - p[2]);
  baseMae /= path.length;
  const t02err = t02p === null || t02m === null ? null : t02p - t02m;
  const t50rel = t50p === null || t50m === null ? null : (t50p - t50m) / t50m;
  const gate = mae <= 0.05 && plateauErr <= 0.05 && t02err !== null && Math.abs(t02err) <= 10
    && t50rel !== null && Math.abs(t50rel) <= 0.2;
  passAll = passAll && gate;
  report.cct[rate] = { points: path.length, mae, maxDev: maxd, plateauErr, fEndMeasured: fEnd, fEndPredicted: pred.at(-1),
    t02Measured: t02m, t02Predicted: t02p, t02Error: t02err, t50Measured: t50m, t50Predicted: t50p, t50RelError: t50rel,
    baselineConstantMae: baseMae, gatePass: gate };
  console.log(`CCT ${rate} °C/s: MAE=${mae.toFixed(4)} max=${maxd.toFixed(4)} plateau ${fEnd.toFixed(3)}→${pred.at(-1).toFixed(3)} t02 ${t02m}→${t02p} t50 ${t50m}→${t50p} baseline(const)=${baseMae.toFixed(4)} gate=${gate ? 'PASS' : 'FAIL'}`);
}
const cv = fit.families[fam].interiorCV;
const cvGate = cv[450].mae <= 0.05 && cv[450].mae < 0.0981 && cv[475].mae <= 0.05 && cv[475].mae < 0.1556;
report.interiorCvGate = { held450Mae: cv[450].mae, held475Mae: cv[475].mae, gatePass: cvGate };
report.verdict = cvGate && passAll ? 'calibrated-model candidate' : 'gate failed: reference-only';
console.log(`interior-CV gate: ${cvGate ? 'PASS' : 'FAIL'} (450: ${cv[450].mae.toFixed(4)}, 475: ${cv[475].mae.toFixed(4)})`);
console.log('verdict:', report.verdict);
fs.writeFileSync('tools/kinetics-research/v081/results/cct-validation.json', JSON.stringify(report, null, 1));
