import { advanceCycle, validCycle, validGrains, hotThreshold } from './processing.js';
import { advanceFronts, validFronts } from './solid-state.js';
import { CONST, equilibrium, slowCooled } from './science.js';
import { simulateCooling } from './thermal.js';
import { quenchedProduct, temperStep, temperReduction } from './material-temper.js';
import { materialVersion, legacyMaterialVersion, preset, recipe, supportsQuench, isPureIron, density } from './material-recipes.js';
import { stockMass } from './contact.js';
import { remeltMicro } from './metallogenesis.js';
export { materialVersion, presets, recipe, density, supportsQuench } from './material-recipes.js';
export { constituents } from './material-sections.js';

const ROOM = CONST.MIN_T, MAX_T = CONST.MAX_T, HISTORY_LIMIT = 192;
const modes = ['heat', 'slow', 'quench', 'temper'];
const pathways = ['elemental', 'slow-cooled', 'equilibrium', 'austenite', 'liquid', 'quenching', 'martensite', 'tempered', 'unresolved'];
const treatments = ['none', 'inoculation', 'vibration', 'ultrasound', 'em'];
const nucleations = ['heterogeneous', 'homogeneous'];
const inRange = (x, lo, hi) => Number.isFinite(x) && x >= lo && x <= hi;
const integer = (x, lo, hi) => Number.isSafeInteger(x) && x >= lo && x <= hi;
function requireValue(ok, message) { if (!ok) throw new RangeError(message); }
function validSeed(seed) { requireValue(integer(seed, 0, 0xffffffff), '材料种子须为无符号 32 位整数'); }
function checkSettings(settings) {
  requireValue(settings && inRange(settings.cooling, 0.25, 4), '散热强度须在 0.25–4 之间');
  requireValue(nucleations.includes(settings.nucleation), '形核方式无效');
  requireValue(treatments.includes(settings.treatment), '处理条件无效');
}
function sample(s, tau = null) {
  return { t: s.tick, T: s.temperature, solidFraction: s.solidFraction, nuclei: s.nuclei, tau, structure: s.structure };
}
export function initialThermal(r, seed = 727) {
  recipe(r.id, r.carbon);
  validSeed(seed);
  const s = { version: materialVersion, seed, temperature: ROOM, solidFraction: 1,
    structure: r.carbon === null || isPureIron(r) ? 'elemental' : 'slow-cooled',
    process: null, tick: 0, history: [], coldWork: 0, temperProgress: 0, legacyTemperProgress: null,
    nuclei: null, grainSize: null, grainSeed: seed, front: null, lastSolidification: null };
  s.history.push(sample(s));
  return s;
}

export function startThermal(item, mode, options = {}) {
  const s = item.thermal;
  requireValue(modes.includes(mode), '未知的热处理方式');
  const isCooling = mode === 'slow' || mode === 'quench';
  const defaultTarget = isCooling ? ROOM : mode === 'temper' ? 500 : Math.max(s.temperature, 850);
  const p = { mode, target: options.target ?? defaultTarget,
    cooling: options.cooling ?? (mode === 'quench' ? 4 : 1),
    nucleation: options.nucleation ?? 'heterogeneous', treatment: options.treatment ?? 'none',
    stage: 'ramp', hold: 0 };
  checkSettings(p);
  requireValue(inRange(p.target, ROOM, MAX_T), '目标温度须在 20–1600°C 之间');
  if (mode === 'temper') {
    requireValue(s.structure === 'martensite' || s.structure === 'tempered', '请先将中碳教学配方从奥氏体状态淬火');
    requireValue(inRange(p.target, 350, 650), '示意回火峰温可取 350–650°C');
  }
  requireValue(isCooling ? p.target <= s.temperature : p.target >= s.temperature, '目标温度与处理方向不符');
  if (s.front && !isCooling)
    requireValue(p.target > CONST.T_MELT, '凝固途中可继续冷却，或加热到熔点以上重新熔清');
  if (isPureIron(item.recipe) && !s.front && s.temperature < CONST.T_MELT && s.solidFraction < 1)
    requireValue(!isCooling && p.target > CONST.T_MELT, '请先完成过冷材料的重熔');
  if (s.front && !isCooling) s.front = null;
  s.process = p;
  return p;
}

