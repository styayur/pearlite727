/**
 * PearLite727 teaching model — dataset fe-fe3c-teaching-v2.
 *
 * Scope: atmospheric pressure, binary metastable Fe–Fe3C, mass-% carbon.
 * These are deliberately approximate textbook coordinates. Every curved phase
 * boundary is replaced by a straight segment; this is NOT a CALPHAD assessment,
 * a cooling-kinetics model, or a predictor of a real steel's strength.
 *
 * Sources (source facts are paraphrased; no source artwork is distributed):
 * [ASM] Speer & Gaster, Austenitizing in Steels, ASM Handbook 4A (2013),
 *       author-hosted chapter, Fig. 1 and discussion of equilibrium vs Ac/Ar:
 * https://wpfiles.mines.edu/wp-content/uploads/aspprc/ResearchMaterials/Publications/566-Speer.pdf
 * [CAM] Bhadeshia, Engineering Materials teaching book, eutectoid discussion:
 * https://www.phase-trans.msm.cam.ac.uk/2022/EMS523U_book.pdf
 * [ISU] Iowa State, Phase Equilibria 5, Fe–Fe3C teaching coordinates:
 * https://faculty.sites.iastate.edu/tec/files/inline-files/L19%20-%20Phase%20Equilibria%205.pdf
 * [PURE] Rees thesis, section 1.2.1, pure-iron allotropes and Curie transition:
 * https://www.phase-trans.msm.cam.ac.uk/2007/Rees/Pt1.pdf
 * [CM] Cambridge, cementite crystal structure:
 * https://www.phase-trans.msm.cam.ac.uk/2003/Lattices/cementite.html
 * [TEXT] Callister textbook, university-hosted copy, carbon solubility at RT:
 * https://ocw.ui.ac.id/pluginfile.php/10737/mod_resource/content/1/2.%20book_material-science-callister.pdf
 *
 * 6.67 wt% is a traditional rounded teaching convention for cementite, not a
 * high-precision calculation using current atomic weights. Other course packs
 * use 0.77/0.80, 2.11, 6.70 etc.; do not mix their coordinates silently.
 */

const SOURCES = Object.freeze({
  assessment: 'https://doi.org/10.1007/BF02665767',
  phase: 'https://wpfiles.mines.edu/wp-content/uploads/aspprc/ResearchMaterials/Publications/566-Speer.pdf',
  pearlite: 'https://www.phase-trans.msm.cam.ac.uk/2022/EMS523U_book.pdf',
  teaching: 'https://faculty.sites.iastate.edu/tec/files/inline-files/L19%20-%20Phase%20Equilibria%205.pdf',
  pureIron: 'https://www.phase-trans.msm.cam.ac.uk/2007/Rees/Pt1.pdf',
  cementite: 'https://www.phase-trans.msm.cam.ac.uk/2003/Lattices/cementite.html',
  textbook: 'https://ocw.ui.ac.id/pluginfile.php/10737/mod_resource/content/1/2.%20book_material-science-callister.pdf',
});

export const CONST = Object.freeze({
  DATASET: 'fe-fe3c-teaching-v2',
  MIN_C: 0, MAX_C: 6.67, MIN_T: 20, MAX_T: 1600,
  C_EUTECTOID: 0.76,
  C_FERRITE_EUTECTOID: 0.022,
  C_FERRITE_RT: 0.008,
  C_AUSTENITE_MAX: 2.14,
  C_EUTECTIC: 4.30,
  C_CEMENTITE: 6.67,
  C_DELTA_PERITECTIC: 0.09,
  C_GAMMA_PERITECTIC: 0.16,
  C_LIQUID_PERITECTIC: 0.53,
  T_EUTECTOID: 727,
  T_EUTECTIC: 1147,
  T_PERITECTIC: 1493,
  T_ALPHA_GAMMA: 912,
  T_GAMMA_DELTA: 1394,
  T_MELT: 1538,
  // Okamoto (1992), Table 1, Fig. 7 and p.550. Metastable congruent
  // estimate (another assessment gives 1227 °C), not a stable melting point.
  T_CEMENTITE_MELT: 1252,
  T_CURIE: 770,
  SOURCES,
});

