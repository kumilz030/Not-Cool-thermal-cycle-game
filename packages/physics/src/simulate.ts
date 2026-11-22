import { FLUIDS, PHYSICS_MODEL_VERSION, R, SAMPLES_PER_STEP, type Fluid } from "./constants";
import type {
  Design,
  Environment,
  Metrics,
  PathResult,
  ReservoirUse,
  Sample,
  SimulationResult,
  State,
  StepResult,
  StepSpec,
  Totals,
  Violation,
} from "./types";
import { getPaths, validateDesign } from "./validate";

const T_TOL_K = 1e-6;
const CLOSE_REL_TOL = 1e-3;

function state(n: number, T_K: number, V_m3: number): State {
  return { T_K, V_m3, P_Pa: (n * R * T_K) / V_m3 };
}

interface StepPhysics {
  end: State;
  irreversible?: boolean;
  q: number;
  w: number;
  dS: number;
  /** Gas state at fraction f ∈ [0, 1] of the step, and heat absorbed so far. */
  at(f: number): { T: number; V: number; q: number };
}

/** Reversible ideal-gas processes with constant heat capacities. */
function stepPhysics(n: number, fluid: Fluid, s: State, spec: StepSpec): StepPhysics {
  const Cv = n * fluid.Cv_m;
  const Cp = Cv + n * R;
  const { T_K: T1, V_m3: V1, P_Pa: P1 } = s;
  switch (spec.process) {
    case "isobaric": {
      const r = spec.V_ratio as number;
      const V2 = r * V1;
      const T2 = r * T1;
      return {
        end: state(n, T2, V2),
        w: -P1 * (V2 - V1),
        q: Cp * (T2 - T1),
        dS: Cp * Math.log(T2 / T1),
        at: (f) => {
          const V = V1 + f * (V2 - V1);
          const T = (T1 * V) / V1;
          return { T, V, q: Cp * (T - T1) };
        },
      };
    }
    case "isochoric": {
      const T2 = spec.T_end_K as number;
      return {
        end: state(n, T2, V1),
        w: 0,
        q: Cv * (T2 - T1),
        dS: Cv * Math.log(T2 / T1),
        at: (f) => {
          const T = T1 + f * (T2 - T1);
          return { T, V: V1, q: Cv * (T - T1) };
        },
      };
    }
    case "isothermal": {
      const r = spec.V_ratio as number;
      const V2 = r * V1;
      const w = -n * R * T1 * Math.log(r);
      return {
        end: state(n, T1, V2),
        w,
        q: -w,
        dS: n * R * Math.log(r),
        at: (f) => {
          const V = V1 * Math.pow(r, f);
          return { T: T1, V, q: n * R * T1 * Math.log(V / V1) };
        },
      };
    }
    case "freeExpansion": {
      // Expansion into a vacuum: no work, no heat, so an ideal gas keeps its temperature.
      // Entropy is a state function, so ΔS_sys equals that of the reversible isotherm.
      const r = spec.V_ratio as number;
      const V2 = r * V1;
      return {
        end: state(n, T1, V2),
        irreversible: true,
        w: 0,
        q: 0,
        dS: n * R * Math.log(r),
        at: (f) => ({ T: T1, V: V1 + f * (V2 - V1), q: 0 }),
      };
    }
    case "adiabatic": {
      // Reversible adiabat: T V^(γ−1) = const, i.e. V2 = V1 (T1/T2)^(Cv,m/R).
      const T2 = spec.T_end_K as number;
      const k = fluid.Cv_m / R;
      const V2 = V1 * Math.pow(T1 / T2, k);
      return {
        end: state(n, T2, V2),
        w: Cv * (T2 - T1),
        q: 0,
        dS: 0,
        at: (f) => {
          const V = V1 * Math.pow(V2 / V1, f);
          return { T: T1 * Math.pow(V1 / V, 1 / k), V, q: 0 };
        },
      };
    }
  }
}

function entropyFromStart(n: number, fluid: Fluid, start: State, T: number, V: number): number {
  return n * fluid.Cv_m * Math.log(T / start.T_K) + n * R * Math.log(V / start.V_m3);
}

