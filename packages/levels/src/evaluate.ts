import type { Design, Environment, SimulationResult } from "@thermo/physics";
import type { Level, Target } from "./types";

export interface TargetResult {
  target: Target;
  label: string;
  goal: string;
  actual: string;
  pass: boolean;
}

export interface Evaluation {
  targets: TargetResult[];
  /** Physics checks passed (no violations). */
  physicsOk: boolean;
  passed: boolean;
}

export function environmentOf(level: Level): Environment {
  return { reservoirs: level.reservoirs, heatTransfer: level.heatTransfer };
}

/**
 * Name of one of the player's paths. Several paths are alternative routes that all start at
 * state A, so they are numbered (Route 1, Route 2) rather than lettered, to avoid clashing with
 * state names such as A and B.
 */
export function routeName(index: number, total: number, isCycle = false): string {
  if (total > 1) return `Route ${index + 1}`;
  return isCycle ? "Cycle" : "Path";
}

export const isCycleLevel = (level: Level) => level.targets.some((t) => t.type === "closedCycle");

const fmt = (x: number, digits = 0) => x.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
const pct = (x: number | null) => (x === null ? "—" : `${(x * 100).toFixed(1)}%`);

function evalTarget(t: Target, result: SimulationResult): TargetResult {
  const main = result.paths[0];
  switch (t.type) {
    case "workOutput": {
      const out = main ? main.metrics.netWorkOut_J : 0;
      const pass = out >= t.min_J && (t.max_J === undefined || out <= t.max_J);
      const goal = t.max_J === undefined ? `−w ≥ ${fmt(t.min_J)} J` : `${fmt(t.min_J)} J ≤ −w ≤ ${fmt(t.max_J)} J`;
      return { target: t, label: "Work delivered by the gas", goal, actual: `−w = ${fmt(out, 1)} J`, pass };
    }
    case "reachState": {
      const misses = result.paths.map((p) => Math.max(Math.abs(p.end.T_K - t.T_K) / t.T_K, Math.abs(p.end.V_m3 - t.V_m3) / t.V_m3));
      const pass = misses.length > 0 && misses.every((m) => m <= t.relTolerance);
      const actual = result.paths.map((p, i) => `${routeName(i, result.paths.length)}: ${fmt(p.end.T_K, 1)} K, ${fmt(p.end.V_m3 * 1000, 2)} L`).join("; ");
      return { target: t, label: "Every route ends at state B", goal: `${fmt(t.T_K)} K, ${fmt(t.V_m3 * 1000, 2)} L (±${t.relTolerance * 100}%)`, actual, pass };
    }
    case "reachTemperature": {
      const pass = result.paths.length > 0 && result.paths.every((p) => Math.abs(p.end.T_K - t.T_K) / t.T_K <= t.relTolerance);
      const actual = result.paths.map((p, i) => `${routeName(i, result.paths.length)}: ${fmt(p.end.T_K, 1)} K`).join("; ");
      return { target: t, label: "Every route ends at", goal: `${fmt(t.T_K)} K (±${t.relTolerance * 100}%)`, actual, pass };
    }
    case "reachVolume": {
      const pass = result.paths.length > 0 && result.paths.every((p) => Math.abs(p.end.V_m3 - t.V_m3) / t.V_m3 <= t.relTolerance);
      const actual = result.paths.map((p, i) => `${routeName(i, result.paths.length)}: ${fmt(p.end.V_m3 * 1000, 2)} L`).join("; ");
      return { target: t, label: "The gas ends at volume", goal: `${fmt(t.V_m3 * 1000, 2)} L (±${t.relTolerance * 100}%)`, actual, pass };
    }
    case "entropyCreatedDiffers": {
      const s = result.paths.map((p) => p.totals.dS_univ_J_per_K);
      const spread = s.length > 1 ? Math.max(...s) - Math.min(...s) : 0;
      return {
        target: t, label: "The routes create different entropy", goal: `ΔS_univ differs by ≥ ${t.minDelta_J_per_K} J K⁻¹`,
        actual: `difference = ${fmt(spread, 3)} J K⁻¹`, pass: s.length > 1 && spread >= t.minDelta_J_per_K,
      };
    }
    case "heatDelivered": {
      const q = main ? main.metrics.heatToHot_J : 0;
      return { target: t, label: "Heat delivered to the hot side", goal: `≥ ${fmt(t.min_J)} J`, actual: `${fmt(q, 1)} J`, pass: q >= t.min_J };
    }
    case "performanceFactor": {
      const f = main?.metrics.performanceFactor ?? null;
      return { target: t, label: "Performance factor q_hot/w", goal: `≥ ${t.min}`, actual: f === null ? "—" : fmt(f, 2), pass: f !== null && f >= t.min };
    }
    case "pathsDiffer": {
      const qs = result.paths.map((p) => p.totals.q_J);
      const spread = qs.length > 1 ? Math.max(...qs) - Math.min(...qs) : 0;
      return { target: t, label: "The routes really differ", goal: `heat differs by ≥ ${fmt(t.minDeltaQ_J)} J`, actual: `Δq = ${fmt(spread, 1)} J`, pass: qs.length > 1 && spread >= t.minDeltaQ_J };
    }
    case "closedCycle": {
      const pass = !!main && main.closed;
      return { target: t, label: "The cycle closes", goal: "end state = start state", actual: main ? `ends at ${fmt(main.end.T_K, 1)} K, ${fmt(main.end.V_m3 * 1000, 2)} L` : "—", pass };
    }
    case "efficiency": {
      const e = main?.metrics.efficiency ?? null;
      return { target: t, label: "Efficiency −w/q_h", goal: `≥ ${pct(t.min)}`, actual: pct(e), pass: e !== null && e >= t.min };
    }
    case "power": {
      const p = main?.metrics.power_W ?? null;
      return { target: t, label: "Power", goal: `≥ ${fmt(t.min_W)} W`, actual: p === null ? "—" : `${fmt(p, 1)} W`, pass: p !== null && p >= t.min_W };
    }
  }
}