export const PHASES = Object.freeze({
  alpha: Object.freeze({ id: 'alpha', name: '铁素体', symbol: 'α', lattice: 'BCC', kind: 'phase' }),
  gamma: Object.freeze({ id: 'gamma', name: '奥氏体', symbol: 'γ', lattice: 'FCC', kind: 'phase' }),
  delta: Object.freeze({ id: 'delta', name: 'δ 铁素体', symbol: 'δ', lattice: 'BCC', kind: 'phase' }),
  cementite: Object.freeze({ id: 'cementite', name: '渗碳体', symbol: 'Fe₃C', lattice: 'orthorhombic', kind: 'phase' }),
  liquid: Object.freeze({ id: 'liquid', name: '液相', symbol: 'L', lattice: null, kind: 'phase' }),
});

const BASE_NOTE = '常压 Fe–Fe₃C 亚稳平衡教学近似；相界作分段线性插值，比例为质量分数，不能预测实际冷却组织或力学性能。';
const EPS = 1e-9;
const near = (a, b) => Math.abs(a - b) <= EPS;
const lerp = (x, x0, y0, x1, y1) => y0 + (y1 - y0) * (x - x0) / (x1 - x0);
const phase = (id, fraction, carbon) => ({ ...PHASES[id], fraction, carbon });

function base() {
  return { supported: true, approximate: true, invariant: false,
    fractionsIndeterminate: false, calculationBasis: 'mass',
    dataset: CONST.DATASET, sourceUrls: [SOURCES.assessment, SOURCES.phase, SOURCES.teaching], note: BASE_NOTE };
}

function unsupported(note, regionId = 'unsupported') {
  return { ...base(), supported: false, phases: [], region: '暂未定量覆盖', regionId,
    note: `${note} ${BASE_NOTE}` };
}

function single(id, carbon) {
  return { ...base(), phases: [phase(id, 1, carbon)], region: PHASES[id].name, regionId: id };
}

// Lever rule is the solution of wA+wB=1 and wA*CA+wB*CB=C0.
// A wt% composition axis gives MASS fractions, never volume fractions.
function two(a, ca, b, cb, c0) {
  if (near(c0, ca)) return single(a, c0);
  if (near(c0, cb)) return single(b, c0);
  const wb = (c0 - ca) / (cb - ca);
  if (!(wb >= 0 && wb <= 1) || !Number.isFinite(wb)) {
    return unsupported('该点不在指定两相连线内；未返回伪造比例。', 'invalid-tie-line');
  }
  return { ...base(), tieLine: {left: ca, right: cb, bulk: c0}, phases: [phase(a, 1 - wb, ca), phase(b, wb, cb)],
    region: `${PHASES[a].name} + ${PHASES[b].name}`, regionId: `${a}+${b}` };
}

function invariant(id, name, endpoints) {
  return { ...base(), invariant: true, fractionsIndeterminate: true,
    phases: endpoints.map(([p, c]) => phase(p, null, c)),
    regionId: id, region: name,
    note: '恰在转变温度：成分和温度不能唯一确定转变进度。此处列出可共存的相，null 表示比例未定，不是 0%。请选择刚上方、刚下方或给定焓／转变进度。 ' + BASE_NOTE };
}

/**
 * Equilibrium snapshot for Cwt in wt% and Tc in degrees Celsius.
 * No clamping of invalid inputs; unsupported inputs stay visibly unsupported.
 */