/**
 * Time a step needs when heat flows at rate kappa × |T_reservoir − T_gas|.
 * A gas at exactly the reservoir temperature exchanges heat infinitely slowly.
 */
function stepDuration(ph: StepPhysics, reservoirT: number, kappa: number): number {
  let t = 0;
  for (let i = 0; i < SAMPLES_PER_STEP; i++) {
    const a = ph.at(i / SAMPLES_PER_STEP);
    const b = ph.at((i + 1) / SAMPLES_PER_STEP);
    const dq = b.q - a.q;
    if (dq === 0) continue;
    const Tmid = (a.T + b.T) / 2;
    const drive = dq > 0 ? reservoirT - Tmid : Tmid - reservoirT;
    if (drive <= T_TOL_K) return Infinity;
    t += Math.abs(dq) / (kappa * drive);
  }
  return t;
}

function simulatePath(design: Design, env: Environment, steps: StepSpec[], p: number, violations: Violation[]): PathResult {
  const fluid = FLUIDS[design.fluid];
  const n = design.amount_mol;
  const start = state(n, design.start.T_K, design.start.V_m3);
  let cur = start;
  const results: StepResult[] = [];

  steps.forEach((spec, i) => {
    const ph = stepPhysics(n, fluid, cur, spec);
    const samples: Sample[] = [];
    let Tmin = Infinity;
    let Tmax = -Infinity;
    for (let k = 0; k <= SAMPLES_PER_STEP; k++) {
      const { T, V } = ph.at(k / SAMPLES_PER_STEP);
      Tmin = Math.min(Tmin, T);
      Tmax = Math.max(Tmax, T);
      samples.push({ T_K: T, V_m3: V, P_Pa: (n * R * T) / V, S_J_per_K: entropyFromStart(n, fluid, start, T, V) });
    }
    const dU = n * fluid.Cv_m * (ph.end.T_K - cur.T_K);
    const dH = dU + n * R * (ph.end.T_K - cur.T_K);
    if (Math.abs(dU - (ph.q + ph.w)) > 1e-9 * Math.max(1, Math.abs(dU), Math.abs(ph.q))) {
      violations.push({ code: "energy", path: p, step: i, message: "Energy does not balance: ΔU ≠ q + w." });
    }

    let reservoir: ReservoirUse = "none";
    let dSsurr = 0;
    let duration: number | null = null;
    const res = env.reservoirs;
    if (!res) {
      reservoir = ph.q === 0 ? "none" : "ideal";
      dSsurr = -ph.dS;
    } else if (ph.q !== 0) {
      // Heat flows in from the coldest reservoir that is at least as hot as the gas, and out to the
      // hottest reservoir that is at least as cold. That is the least wasteful choice, and it lets a
      // heat pump take heat from the cold side and deliver it to the hot side.
      const absorbing = ph.q > 0;
      if (absorbing) reservoir = Tmax <= res.cold_K + T_TOL_K ? "cold" : "hot";
      else reservoir = Tmin >= res.hot_K - T_TOL_K ? "hot" : "cold";
      const Tres = reservoir === "hot" ? res.hot_K : res.cold_K;
      dSsurr = -ph.q / Tres;
      if (absorbing && Tmax > res.hot_K + T_TOL_K) {
        violations.push({
          code: "heatDirection", path: p, step: i,
          message: `The gas absorbs heat while hotter (up to ${Tmax.toFixed(1)} K) than the hottest reservoir (${res.hot_K} K). Heat cannot flow from cold to hot by itself.`,
        });
      }
      if (!absorbing && Tmin < res.cold_K - T_TOL_K) {
        violations.push({
          code: "heatDirection", path: p, step: i,
          message: `The gas releases heat while colder (down to ${Tmin.toFixed(1)} K) than the coldest reservoir (${res.cold_K} K). Heat cannot flow from cold to hot by itself.`,
        });
      }
      if (env.heatTransfer) {
        const kappa = reservoir === "hot" ? env.heatTransfer.kappa_hot_W_per_K : env.heatTransfer.kappa_cold_W_per_K;
        duration = stepDuration(ph, Tres, kappa);
      }
    }
    if (env.reservoirs && env.heatTransfer && ph.q === 0) duration = 0;

    const dSuniv = ph.dS + dSsurr;
    if (env.reservoirs && dSuniv < -1e-9) {
      violations.push({ code: "secondLaw", path: p, step: i, message: `ΔS_univ = ${dSuniv.toFixed(3)} J/K is negative. This step would violate the second law.` });
    }

    results.push({
      index: i, spec, start: cur, end: ph.end,
      q_J: ph.q, w_J: ph.w, dU_J: dU, dH_J: dH,
      dS_sys_J_per_K: ph.dS, dS_surr_J_per_K: dSsurr, dS_univ_J_per_K: dSuniv,
      reservoir, irreversible: !!ph.irreversible, duration_s: duration, samples,
    });
    cur = ph.end;
  });

  const totals: Totals = { q_J: 0, w_J: 0, dU_J: 0, dS_sys_J_per_K: 0, dS_surr_J_per_K: 0, dS_univ_J_per_K: 0 };
  for (const r of results) {
    totals.q_J += r.q_J;
    totals.w_J += r.w_J;
    totals.dU_J += r.dU_J;
    totals.dS_sys_J_per_K += r.dS_sys_J_per_K;
    totals.dS_surr_J_per_K += r.dS_surr_J_per_K;
    totals.dS_univ_J_per_K += r.dS_univ_J_per_K;
  }
  const closed =
    results.length > 1 &&
    Math.abs(cur.T_K - start.T_K) / start.T_K < CLOSE_REL_TOL &&
    Math.abs(cur.V_m3 - start.V_m3) / start.V_m3 < CLOSE_REL_TOL;
  return { index: p, steps: results, totals, end: cur, closed, metrics: metrics(results, totals, closed, env) };
}

