// v0.8.0 offline Model S LOCO (historical rehost, logic unchanged).
// This run produced the Model S numbers reported in docs/VALIDATION.md.
// Input: dense curves. Output: results/loco-s.json.
// Run from the repository root: node tools/kinetics-research/v080/loco-sigmoid.mjs
import fs from 'node:fs';
const curves = JSON.parse(fs.readFileSync(process.argv[2] ?? 'artifacts/v080/data/mc22-hold-curves.json', 'utf8'));
const temps = Object.keys(curves).map(Number).filter(T => T !== 540).sort((a, b) => a - b);

function nelderMead(f, x0, iters = 6000, tol = 1e-12) {
  const n = x0.length;
  const scale = x0.map(v => Math.abs(v) * 0.25 || 0.25);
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
// theta (11 params):
// tau(T)   = t0 + t1*(T-475) + dt*sig((T-Tc)/w)          [5: t0,t1,dt,Tc,w]... too many; share Tc,w
// Shared transition: Tc, w.
// tau = a0 + a1*(T-475) + a2*sig((T-Tc)/w)
// ln tc = b0 + b1*(T-475) + b2*sig((T-Tc)/w)
// n = c0 + c1*(T-475) + c2*sig((T-Tc)/w)
// fmax = d0 + d1*(T-475) + d2*sig((T-Tc)/w)
// params: a0,a1,a2,b0,b1,b2,c0,c1,c2,d0,d1,d2,Tc,w = 14
function thetaParams(theta, T) {
  const [a0, a1, a2, b0, b1, b2, c0, c1, c2, d0, d1, d2, Tc, w] = theta;
  const s = sig((T - Tc) / w);
  const u = T - 475;
  return [a0 + a1 * u + a2 * s, b0 + b1 * u + b2 * s, c0 + c1 * u + c2 * s, Math.max(0.001, d0 + d1 * u + d2 * s)];
}
function jmak(t, par) {
  const [tau, ltc, n, fmax] = par;
  if (t <= tau || n <= 0) return 0;
  return fmax * (1 - Math.exp(-Math.pow((t - tau) / Math.exp(ltc), n)));
}
function cost(theta, trainTs, weightPerCurve) {
  let s = 0;
  for (const T of trainTs) {
    const pts = curves[T];
    const par = thetaParams(theta, T);
    let cs = 0;
    for (const [t, f] of pts) { const d = jmak(t, par) - f; cs += d * d; }
    s += cs / pts.length; // equal weight per curve
  }
  return s;
}
function evalOn(T, theta) {
  const pts = curves[T];
  const par = thetaParams(theta, T);
  let mae = 0, maxd = 0;
  for (const [t, f] of pts) { const d = Math.abs(jmak(t, par) - f); mae += d; maxd = Math.max(maxd, d); }
  return { mae: mae / pts.length, maxd, par };
}

console.log('=== Model S (global, sigmoid transition at Bs) LOCO ===');
const results = {};
for (const held of temps) {
  const trainTs = temps.filter(t => t !== held);
  const x0 = [4, -0.02, 16, 3, 0.015, -1.0, 1.3, 0, -1.1, 0.63, -0.004, -0.55, 512, 10];
  let best = null;
  for (let seed = 0; seed < 6; seed++) {
    const jitter = x0.map((v, i) => v * (1 + (seed % 3 - 1) * 0.1) + (seed % 2 ? 0.1 : -0.05) * (i > 11 ? 2 : 0.01));
    const r = nelderMead(x => cost(x, trainTs), jitter, 9000);
    if (!best || r.fx < best.fx) best = r;
  }
  const m = evalOn(held, best.x);
  const fmaxMeas = Math.max(...curves[held].map(p => p[1]));
  results[held] = { ...m, theta: best.x, cost: best.fx, fmaxMeas };
  console.log(`held T=${held} MAE=${m.mae.toFixed(4)} max=${m.maxd.toFixed(4)} fmaxMeas=${fmaxMeas.toFixed(3)} fmaxPred=${m.par[3].toFixed(3)}`);
  console.log('  par:', m.par.map(v => v.toFixed(3)).join(' '));
}
fs.writeFileSync('tools/kinetics-research/v080/results/loco-s.json', JSON.stringify(results, null, 1));
