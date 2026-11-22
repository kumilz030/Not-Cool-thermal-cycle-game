import type { Sample, SimulationResult, StepResult } from "@thermo/physics";

export interface PlaybackPoint {
  sample: Sample;
  step: StepResult | null;
  path: number;
}

/** Every drawn sample in play order: route 1 first, then route 2, and so on. */
export function flatten(result: SimulationResult): PlaybackPoint[] {
  const out: PlaybackPoint[] = [];
  for (const path of result.paths) {
    for (const step of path.steps) {
      step.samples.forEach((sample, k) => {
        if (k === 0 && out.length > 0 && out[out.length - 1]!.path === path.index) return; // shared joint
        out.push({ sample, step, path: path.index });
      });
    }
  }
  return out;
}

export function pointAt(points: PlaybackPoint[], progress: number): PlaybackPoint | null {
  if (points.length === 0) return null;
  const i = Math.min(points.length - 1, Math.max(0, Math.round(progress * (points.length - 1))));
  return points[i]!;
}
