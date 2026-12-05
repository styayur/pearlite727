// v0.8.0 offline Model S refined run (historical rehost, logic unchanged):
// stride-sampled fitting, t50/t02 timing metrics, final all-six production fit
// and the 540 °C no-transformation check. Input: tracked fixture resample.
// Output: results/fit-sigmoid.json.
// Run from the repository root: node tools/kinetics-research/v080/loco-sigmoid2.mjs
import fs from 'node:fs';
const fixture = JSON.parse(fs.readFileSync('tests/fixtures/kinetics-mc22.json', 'utf8'));
const curves = {};
for (const [T, c] of Object.entries(fixture.curves)) curves[T] = c.points;
const temps = Object.keys(curves).map(Number).filter(T => T !== 540).sort((a, b) => a - b);

function nelderMead(f, x0, iters = 4000, tol = 1e-13) {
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
function thetaParams(theta, T) {
  const [a0, a1, a2, b0, b1, b2, c0, c1, c2, d0, d1, d2, Tc, w] = theta;
  const s = sig((T - Tc) / w), u = T - 475;
  return [a0 + a1 * u + a2 * s, b0 + b1 * u + b2 * s, c0 + c1 * u + c2 * s, Math.max(0.001, d0 + d1 * u + d2 * s)];
}
function jmak(t, par) {
  const [tau, ltc, n, fmax] = par;
  if (t <= tau || n <= 0) return 0;
  return fmax * (1 - Math.exp(-Math.pow((t - tau) / Math.exp(ltc), n)));
}
// stride sampling for fitting speed; evaluation always uses all fixture points
function stride(pts) { return pts.filter((_, i) => i % 2 === 0); }
function cost(theta, trainTs) {
  let s = 0;
  for (const T of trainTs) {
    const pts = stride(curves[T]);
    const par = thetaParams(theta, T);
    let cs = 0;
    for (const [t, f] of pts) { const d = jmak(t, par) - f; cs += d * d; }
    s += cs / pts.length;
  }
  return s;
}
function evalOn(T, theta) {
  const pts = curves[T], par = thetaParams(theta, T);
  let mae = 0, maxd = 0;
  for (const [t, f] of pts) { const d = Math.abs(jmak(t, par) - f); mae += d; maxd = Math.max(maxd, d); }
  return { mae: mae / pts.length, maxd, par };
}
function timeTo(pts, fTarget) { for (const [t, f] of pts) if (f >= fTarget) return t; return null; }
function timeToModel(par, fTarget) {
  const [tau, ltc, n, fmax] = par;
  if (fmax <= 0 || fTarget > fmax) return null;
  return tau + Math.exp(ltc) * Math.pow(-Math.log(1 - fTarget / fmax), 1 / n);
}

const base = [4, -0.02, 16, 3, 0.015, -1.0, 1.3, 0, -1.1, 0.63, -0.004, -0.55, 512, 10];
const alt = [6, 0.01, 12, 2.8, 0.01, -0.8, 1.1, 0.002, -0.9, 0.7, -0.006, -0.6, 516, 12];
const report = { model: 'mc-2-2-jmak-sigmoid-1', form: 'tau,ln(tc),n,fmax each = base + slope*(T-475) + step*sigmoid((T-Tc)/w); f=fmax*(1-exp(-((t-tau)/exp(ln tc))^n))', loco: {}, final: null };

for (const held of temps) {
  const trainTs = temps.filter(t => t !== held);
  let best = null;
  for (const start of [base, alt]) {
    const r = nelderMead(x => cost(x, trainTs), start, 5000);
    if (!best || r.fx < best.fx) best = r;
  }
  const m = evalOn(held, best.x);
  const fmaxMeas = Math.max(...curves[held].map(p => p[1]));
  const t50m = timeTo(curves[held], fmaxMeas / 2), t50p = timeToModel(m.par, fmaxMeas / 2);
  const t02m = timeTo(curves[held], 0.02), t02p = timeToModel(m.par, 0.02);
  report.loco[held] = { mae: m.mae, maxDev: m.maxd, fmaxMeasured: fmaxMeas, fmaxPredicted: m.par[3],
    t50Measured: t50m, t50Predicted: t50p, t02Measured: t02m, t02Predicted: t02p };
  console.log(`held T=${held} MAE=${m.mae.toFixed(4)} max=${m.maxd.toFixed(4)} fmax ${fmaxMeas.toFixed(3)}→${m.par[3].toFixed(3)} t50 ${t50m}→${t50p === null ? 'n/a' : t50p.toFixed(1)}`);
}

// Final production fit on all six curves.
let best = null;
for (const start of [base, alt]) {
  const r = nelderMead(x => cost(x, temps), start, 6000);
  if (!best || r.fx < best.fx) best = r;
}
report.final = { theta: best.x, cost: best.fx };
console.log('final theta:', best.x.map(v => +v.toFixed(6)).join(', '));
for (const T of temps) {
  const m = evalOn(T, best.x);
  console.log(` fit T=${T} MAE=${m.mae.toFixed(4)} max=${m.maxd.toFixed(4)} par=${m.par.map(v => v.toFixed(3)).join(' ')}`);
}
const no540 = evalOn(540, best.x);
console.log('540 (no transformation expected): predicted fmax', no540.par[3].toFixed(4), 'MAE', no540.mae.toFixed(4));
report.check540 = { fmaxPredicted: no540.par[3], mae: no540.mae };
fs.writeFileSync('tools/kinetics-research/v080/results/fit-sigmoid.json', JSON.stringify(report, null, 1));
