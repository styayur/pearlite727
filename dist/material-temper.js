import { CONST } from './science.js';

export const quenchedProduct = structure => structure === 'martensite' || structure === 'tempered';

// Each active thermal tick samples the temperature once. Ramps, holds and
// cooling use the same teaching rate; wall-clock time does not enter it.
export function temperStep(progress, temperature) {
  if (temperature < 350 || temperature >= CONST.T_EUTECTOID) return progress;
  const rate = (Math.min(temperature, 650) - 300) / 10000;
  return progress + (1 - progress) * rate;
}

// Reduction from the 2.50 quenched contact baseline, shared by the section
// and the tool response. Old progress contributes only its known baseline.
export function temperReduction(s) {
  const prior = 0.80 * (s.legacyTemperProgress ?? 0);
  return prior + (1 - prior) * s.temperProgress;
}