export function equilibrium(Cwt, Tc) {
  if (!Number.isFinite(Cwt) || !Number.isFinite(Tc)) {
    return unsupported('请输入有限数值：碳含量 wt% 和温度 °C。', 'invalid-input');
  }
  if (Cwt < CONST.MIN_C || Cwt > CONST.MAX_C || Tc < CONST.MIN_T || Tc > CONST.MAX_T) {
    return unsupported('当前范围为 0–6.67 wt%C、20–1600°C。', 'out-of-range');
  }
  const C = Cwt, T = Tc;

  if (C === 0) {
    if (near(T, CONST.T_ALPHA_GAMMA)) return invariant('alpha-gamma-transition', '纯铁 α ⇌ γ 转变', [['alpha', 0], ['gamma', 0]]);
    if (near(T, CONST.T_GAMMA_DELTA)) return invariant('gamma-delta-transition', '纯铁 γ ⇌ δ 转变', [['gamma', 0], ['delta', 0]]);
    if (near(T, CONST.T_MELT)) return invariant('melting-transition', '纯铁 δ ⇌ 液相', [['delta', 0], ['liquid', 0]]);
    if (T < CONST.T_ALPHA_GAMMA) return single('alpha', 0);
    if (T < CONST.T_GAMMA_DELTA) return single('gamma', 0);
    if (T < CONST.T_MELT) return single('delta', 0);
    return single('liquid', 0);
  }

  if (C === CONST.C_CEMENTITE && near(T, CONST.T_CEMENTITE_MELT)) {
    return invariant('cementite-melting', '渗碳体亚稳同成分熔化', [['cementite', C], ['liquid', C]]);
  }
  for (const r of reactions) {
    if (!near(r.temperature, T)) continue;
    const ends = reactionEnds(r);
    if (C > ends[0].carbon && C < ends.at(-1).carbon) {
      return invariant(r.id + '-invariant', r.name + ' · ' + ends.map(p=>PHASES[p.id].symbol).join(' + '),
        ends.map(p=>[p.id,p.carbon]));
    }
  }

  // Sweep an isotherm from left to right. A gap between two coexistence
  // intervals is the shared single phase. Extreme compositions on a
  // reaction isotherm are single phases by mass balance.
  let last = 'liquid';
  for (const field of coexistence) {
    if (T < field.low || T > field.high) continue;
    const [a,b] = field.edges;
    const ca = a.at(T), cb = b.at(T);
    if (C <= ca) return single(a.phase,C);
    if (C <= cb) return two(a.phase,ca,b.phase,cb,C);
    last = b.phase;
  }
  return single(last,C);
}

// The two edges of each two-phase field supply both SVG geometry and
// tie-line endpoints. Order matters only for overlapping temperature ranges.
function field(low, high, left, right) {
  const edges = [left,right].map(([phase, c0, c1, id]) => Object.freeze({
    phase, id, start: Object.freeze([c0,low]), end: Object.freeze([c1,high]),
    at: t => t === low ? c0 : t === high ? c1 : lerp(t,low,c0,high,c1),
  }));
  return Object.freeze({low, high, edges: Object.freeze(edges)});
}
const {MIN_T, T_EUTECTOID, T_ALPHA_GAMMA, T_EUTECTIC, T_GAMMA_DELTA, T_PERITECTIC,
  T_MELT, T_CEMENTITE_MELT, C_FERRITE_RT, C_FERRITE_EUTECTOID, C_EUTECTOID, C_CEMENTITE,
  C_AUSTENITE_MAX, C_EUTECTIC, C_GAMMA_PERITECTIC, C_DELTA_PERITECTIC, C_LIQUID_PERITECTIC} = CONST;

export const coexistence = Object.freeze([
  field(MIN_T,T_EUTECTOID,
    ['alpha',C_FERRITE_RT,C_FERRITE_EUTECTOID,'PQ'], ['cementite',C_CEMENTITE,C_CEMENTITE,'Fe₃C']),
  field(T_EUTECTOID,T_ALPHA_GAMMA,
    ['alpha',C_FERRITE_EUTECTOID,0,'GP'], ['gamma',C_EUTECTOID,0,'GS · A₃']),
  field(T_EUTECTOID,T_EUTECTIC,
    ['gamma',C_EUTECTOID,C_AUSTENITE_MAX,'ES · Acm'], ['cementite',C_CEMENTITE,C_CEMENTITE,'Fe₃C']),
  field(T_GAMMA_DELTA,T_PERITECTIC,
    ['delta',0,C_DELTA_PERITECTIC,'HN'], ['gamma',0,C_GAMMA_PERITECTIC,'JN · A₄']),
  field(T_EUTECTIC,T_PERITECTIC,
    ['gamma',C_AUSTENITE_MAX,C_GAMMA_PERITECTIC,'JE'], ['liquid',C_EUTECTIC,C_LIQUID_PERITECTIC,'BC']),
  field(T_EUTECTIC,T_CEMENTITE_MELT,
    ['liquid',C_EUTECTIC,C_CEMENTITE,'CD'], ['cementite',C_CEMENTITE,C_CEMENTITE,'Fe₃C']),
  field(T_PERITECTIC,T_MELT,
    ['delta',C_DELTA_PERITECTIC,0,'AH'], ['liquid',C_LIQUID_PERITECTIC,0,'AB']),
]);

export function reactionEnds(r) {
  return [...r.reactants,...r.products].sort((a,b)=>a.carbon-b.carbon);
}

