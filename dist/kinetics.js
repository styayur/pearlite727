import { kineticsDataVersion, referenceSteel, holdCurves, noTransformationHold, continuousCooling } from './kinetics-data.js';

export const kineticsVersion = 'kinetics-1';
export const isReference = item => item?.reference?.version === kineticsVersion && item.reference.steel === referenceSteel.id;
export const referenceInfo = referenceSteel;
// The dataset gives no density. Physics and mass readouts use this teaching
// approximation; the value is never presented as a measured quantity.
export const referenceDensity = 7.8;
export const referenceColor = '#97a8a4';
export const playbackChoices = [1, 5, 30, 120];
export const holdTemperatures = [...holdCurves.map(c => c.temperature), noTransformationHold.temperature];
export const noTransformation = noTransformationHold;
export const cctReferenceCurves = continuousCooling;
export { holdCurves };

export const modelStatus = {
  status: 'reference-only',
  summary: '贝氏体等温动力学模型尝试（v0.8.0 JMAK 温度插值、全局 sigmoid；v0.8.1 路径可积分 ODE）经冻结协议留出验证未达正式门槛，'
    + '未标记为 calibrated-model。运行时仅重放实测曲线，不做跨温度模型插值或外推。完整脚本、逐折误差与基线见仓库 tools/kinetics-research/。',
  heldOut: holdCurves.map(c => {
    const T = c.temperature;
    return { temperature: T,
      sigmoidMae: ({425: 0.030, 450: 0.027, 475: 0.054, 500: 0.163, 525: 0.165, 530: 0.073})[T],
      baselineMae: ({425: 0.098, 450: 0.098, 475: 0.156, 500: 0.118, 525: 0.029, 530: 0.029})[T] };
  })
};

const byTemperature = new Map([...holdCurves, noTransformationHold].map(c => [c.temperature, c]));

export function holdCurve(T) { return byTemperature.get(T) ?? null }
export function durationOf(T) { return holdCurve(T)?.durationSeconds ?? null }

// Linear interpolation inside one measured curve. Outside the measured window
// the value clamps to the measured end; no extrapolation is attempted.
export function fractionAt(T, seconds) {
  const curve = holdCurve(T);
  if (!curve) return null;
  const p = curve.points, n = p.length / 2;
  if (n === 0 || seconds <= 0) return 0;
  if (seconds >= p[2 * (n - 1)]) return p[2 * (n - 1) + 1];
  let lo = 0, hi = n - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (p[2 * mid] <= seconds) lo = mid; else hi = mid;
  }
  const t0 = p[2 * lo], f0 = p[2 * lo + 1], t1 = p[2 * hi], f1 = p[2 * hi + 1];
  return f0 + (seconds - t0) * (f1 - f0) / (t1 - t0);
}

export function kineticsState(item) { return isReference(item) ? item.kinetics : null }
export function phaseOf(item) { return kineticsState(item)?.phase ?? null }
export function fractionOf(item) {
  const k = kineticsState(item);
  if (!k || k.phase === 'austenitized') return 0;
  return fractionAt(k.holdT, k.seconds);
}
export function displaySeconds(item) {
  const k = kineticsState(item);
  if (!k || k.phase === 'austenitized') return null;
  return Math.min(k.seconds, durationOf(k.holdT));
}

export function createReferenceItem() {
  return {
    reference: { steel: referenceSteel.id, version: kineticsVersion },
    kinetics: { phase: 'austenitized', holdT: null, seconds: 0, playback: 30 }
  };
}

const phases = ['austenitized', 'holding', 'paused', 'ended', 'stopped'];
function require(ok, message) { if (!ok) throw Error(message) }

export function startHold(item, temperature, playback) {
  const k = kineticsState(item);
  require(k, '请选择实验参考钢');
  require(k.phase === 'austenitized', '这件参考钢已开始过等温处理。实验曲线只覆盖从奥氏体开始的整条路径，请另取一件对比');
  require(holdTemperatures.includes(temperature), '等温温度须为实测温点之一（425–530 °C）或 540 °C 未转变对照');
  require(playbackChoices.includes(playback), '回放倍率须为 1、5、30 或 120');
  k.phase = 'holding'; k.holdT = temperature; k.seconds = 0; k.playback = playback;
}
export function pauseHold(item) {
  const k = kineticsState(item);
  require(k?.phase === 'holding', '请在保温进行中暂停');
  k.phase = 'paused';
}
export function resumeHold(item) {
  const k = kineticsState(item);
  require(k?.phase === 'paused', '请先暂停保温，再继续');
  k.phase = 'holding';
}
export function stopHold(item) {
  const k = kineticsState(item);
  require(['holding', 'paused'].includes(k?.phase), '请选择正在进行的等温处理');
  k.phase = 'stopped';
}

// Called by the workshop tick with the same 50 ms sandbox step as the thermal
// track. Experiment seconds advance by scene speed times the item's playback
// multiplier, so saving and reloading stay byte-deterministic.
export function stepKinetics(item, stepSeconds) {
  const k = kineticsState(item);
  if (!k || k.phase !== 'holding') return false;
  k.seconds += stepSeconds * k.playback;
  const duration = durationOf(k.holdT);
  if (k.seconds >= duration) { k.seconds = duration; k.phase = 'ended' }
  return true;
}

export function validKinetics(item) {
  const k = item.kinetics;
  const id = x => typeof x === 'string' && /^p[1-9]\d{0,8}$/.test(x);
  if (!item.reference || item.reference.steel !== referenceSteel.id ||
    item.reference.version !== kineticsVersion) throw Error('参考钢契约无效');
  if (item.kind !== 'stock' || item.parent !== null || item.parts.length || item.marks.length ||
    item.thermal || item.plastic || item.recipe || item.container || item.flow ||
    item.fixture || item.provenance || item.domain) throw Error('参考钢不携带自由材料契约');
  if (!k || k.phase !== 'austenitized' && !phases.includes(k.phase)) throw Error('参考钢动力学状态无效');
  if (!Number.isFinite(k.seconds) || k.seconds < 0) throw Error('参考钢实验时间无效');
  if (!playbackChoices.includes(k.playback)) throw Error('参考钢回放倍率无效');
  if (k.phase === 'austenitized') {
    if (k.holdT !== null || k.seconds !== 0) throw Error('未开始处理的参考钢不得携带等温状态');
  } else {
    if (!holdTemperatures.includes(k.holdT)) throw Error('参考钢等温温度不在实测温点或未转变对照内');
    const duration = durationOf(k.holdT);
    if (k.seconds > duration + 1e-9) throw Error('参考钢实验时间超过实测时长');
    if (k.phase === 'ended' && Math.abs(k.seconds - duration) > 1e-9) throw Error('实验终点与实测时长不一致');
  }
  if (item.micro && (item.micro.owner !== item.id || !id(item.id))) throw Error('参考钢材料场身份无效');
  return true;
}

export function steelSummary() {
  const c = referenceSteel.composition;
  const parts = Object.entries(c).filter(([element]) => element !== 'P' && element !== 'S')
    .map(([element, wt]) => element + ' ' + wt).join(' · ');
  return `${parts} wt% · P ${c.P} · S ${c.S} wt%`;
}
export const dataIdentity = () => `measured（第三方）· ${referenceSteel.datasetDoi} v${referenceSteel.datasetVersion} · ${referenceSteel.license}`;
