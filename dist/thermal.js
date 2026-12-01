/**
 * PearLite727: an illustrative, lumped-temperature solidification experiment.
 *
 * This is NOT a calibrated prediction for iron, any alloy, or an ultrasound
 * apparatus. The melting-point reference is approximately 1538 °C for pure
 * iron at ordinary pressure. All kinetic and heat-transfer parameters below
 * are chosen for a legible teaching experiment. Time is dimensionless model
 * time τ, cooling is a dimensionless heat-transfer multiplier, and grain size
 * is a relative length. Neither seconds nor micrometres are predicted.
 *
 * The solved heat balance, with unit normalized heat capacity, is
 *   ΔT = -q_out + latentEquivalent * Δf_s
 *   q_out = conductance * cooling * (T - T_environment) * Δτ.
 * Thus temperature is an OUTPUT, not an imposed constant cooling rate.
 * H = T - latentEquivalent * f_s satisfies H + cumulative q_out = H_initial.
 * Potential nucleation sites have seeded activation undercoolings and seeded
 * cumulative-hazard budgets. Above a site's threshold its integrated
 * activation rate rises quadratically with excess undercooling. Growth is an
 * illustrative undercooling-dependent rule, NOT atomistic simulation.
 */

const MODEL_VERSION = 'pearlite727-thermal-illustrative-1';
const MELTING_C = 1538;
const INITIAL_C = 1600;
const ENVIRONMENT_C = 1000;
const FINISH_C = 1100;
const LATENT_EQUIVALENT_K = 180;
const CONDUCTANCE = 0.004;

const SOURCES = [
  {
    title: 'Royal Society of Chemistry: Iron, melting point 1538 °C',
    url: 'https://periodic-table.rsc.org/element/26/iron',
    use: 'Source of the approximate pure-iron melting-point reference only.',
  },
  {
    title: 'NIST Alloy Data: condition-specific thermophysical measurements',
    url: 'https://www.nist.gov/mml/acmd/trc/nist-alloy-data',
    use: 'Explains data provenance and experimental uncertainty; this demo has not been fitted to that database.',
  },
  {
    title: 'MOOSE Phase Field Module: nucleation and grain-growth modelling',
    url: 'https://mooseframework.inl.gov/modules/phase_field/',
    use: 'Further reading on quantitative models; MOOSE is not used by this illustrative solver.',
  },
];

/** Seeded, local PRNG. Same inputs and model version produce identical output. */
function randomGenerator(seed) {
  let state = Number(seed) >>> 0;
  return () => {
    state += 0x6D2B79F5;
    let n = state;
    n = Math.imul(n ^ (n >>> 15), n | 1);
    n ^= n + Math.imul(n ^ (n >>> 7), n | 61);
    return ((n ^ (n >>> 14)) >>> 0) / 4294967296;
  };
}

function validCooling(value) {
  const n = Number(value ?? 1);
  if (!Number.isFinite(n) || n < 0.25 || n > 4) {
    throw new RangeError('cooling must be a finite dimensionless multiplier between 0.25 and 4.');
  }
  return n;
}

function resample(raw, count = 321) {
  const end = raw[raw.length - 1].t;
  let j = 0;
  return Array.from({ length: count }, (_, i) => {
    const t = end * i / (count - 1);
    while (j < raw.length - 2 && raw[j + 1].t < t) j++;
    const a = raw[j], b = raw[j + 1] ?? a;
    const w = b.t > a.t ? (t - a.t) / (b.t - a.t) : 0;
    return {
      t,
      T: a.T + (b.T - a.T) * w,
      solidFraction: Math.max(0, Math.min(1, a.solidFraction + (b.solidFraction - a.solidFraction) * w)),
      nuclei: w >= 1 ? b.nuclei : a.nuclei,
    };
  });
}

/**
 * @param {object} [options]
 * @param {number} [options.cooling=1] Dimensionless heat-transfer multiplier, 0.25..4.
 * @param {'heterogeneous'|'homogeneous'} [options.nucleation='heterogeneous']
 * @param {number} [options.seed=727] Reproducible random seed.
 * @param {'none'|'inoculation'|'vibration'|'ultrasound'|'em'} [options.treatment='none']
 * @returns {object} 321 synchronized model samples, evidence metadata, and energy ledger.
 *
 * Inoculation means an illustrative increase in available heterogeneous sites
 * and decrease in their activation thresholds; it necessarily uses the
 * heterogeneous pathway. Vibration/ultrasound/em are metadata-only extensions
 * and return the same calculation as 'none'. No equipment gain is fabricated.
 */
