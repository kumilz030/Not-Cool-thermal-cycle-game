import type { Level } from "./types";
import l11 from "../data/1-1.json";
import l12 from "../data/1-2.json";
import l13 from "../data/1-3.json";
import l14 from "../data/1-4.json";
import l15 from "../data/1-5.json";
import l21 from "../data/2-1.json";
import l22 from "../data/2-2.json";
import l23 from "../data/2-3.json";
import l24 from "../data/2-4.json";
import l25 from "../data/2-5.json";
import l26 from "../data/2-6.json";
import l27 from "../data/2-7.json";

export type { HintTiers, Level, LedgerColumn, MetricId, Prerequisite, Quiz, Target } from "./types";
export { diagnose, hasTieredHints } from "./diagnose";
export { CODEX, codexUnlocks, type CodexCard, type CodexCategory, type CodexRun, type CodexTrigger } from "./codex";
export { checkDesignAgainstLevel, describeTarget, environmentOf, evaluate, isCycleLevel, routeName, type Evaluation, type TargetResult } from "./evaluate";

/** Chapters 1 and 2: the twelve levels of spec 6.1, in play order. */
export const LEVELS: Level[] = [l11, l12, l13, l14, l15, l21, l22, l23, l24, l25, l26, l27] as Level[];

/** The four levels of the M1 vertical slice (spec 6.2), kept for playtest comparisons. */
export const VERTICAL_SLICE = ["1-1", "1-5", "2-2", "2-5"];

export function getLevel(id: string): Level | undefined {
  return LEVELS.find((l) => l.id === id);
}
