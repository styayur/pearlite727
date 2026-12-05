// v0.8.1 bounded kinetics research, stage 1: fit two path-capable ODE families
// on the six isothermal MC-2-2 curves (tracked fixture resample) and run
// interior-CV + full-LOCO. Family selection rule (frozen before any run):
// the family with lower mean interior-CV MAE on held 450/475 advances to the
// one-shot CCT transfer validation in validate-cct.mjs. The two CCT curves are
// NEVER used in this script.
//
// Families (autonomous ODE, integrable along arbitrary measured T(t)):
//   F1: dp/dt = k(T) * (F(T) - p)                       [first-order relaxation]
//   F2: dp/dt = k(T) * (F(T) - p) * (p + p0)^m          [autocatalytic, m in [0,2]]
//   k(T) = exp(b0 + b1*(T-475) + b2*sig((T-Tc)/w))
//   F(T) = clamp(d0 + d1*(T-475) + d2*sig((T-Tc)/w), 0.001, 1)
// No reversal: max(F(T)-p, 0). RK4, max step 0.25 s.
//
// Run from the repository root: node tools/kinetics-research/v081/fit-f1f2.mjs
import fs from 'node:fs';
const fixture = JSON.parse(fs.readFileSync('tests/fixtures/kinetics-mc22.json', 'utf8'));
const curves = {};
for (const [T, c] of Object.entries(fixture.curves)) curves[T] = c.points;
const temps = [425, 450, 475, 500, 525, 530];

function nelderMead(f, x0, iters = 4000, tol = 1e-12) {
  const n = x0.length;
  const scale = x0.map(v => Math.abs(v) * 0.2 || 0.2);
  let pts = [x0, ...scale.map((s, i) => x0.map((v, j) => (j === i ? v + s : v)))];
  let vals = pts.map(f);
  for (let k = 0; k < iters; k++) {
    const order = vals.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0]);
    pts = order.map(([, i]) => pts[i]); vals = order.map(([v]) => v);
    const centroid = x0.map((_, j) => pts.slice(0, n).reduce((s, p) => s + p[j], 0) / n);
    const xr = centroid.map((c, j) => c + (c - pts[n][j]));
    const fr = f(xr);
    if (fr < vals[0]) {
      const xe = centroid.map((c, j) => c + 2 * (c - pts[n][j]));
      const fe = f(xe);
      if (fe < fr) { pts[n] = xe; vals[n] = fe; } else { pts[n] = xr; vals[n] = fr; }
    } else if (fr < vals[n - 1]) { pts[n] = xr; vals[n] = fr; }
    else {
      const xc = centroid.map((c, j) => c + 0.5 * (pts[n][j] - c));
      const fc = f(xc);
      if (fc < vals[n]) { pts[n] = xc; vals[n] = fc; }
      else { for (let i = 1; i <= n; i++) { pts[i] = pts[0].map((v, j) => v + 0.5 * (pts[i][j] - v)); vals[i] = f(pts[i]); } }
    }
    if (Math.max(...vals) - Math.min(...vals) < tol) break;
  }
  const best = vals.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0])[0];
  return { x: pts[best[1]], fx: best[0] };
}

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

