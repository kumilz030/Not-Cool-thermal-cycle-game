/**
 * Sign convention (IUPAC): q is heat absorbed BY the gas, w is work done ON the gas,
 * so ΔU = q + w. Expansion gives w < 0. All quantities are SI.
 */

/** freeExpansion is the one irreversible process: the gas expands into a vacuum (q = 0, w = 0). */
export type ProcessKind = "isobaric" | "isochoric" | "isothermal" | "adiabatic" | "freeExpansion";
export type FluidId = "air" | "helium";

/** One process step. Isobaric, isothermal and freeExpansion steps use V_ratio; isochoric and adiabatic use T_end_K. */
export interface StepSpec {
  process: ProcessKind;
  V_ratio?: number;
  T_end_K?: number;
}

export interface StartSpec {
  T_K: number;
  V_m3: number;
}

/** The player's design. A design has either `steps` (one path) or `paths` (several paths from the same start). */
export interface Design {
  schemaVersion: 1;
  level: string;
  fluid: FluidId;
  amount_mol: number;
  start: StartSpec;
  steps?: StepSpec[];
  paths?: StepSpec[][];
}

export interface Reservoirs {
  hot_K: number;
  cold_K: number;
}

/** Finite-rate heat transfer: heat flow rate = kappa × (temperature difference). */
export interface HeatTransfer {
  kappa_hot_W_per_K: number;
  kappa_cold_W_per_K: number;
}

/**
 * Without reservoirs the surroundings are treated as ideal: they exchange heat reversibly,
 * so ΔS_surr = −ΔS_sys and no second-law check applies.
 */
export interface Environment {
  reservoirs?: Reservoirs;
  heatTransfer?: HeatTransfer;
}

export interface State {
  T_K: number;
  V_m3: number;
  P_Pa: number;
}

/** A point along a step, for drawing. S_J_per_K is measured from the design's start state. */
export interface Sample extends State {
  S_J_per_K: number;
}

export type ViolationCode = "heatDirection" | "secondLaw" | "energy";

export interface Violation {
  code: ViolationCode;
  path: number;
  step: number;
  message: string;
}

export type ReservoirUse = "hot" | "cold" | "none" | "ideal";

export interface StepResult {
  index: number;
  spec: StepSpec;
  start: State;
  end: State;
  q_J: number;
  w_J: number;
  dU_J: number;
  dH_J: number;
  dS_sys_J_per_K: number;
  dS_surr_J_per_K: number;
  dS_univ_J_per_K: number;
  reservoir: ReservoirUse;
  /** True for an irreversible step: its intermediate states are not equilibrium states. */
  irreversible: boolean;
  /** Time the step takes under finite-rate heat transfer; null when the level has no rate model. */
  duration_s: number | null;
  samples: Sample[];
}

export interface Totals {
  q_J: number;
  w_J: number;
  dU_J: number;
  dS_sys_J_per_K: number;
  dS_surr_J_per_K: number;
  dS_univ_J_per_K: number;
}

export interface Metrics {
  /** −Σw: work delivered by the gas. */
  netWorkOut_J: number;
  /** Σ of positive q (heat absorbed, q_h for an engine). */
  heatIn_J: number;
  /** Σ of negative q (heat released, q_c for an engine; negative). */
  heatOut_J: number;
  /** −w / q_h, only for a closed cycle that delivers work. */
  efficiency: number | null;
  /** Heat released into the hot reservoir (positive). */
  heatToHot_J: number;
  /** Heat taken from the cold reservoir (positive). */
  heatFromCold_J: number;
  /** Heat pump: heat delivered to the hot reservoir ÷ work put in; only for a closed cycle driven by work. */
  performanceFactor: number | null;
  /** Σ q / T_reservoir over heat-exchanging steps; zero for a reversible cycle. */
  clausiusSum_J_per_K: number | null;
  cycleTime_s: number | null;
  power_W: number | null;
}

export interface PathResult {
  index: number;
  steps: StepResult[];
  totals: Totals;
  end: State;
  closed: boolean;
  metrics: Metrics;
}

export interface SimulationResult {
  modelVersion: number;
  paths: PathResult[];
  violations: Violation[];
}
