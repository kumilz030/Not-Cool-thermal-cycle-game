import type { Design, FluidId, HeatTransfer, ProcessKind, Reservoirs } from "@thermo/physics";

export type LedgerColumn = "q" | "w" | "dU" | "dS_sys" | "dS_surr" | "dS_univ" | "time";

export type Target =
  | { type: "workOutput"; min_J: number; max_J?: number }
  | { type: "reachState"; T_K: number; V_m3: number; relTolerance: number }
  | { type: "reachTemperature"; T_K: number; relTolerance: number }
  | { type: "reachVolume"; V_m3: number; relTolerance: number }
  | { type: "entropyCreatedDiffers"; minDelta_J_per_K: number }
  | { type: "heatDelivered"; min_J: number }
  | { type: "performanceFactor"; min: number }
  | { type: "pathsDiffer"; minDeltaQ_J: number }
  | { type: "closedCycle" }
  | { type: "efficiency"; min: number }
  | { type: "power"; min_W: number };

export type MetricId = "netWorkOut" | "efficiency" | "power" | "deltaQ" | "performanceFactor";

/**
 * A level whose order cannot be met: the player runs designs to see why, then picks the
 * explanation. Passing needs at least one run and the right answer.
 */
export interface Quiz {
  question: string;
  choices: string[];
  answer: number;
  explanation: string;
}

/**
 * Spec 4.7: hints revealed one tier at a time. Each tier is one short paragraph.
 * The example uses different numbers from the level and never adds up to its reference solution.
 */
export interface HintTiers {
  /** What the level is about and which topic to review. */
  concept: string;
  /** The key formula, what each symbol means, and its sign. */
  formula: string;
  /** Which processes, in what order; no numbers. */
  strategy: string;
  /** A worked step with other numbers. */
  example: string;
}

/** A concept the level assumes, with a one-paragraph refresher. */
export interface Prerequisite {
  term: string;
  text: string;
}

export interface Level {
  id: string;
  chapter: 1 | 2;
  title: string;
  briefing: string;
  learningGoal: string;
  allowedProcesses: ProcessKind[];
  fluids: FluidId[];
  amount_mol: number;
  start: {
    T_K: number;
    V_m3: number;
    /** Ranges the player may change; fields not listed are fixed. */
    editable?: { T_K?: [number, number] };
  };
  maxSteps: number;
  /** Number of separate paths the player builds from the start state. */
  paths: number;
  reservoirs?: Reservoirs;
  heatTransfer?: HeatTransfer;
  ledgerColumns: LedgerColumn[];
  targets: Target[];
  /** Leaderboard metrics, used from M2 on. */
  metrics: MetricId[];
  /** A plain list (older levels) or tiered hints (spec 4.7). */
  hints: string[] | HintTiers;
  /** Spec 4.7: one to three concepts to review before playing. */
  prerequisites?: Prerequisite[];
  assumptions: string[];
  debrief: string[];
  quiz?: Quiz;
  referenceSolution: Design;
}
