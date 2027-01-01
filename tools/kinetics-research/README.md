# Kinetics offline research package

Offline, version-controlled evidence chain for the MC-2-2 bainite kinetics
work. Everything here runs from the repository root with plain `node`; the only
input outside the repository is the raw third-party dataset, whose SHA-256 is
verified on every read.

## Data and provenance (verified 2026-12-05)

- Raw source: Zenodo record 15487157 v1.0 (CC BY 4.0), mirrored at
  `github.com/BerndSchuscha/bainite-transformation-kinetics` tag v1.0, commit
  `9e93dde6bd5954c56d933620b8866e646fc81c50`. `MC-2-2_c.json` SHA-256
  `1c841fe8286f405581fb274e0ca03e586d028237c4299a2453fef388f35503d8`.
  Raw files stay outside the repository.
- `tools/extract-kinetics.mjs` hash-verifies the raw files and produces the
  tracked, resampled `tests/fixtures/kinetics-mc22.json` (TTT: keep a point
  when Δf ≥ 0.001 or Δt ≥ 4 s; per-curve interpolation error recorded, max
  0.0088). `tools/build-kinetics-data.mjs` embeds the same series into
  `dist/kinetics-data.js`.
- Field audit (this round): on every TTT and CCT curve of the raw dataset
  `f == fB` exactly and `fM == 0` (checked point-by-point, not assumed). The
  dataset README calls `f` the "phase fraction"; the same group's open-access
  2026 MMTA paper describes their dilatometry practice (DIL805, SEP 1681,
  lever rule, TVDiff smoothing) as computing the fraction of decomposed
  austenite. TTT curves include the cooling segment from 960 °C with f = 0
  throughout; clipping to hold start preserves physical meaning. CCT records
  begin at ≈519 °C with a small measured initial fraction (0.0038 / 0.0106).
  The 540 °C hold shows f = 0 at every point over 10797.98 s.
- Paper access: the Materialia paper full text (DOI 10.1016/j.mtla.2025.102637)
  and the Bloder thesis were blocked from this network (publisher captcha /
  Cloudflare); abstract-level metadata and the dataset were obtained. The
  group's open-access 2026 MMTA paper (DOI 10.1007/s11661-026-08211-1, CC BY
  4.0) and the 2025 JMI uncertainty paper were obtained and used as method
  references only.

## v0.8.0 historical pipeline (`v080/`)

The v0.8.0 offline work fit two families on the six transformation curves
(425–530 °C): Model A (piecewise-linear interpolation of per-curve JMAK
parameters over temperature) and Model S (global 14-parameter JMAK whose
per-curve parameters follow base + slope·(T−475) + step·sigmoid((T−Tc)/w)).

Use a separate checkout for reproduction. The scripts write into the tracked
results directories. Create `artifacts/v080/data/` and point the first command
at your local copy of the raw file. If you omit the argument, the script looks
for `artifacts/v080/data/repo/data/MC-2-2_c.json`. Keep the default output
path for the next three commands. Steps 5 and 6 read the resampled fixture.

Run these steps in order:

1. `node tools/kinetics-research/v080/regen-dense.mjs /path/to/MC-2-2_c.json` — regenerates the dense
   (full-resolution, rounded 3/6 decimals) input `mc22-hold-curves.json` from
   the hash-verified raw file. Model A, Model S and the per-curve fits were run
   on this dense input; the runtime fixture is a coarser resample of the same
   measurements (interpolation error ≤ 0.0088 in fraction).
2. `node tools/kinetics-research/v080/fit-explore.mjs` → `results/percurve.json`
3. `node tools/kinetics-research/v080/loco-explore.mjs` → `results/loco-a.json`
4. `node tools/kinetics-research/v080/loco-sigmoid.mjs` → `results/loco-s.json`
   (produced the Model S numbers reported in docs/VALIDATION.md)