export function simulateCooling(options = {}) {
  const cooling = validCooling(options.cooling);
  const nucleation = options.nucleation ?? 'heterogeneous';
  if (!['heterogeneous', 'homogeneous'].includes(nucleation)) {
    throw new RangeError('nucleation must be heterogeneous or homogeneous.');
  }
  const seed = Number(options.seed ?? 727) >>> 0;
  const treatment = options.treatment ?? 'none';
  if (!['none', 'inoculation', 'vibration', 'ultrasound', 'em'].includes(treatment)) {
    throw new RangeError('Unknown treatment.');
  }
  const isInoculated = treatment === 'inoculation';
  const effectiveNucleation = isInoculated ? 'heterogeneous' : nucleation;
  const treatmentApplied = treatment === 'none' || isInoculated;
  const rng = randomGenerator(seed);
  const siteCount = isInoculated ? 512 : 96;
  const thresholdBase = isInoculated ? 6 : effectiveNucleation === 'homogeneous' ? 90 : 15;
  const thresholdSpan = isInoculated ? 14 : effectiveNucleation === 'homogeneous' ? 50 : 30;
  const sites = Array.from({ length: siteCount }, () => ({
    threshold: thresholdBase + thresholdSpan * rng(),
    liquidPosition: rng(),
    hazardBudget: -Math.log(Math.max(Number.EPSILON, 1 - rng())),
    hazard: 0,
    activated: false,
  }));

  let t = 0, T = INITIAL_C, fs = 0, nuclei = 0;
  let heatRemoved = 0, maxEnergyResidual = 0;
  let nucleationTemperature = null, nucleationTime = null;
  let minimumTemperatureSinceNucleation = null, maximumRecalescence = 0;
  let maxUndercoolingDuringSolidification = 0;
  let completeSolidificationTime = null;
  const dt = 0.025 / Math.max(1, cooling);
  const maxTime = 900 / cooling;
  const recordInterval = 0.25 / cooling;
  let nextRecord = recordInterval;
  const raw = [{ t, T, solidFraction: fs, nuclei }];

  while (t < maxTime) {
    const step = Math.min(dt, maxTime - t);
    // Heat loss comes from the evolving material temperature.
    const qOut = CONDUCTANCE * cooling * (T - ENVIRONMENT_C) * step;
    const cooledT = T - qOut;
    const undercooling = Math.max(0, MELTING_C - cooledT);
    if (fs < 1) {
      for (const site of sites) {
        if (site.activated || site.liquidPosition <= fs) continue;
        if (undercooling >= site.threshold) {
          site.hazard += 0.12 * Math.pow((undercooling - site.threshold) / 10, 2) * step;
        }
        if (site.hazard >= site.hazardBudget) {
          site.activated = true;
          nuclei++;
          if (nucleationTemperature === null) {
            nucleationTemperature = cooledT;
            nucleationTime = t + step;
            minimumTemperatureSinceNucleation = cooledT;
          }
        }
      }
      maxUndercoolingDuringSolidification = Math.max(maxUndercoolingDuringSolidification, undercooling);
    }

    // Remaining-liquid exponent gives finite completion. The thermal cap
    // prevents released latent heat from driving solidification above T_m.
    const growth = nuclei && undercooling > 0 && fs < 1
      ? 0.006 * Math.cbrt(nuclei) * Math.pow(undercooling / 10, 1.2)
        * Math.pow(1 - fs, 2 / 3) * step
      : 0;
    const thermalLimit = undercooling / LATENT_EQUIVALENT_K;
    const df = Math.max(0, Math.min(1 - fs, growth, thermalLimit));
    fs = Math.min(1, fs + df);
    T = cooledT + LATENT_EQUIVALENT_K * df;
    t += step;
    heatRemoved += qOut;
    const residual = INITIAL_C - (T - LATENT_EQUIVALENT_K * fs) - heatRemoved;
    maxEnergyResidual = Math.max(maxEnergyResidual, Math.abs(residual));

    if (nucleationTime !== null && completeSolidificationTime === null) {
      minimumTemperatureSinceNucleation = Math.min(minimumTemperatureSinceNucleation, T);
      maximumRecalescence = Math.max(maximumRecalescence, T - minimumTemperatureSinceNucleation);
    }
    if (fs >= 1 && completeSolidificationTime === null) completeSolidificationTime = t;

    if (t >= nextRecord || (nucleationTime !== null && Math.abs(nucleationTime - t) < step / 2)) {
      raw.push({ t, T, solidFraction: fs, nuclei });
      nextRecord = t + recordInterval;
    }
    if (fs >= 1 && T <= FINISH_C) break;
  }
  if (raw[raw.length - 1].t !== t) raw.push({ t, T, solidFraction: fs, nuclei });

  const energyResidual = INITIAL_C - (T - LATENT_EQUIVALENT_K * fs) - heatRemoved;
  const notes = [
    '教学模型，未用某一牌号的实验数据标定；除约1538°C熔点参考外，参数均为演示设定。',
    '时间τ、冷却强度和相对晶粒尺寸均为归一化量，不对应秒、设备功率或微米。',
    '假设试样内部温度均匀；不计算传热空间梯度、溶质偏析、枝晶结构或真实力学性能。',
    '相对晶粒尺寸=N^(-1/3)，只表达等体积、等轴晶理想化下的数量—尺寸关系。',
    '均质与异质形核的阈值分布及累积激活速率仅表达能垒与等待时间差异，不是铁的实测形核过冷度。',
  ];
  if (isInoculated) notes.push('孕育剂在此仅示意增加异质形核位置并降低激活阈值，未模拟任何具体添加剂。');
  if (isInoculated && nucleation === 'homogeneous') notes.push('加入孕育剂后采用异质形核路径；effectiveNucleation 已据此更改。');
  if (!treatmentApplied) notes.push('所选处理尚无标定模型，本次按无处理计算；未添加设备效果增益。');

  return {
    modelLevel: 'illustrative',
    modelVersion: MODEL_VERSION,
    inputs: { cooling, nucleation, effectiveNucleation, seed, treatment },
    treatmentApplied,
    samples: resample(raw),
    stats: {
      nucleationTemperature,
      nucleationTime,
      undercooling: nucleationTemperature === null ? null : MELTING_C - nucleationTemperature,
      finalNuclei: nuclei,
      characteristicGrainSize: nuclei ? Math.pow(nuclei, -1 / 3) : null,
      finalSolidFraction: fs,
      finalTemperature: T,
      completeSolidificationTime,
      recalescence: maximumRecalescence,
      maxUndercoolingDuringSolidification,
      duration: t,
      completed: fs >= 1,
      energy: {
        unit: 'normalized-heat-capacity·K',
        heatRemoved,
        latentHeatReleased: LATENT_EQUIVALENT_K * fs,
        sensibleHeatChange: T - INITIAL_C,
        residual: energyResidual,
        maxResidual: maxEnergyResidual,
      },
    },
    units: {
      t: 'τ（归一化模型时间，非秒）',
      T: '°C（温标；过程数值未经标定）',
      undercooling: 'K（温差；模型值）',
      cooling: 'dimensionless（散热强度）',
      solidFraction: '0–1（教学模型固相比例）',
      characteristicGrainSize: 'relative-length（相对长度，非μm）',
    },
    parameters: {
      meltingTemperature: MELTING_C,
      initialTemperature: INITIAL_C,
      environmentTemperature: ENVIRONMENT_C,
      latentEquivalentK: LATENT_EQUIVALENT_K,
      normalizedHeatCapacity: 1,
      conductance: CONDUCTANCE,
      potentialNucleationSites: siteCount,
      nucleationThresholdRange: [thresholdBase, thresholdBase + thresholdSpan],
    },
    extensions: {
      vibration: '需限定材料与装置，建立流动/晶体碎化等机制模型；当前未计算。',
      ultrasound: '需声场、空化、声流与形核数据；当前未计算。',
      em: '需电磁场—流场—温度/溶质耦合数据；当前未计算。',
    },
    notes,
    sources: SOURCES.map(source => ({ ...source })),
  };
}

/**
 * Compare cooling multipliers with the SAME seed. These are model experiments,
 * not measured curves or universal laws. Returns an array for direct plotting.
 * @param {object} [options] simulateCooling options plus optional coolingValues[].
 */
export function coolingSweep(options = {}) {
  const values = options.coolingValues ?? [0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4];
  if (!Array.isArray(values) || values.length < 1 || values.length > 32) {
    throw new RangeError('coolingValues must contain 1 to 32 values.');
  }
  return values.map(cooling => {
    const result = simulateCooling({ ...options, cooling });
    return {
      cooling,
      nucleationTemperature: result.stats.nucleationTemperature,
      undercooling: result.stats.undercooling,
      finalNuclei: result.stats.finalNuclei,
      characteristicGrainSize: result.stats.characteristicGrainSize,
      recalescence: result.stats.recalescence,
      completeSolidificationTime: result.stats.completeSolidificationTime,
      modelLevel: 'illustrative',
      modelVersion: MODEL_VERSION,
      timeUnit: 'τ',
      grainSizeUnit: 'relative-length',
    };
  });
}
