import type { Design } from "@thermo/physics";

/** Per-browser progress. Storage may be unavailable (private mode, blocked site data); the game still works. */
export interface Best {
  efficiency?: number;
  power_W?: number;
  performanceFactor?: number;
}

/** When and where a codex card was unlocked. */
export interface CodexEntry {
  level: string;
  at: string;
}

export interface Progress {
  completed: string[];
  designs: Record<string, Design>;
  /** Personal bests per level, from passing runs only (the global leaderboard comes in M2). */
  best: Record<string, Best>;
  /** Unlocked codex cards (spec 4.6). Local only: never sent to a server or used for ranking. */
  codex: Record<string, CodexEntry>;
}

const KEY = "thermo-cycle.progress.v1";
const CODE_PREFIX = "NOTCOOL1:";

const isObject = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);

/** Fills in missing fields so older saves and imported codes always have the current shape. */
function normalize(p: unknown): Progress {
  const o = isObject(p) ? p : {};
  return {
    completed: Array.isArray(o.completed) ? o.completed.filter((x): x is string => typeof x === "string") : [],
    designs: isObject(o.designs) ? (o.designs as Record<string, Design>) : {},
    best: isObject(o.best) ? (o.best as Record<string, Best>) : {},
    codex: isObject(o.codex) ? (o.codex as Record<string, CodexEntry>) : {},
  };
}

export function loadProgress(): Progress {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return normalize(JSON.parse(raw));
  } catch {
    // ignore unreadable storage
  }
  return normalize({});
}

export function saveProgress(p: Progress): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    // storage full or blocked: progress simply is not remembered
  }
}

/** A text code holding all progress, so players can keep it outside the browser (spec 4.6). */
export function exportCode(p: Progress): string {
  const bytes = new TextEncoder().encode(JSON.stringify(p));
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return CODE_PREFIX + btoa(bin);
}

/** Reads a code made by exportCode; returns null when it is not a valid progress code. */
export function importCode(code: string): Progress | null {
  const s = code.trim();
  if (!s.startsWith(CODE_PREFIX)) return null;
  try {
    const bin = atob(s.slice(CODE_PREFIX.length));
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    const parsed: unknown = JSON.parse(new TextDecoder().decode(bytes));
    return isObject(parsed) ? normalize(parsed) : null;
  } catch {
    return null;
  }
}
