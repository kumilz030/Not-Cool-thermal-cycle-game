import type { SimulationResult } from "@thermo/physics";
import cards from "../data/codex.json";
import type { Evaluation } from "./evaluate";
import type { Level } from "./types";

/** Spec 4.6: law, myth, milestone and hidden cards. */
export type CodexCategory = "law" | "myth" | "milestone" | "hidden";

export type CodexTrigger =
  | { type: "levelPassed"; level: string }
  | { type: "chapterComplete"; chapter: number }
  /** A legal step with ΔS_universe > 0. */
  | { type: "entropyCreated" }
  /** A legal step with ΔS_sys < 0 and ΔS_universe ≥ 0, in a level whose ledger shows entropy. */
  | { type: "systemEntropyDrops" }
  /** A closed cycle at ≥ 99% of the Carnot efficiency with zero power, in a level with a rate model. */
  | { type: "reversibleZeroPower" }
  /** A second-law violation whose efficiency beats 1 − T_c/T_h. */
  | { type: "beyondCarnot" };

export interface CodexCard {
  id: string;
  title: string;
  category: CodexCategory;
  trigger: CodexTrigger;
  /** Shown on a locked card: a direction, never the parameters. */
  hint: string;
  /** Back of an unlocked card: the physics conclusion only. */
  back: string;
  /** Illustration id from the illustrations project, or null while it is being drawn. */
  art: string | null;
  alt: string;
}

export const CODEX: CodexCard[] = cards as CodexCard[];

export interface CodexRun {
  level: Level;
  result: SimulationResult;
  evaluation: Evaluation;
  /** Every level completed so far, including one this run may just have passed. */
  completed: readonly string[];
  /** All levels, to know what a chapter contains. */
  levels: readonly Level[];
}

/** Below this, an entropy change is floating-point noise. */
const S_EPS = 1e-6;

function matches(t: CodexTrigger, run: CodexRun): boolean {
  const { level, result, evaluation } = run;
  const steps = result.paths.flatMap((p) => p.steps);
  const main = result.paths[0];
  const legal = evaluation.physicsOk;
  const res = level.reservoirs;
  const carnot = res && res.hot_K > res.cold_K ? 1 - res.cold_K / res.hot_K : null;
  switch (t.type) {
    case "levelPassed":
      return level.id === t.level && evaluation.passed;
    case "chapterComplete": {
      const chapter = run.levels.filter((l) => l.chapter === t.chapter).map((l) => l.id);
      return chapter.length > 0 && chapter.every((id) => run.completed.includes(id));
    }
    case "entropyCreated":
      return legal && steps.some((s) => s.dS_univ_J_per_K > S_EPS);
    case "systemEntropyDrops":
      return (
        legal &&
        level.ledgerColumns.includes("dS_univ") &&
        steps.some((s) => s.dS_sys_J_per_K < -S_EPS && s.dS_univ_J_per_K >= -S_EPS)
      );
    case "reversibleZeroPower": {
      const m = main?.metrics;
      return (
        legal && !!level.heatTransfer && carnot !== null && !!main?.closed &&
        m?.efficiency != null && m.efficiency >= 0.99 * carnot && m.power_W === 0
      );
    }
    case "beyondCarnot": {
      const e = main?.metrics.efficiency ?? null;
      const secondLaw = result.violations.some((v) => v.code === "secondLaw" || v.code === "heatDirection");
      return secondLaw && carnot !== null && e !== null && e > carnot;
    }
  }
}

/** Cards this run unlocks, in codex order. The caller skips cards that are already unlocked. */
export function codexUnlocks(run: CodexRun): CodexCard[] {
  return CODEX.filter((c) => matches(c.trigger, run));
}
