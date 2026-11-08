import type { Level } from "./types";
import l11 from "../data/1-1.json";
import l15 from "../data/1-5.json";
import l22 from "../data/2-2.json";
import l25 from "../data/2-5.json";

export type { Level, LedgerColumn, MetricId, Target } from "./types";
export { checkDesignAgainstLevel, describeTarget, environmentOf, evaluate, type Evaluation, type TargetResult } from "./evaluate";

/** The M1 vertical slice: the four levels chosen for the first playtest (spec 6.2). */
export const LEVELS: Level[] = [l11, l15, l22, l25] as Level[];

export function getLevel(id: string): Level | undefined {
  return LEVELS.find((l) => l.id === id);
}
