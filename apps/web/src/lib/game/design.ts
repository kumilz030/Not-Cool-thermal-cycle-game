import { getPaths, type Design, type ProcessKind, type StepSpec } from "@thermo/physics";
import type { Level } from "@thermo/levels";

export const usesRatio = (p: ProcessKind) => p === "isobaric" || p === "isothermal" || p === "freeExpansion";

export function defaultStep(process: ProcessKind, startT: number): StepSpec {
  return usesRatio(process) ? { process, V_ratio: 1.5 } : { process, T_end_K: Math.round(startT) };
}

export function stepParam(s: StepSpec): number | undefined {
  return usesRatio(s.process) ? s.V_ratio : s.T_end_K;
}

export function withParam(s: StepSpec, value: number): StepSpec {
  return usesRatio(s.process) ? { process: s.process, V_ratio: value } : { process: s.process, T_end_K: value };
}

/** A fresh design for a level: one step per path, using the first allowed process. */
export function defaultDesign(level: Level): Design {
  const first = level.allowedProcesses[0]!;
  const paths = Array.from({ length: level.paths }, () => [defaultStep(first, level.start.T_K)]);
  return {
    schemaVersion: 1,
    level: level.id,
    fluid: level.fluids[0]!,
    amount_mol: level.amount_mol,
    start: { T_K: level.start.T_K, V_m3: level.start.V_m3 },
    paths,
  };
}

/** Normalises a saved design so the editor can always work with `paths`. */
export function editableDesign(level: Level, saved: Design | undefined): Design {
  if (!saved || saved.level !== level.id) return defaultDesign(level);
  const paths = getPaths(saved).map((p) => p.map((s) => ({ ...s })));
  while (paths.length < level.paths) paths.push([defaultStep(level.allowedProcesses[0]!, level.start.T_K)]);
  return { ...saved, start: { ...saved.start }, steps: undefined, paths: paths.slice(0, level.paths) };
}

/** The design as stored or exported: single-path levels use `steps`, like the documented format. */
export function cleanDesign(d: Design): Design {
  const paths = getPaths(d);
  const base = { schemaVersion: 1 as const, level: d.level, fluid: d.fluid, amount_mol: d.amount_mol, start: { ...d.start } };
  return paths.length === 1 ? { ...base, steps: paths[0]!.map((s) => ({ ...s })) } : { ...base, paths: paths.map((p) => p.map((s) => ({ ...s }))) };
}