5. `node tools/kinetics-research/v080/loco-sigmoid2.mjs` → `results/fit-sigmoid.json`
   (stride-sampled refit, timing metrics, final all-six fit, 540 check)
6. `node tools/kinetics-research/v080/baseline-loco.mjs` → `results/baseline-loco.json`
   (nearest-neighbor-temperature curve replay, fitted on nothing)

All five result files committed under `v080/results/` were re-executed from the
scripts above on 2026-12-05 and byte-identical output was confirmed against the
original (gitignored) artifacts — the optimization is deterministic, so the
chain is exactly reproducible given the raw dataset.

Verdict (corrected in v0.8.1): the pre-declared gate was per-curve LOCO
MAE ≤ 0.05 AND better than the nearest-neighbor baseline. Model S: 425
0.030 / 450 0.027 / 475 0.054 / 500 0.163 / 525 0.165 / 530 0.073 vs baseline
0.098 / 0.098 / 0.156 / 0.118 / 0.029 / 0.029. The 475 °C fold at 0.054 does
NOT pass the 0.05 threshold (an earlier summary called it "勉强通过" — wrong,
fixed). Model A: 0.056 / 0.028 / 0.019 / 0.140 / 0.048 / 0.053. No family
passed; the runtime stayed reference-only (measured curve replay).

## v0.8.1 bounded research protocol (`v081/`, frozen before any run)

