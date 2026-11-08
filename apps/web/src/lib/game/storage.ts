import type { Design } from "@thermo/physics";

/** Per-browser progress. Storage may be unavailable (private mode, blocked site data); the game still works. */
export interface Progress {
  completed: string[];
  designs: Record<string, Design>;
}

const KEY = "thermo-cycle.progress.v1";

export function loadProgress(): Progress {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const p = JSON.parse(raw) as Partial<Progress>;
      return { completed: Array.isArray(p.completed) ? p.completed : [], designs: p.designs ?? {} };
    }
  } catch {
    // ignore unreadable storage
  }
  return { completed: [], designs: {} };
}

export function saveProgress(p: Progress): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    // storage full or blocked: progress simply is not remembered
  }
}
