// Generates dist/kinetics-data.js from tests/fixtures/kinetics-mc22.json.
// The fixture is the hash-verified tracked artifact; the runtime module embeds
// the same resampled series so tests can check their consistency.
import fs from 'node:fs';

const fixture = JSON.parse(fs.readFileSync('tests/fixtures/kinetics-mc22.json', 'utf8'));
const steel = fixture.steels['MC-2-2'];
const round = (n, d) => +n.toFixed(d);

function curve(T) {
  const c = fixture.curves[String(T)];
  const points = c.points.flatMap(([t, f]) => [round(t, 2), round(f, 5)]);
  return { temperature: T, label: c.label, durationSeconds: c.durationSeconds,
    rampSeconds: c.rampSeconds, fMaxObserved: c.fMaxObserved, points };
}

const holds = [425, 450, 475, 500, 525, 530].map(curve);
const noTransformationHold = curve(540);
const cct = Object.entries(fixture.cct).map(([rate, c]) => ({
  rate: +rate, label: c.label, startC: c.startC, fractionFields: c.fractionFields,
  points: c.points.flatMap(p => [round(p[0], 2), round(p[1], 2), round(p[2], 5)])
}));

const out = `// 由 tools/build-kinetics-data.mjs 从 tests/fixtures/kinetics-mc22.json 生成。
// 数据身份：measured（第三方）。Bloder/Schuscha/Brandl/Antretter/Raninger，
// Materialia 论文 DOI 10.1016/j.mtla.2025.102637；数据集 DOI 10.5281/zenodo.15487157 v1.0，CC BY 4.0。
// 时间为等温保持开始后的秒（540 °C 曲线全程 f = 0，仅作未转变对照；CCT 记录段起点约 519 °C）。
export const kineticsDataVersion = 'kinetics-data-1';
export const referenceSteel = ${JSON.stringify({
  id: 'MC-2-2', name: 'MC-2-2 实验参考钢',
  composition: steel.compositionWtPct,
  austenitizationC: steel.austenitizationC, austenitizationSeconds: steel.austenitizationSeconds,
  priorAusteniteGrainSizeUm: steel.priorAusteniteGrainSizeUm,
  paperDoi: '10.1016/j.mtla.2025.102637', datasetDoi: '10.5281/zenodo.15487157',
  datasetVersion: 'v1.0', license: 'CC BY 4.0', accessed: fixture.source.accessed
}, null, 2).replace(/\n/g, '\n  ')};
export const holdCurves = ${JSON.stringify(holds).replace(/},\{/g, '},\n  {')};
export const noTransformationHold = ${JSON.stringify(noTransformationHold)};
export const continuousCooling = ${JSON.stringify(cct).replace(/\},\{/g, '},\n  {')};
`;

fs.writeFileSync('dist/kinetics-data.js', out);
console.log('dist/kinetics-data.js bytes:', fs.statSync('dist/kinetics-data.js').size,
  'hold points:', holds.map(h => h.points.length / 2).join('/'));