// Intersect the vertical composition path analytically, including narrow
// fields missed by temperature sampling. There is no physical time axis.
export function coolingPath(c) {
  if (!Number.isFinite(c) || c < CONST.MIN_C || c > CONST.MAX_C) return [];
  const cuts = [CONST.MAX_T,MIN_T];
  for (const {edges} of coexistence) for (const {start:[a,t0],end:[b,t1]} of edges) {
    if (a === b || c < Math.min(a,b) || c > Math.max(a,b)) continue;
    cuts.push(c === a ? t0 : c === b ? t1 : lerp(c,a,t0,b,t1));
  }
  for (const r of reactions) {
    const ends = reactionEnds(r);
    if (c > ends[0].carbon && c < ends.at(-1).carbon) cuts.push(r.temperature);
  }
  const levels = [...new Set(cuts)].sort((a,b)=>b-a);
  return levels.map((temperature,i) => ({
    temperature, state: equilibrium(c,temperature),
    below: i+1 < levels.length ? equilibrium(c,(temperature+levels[i+1])/2).regionId : null,
  }));
}

/**
 * Ideal slow-cooling product at the LIMIT JUST BELOW 727°C, not room temperature.
 * Microconstituents (pearlite etc.) and phases are separate accounting systems.
 * Cooling further can change phase compositions and precipitate extra cementite.
 */
export function slowCooled(Cwt) {
  if (!Number.isFinite(Cwt) || Cwt < CONST.MIN_C || Cwt > CONST.MAX_C) {
    return { ...unsupported('请输入 0–6.67 wt%C 的有限碳含量。', 'invalid-input'), constituents: [] };
  }
  const C = Cwt;
  const common = { ...base(), temperature: CONST.T_EUTECTOID, temperatureSide: 'just-below',
    sourceUrls: [SOURCES.pearlite, SOURCES.phase],
    note: '理想缓冷至 727°C 刚下方。组织组成与相组成分别列示；珠光体是铁素体和渗碳体的组织，不是独立相。结果不是室温精确比例。' };

  if (C === CONST.C_CEMENTITE) {
    return { ...common, regionId: 'cementite', region: '渗碳体',
      constituents: [{ id: 'cementite', name: '渗碳体', fraction: 1 }],
      phases: [phase('cementite',1,C)], pearliteFraction: 0 };
  }
  if (C > CONST.C_AUSTENITE_MAX) {
    const regionId = near(C, CONST.C_EUTECTIC) ? 'eutectic-cast-iron' : C < CONST.C_EUTECTIC ? 'hypoeutectic-cast-iron' : 'hypereutectic-cast-iron';
    const region = near(C, CONST.C_EUTECTIC) ? '共晶成分（亚稳白口铸铁路径）' : C < CONST.C_EUTECTIC ? '亚共晶铸铁（亚稳路径）' : '过共晶铸铁（亚稳路径）';
    return { ...common, supported: false, regionId, region, constituents: [], phases: [],
      note: `${region}：1147°C 共晶产物为奥氏体 + 渗碳体（莱氏体）；继续缓冷时奥氏体析出二次渗碳体并发生共析，低温莱氏体含珠光体与渗碳体。首版只说明转变路径，不伪造铸铁组织比例；石墨化及灰铸铁不在该亚稳模型内。` };
  }

  if (C <= CONST.C_FERRITE_EUTECTOID) {
    return { ...common, regionId: 'ferritic', region: '铁素体成分区',
      constituents: [{ id: 'ferrite', name: '铁素体', fraction: 1 }],
      phases: [phase('alpha', 1, C)], pearliteFraction: 0,
      proeutectoidFerriteFraction: 0, proeutectoidCementiteFraction: 0,
      note: common.note + ' 此含碳量在该温度低于或等于铁素体溶碳极限，不生成珠光体。' };
  }

  const fCementite = (C - CONST.C_FERRITE_EUTECTOID) / (CONST.C_CEMENTITE - CONST.C_FERRITE_EUTECTOID);
  const phases = [phase('alpha', 1 - fCementite, CONST.C_FERRITE_EUTECTOID), phase('cementite', fCementite, CONST.C_CEMENTITE)];
  if (near(C, CONST.C_EUTECTOID)) {
    return { ...common, regionId: 'eutectoid-steel', region: '共析钢', phases,
      constituents: [{ id: 'pearlite', name: '珠光体', fraction: 1 }],
      pearliteFraction: 1, proeutectoidFerriteFraction: 0, proeutectoidCementiteFraction: 0 };
  }
  if (C < CONST.C_EUTECTOID) {
    const fp = (C - CONST.C_FERRITE_EUTECTOID) / (CONST.C_EUTECTOID - CONST.C_FERRITE_EUTECTOID);
    return { ...common, regionId: 'hypoeutectoid-steel', region: '亚共析钢', phases,
      constituents: [{ id: 'proeutectoid-ferrite', name: '先共析铁素体', fraction: 1 - fp }, { id: 'pearlite', name: '珠光体', fraction: fp }],
      pearliteFraction: fp, proeutectoidFerriteFraction: 1 - fp, proeutectoidCementiteFraction: 0 };
  }
  const fProCm = (C - CONST.C_EUTECTOID) / (CONST.C_CEMENTITE - CONST.C_EUTECTOID);
  return { ...common, regionId: 'hypereutectoid-steel', region: '过共析钢', phases,
    constituents: [{ id: 'pearlite', name: '珠光体', fraction: 1 - fProCm }, { id: 'proeutectoid-cementite', name: '先共析渗碳体', fraction: fProCm }],
    pearliteFraction: 1 - fProCm, proeutectoidFerriteFraction: 0, proeutectoidCementiteFraction: fProCm };
}

