import { describe, expect, it } from "vitest";
import { simulate, type Design } from "@thermo/physics";
import { CODEX, LEVELS, codexUnlocks, environmentOf, evaluate, getLevel } from "../src/index";

function unlocked(id: string, design: Design, completed: string[] = []): string[] {
  const level = getLevel(id)!;
  const result = simulate(design, environmentOf(level));
  const evaluation = evaluate(level, result);
  const done = evaluation.passed && !completed.includes(id) ? [...completed, id] : completed;
  return codexUnlocks({ level, result, evaluation, completed: done, levels: LEVELS }).map((c) => c.id);
}
const ref = (id: string) => getLevel(id)!.referenceSolution;
const carnot = (lvl: string, Th: number, Tc: number): Design => ({
  ...ref(lvl), start: { ...ref(lvl).start, T_K: Th },
  steps: [
    { process: "isothermal", V_ratio: 2 }, { process: "adiabatic", T_end_K: Tc },
    { process: "isothermal", V_ratio: 0.5 }, { process: "adiabatic", T_end_K: Th },
  ],
});

describe("codex data (spec 4.6, first batch)", () => {
  it("has the eight cards, unique ids, and art only where it is finished", () => {
    expect(CODEX.map((c) => c.id)).toEqual([
      "first-work", "same-start-same-end", "balanced-books", "chapter-1-complete",
      "its-entropy", "freeze-time-travel", "too-slow", "impossible-order",
    ]);
    expect(CODEX.filter((c) => c.art).map((c) => c.art)).toEqual(["first-work", "chapter-1-complete", "its-entropy", "freeze-time-travel"]);
    for (const c of CODEX) {
      expect(c.hint.length).toBeGreaterThan(10);
      expect(c.back.length).toBeGreaterThan(40);
      if (c.trigger.type === "levelPassed") expect(getLevel(c.trigger.level)).toBeDefined();
    }
  });
});

describe("codex triggers", () => {
  it("milestone and law cards unlock when their level is passed", () => {
    expect(unlocked("1-1", ref("1-1"))).toContain("first-work");
    expect(unlocked("1-5", ref("1-5"))).toContain("same-start-same-end");
    expect(unlocked("2-2", ref("2-2"))).toContain("balanced-books");
  });

  it("chapter 1 completes only when all five chapter-1 levels are done", () => {
    expect(unlocked("1-5", ref("1-5"), ["1-1", "1-2", "1-3"])).not.toContain("chapter-1-complete");
    expect(unlocked("1-5", ref("1-5"), ["1-1", "1-2", "1-3", "1-4"])).toContain("chapter-1-complete");
  });

  it("It's Entropy: a legal irreversible step, not a reversible cycle", () => {
    expect(unlocked("2-3", ref("2-3"))).toContain("its-entropy"); // free expansion
    expect(unlocked("2-5", ref("2-5"))).toContain("its-entropy"); // heat across a temperature gap
    expect(unlocked("2-2", ref("2-2"))).not.toContain("its-entropy"); // reversible Carnot
  });

  it("Freeze Time Travel: ΔS_sys < 0 with ΔS_univ ≥ 0, only where the ledger shows entropy", () => {
    expect(unlocked("2-2", ref("2-2"))).toContain("freeze-time-travel"); // cold isothermal compression
    expect(unlocked("1-5", ref("1-5"))).not.toContain("freeze-time-travel"); // isochoric cooling, no entropy columns
  });

  it("Too Slow: the reversible Carnot cycle in a rate-model level", () => {
    expect(unlocked("2-5", carnot("2-5", 600, 300))).toContain("too-slow");
    expect(unlocked("2-5", ref("2-5"))).not.toContain("too-slow");
    expect(unlocked("2-2", ref("2-2"))).not.toContain("too-slow"); // no rate model
  });

  it("Impossible Order: a second-law violation that beats the Carnot efficiency", () => {
    expect(unlocked("2-4", carnot("2-4", 700, 300))).toContain("impossible-order");
    expect(unlocked("2-4", ref("2-4"))).not.toContain("impossible-order"); // exactly Carnot, legal
    const heatUp = { ...ref("2-2"), steps: [{ process: "isobaric" as const, V_ratio: 1.5 }] }; // violation, but no cycle
    expect(unlocked("2-2", heatUp)).not.toContain("impossible-order");
  });

  it("broken designs unlock no law or myth card meant for legal designs", () => {
    const ids = unlocked("2-4", carnot("2-4", 700, 300));
    expect(ids).not.toContain("its-entropy");
    expect(ids).not.toContain("freeze-time-travel");
  });
});
