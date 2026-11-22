import { describe, expect, it } from "vitest";
import { simulate, type Design } from "@thermo/physics";
import { LEVELS, checkDesignAgainstLevel, environmentOf, evaluate, getLevel, isCycleLevel, routeName } from "../src/index";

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
        expect(ev.physicsOk).toBe(true);
        if (level.quiz) {
          // An impossible order: the best design is physically fine but cannot meet it, and the quiz decides.
          expect(ev.passed).toBe(false);
          expect(level.quiz.answer).toBeGreaterThanOrEqual(0);
          expect(level.quiz.answer).toBeLessThan(level.quiz.choices.length);
          return;
        }
        expect(ev.targets.filter((t) => !t.pass)).toEqual([]);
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

describe("chapter 1 and 2 levels", () => {
  it("has all twelve levels of spec 6.1 in order", () => {
    expect(LEVELS.map((l) => l.id)).toEqual(["1-1", "1-2", "1-3", "1-4", "1-5", "2-1", "2-2", "2-3", "2-4", "2-5", "2-6", "2-7"]);
  });

  it("1-2: constant-pressure heating needs Cp/Cv = γ times the heat", () => {
    const ref = getLevel("1-2")!.referenceSolution;
    const res = simulate(ref, environmentOf(getLevel("1-2")!));
    const [v, p] = res.paths.map((x) => x.totals.q_J);
    expect(p! / v!).toBeCloseTo(1.4, 3);
  });

  it("1-2: two isochoric routes do not pass", () => {
    const ref = getLevel("1-2")!.referenceSolution;
    expect(run("1-2", { ...ref, paths: [ref.paths![0]!, ref.paths![0]!] }).passed).toBe(false);
  });

  it("1-4: the end temperature sets the volume through T·V^(γ−1) = const", () => {
    const ref = getLevel("1-4")!.referenceSolution;
    expect(run("1-4", { ...ref, steps: [{ process: "adiabatic", T_end_K: 250 }] }).passed).toBe(false);
  });

  it("2-1: air and helium give the same Carnot efficiency", () => {
    const ref = getLevel("2-1")!.referenceSolution;
    const he = run("2-1", { ...ref, fluid: "helium" });
    expect(he.targets.find((t) => t.target.type === "efficiency")!.actual).toBe("40.0%");
  });

  it("2-3: free expansion creates nR ln 2 of entropy that the isotherm does not", () => {
    const res = simulate(getLevel("2-3")!.referenceSolution, environmentOf(getLevel("2-3")!));
    expect(res.paths[0]!.totals.dS_univ_J_per_K).toBeCloseTo(0, 9);
    expect(res.paths[1]!.totals.dS_univ_J_per_K).toBeCloseTo(8.314462618 * Math.log(2), 9);
    expect(res.paths[0]!.totals.dS_sys_J_per_K).toBeCloseTo(res.paths[1]!.totals.dS_sys_J_per_K, 9);
  });

  it("2-4: even the reversible engine stays at the 40% Carnot limit, below the 60% order", () => {
    const level = getLevel("2-4")!;
    const ev = run("2-4", level.referenceSolution);
    expect(ev.targets.find((t) => t.target.type === "efficiency")!.actual).toBe("40.0%");
    const hotter = { ...level.referenceSolution, start: { ...level.referenceSolution.start, T_K: 700 },
      steps: level.referenceSolution.steps!.map((s) => (s.T_end_K === 500 ? { ...s, T_end_K: 700 } : s)) };
    expect(run("2-4", hotter).physicsOk).toBe(false); // beating the limit needs heat to flow uphill
    expect(level.quiz!.choices[level.quiz!.answer]).toContain("entropy");
  });

  it("2-6: the reversed Carnot pump reaches a performance factor of 10", () => {
    const ev = run("2-6", getLevel("2-6")!.referenceSolution);
    expect(Number(ev.targets.find((t) => t.target.type === "performanceFactor")!.actual)).toBeCloseTo(10, 1);
  });

  it("2-6: a cold isotherm 2 K too low misses the performance factor", () => {
    const ref = getLevel("2-6")!.referenceSolution;
    const low = { ...ref, start: { ...ref.start, T_K: 268 }, steps: ref.steps!.map((s) => (s.T_end_K === 270 ? { ...s, T_end_K: 268 } : s)) };
    const ev = run("2-6", low);
    expect(ev.physicsOk).toBe(true);
    expect(ev.targets.find((t) => t.target.type === "performanceFactor")!.pass).toBe(false);
  });

  it("2-7: the reversible Carnot cycle has zero power and fails", () => {
    const ref = getLevel("2-7")!.referenceSolution;
    const carnot = { ...ref, start: { ...ref.start, T_K: 800 }, steps: [
      { process: "isothermal" as const, V_ratio: 2 }, { process: "adiabatic" as const, T_end_K: 300 },
      { process: "isothermal" as const, V_ratio: 0.5 }, { process: "adiabatic" as const, T_end_K: 800 },
    ] };
    expect(run("2-7", carnot).passed).toBe(false);
  });
});

describe("route names", () => {
  it("numbers alternative routes so they never clash with state names A and B", () => {
    expect(routeName(0, 2)).toBe("Route 1");
    expect(routeName(1, 2)).toBe("Route 2");
    expect(routeName(0, 1, true)).toBe("Cycle");
    expect(routeName(0, 1)).toBe("Path");
  });

  it("calls a single path a cycle only in cycle levels", () => {
    expect(isCycleLevel(getLevel("1-1")!)).toBe(false);
    expect(isCycleLevel(getLevel("2-2")!)).toBe(true);
  });
});