// Integrate the ODE and return the predicted fraction at each of times[].
// T(t) is T constant (isothermal) or linearly interpolated from a measured
// path given as [t, T] pairs.
function predict(times, u, Tfun, pInit = 0) {
  const out = [];
  let t = 0, p = pInit;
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
const isoT = T => () => T;
function stride(pts) { return pts.filter((_, i) => i % 2 === 0); }

function cost(theta, trainTs, isF2) {
  const u = unpack(isF2 ? theta : theta.slice(0, 8));
  let s = 0;
  for (const T of trainTs) {
    const pts = stride(curves[T]);
    const ts = pts.map(p => p[0]);
    const pred = predict(ts, u, isoT(T));
    let cs = 0;
    for (let i = 0; i < pts.length; i++) { const d = pred[i] - pts[i][1]; cs += d * d; }
    s += cs / pts.length;
  }
  return s;
}

function evalOn(T, theta, isF2) {
  const u = unpack(isF2 ? theta : theta.slice(0, 8));
  const pts = curves[T];
  const pred = predict(pts.map(p => p[0]), u, isoT(T));
  let mae = 0, maxd = 0;
  for (let i = 0; i < pts.length; i++) { const d = Math.abs(pred[i] - pts[i][1]); mae += d; maxd = Math.max(maxd, d); }
  const fEnd = pts.at(-1)[1], fmaxMeas = Math.max(...pts.map(p => p[1]));
  const timeToM = (fT, f) => { for (let i = 0; i < pts.length; i++) if (pts[i][1] >= fT) return pts[i][0]; return null; };
  const timeToP = (fT, f) => { for (let i = 0; i < pts.length; i++) if (pred[i] >= fT) return pts[i][0]; return null; };
  return { mae: mae / pts.length, maxDev: maxd,
    plateauErr: Math.abs(pred.at(-1) - fEnd),
    t02Measured: timeToM(0.02, fmaxMeas), t02Predicted: timeToP(0.02, fmaxMeas),
    t50Measured: timeToM(fmaxMeas / 2, fmaxMeas), t50Predicted: timeToP(fmaxMeas / 2, fmaxMeas) };
}

const starts = {
  F1: [
    [-2.5, -0.012, -1.5, 0.63, -0.005, -0.5, 512, 10],
    [-3.0, -0.008, -2.0, 0.60, -0.004, -0.4, 515, 12],
  ],
  F2: [
    [-2.5, -0.012, -1.5, 0.63, -0.005, -0.5, 512, 10, 0.5, -7],
    [-3.0, -0.008, -2.0, 0.60, -0.004, -0.4, 515, 12, 1.2, -4],
  ],
};
function fitFamily(fam, trainTs) {
  const isF2 = fam === 'F2';
  let best = null;
  for (const start of starts[fam]) {
    const r = nelderMead(x => cost(x, trainTs, isF2), start, 5000);
    if (!best || r.fx < best.fx) best = r;
  }
  return best;
}

const report = { protocol: 'v081-rc1 (frozen 2026-12-05 before any F1/F2 run): train = six isothermal fixture curves; '
  + 'family selection = lower mean interior-CV MAE on held 450/475; full LOCO reported for the record only; '
  + 'CCT curves reserved for one-shot final validation in validate-cct.mjs', families: {} };

for (const fam of ['F1', 'F2']) {
  const isF2 = fam === 'F2';
  const famReport = { interiorCV: {}, loco: {} };
  for (const held of [450, 475]) {
    const trainTs = temps.filter(t => t !== held);
    const r = fitFamily(fam, trainTs);
    const m = evalOn(held, r.x, isF2);
    famReport.interiorCV[held] = { ...m, theta: r.x, cost: r.fx };
    console.log(`${fam} interior-CV held ${held}: MAE=${m.mae.toFixed(4)} max=${m.maxDev.toFixed(4)} plateau=${m.plateauErr.toFixed(4)} t02 ${m.t02Measured}→${m.t02Predicted} t50 ${m.t50Measured}→${m.t50Predicted}`);
  }
  for (const held of temps) {
    const trainTs = temps.filter(t => t !== held);
    const r = fitFamily(fam, trainTs);
    const m = evalOn(held, r.x, isF2);
    famReport.loco[held] = { ...m, theta: r.x, cost: r.fx };
    console.log(`${fam} LOCO held ${held}: MAE=${m.mae.toFixed(4)} max=${m.maxDev.toFixed(4)}`);
  }
  const final = fitFamily(fam, temps);
  famReport.final = { theta: final.x, cost: final.fx };
  const u = unpack(isF2 ? final.x : final.x.slice(0, 8));
  const p540 = predict([curves[540].at(-1)[0]], u, isoT(540)).at(-1);
  famReport.check540 = { seconds: curves[540].at(-1)[0], predictedFraction: p540 };
  for (const T of temps) {
    const m = evalOn(T, final.x, isF2);
    famReport['fit' + T] = { mae: m.mae, maxDev: m.maxDev, plateauErr: m.plateauErr };
    console.log(`${fam} final fit T=${T}: MAE=${m.mae.toFixed(4)} plateau=${m.plateauErr.toFixed(4)}`);
  }
  console.log(`${fam} 540 °C over ${curves[540].at(-1)[0]} s predicts f=${p540.toFixed(5)} (measured 0)`);
  report.families[fam] = famReport;
}

const cvMean = fam => (report.families[fam].interiorCV[450].mae + report.families[fam].interiorCV[475].mae) / 2;
report.selected = cvMean('F1') <= cvMean('F2') ? 'F1' : 'F2';
console.log(`selected family (lower interior-CV mean): ${report.selected} (F1 ${(cvMean('F1')).toFixed(4)} vs F2 ${(cvMean('F2')).toFixed(4)})`);
fs.writeFileSync('tools/kinetics-research/v081/results/fit.json', JSON.stringify(report, null, 1));