/** Label and goal of a target, for showing the mission before the first run. */
export function describeTarget(t: Target): { label: string; goal: string } {
  const { label, goal } = evalTarget(t, { modelVersion: 0, paths: [], violations: [] });
  return { label, goal };
}

export function evaluate(level: Level, result: SimulationResult): Evaluation {
  const targets = level.targets.map((t) => evalTarget(t, result));
  const physicsOk = result.violations.length === 0;
  return { targets, physicsOk, passed: physicsOk && targets.every((t) => t.pass) };
}

/** Checks that a design respects the level's rules (allowed processes, step and path counts, fixed start). */
export function checkDesignAgainstLevel(level: Level, design: Design): string[] {
  const errors: string[] = [];
  if (design.level !== level.id) errors.push("This design belongs to another level.");
  if (!level.fluids.includes(design.fluid)) errors.push(`Working fluid must be one of: ${level.fluids.join(", ")}.`);
  if (design.amount_mol !== level.amount_mol) errors.push("The amount of gas is fixed in this level.");
  if (Math.abs(design.start.V_m3 - level.start.V_m3) > 1e-12) errors.push("The start volume is fixed in this level.");
  const range = level.start.editable?.T_K;
  if (range) {
    if (design.start.T_K < range[0] || design.start.T_K > range[1]) errors.push(`Start temperature must be between ${range[0]} and ${range[1]} K.`);
  } else if (design.start.T_K !== level.start.T_K) {
    errors.push("The start temperature is fixed in this level.");
  }
  const paths = design.paths ?? [design.steps ?? []];
  if (paths.length !== level.paths) errors.push(level.paths > 1 ? `Build exactly ${level.paths} routes.` : "Build exactly one path.");
  paths.forEach((steps, p) => {
    const name = routeName(p, level.paths, isCycleLevel(level));
    if (steps.length > level.maxSteps) errors.push(`${name} may have at most ${level.maxSteps} step${level.maxSteps > 1 ? "s" : ""}.`);
    for (const s of steps) {
      if (!level.allowedProcesses.includes(s.process)) errors.push(`${name}: "${s.process}" is not available in this level.`);
    }
  });
  return errors;
}