export const reactions = Object.freeze([
  Object.freeze({ id: 'eutectoid', name: '共析转变', temperature: CONST.T_EUTECTOID,
    carbon: CONST.C_EUTECTOID, equation: 'γ → α + Fe₃C',
    description: '一个固相生成两个固相；层片状组合称珠光体。箭头是相转变式，比例须由碳质量守恒计算。',
    reactants: [{ id: 'gamma', carbon: CONST.C_EUTECTOID }],
    products: [{ id: 'alpha', carbon: CONST.C_FERRITE_EUTECTOID }, { id: 'cementite', carbon: CONST.C_CEMENTITE }],
    sourceUrls: [SOURCES.assessment, SOURCES.phase, SOURCES.pearlite] }),
  Object.freeze({ id: 'eutectic', name: '共晶转变', temperature: CONST.T_EUTECTIC,
    carbon: CONST.C_EUTECTIC, equation: 'L → γ + Fe₃C',
    description: '液相生成两个固相；共晶组合称莱氏体。低于共析温度后，莱氏体中的奥氏体还会发生转变。',
    reactants: [{ id: 'liquid', carbon: CONST.C_EUTECTIC }],
    products: [{ id: 'gamma', carbon: CONST.C_AUSTENITE_MAX }, { id: 'cementite', carbon: CONST.C_CEMENTITE }],
    sourceUrls: [SOURCES.assessment, SOURCES.phase, SOURCES.teaching] }),
  Object.freeze({ id: 'peritectic', name: '包晶转变', temperature: CONST.T_PERITECTIC,
    carbon: CONST.C_GAMMA_PERITECTIC, equation: 'L + δ → γ',
    description: '液相与一个固相共同生成另一固相；0.53、0.09、0.16 wt%C 分别是三相组成，不能作为等质量相加。',
    reactants: [{ id: 'liquid', carbon: CONST.C_LIQUID_PERITECTIC }, { id: 'delta', carbon: CONST.C_DELTA_PERITECTIC }],
    products: [{ id: 'gamma', carbon: CONST.C_GAMMA_PERITECTIC }], sourceUrls: [SOURCES.assessment, SOURCES.phase] }),
]);

export function pureIronState(Tc) {
  const result = equilibrium(0, Tc);
  if (!result.supported) return { ...result, id: 'unsupported', name: result.region, lattice: null, magnetic: null };
  if (result.invariant) return { ...result, id: 'transition', name: result.region, lattice: '共存', magnetic: null,
    sourceUrls: [SOURCES.pureIron], note: '理想平衡转变温度；相比例取决于潜热释放／吸收进度。常压纯铁不经过 HCP 晶格。' };
  const p = result.phases[0];
  const magnetic = p.id === 'liquid' ? '不显示磁序' : Tc < CONST.T_CURIE ? '铁磁性' : near(Tc, CONST.T_CURIE) ? '居里转变' : '顺磁性';
  return { ...result, id: p.id, name: p.name, lattice: p.lattice, magnetic, sourceUrls: [SOURCES.pureIron],
    note: '常压理想冷却：液相 → δ(BCC) → γ(FCC) → α(BCC)。约 770°C 的居里转变改变磁性，不改变 BCC 晶格；实际起始温度可能因冷却条件偏移。' };
}
