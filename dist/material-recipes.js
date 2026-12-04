import { CONST } from './science.js';

export const materialVersion = 'reforge-materials-2';
export const legacyMaterialVersion = 'reforge-materials-1';
const steel = { family: 'steel', condition: '理想缓冷的二元教学配方', density: 7.8,
  sourceUrl: 'https://steelnavigator.ovako.com/steel-grades/c45/',
  densityEvidence: 'illustrative', meltingPoint: null };
export const presets = Object.freeze([
  { id: 'iron', name: '纯铁', color: '#a4a7a4', family: 'iron', carbon: 0,
    condition: '纯铁，初始无冷作增量', density: 7.87, meltingPoint: 1538, sourceUrl: 'https://periodic-table.rsc.org/element/26/iron' },
  { ...steel, id: 'low', name: '低碳钢', carbon: 0.18, color: '#adb4b3' },
  { ...steel, id: 'medium', name: '中碳钢', carbon: 0.45, color: '#929e9f' },
  { ...steel, id: 'high', name: '高碳钢', carbon: 0.90, color: '#798589' },
  { id: 'copper', name: '铜', color: '#c17d5d', family: 'copper', carbon: null,
    condition: '纯铜，退火态教学起点', density: 8.96, meltingPoint: 1084.62, sourceUrl: 'https://periodic-table.rsc.org/element/29/copper' },
  { id: 'aluminium', name: '铝', color: '#c4c9c9', family: 'aluminium', carbon: null,
    condition: '纯铝，退火态教学起点', density: 2.70, meltingPoint: 660.323, sourceUrl: 'https://periodic-table.rsc.org/element/13/aluminium' },
].map(p => Object.freeze({ densityUnit: 'g/cm³', densityEvidence: 'reference', ...p })));

export function preset(id) {
  if (id === 'alloy') return {...steel, id, name:'混合铁碳合金', carbon:null, color:'#929e9f'};
  const p = presets.find(entry => entry.id === id);
  if (!p) throw new RangeError('无法识别材料预设');
  return p;
}

export function recipe(id, carbon) {
  const p = preset(id);
  const c = carbon === undefined ? p.carbon : carbon;
  if (p.family === 'steel') {
    if (!Number.isFinite(c) || c < CONST.MIN_C || c > CONST.MAX_C)
      throw new RangeError('二元配方的碳含量须为 0–6.67 wt%C 的有限数值');
  } else if (c !== p.carbon) {
    throw new RangeError('纯元素预设的成分固定；自配铁碳成分请使用钢预设');
  }
  return { id, carbon: c, name: id === 'alloy' ? `混合铁碳 · ${Number(c.toPrecision(8))} wt%C` :
    c === p.carbon ? p.name : `自配铁碳 · ${c} wt%C`,
    color: p.color, basis: 'wt%', family: p.family, version: materialVersion,
    condition: p.condition, evidence: 'illustrative' };
}

export function density(r) {
  const p = preset(r.id);
  // Room-temperature reference geometry is conserved during thermal playback.
  return r.carbon === 0 ? preset('iron').density : p.density;
}

export function isIronCarbon(r) {
  return ['iron','steel'].includes(r.family) && Number.isFinite(r.carbon) && r.carbon>=0 && r.carbon<=CONST.MAX_C;
}
export function isPureIron(r) { return isIronCarbon(r) && r.carbon === 0; }
export function supportsQuench(r) { return r.carbon !== null && r.carbon >= 0.40 && r.carbon <= 0.50; }
