import { describe, expect, it } from "vitest";
import { simulate, type Design } from "@thermo/physics";
import { LEVELS, checkDesignAgainstLevel, environmentOf, evaluate, getLevel } from "../src/index";

const run = (id: string, design: Design) => {
  const level = getLevel(id)!;
  return evaluate(level, simulate(design, environmentOf(level)));
};

describe("every level (project overview 10: automatic check)", () => {
  for (const level of LEVELS) {
    describe(level.id, () => {
      it("has a reference solution that follows the level rules and passes", () => {
        expect(checkDesignAgainstLevel(level, level.referenceSolution)).toEqual([]);
        const ev = run(level.id, level.referenceSolution);
        expect(ev.targets.filter((t) => !t.pass)).toEqual([]);
        expect(ev.physicsOk).toBe(true);
        expect(ev.passed).toBe(true);
      });

      it("has complete text and consistent fields", () => {
        expect(level.title.length).toBeGreaterThan(3);
        for (const field of [level.briefing, level.learningGoal]) expect(field.length).toBeGreaterThan(40);
        expect(level.debrief.length).toBeGreaterThan(0);
        expect(level.allowedProcesses.length).toBeGreaterThan(0);
        expect(level.targets.length).toBeGreaterThan(0);
        if (level.ledgerColumns.some((c) => c.startsWith("dS"))) expect(level.reservoirs).toBeDefined();
        if (level.ledgerColumns.includes("time")) expect(level.heatTransfer).toBeDefined();
        if (level.start.editable?.T_K) {
          const [lo, hi] = level.start.editable.T_K;
          expect(level.start.T_K).toBeGreaterThanOrEqual(lo);
          expect(level.start.T_K).toBeLessThanOrEqual(hi);
        }
      });
    });
  }
});

describe("levels reject the obvious wrong answers", () => {
  it("1-1: forgetting the sign of w does not pass", () => {
    const ref = getLevel("1-1")!.referenceSolution;
    const shrink = { ...ref, steps: [{ process: "isobaric" as const, V_ratio: Math.round((2 - ref.steps![0]!.V_ratio!) * 1e4) / 1e4 }] };
    expect(run("1-1", shrink).passed).toBe(false);
  });

  it("1-5: two identical paths do not pass", () => {
    const ref = getLevel("1-5")!.referenceSolution;
    const same = { ...ref, paths: [ref.paths![0]!, ref.paths![0]!] };
    const ev = run("1-5", same);
    expect(ev.targets.find((t) => t.target.type === "pathsDiffer")!.pass).toBe(false);
  });

  it("2-2: an isotherm hotter than the hot reservoir is a physics violation", () => {
    const ref = getLevel("2-2")!.referenceSolution;
    const hot = { ...ref, start: { ...ref.start, T_K: 650 }, steps: ref.steps!.map((s) => (s.T_end_K === 600 ? { ...s, T_end_K: 650 } : s)) };
    const ev = run("2-2", hot);
    expect(ev.physicsOk).toBe(false);
    expect(ev.passed).toBe(false);
  });

  it("2-2: an open cycle does not pass", () => {
    const ref = getLevel("2-2")!.referenceSolution;
    const open = { ...ref, steps: ref.steps!.map((s, i) => (i === 2 ? { ...s, V_ratio: 0.6 } : s)) };
    expect(run("2-2", open).targets.find((t) => t.target.type === "closedCycle")!.pass).toBe(false);
  });

  it("2-5: the reversible Carnot cycle delivers no power", () => {
    const ref = getLevel("2-5")!.referenceSolution;
    const carnot = { ...ref, start: { ...ref.start, T_K: 600 }, steps: [
      { process: "isothermal" as const, V_ratio: 2 }, { process: "adiabatic" as const, T_end_K: 300 },
      { process: "isothermal" as const, V_ratio: 0.5 }, { process: "adiabatic" as const, T_end_K: 600 },
    ] };
    const ev = run("2-5", carnot);
    expect(ev.targets.find((t) => t.target.type === "power")!.actual).toBe("0.0 W");
    expect(ev.passed).toBe(false);
  });

  it("2-5: the maximum-power point misses the 30% efficiency target", () => {
    const s = Math.sqrt(600) + Math.sqrt(300);
    const Thw = Math.round((Math.sqrt(600) * s) / 2 * 10) / 10;
    const Tcw = Math.round((Math.sqrt(300) * s) / 2 * 10) / 10;
    const ref = getLevel("2-5")!.referenceSolution;
    const best = { ...ref, start: { ...ref.start, T_K: Thw }, steps: [
      { process: "isothermal" as const, V_ratio: 2 }, { process: "adiabatic" as const, T_end_K: Tcw },
      { process: "isothermal" as const, V_ratio: 0.5 }, { process: "adiabatic" as const, T_end_K: Thw },
    ] };
    const ev = run("2-5", best);
    expect(ev.targets.find((t) => t.target.type === "power")!.pass).toBe(true);
    expect(ev.targets.find((t) => t.target.type === "efficiency")!.pass).toBe(false);
  });

  it("rejects processes the level does not allow", () => {
    const level = getLevel("2-5")!;
    const d = { ...level.referenceSolution, steps: [{ process: "isobaric" as const, V_ratio: 2 }] };
    expect(checkDesignAgainstLevel(level, d).length).toBeGreaterThan(0);
  });
});
