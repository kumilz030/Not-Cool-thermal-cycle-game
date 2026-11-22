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
  hints: string[];
  assumptions: string[];
  debrief: string[];
  quiz?: Quiz;
  referenceSolution: Design;
}
