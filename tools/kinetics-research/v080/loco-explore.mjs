// v0.8.0 offline Model A LOCO (historical rehost, logic unchanged).
// Input: dense curves + results/percurve.json. Output: results/loco-a.json.
// Run from the repository root: node tools/kinetics-research/v080/loco-explore.mjs
import fs from 'node:fs';
const curves = JSON.parse(fs.readFileSync(process.argv[2] ?? 'artifacts/v080/data/mc22-hold-curves.json', 'utf8'));
const perCurve = JSON.parse(fs.readFileSync('tools/kinetics-research/v080/results/percurve.json', 'utf8'));
const temps = Object.keys(curves).map(Number).filter(T => T !== 540).sort((a, b) => a - b);

function jmak(t, tau, ltc, n, fmax) {
  if (t <= tau) return 0;
  return fmax * (1 - Math.exp(-Math.pow((t - tau) / Math.exp(ltc), n)));
}
function evalCurve(pts, par) {
  let mae = 0, maxd = 0;
  for (const [t, f] of pts) { const d = Math.abs(jmak(t, ...par) - f); mae += d; maxd = Math.max(maxd, d); }
  return { mae: mae / pts.length, maxd };
}
function timeTo(pts, fTarget) { // measured time to reach fTarget
  for (const [t, f] of pts) if (f >= fTarget) return t;
  return null;
}
function timeToModel(par, fTarget) {
  const [tau, ltc, n, fmax] = par;
  if (fmax <= 0 || fTarget > fmax) return null;
  // solve fmax(1-exp(-x^n)) = fTarget
  const x = Math.pow(-Math.log(1 - fTarget / fmax), 1 / n);
  return tau + Math.exp(ltc) * x;
}

// Model A: piecewise-linear interpolation of per-curve params over T
// params: tau (linear), ln tc (linear), n (linear), fmax (linear)
function interpParams(T, fitted) {
  const Ts = Object.keys(fitted).map(Number).sort((a, b) => a - b);
  if (T < Ts[0] || T > Ts[Ts.length - 1]) {
    // linear extrapolation from two nearest
    const [a, b] = T < Ts[0] ? [Ts[0], Ts[1]] : [Ts[Ts.length - 2], Ts[Ts.length - 1]];
    const pa = fitted[a].p, pb = fitted[b].p;
    return pa.map((v, i) => v + (pb[i] - v) * (T - a) / (b - a));
  }
  for (let i = 0; i < Ts.length - 1; i++) {
    const a = Ts[i], b = Ts[i + 1];
    if (T >= a && T <= b) {
      const pa = fitted[a].p, pb = fitted[b].p;
      return pa.map((v, i) => v + (pb[i] - v) * (T - a) / (b - a));
    }
  }
  return fitted[Ts[Ts.length - 1]].p;
}

// LOCO for Model A: refit excluded curve's params via neighbors' interpolation only
// (interior: interpolate the two neighbors; edge: extrapolate two nearest)
console.log('=== Model A (piecewise-interpolated per-curve params) LOCO ===');
const locoA = {};
for (const T of temps) {
  const fitted = {};
  for (const T2 of temps) if (T2 !== T) fitted[T2] = perCurve[T2];
  const par = interpParams(T, fitted);
  const pts = curves[T];
  const m = evalCurve(pts, par);
  const fmaxMeas = Math.max(...pts.map(p => p[1]));
  const t50m = timeTo(pts, fmaxMeas / 2);
  const t50p = timeToModel(par, fmaxMeas / 2);
  const t02m = timeTo(pts, 0.02);
  const t02p = timeToModel(par, 0.02);
  locoA[T] = { ...m, par, t50m, t50p, t02m, t02p, fmaxMeas, fmaxPred: par[3] };
  console.log(`T=${T} MAE=${m.mae.toFixed(4)} max=${m.maxd.toFixed(4)} fmaxMeas=${fmaxMeas.toFixed(3)} fmaxPred=${par[3].toFixed(3)} t50: ${t50m?.toFixed(1)}→${t50p?.toFixed(1)} t02: ${t02m?.toFixed(1)}→${t02p?.toFixed(1)} ${T === 425 || T === 530 ? '(edge extrapolation)' : '(interior interpolation)'}`);
}

console.log('=== Nearest-neighbor baseline LOCO ===');
for (const T of temps) {
  const others = temps.filter(t => t !== T);
  const nearest = others.reduce((a, b) => Math.abs(b - T) < Math.abs(a - T) ? b : a);
  const pts = curves[T], pred = curves[nearest];
  // evaluate pred curve against pts by interpolation in t
  let mae = 0, maxd = 0, i2 = 0;
  for (const [t, f] of pts) {
    while (i2 < pred.length - 2 && pred[i2 + 1][0] < t) i2++;
    const [ta, fa] = pred[i2], [tb, fb] = pred[i2 + 1] ?? pred[i2];
    const fp = tb > ta ? fa + (fb - fa) * (t - ta) / (tb - ta) : fa;
    const d = Math.abs(fp - f); mae += d; maxd = Math.max(maxd, d);
  }
  console.log(`T=${T} (neighbor ${nearest}) MAE=${(mae / pts.length).toFixed(4)} max=${maxd.toFixed(4)}`);
}
fs.writeFileSync('tools/kinetics-research/v080/results/loco-a.json', JSON.stringify(locoA, null, 1));
