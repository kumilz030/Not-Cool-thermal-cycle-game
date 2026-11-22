import type { FluidId } from "./types";

/** Increase whenever any calculated value changes (see project overview 9.7). */
// 2: heat comes from the coldest reservoir that is hot enough (and goes to the hottest that is cold
//    enough), which matters for heat pumps; adds free expansion and heat-pump metrics.
export const PHYSICS_MODEL_VERSION = 2;

/** Molar gas constant, J K⁻¹ mol⁻¹ (CODATA exact value). */
export const R = 8.314462618;

export interface Fluid {
  id: FluidId;
  name: string;
  /** Constant molar heat capacity at constant volume, J K⁻¹ mol⁻¹. */
  Cv_m: number;
  note: string;
}

export const FLUIDS: Record<FluidId, Fluid> = {
  air: { id: "air", name: "Air", Cv_m: 2.5 * R, note: "ideal diatomic gas, Cv,m = 5R/2, γ = 1.4" },
  helium: { id: "helium", name: "Helium", Cv_m: 1.5 * R, note: "ideal monatomic gas, Cv,m = 3R/2, γ = 5/3" },
};

export function gamma(fluid: Fluid): number {
  return (fluid.Cv_m + R) / fluid.Cv_m;
}

/** Limits shared by the browser and (later) the leaderboard server. */
export const LIMITS = {
  maxPaths: 4,
  maxStepsPerPath: 12,
  V_ratio: [0.01, 100] as const,
  /** A free expansion can only expand. */
  freeExpansionRatio: [1, 100] as const,
  T_K: [10, 5000] as const,
  V_m3: [1e-6, 10] as const,
  amount_mol: [1e-3, 100] as const,
  /**
   * Decimal places a player may enter. Volume ratios get 4 so that rounding 1/r never
   * pushes a correctly designed cycle outside the 0.1% closing tolerance.
   */
  decimals: { V_ratio: 4, T_K: 1 },
};

/** Points sampled along each step for drawing and rate integration. */
export const SAMPLES_PER_STEP = 64;
