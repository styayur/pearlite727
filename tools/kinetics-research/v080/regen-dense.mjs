// Regenerates the dense (full-resolution) isothermal input used by the v0.8.0
// offline fits: all post-hold-start samples of every TTT curve of the raw
// MC-2-2_c.json, time zeroed at hold start, rounded to 3 decimals in t and 6
// in fraction. The raw file stays outside the repository; its SHA-256 is
// verified (same hash as tools/extract-kinetics.mjs).
// Usage: node tools/kinetics-research/v080/regen-dense.mjs [rawFile] [outFile]
import fs from 'node:fs';
import crypto from 'node:crypto';

const RAW = process.argv[2] ?? 'artifacts/v080/data/repo/data/MC-2-2_c.json';
const OUT = process.argv[3] ?? 'artifacts/v080/data/mc22-hold-curves.json';
const EXPECTED_SHA = '1c841fe8286f405581fb274e0ca03e586d028237c4299a2453fef388f35503d8';
const sha256 = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
if (sha256(RAW) !== EXPECTED_SHA) throw new Error('raw MC-2-2_c.json hash mismatch');

const d = JSON.parse(fs.readFileSync(RAW, 'utf8'));
const out = {};
for (const [T, c] of Object.entries(d.TTT)) {
  const holdIdx = c.T_C.findIndex(v => Math.abs(v - Number(T)) < 0.6);
  if (holdIdx < 0) throw new Error('hold not found at ' + T);
  out[T] = c.t_s.slice(holdIdx).map((t, i) => [+ (t - c.t_s[holdIdx]).toFixed(3), +c.f[holdIdx + i].toFixed(6)]);
}
fs.writeFileSync(OUT, JSON.stringify(out));
console.log('wrote', OUT, fs.statSync(OUT).size, 'bytes; points per curve:',
  Object.entries(out).map(([T, p]) => T + ':' + p.length).join(' '));