// Rebuildable playback cache. The save retains inputs and a fractional sample
// cursor, so splitting an item or reloading it never shares mutable solver state.
const trajectories = new Map();
function trajectory(front) {
  const key = [front.seed, front.cooling, front.nucleation, front.treatment].join('/');
  if (!trajectories.has(key)) {
    if (trajectories.size >= 8) trajectories.delete(trajectories.keys().next().value);
    trajectories.set(key, simulateCooling(front));
  }
  return trajectories.get(key);
}
function ironFront(s, p) {
  const front = { cooling: p.cooling, nucleation: p.nucleation, treatment: p.treatment, seed: s.grainSeed, cursor: 0 };
  const { samples } = trajectory(front);
  // Match the item's existing liquid temperature on the initial sensible-heat limb.
  const next = samples.findIndex(row => row.T < s.temperature);
  if (next > 0) {
    const a = samples[next - 1], b = samples[next];
    front.cursor = next - 1 + (a.T - s.temperature) / (a.T - b.T);
  }
  return front;
}

function advanceFront(s, p) {
  const f = s.front;
  const { samples, inputs, treatmentApplied, modelVersion } = trajectory(f);
  const stop = Math.min(samples.length - 1, Math.floor(f.cursor) + 3);
  // Visit intervening samples so a requested stop on the undercooling
  // branch is honoured even when recalescence reverses the slope.
  let tau;
  for (let i = Math.floor(f.cursor) + 1; i <= stop; i++) {
    const a = samples[i - 1], b = samples[i];
    const reached = b.T <= p.target && b.T < a.T;
    const w = reached ? (p.target - a.T) / (b.T - a.T) : 1;
    f.cursor = i - 1 + w;
    s.temperature = reached ? p.target : b.T;
    s.solidFraction = a.solidFraction + w * (b.solidFraction - a.solidFraction);
    s.nuclei = w < 1 ? a.nuclei : b.nuclei;
    s.grainSize = s.nuclei ? s.nuclei ** (-1 / 3) : null;
    tau = a.t + w * (b.t - a.t);
    if (s.solidFraction === 1) {
      s.lastSolidification = { ...inputs, modelVersion, treatmentApplied, tau, nuclei: s.nuclei, grainSize: s.grainSize };
      s.front = null;
    }
    if (reached || !s.front) break;
  }
  s.structure = s.solidFraction === 0 ? 'liquid' : 'elemental';
  return tau;
}

// A normalized enthalpy interval makes pure-element melting/solidification
// continuous at Tm. L is an illustrative playback parameter, not J/g.
function elementStep(s, melting, target, speed, heating) {
  const L = 100;
  const fs = s.solidFraction;
  if (heating && s.temperature < melting && fs < 1) {
    // Heating an undercooled melt must not spontaneously recreate a solid.
    s.temperature = Math.min(target, melting, s.temperature + speed);
    return;
  }
  const h = s.temperature + L * (1 - fs);
  const goal = target + (target > melting || target === melting && !heating ? L : 0);
  const next = heating ? Math.min(goal, h + speed) : Math.max(goal, h - speed);
  s.temperature = next < melting ? next : next > melting + L ? next - L : melting;
  if (next === goal) s.temperature = target;
  s.solidFraction = Math.max(0, Math.min(1, (melting + L - next) / L));
}

