// v0.8.0 offline per-curve JMAK fits (historical rehost, logic unchanged).
// Input: dense full-resolution curves (regen-dense.mjs). Output: results/percurve.json.
// Run from the repository root: node tools/kinetics-research/v080/fit-explore.mjs
import fs from 'node:fs';
const curves = JSON.parse(fs.readFileSync(process.argv[2] ?? 'artifacts/v080/data/mc22-hold-curves.json', 'utf8'));
const temps = Object.keys(curves).map(Number).filter(T => T !== 540).sort((a, b) => a - b);

function nelderMead(f, x0, iters = 4000) {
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
    if (Math.max(...vals) - Math.min(...vals) < 1e-12) break;
  }
  const best = vals.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0])[0];
  return { x: pts[best[1]], fx: best[0] };
}

function jmak(t, p) { // p=[tau, ln tc, n, fmax]
  if (t <= p[0]) return 0;
  const [tau, ltc, n, fmax] = p;
  return p[3] * (1 - Math.exp(-Math.pow((t - tau) / Math.exp(ltc), n)));
}
function sse(pts, p) { let s = 0; for (const [t, f] of pts) { const d = jmak(t, p) - f; s += d * d; } return s; }

// per-curve free fits
const perCurve = {};
for (const T of temps) {
  const pts = curves[T].filter(([, f]) => f >= 0);
  let best = null;
  for (const n of [1.0, 1.5, 2.0, 2.5, 3.0])
    for (const ltc of [1.0, 2.0, 3.0, 4.0, 5.0]) {
      const r = nelderMead(x => sse(pts, x), [5, ltc, n, 0.5], 2500);
      if (!best || r.fx < best.fx) best = r;
    }
  const p = best.x;
  const mae = pts.reduce((s, [t, f]) => s + Math.abs(jmak(t, p) - f), 0) / pts.length;
  const maxd = Math.max(...pts.map(([t, f]) => Math.abs(jmak(t, p) - f)));
  perCurve[T] = { p, mae, maxd };
  console.log(`T=${T} tau=${p[0].toFixed(1)}s tc=${Math.exp(p[1]).toFixed(1)}s n=${p[2].toFixed(3)} fmax=${p[3].toFixed(4)} MAE=${mae.toFixed(4)} max=${maxd.toFixed(4)} pts=${pts.length}`);
}
fs.writeFileSync('tools/kinetics-research/v080/results/percurve.json', JSON.stringify(perCurve, null, 1));
