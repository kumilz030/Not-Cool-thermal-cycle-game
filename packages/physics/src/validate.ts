import { FLUIDS, LIMITS } from "./constants";
import type { Design, StepSpec } from "./types";

export interface DesignError {
  path?: number;
  step?: number;
  field: string;
  message: string;
}

/** Every design runs through this before simulation, in the browser and on the server alike. */
export function getPaths(design: Design): StepSpec[][] {
  if (design.paths && design.paths.length > 0) return design.paths;
  return [design.steps ?? []];
}

function inRange(x: unknown, [lo, hi]: readonly [number, number]): x is number {
  return typeof x === "number" && Number.isFinite(x) && x >= lo && x <= hi;
}

/** True when x has at most `places` decimal places (tolerating binary floating-point noise). */
export function hasAtMostDecimals(x: number, places: number): boolean {
  const scaled = x * 10 ** places;
  return Math.abs(scaled - Math.round(scaled)) <= 1e-6 * Math.max(1, Math.abs(scaled));
}

const plural = (n: number) => `${n} decimal place${n === 1 ? "" : "s"}`;

/** Range and precision check for one number the player typed. Returns an error message or null. */
export function checkNumber(x: unknown, range: readonly [number, number], places: number, what: string, unit = ""): string | null {
  if (typeof x !== "number" || !Number.isFinite(x)) return `${what} must be a number.`;
  if (!inRange(x, range)) return `${what} must be between ${range[0]} and ${range[1]}${unit}.`;
  if (!hasAtMostDecimals(x, places)) return `${what} may have at most ${plural(places)}.`;
  return null;
}

export function validateDesign(design: Design): DesignError[] {
  const errors: DesignError[] = [];
  const D = LIMITS.decimals;
  if (design.schemaVersion !== 1) errors.push({ field: "schemaVersion", message: "Unsupported design format version." });
  if (!(design.fluid in FLUIDS)) errors.push({ field: "fluid", message: `Unknown working fluid "${String(design.fluid)}".` });
  if (!inRange(design.amount_mol, LIMITS.amount_mol)) errors.push({ field: "amount_mol", message: "Amount of gas is out of range." });
  const tStart = checkNumber(design.start?.T_K, LIMITS.T_K, D.T_K, "Start temperature", " K");
  if (tStart) errors.push({ field: "start.T_K", message: tStart });
  if (!inRange(design.start?.V_m3, LIMITS.V_m3)) errors.push({ field: "start.V_m3", message: "Start volume is out of range." });

  const paths = getPaths(design);
  if (paths.length > LIMITS.maxPaths) errors.push({ field: "paths", message: `At most ${LIMITS.maxPaths} paths.` });
  paths.forEach((steps, p) => {
    if (steps.length === 0) errors.push({ path: p, field: "steps", message: "Add at least one step." });
    if (steps.length > LIMITS.maxStepsPerPath) errors.push({ path: p, field: "steps", message: `At most ${LIMITS.maxStepsPerPath} steps.` });
    steps.forEach((s, i) => {
      if (s.process === "freeExpansion") {
        const msg = checkNumber(s.V_ratio, LIMITS.freeExpansionRatio, D.V_ratio, "Free-expansion volume ratio");
        if (msg) errors.push({ path: p, step: i, field: "V_ratio", message: msg });
      } else if (s.process === "isobaric" || s.process === "isothermal") {
        const msg = checkNumber(s.V_ratio, LIMITS.V_ratio, D.V_ratio, "Volume ratio");
        if (msg) errors.push({ path: p, step: i, field: "V_ratio", message: msg });
      } else if (s.process === "isochoric" || s.process === "adiabatic") {
        const msg = checkNumber(s.T_end_K, LIMITS.T_K, D.T_K, "End temperature", " K");
        if (msg) errors.push({ path: p, step: i, field: "T_end_K", message: msg });
      } else {
        errors.push({ path: p, step: i, field: "process", message: `Unknown process "${String((s as StepSpec).process)}".` });
      }
    });
  });
  return errors;
}
