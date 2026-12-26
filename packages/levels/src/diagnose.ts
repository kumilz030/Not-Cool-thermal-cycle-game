import type { PathResult, SimulationResult, StepResult } from "@thermo/physics";
import { isCycleLevel, routeName, type Evaluation } from "./evaluate";
import type { HintTiers, Level } from "./types";

/**
 * Spec 4.7 failure diagnosis: after a run that did not pass, point at the concept behind each
 * missed target or violation. It describes what the run did, never the parameters that would pass.
 * Only levels with tiered hints get diagnoses while the pilot runs.
 */
export const hasTieredHints = (level: Level): level is Level & { hints: HintTiers } => !Array.isArray(level.hints);

/** Temperatures within this many kelvin count as equal. */
const T_EPS = 0.5;

const k = (T: number) => `${T.toFixed(1)} K`;
const J = (x: number) => `${Math.round(x).toLocaleString("en-US")} J`;
const pct = (x: number) => `${(x * 100).toFixed(1)}%`;

function tRange(s: StepResult): [number, number] {
  const ts = s.samples.map((x) => x.T_K);
  return [Math.min(...ts), Math.max(...ts)];
}

function atTemp(s: StepResult): string {
  const [lo, hi] = tRange(s);
  return hi - lo < T_EPS ? `at ${k(lo)}` : `while its temperature changes from ${k(s.start.T_K)} to ${k(s.end.T_K)}`;
}

/** Heat-exchanging steps whose temperature is not that of the reservoir they use. */
function heatAcrossGap(path: PathResult, hot: number, cold: number): { step: StepResult; side: "hot" | "cold" }[] {
  const out: { step: StepResult; side: "hot" | "cold" }[] = [];
  for (const s of path.steps) {
    if (Math.abs(s.q_J) < 1e-9 || s.irreversible) continue;
    const [lo, hi] = tRange(s);
    if (s.q_J > 0 && lo < hot - T_EPS) out.push({ step: s, side: "hot" });
    if (s.q_J < 0 && hi > cold + T_EPS) out.push({ step: s, side: "cold" });
  }
  return out;
}

/** Isotherm temperatures of a cycle: the hottest step that absorbs heat and the coldest that releases it. */
function isothermTemps(path: PathResult): { T1: number; T2: number } | null {
  const hot = path.steps.filter((s) => s.q_J > 1e-9).map((s) => tRange(s)[0]);
  const cold = path.steps.filter((s) => s.q_J < -1e-9).map((s) => tRange(s)[1]);
  if (hot.length === 0 || cold.length === 0) return null;
  return { T1: Math.min(...hot), T2: Math.max(...cold) };
}

export function diagnose(level: Level, result: SimulationResult, evaluation: Evaluation): string[] {
  if (!hasTieredHints(level) || evaluation.passed) return [];
  const notes: string[] = [];
  const cycle = isCycleLevel(level);
  const name = (p: number) => routeName(p, result.paths.length, cycle);

  const v = result.violations.find((x) => x.code === "heatDirection" || x.code === "secondLaw");
  if (v) {
    notes.push(
      `${name(v.path)}, step ${v.step + 1} needs heat to flow from a colder body to a hotter one by itself. ` +
        "Heat flows on its own only from hot to cold: review the second law (Clausius statement) and check which reservoir each step uses.",
    );
  }
  if (!evaluation.physicsOk) return notes;

  const main = result.paths[0];
  if (!main) return notes;
  const res = level.reservoirs;

  for (const t of evaluation.targets) {
    if (t.pass) continue;
    switch (t.target.type) {
      case "workOutput": {
        const out = main.metrics.netWorkOut_J;
        const { min_J, max_J } = t.target;
        if (out <= 0) {
          notes.push("The gas delivered no work (−w ≤ 0): it was compressed, so work was done on it. A gas does work only while it expands.");
        } else if (out < min_J) {
          notes.push(`The gas delivered ${J(out)}, ${J(min_J - out)} short of the goal. Recheck the formula in the hints and recompute instead of adjusting by trial.`);
        } else if (max_J !== undefined && out > max_J) {
          notes.push(`The gas delivered ${J(out)}, ${J(out - max_J)} more than the goal allows. Recheck the formula in the hints and recompute instead of adjusting by trial.`);
        }
        break;
      }
      case "closedCycle": {
        const start = main.steps[0]?.start;
        if (!start) break;
        if (Math.abs(main.end.T_K - start.T_K) > T_EPS) {
          notes.push(
            `The cycle ends at ${k(main.end.T_K)} but started at ${k(start.T_K)}. Over a closed cycle every state function returns, ` +
              "so the last step must bring the gas back to its starting temperature.",
          );
        } else {
          notes.push(
            `The temperature returns, but the volume ends at ${(main.end.V_m3 * 1000).toFixed(2)} L instead of ${(start.V_m3 * 1000).toFixed(2)} L. ` +
              "Each step multiplies the volume by some factor; over a closed cycle those factors must multiply to 1.",
          );
        }
        break;
      }
      case "efficiency": {
        // An open cycle has no efficiency; the closedCycle note already explains why.
        if (!res || !main.closed) break;
        const e = main.metrics.efficiency;
        if (e === null) {
          notes.push("This cycle delivers no net work, so it has no efficiency. An engine expands while hot and is compressed while cold.");
          break;
        }
        if (level.heatTransfer) {
          const iso = isothermTemps(main);
          if (iso) {
            notes.push(
              `Your isotherms at ${k(iso.T1)} and ${k(iso.T2)} cap the efficiency at 1 − T₂/T₁ = ${pct(1 - iso.T2 / iso.T1)}. ` +
                "Moving them closer to the reservoir temperatures raises it, but slows the heat flow.",
            );
          }
          break;
        }
        const gap = heatAcrossGap(main, res.hot_K, res.cold_K)[0];
        if (gap) {
          const resT = gap.side === "hot" ? res.hot_K : res.cold_K;
          notes.push(
            `Step ${gap.step.index + 1} ${gap.side === "hot" ? "absorbs" : "releases"} heat ${atTemp(gap.step)}, not at the ${k(resT)} reservoir temperature. ` +
              `Heat that crosses a temperature difference is lost for work, so the cycle stays below the Carnot limit of ${pct(1 - res.cold_K / res.hot_K)}.`,
          );
        }
        break;
      }
      case "power": {
        if (!level.heatTransfer || !res) break;
        const stuck = main.steps.find((s) => s.duration_s === Infinity);
        if (stuck) {
          notes.push(
            `Step ${stuck.index + 1} exchanges heat with no temperature difference to its reservoir, so it takes forever and the power is zero. ` +
              "Reversible means infinitely slow.",
          );
        } else if (main.metrics.cycleTime_s !== null && main.metrics.power_W !== null) {
          notes.push(
            `The cycle delivers ${J(main.metrics.netWorkOut_J)} in ${main.metrics.cycleTime_s.toFixed(2)} s, about ${main.metrics.power_W.toFixed(1)} W. ` +
              "Heat flows faster when the isotherms sit further from the reservoir temperatures, at the cost of efficiency.",
          );
        }
        break;
      }
    }
  }
  return notes;
}