Motivation: v0.8.0 LOCO conflated interpolation with extrapolation and had no
path-transfer test. The physically distinct regime near Bs (incomplete
transformation, T0′-limited, see the group's CFB papers) makes a smooth
global model fail at 500 °C no matter the family. The two measured CCT curves
(1.0 and 0.5 °C/s, transformation spanning ≈519→350 °C) were never used in any
v0.8.0 fit and are the only genuinely unseen data — they are reserved as the
one-shot final validation.

Model families (autonomous ODEs, integrable along arbitrary measured T(t)):

- F1: dp/dt = k(T)·(F(T) − p) — first-order relaxation
- F2: dp/dt = k(T)·(F(T) − p)·(p + p0)^m — autocatalytic, m ∈ [0, 2]
- k(T) = exp(b0 + b1·(T−475) + b2·sigmoid((T−Tc)/w))
- F(T) = clamp(d0 + d1·(T−475) + d2·sigmoid((T−Tc)/w), 0.001, 1)
- No reversal: max(F(T) − p, 0). RK4, step ≤ 0.25 s.

Contamination statement: the six isothermal curves (including their LOCO
residuals for Model S/A) were already observed in v0.8.0. Interior-CV on them
is therefore model-selection evidence only, never final validation. The family
structure above was chosen from physics (relaxation to a T0′-style bound,
autocatalytic nucleation-and-growth) and the same group's 2026 ODE
methodology, not from tuning against LOCO.

Frozen protocol:

- Training data: six isothermal fixture curves (tracked resample).
- Family selection: lower mean interior-CV MAE on held 450 and 475
  (endpoints 425/500 always in training). Full six-fold LOCO is reported for
  the record only.
- Final validation (one shot): integrate the selected family's all-six
  production fit along each CCT curve's measured temperature profile from the
  measured initial fraction; compare point-by-point.
- Gates: interior-CV — held 450 and 475 each MAE ≤ 0.05 AND better than the
  nearest-neighbor baseline (0.0981 / 0.1556 on the fixture). CCT — per curve
  full-path MAE ≤ 0.05, plateau error ≤ 0.05, onset t02 absolute error ≤ 10 s,
  t50 relative error ≤ 20%. calibrated-model requires both gates; anything
  else stays reference-only.
- Metrics reported: full-path MAE/max, plateau error, onset (f = 0.02) time,
  time to half plateau, plus a 540 °C no-transformation check.
- Hyperparameter discipline: two starts per family, fixed structure, no
  sweeps; thresholds unchanged from v0.8.0 where applicable.

Reproduce:

```
node tools/kinetics-research/v081/fit-f1f2.mjs       # stage 1: fit + CV + LOCO
node tools/kinetics-research/v081/validate-cct.mjs   # stage 2: one-shot CCT validation
```

## v0.8.1 results

Run 2026-12-05, exactly per the frozen protocol above (stage 1 fit-f1f2.mjs,
stage 2 validate-cct.mjs run once each). No threshold, gate, temperature point
or family was changed after observing any result.

Stage 1 — interior-CV (family selection, model-selection evidence only):

| family | held 450 MAE | held 475 MAE | mean |
| --- | --- | --- | --- |
| F1 | 0.0287 | 0.0575 | 0.0431 |
| F2 (selected) | 0.0282 | 0.0580 | 0.0431 |

Both means round to 0.0431. The script compares unrounded means calculated from
`v081/results/fit.json`. F2 scored about 0.04306640, below F1 at 0.04310783.
An exact tie would have selected F1.

Both families fail the 0.05 threshold on held 475 (F1 0.0575, F2 0.0580),
though both beat the nearest-neighbor baseline there (0.1556). Held 450
passes (0.0287 / 0.0282 vs 0.0981). Full LOCO, for the record:

| T (°C) | F1 | F2 |
| --- | --- | --- |
| 425 | 0.0344 | 0.0346 |
| 450 | 0.0287 | 0.0282 |
| 475 | 0.0575 | 0.0580 |
| 500 | 0.1656 | 0.1648 |
| 525 | 0.2734 | 0.2143 |
| 530 | 0.0824 | 0.0314 |

Final all-six fits are tight by construction (F2: 0.0105 / 0.0196 / 0.0095 /
0.0039 / 0.0044 / 0.0040) — they show fit capacity, not validation. 540 °C
no-transformation check: over the measured 10797.98 s the models predict
f = 0.0344 (F1) and 0.0363 (F2) where the data show 0 — the F(T) bound does
not reach zero at 540 °C.

Stage 2 — one-shot CCT final validation (F2 only, with both CCT
curves held out of fitting and selection):

| curve | full-path MAE | max dev | plateau (meas→pred) | t02 (s) | t50 (s) | const baseline |
| --- | --- | --- | --- | --- | --- | --- |
| 1.0 °C/s | 0.1179 | 0.2101 | 0.889→1.000 | 12.55→8.37 | 51.61→47.43 | 0.6978 |
| 0.5 °C/s | 0.0938 | 0.2073 | 0.950→1.000 | 5.58→5.58 | 83.7→66.96 | 0.7507 |

CCT gate fails on full-path MAE (≤ 0.05 required) for both curves, and the
plateau is overpredicted by 0.11 / 0.05: the fitted F(T) rises toward 1 at low
temperature, while the data show incomplete transformation (0.889 / 0.950) —
consistent with a T0′-style bound that a smooth global parametrization of F(T)
does not capture. t50 arrives ~8–20% early; onset t02 is within 10 s.

Verdict: `gate failed: reference-only`. Interior-CV fails (475 °C MAE > 0.05) and the
one-shot CCT validation fails (path MAE ≈ 0.09–0.12, plateau overshoot). No
calibrated-model status; runtime stays measured-curve replay. Both CCT curves
have now been observed once and are no longer unseen — any future model
attempt must bring its own held-out evidence (e.g. MC-2-5 or a paper model
with independent validation data).

Honest failure notes for the record:

- The F(T) family (linear + one sigmoid in T, clamped to [0.001, 1]) cannot
  represent a mid-temperature dip in the achievable fraction; the 525 °C LOCO
  residual (0.21–0.27) and the CCT plateau overshoot share this cause.
- Nothing was deleted or re-thresholded after the fact. The 475 °C fold stays
  in every reported table.
- The two families were structurally motivated (relaxation vs autocatalytic
  nucleation-and-growth); no hyperparameter sweeps were run.