function metrics(steps: StepResult[], totals: Totals, closed: boolean, env: Environment): Metrics {
  const netWorkOut = -totals.w_J;
  let heatIn = 0;
  let heatOut = 0;
  let heatToHot = 0;
  let heatFromCold = 0;
  for (const s of steps) {
    if (s.q_J > 0) heatIn += s.q_J;
    else heatOut += s.q_J;
    if (s.reservoir === "hot" && s.q_J < 0) heatToHot -= s.q_J;
    if (s.reservoir === "cold" && s.q_J > 0) heatFromCold += s.q_J;
  }
  const efficiency = closed && heatIn > 0 && netWorkOut > 0 ? netWorkOut / heatIn : null;
  const workIn = -netWorkOut;
  const performanceFactor = closed && workIn > 0 && heatToHot > 0 ? heatToHot / workIn : null;
  let clausius: number | null = null;
  if (env.reservoirs) clausius = -totals.dS_surr_J_per_K;
  let cycleTime: number | null = null;
  let power: number | null = null;
  if (env.reservoirs && env.heatTransfer) {
    cycleTime = steps.reduce((t, s) => t + (s.duration_s ?? 0), 0);
    power = closed && netWorkOut > 0 && Number.isFinite(cycleTime) && cycleTime > 0 ? netWorkOut / cycleTime : closed ? 0 : null;
  }
  return { netWorkOut_J: netWorkOut, heatIn_J: heatIn, heatOut_J: heatOut, efficiency, heatToHot_J: heatToHot, heatFromCold_J: heatFromCold, performanceFactor, clausiusSum_J_per_K: clausius, cycleTime_s: cycleTime, power_W: power };
}

export class InvalidDesignError extends Error {}

/** Runs a design. Throws InvalidDesignError when the design fails validateDesign. */
export function simulate(design: Design, env: Environment = {}): SimulationResult {
  const errors = validateDesign(design);
  if (errors.length > 0) throw new InvalidDesignError(errors.map((e) => e.message).join(" "));
  const violations: Violation[] = [];
  const paths = getPaths(design).map((steps, p) => simulatePath(design, env, steps, p, violations));
  return { modelVersion: PHYSICS_MODEL_VERSION, paths, violations };
}