function alloyStep(s, r, p, target, speed, heating) {
  s.temperature = heating ? Math.min(target, s.temperature + speed) : Math.max(target, s.temperature - speed);
  const eq = equilibrium(r.carbon, s.temperature);
  const liquid = eq.phases.find(phase => phase.id === 'liquid');
  s.solidFraction = !eq.supported || liquid?.fraction === null ? null : 1 - (liquid?.fraction ?? 0);
  if (s.solidFraction === 0) s.structure = 'liquid';
  else if (s.solidFraction === null) s.structure = 'unresolved';
  else if (s.solidFraction < 1) s.structure = 'equilibrium';
  else if (p.mode === 'quench' && ['austenite', 'quenching'].includes(s.structure)) {
    // A categorical, uncalibrated route: a single-gamma parent, rapid cooling
    // and arrival at the cold endpoint. No Ms, phase percentage or TTT fit.
    s.structure = supportsQuench(r) && eq.regionId === 'gamma' ? 'austenite'
      : supportsQuench(r) ? (s.temperature === ROOM ? 'martensite' : 'quenching') : 'unresolved';
  } else if (p.mode === 'quench' && s.temperature > CONST.T_EUTECTOID) {
    // Do not prepare an austenitizing treatment by quenching directly from liquid.
    s.structure = 'unresolved';
  } else if (s.temperature > CONST.T_EUTECTOID) {
    s.structure = eq.regionId === 'gamma' ? 'austenite' : 'equilibrium';
  } else if (s.temperature === CONST.T_EUTECTOID) {
    s.structure = 'equilibrium';
  } else if (['equilibrium', 'austenite', 'liquid', 'quenching'].includes(s.structure)) {
    s.structure = p.mode === 'slow' && s.structure !== 'quenching' ? 'slow-cooled' : 'unresolved';
  }
}

// Erase the solid surface only once the last solid has melted. On a cut
// face the retained rim and hollow can have different integrated volumes.
function clearMeltedSolid(item) {
  if ((item.marks?.length || item.plastic) && item.size) {
    const volume = stockMass(item) / density(item.recipe);
    const [length,,width] = item.size;
    // Prefer moving the level inside the existing footprint. For a sheet at
    // the minimum thickness or an ingot at the maximum height, adjust the
    // footprint too so newly level dimensions still round-trip through saves.
    const clampDimension = n => Math.max(.1, Math.min(32, n));
    const height = clampDimension(volume / (length * width));
    const newLength = clampDimension(volume / (width * height));
    item.size = [newLength, height, volume / (newLength * height)];
  }
  if (item.marks?.length) item.marks.length = 0;
  delete item.plastic;
  delete item.support;
  delete item.cutOffset;
  delete item.domain;
  item.materialOrigin=item.id;
  item.thermal.coldWork = 0;
  item.thermal.lastSolidification = null;
}

