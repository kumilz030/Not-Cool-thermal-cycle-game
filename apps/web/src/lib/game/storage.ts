import type { Design } from "@thermo/physics";

/** Per-browser progress. Storage may be unavailable (private mode, blocked site data); the game still works. */
export interface Best {
  efficiency?: number;
  power_W?: number;
  performanceFactor?: number;
}

export interface Progress {
  completed: string[];
  designs: Record<string, Design>;
  /** Personal bests per level, from passing runs only (the global leaderboard comes in M2). */
  best: Record<string, Best>;
}

const KEY = "thermo-cycle.progress.v1";

export function loadProgress(): Progress {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const p = JSON.parse(raw) as Partial<Progress>;
      return { completed: Array.isArray(p.completed) ? p.completed : [], designs: p.designs ?? {}, best: p.best ?? {} };
    }
  } catch {
    // ignore unreadable storage
  }
  return { completed: [], designs: {}, best: {} };
}

export function saveProgress(p: Progress): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    // storage full or blocked: progress simply is not remembered
  }
}