export function stepThermal(item) {
  const { thermal: s, recipe: r } = item, p = s.process;
  if (!p) return false;
  const heating = p.mode === 'heat' || p.mode === 'temper' && p.stage !== 'cool';
  const target = p.stage === 'cool' ? ROOM : p.target;
  const speed = heating ? 30 : (p.mode === 'quench' ? 64 : 18) * Math.sqrt(p.cooling);
  let tau = null;
  const previousFraction = s.solidFraction;
  // Older saves can resume from an already molten item with a solid imprint.
  if (previousFraction === 0) clearMeltedSolid(item);
  if (s.temperature !== target || p.stage === 'hold') {
    if (isPureIron(r) && !heating && !s.front && s.solidFraction === 0 && target < CONST.T_MELT)
      s.front = ironFront(s, p);
    if (s.front) {
      tau = advanceFront(s, p);
    } else if (isPureIron(r) || r.carbon === null) {
      elementStep(s, isPureIron(r) ? CONST.T_MELT : preset(r.id).meltingPoint, target, speed, heating);
      s.structure = s.solidFraction === 0 ? 'liquid' : 'elemental';
    } else {
      alloyStep(s, r, p, target, speed, heating);
    }
    if (s.solidFraction === 0 || (s.solidFraction !== null && previousFraction !== null && s.solidFraction < previousFraction)) {
      if (s.solidFraction === 0 && previousFraction !== 0) {
        s.grainSeed = (s.grainSeed + 0x9e3779b9) >>> 0;
        delete s.grains;
        remeltMicro(item);
        clearMeltedSolid(item);
      }
      s.coldWork *= s.solidFraction ? s.solidFraction / previousFraction : 0;
      if (!s.front) {
        s.nuclei = null;
        s.grainSize = null;
      }
    }
    // Extend the existing illustrative recovery convention to supported
    // iron-based solids. Historical plastic nodes remain an audit trail.
    if (r.carbon !== null && r.carbon <= CONST.C_AUSTENITE_MAX && s.temperature >= 550)
      s.coldWork = Math.max(0, s.coldWork - 0.10);
  }
  if (quenchedProduct(s.structure)) {
    s.temperProgress = temperStep(s.temperProgress, s.temperature);
    if (s.temperProgress > 0) s.structure = 'tempered';
  } else {
    s.temperProgress = 0;
    s.legacyTemperProgress = null;
  }
  if (s.temperature === target) {
    if (p.mode === 'temper' && p.stage === 'ramp') p.stage = 'hold';
    else if (p.stage === 'hold') {
      if (++p.hold >= 24) p.stage = 'cool';
    } else s.process = null;
  }
  if(r.carbon===null && s.temperature>=hotThreshold(r))s.coldWork=Math.max(0,s.coldWork-.05);
  advanceCycle(item,p,startThermal);
  const fronts=advanceFronts(item,p.mode);
  s.tick++;
  const row=sample(s,tau);
  if(s.grains)row.grains=structuredClone(s.grains);
  if(fronts)row.fronts=fronts;
  if(s.structure==='tempered')row.dose=s.temperProgress;
  s.history.push(row);
  if (s.history.length > HISTORY_LIMIT) s.history.shift();
  return true;
}

export function applyColdWork(item, amount) {
  requireValue(inRange(amount, 0, 1), '冷作增量须为 0–1 的有限数值');
  requireValue(item.thermal.solidFraction === 1, '仅能对完全凝固的材料加工');
  item.thermal.coldWork = Math.min(1, item.thermal.coldWork + amount);
}

export function resistance({ recipe: r, thermal: s }) {
  // Unresolved states use a neutral contact baseline. Only the slow-cooled
  // steel route borrows constituent mass fractions just below the eutectoid.
  let base = 1;
  if (r.id === 'copper') base = 0.75;
  else if (r.id === 'aluminium') base = 0.55;
  else if (isPureIron(r)) base = 0.95;
  else if (quenchedProduct(s.structure)) {
    base = 2.50 - temperReduction(s);
  } else if (s.structure === 'slow-cooled' && r.carbon <= CONST.C_AUSTENITE_MAX) {
    const state = slowCooled(r.carbon);
    base = 0.95 + 0.60 * state.pearliteFraction + 0.80 * state.proeutectoidCementiteFraction;
  }
  const hot = 1 - 0.55 * (s.temperature - ROOM) / (MAX_T - ROOM);
  return (base + 0.30 * s.coldWork) * hot;
}

const fraction = x => x === null || inRange(x, 0, 1);
const count = x => x === null || integer(x, 0, 512);
const grainMatches = (n, size) => count(n) && (n ? inRange(size, 0, 1) && Math.abs(size - n ** (-1 / 3)) < 1e-12 : size === null);
function checkSaved(ok) { requireValue(ok, '热历史、成分与过程状态不一致'); }

function checkThermal(item, legacy) {
  const { thermal: s, recipe: r } = item;
  recipe(r.id, r.carbon);
  requireValue(s && s.version === (legacy ? legacyMaterialVersion : materialVersion), '热模型存档版本不兼容');
  validSeed(s.seed);
  validSeed(s.grainSeed);
  checkSaved(s.seed === item.seed && integer(s.tick, 0, Number.MAX_SAFE_INTEGER - 1));
  checkSaved(inRange(s.temperature, ROOM, MAX_T) && fraction(s.solidFraction) && pathways.includes(s.structure));
  checkSaved(inRange(s.coldWork, 0, 1) && inRange(s.temperProgress, 0, 1) && grainMatches(s.nuclei, s.grainSize));
  checkSaved((s.structure === 'liquid') === (s.solidFraction === 0));
  if (['martensite', 'tempered', 'quenching'].includes(s.structure)) checkSaved(supportsQuench(r) && s.solidFraction === 1);
  if (quenchedProduct(s.structure)) checkSaved(s.temperature < CONST.T_EUTECTOID);
  if (legacy) {
    if (s.structure === 'martensite') checkSaved(s.temperProgress < 1);
    if (s.structure === 'tempered') checkSaved(s.temperProgress === 1);
  } else {
    checkSaved(fraction(s.legacyTemperProgress));
    if (!quenchedProduct(s.structure)) checkSaved(s.temperProgress === 0 && s.legacyTemperProgress === null);
    if (s.structure === 'tempered') checkSaved(s.temperProgress > 0 || s.legacyTemperProgress === 1);
  }
  if (isPureIron(r) || r.carbon === null) {
    checkSaved(s.solidFraction !== null && ['elemental', 'liquid'].includes(s.structure));
    const melting = isPureIron(r) ? CONST.T_MELT : preset(r.id).meltingPoint;
    if (s.temperature > melting) checkSaved(s.solidFraction === 0);
    if (s.temperature < melting && !isPureIron(r)) checkSaved(s.solidFraction === 1);
    if (s.temperature < melting && s.solidFraction < 1)
      checkSaved(isPureIron(r) && s.temperature >= 1100 && (s.front || s.process?.mode === 'heat' && s.process.target > melting));
  } else {
    const eq = equilibrium(r.carbon, s.temperature);
    const liquid = eq.phases.find(p => p.id === 'liquid');
    // v1 saved the missing high-carbon arm as unresolved. Preserve those
    // historical snapshots (and their enthalpy) until the next thermal step.
    const oldGap = r.carbon > CONST.C_EUTECTIC && s.temperature > CONST.T_EUTECTIC
      && s.temperature < CONST.T_MELT && s.solidFraction === null && s.structure === 'unresolved';
    checkSaved(oldGap || s.solidFraction === (liquid?.fraction === null ? null : 1 - (liquid?.fraction ?? 0)));
    if (s.structure === 'austenite') checkSaved(eq.regionId === 'gamma');
  }
  checkSaved(validGrains(s.grains) && (!s.grains || s.solidFraction!==0));
  if (s.process !== null) {
    checkSaved(s.process && validCycle(item,s.process));
    const p = s.process;
    checkSaved(p && modes.includes(p.mode) && inRange(p.target, ROOM, MAX_T));
    checkSettings(p);
    checkSaved(['ramp', 'hold', 'cool'].includes(p.stage) && integer(p.hold, 0, 24));
    if (p.mode === 'temper') {
      checkSaved(inRange(p.target, 350, 650) && ['martensite', 'tempered'].includes(s.structure));
      checkSaved(p.stage !== 'ramp' || p.hold === 0);
      checkSaved(p.stage !== 'hold' || s.temperature === p.target && p.hold < 24);
      checkSaved(p.stage !== 'cool' || p.hold === 24 && s.temperature <= p.target);
    } else checkSaved(p.stage === 'ramp' && p.hold === 0);
    if (p.mode === 'slow' || p.mode === 'quench') checkSaved(p.target <= s.temperature);
    else if (p.stage === 'ramp') checkSaved(p.target >= s.temperature);
  }
  if (s.front !== null) {
    const f = s.front;
    checkSaved(isPureIron(r) && f && f.seed === s.grainSeed && inRange(f.cursor, 0, 320) && f.cursor < 320 && s.solidFraction < 1);
    checkSettings(f);
    checkSaved(!s.process || ['slow', 'quench'].includes(s.process.mode));
    // A forged cursor must not make a liquid item jump to a different branch
    // after load. This recomputation is bounded and shared with normal playback.
    const samples = trajectory(f).samples, index = Math.floor(f.cursor), w = f.cursor - index;
    const a = samples[index], b = samples[index + 1];
    checkSaved(Math.abs(a.T + w * (b.T - a.T) - s.temperature) < 1e-8);
    checkSaved(Math.abs(a.solidFraction + w * (b.solidFraction - a.solidFraction) - s.solidFraction) < 1e-8);
  }
  if (s.lastSolidification !== null) {
    const last = s.lastSolidification;
    checkSaved(isPureIron(r) && last && integer(last.seed, 0, 0xffffffff) && integer(last.nuclei, 1, 512));
    checkSaved(last.modelVersion === 'pearlite727-thermal-illustrative-1');
    checkSettings(last);
    checkSaved(grainMatches(last.nuclei, last.grainSize) && inRange(last.tau, 0, 3600)
      && last.effectiveNucleation === (last.treatment === 'inoculation' ? 'heterogeneous' : last.nucleation)
      && last.treatmentApplied === ['none', 'inoculation'].includes(last.treatment));
  }
  checkSaved(Array.isArray(s.history) && s.history.length >= 1 && s.history.length <= HISTORY_LIMIT);
  let step = s.tick - s.history.length + 1;
  let previous = null;
  for (const row of s.history) {
    checkSaved(row && validGrains(row.grains));
    checkSaved(row && row.t === step++ && row.t >= 0 && inRange(row.T, ROOM, MAX_T) && fraction(row.solidFraction)
      && count(row.nuclei) && pathways.includes(row.structure) && (row.tau === null || inRange(row.tau, 0, 3600)));
    checkSaved(validFronts(row,r.carbon) && (row.dose===undefined ||
      row.structure==='tempered' && inRange(row.dose,0,1)));
    if (row.t === 0) checkSaved(row.T === ROOM && row.solidFraction === 1
      && row.structure === (r.carbon === null || isPureIron(r) ? 'elemental' : 'slow-cooled'));
    if (previous && row.structure === 'martensite' && previous.structure !== 'martensite')
      checkSaved(row.T === ROOM && ['austenite', 'quenching'].includes(previous.structure));
    if (previous && row.structure === 'tempered' && previous.structure !== 'tempered') checkSaved(previous.structure === 'martensite');
    previous = row;
  }
  const last = s.history.at(-1);
  checkSaved(last.T === s.temperature && last.solidFraction === s.solidFraction && last.structure === s.structure && last.nuclei === s.nuclei);
  if (!legacy && quenchedProduct(s.structure)) {
    const replayed = replayTemper(s.history);
    if (replayed !== null) checkSaved(s.legacyTemperProgress === null && Math.abs(replayed - s.temperProgress) < 1e-12);
  }
  return true;
}

export function validateThermal(item) { return checkThermal(item, false); }

function replayTemper(history) {
  let first = history.length - 1;
  while (first > 0 && quenchedProduct(history[first - 1].structure)) first--;
  if (first === 0 || history[first].structure !== 'martensite' || history[first].T !== ROOM) return null;
  let q = 0;
  for (let i = first + 1; i < history.length; i++) q = temperStep(q, history[i].T);
  return q;
}

export function migrateLegacyThermal(item) {
  checkThermal(item, true);
  const s = item.thermal;
  const oldProgress = s.temperProgress;
  s.version = materialVersion;
  s.temperProgress = 0;
  s.legacyTemperProgress = null;
  if (!quenchedProduct(s.structure)) return;
  const replayed = replayTemper(s.history);
  if (replayed === null) s.legacyTemperProgress = oldProgress;
  else s.temperProgress = replayed;
}
