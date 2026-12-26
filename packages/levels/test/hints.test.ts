import { describe, expect, it } from "vitest";
import { simulate, type Design, type Environment, type StepSpec } from "@thermo/physics";
import { LEVELS, diagnose, environmentOf, evaluate, getLevel, hasTieredHints } from "../src/index";

const PILOT = ["1-3", "2-1", "2-5"];

const design = (level: string, T_K: number, V_m3: number, steps: StepSpec[]): Design => ({
  schemaVersion: 1, level, fluid: "air", amount_mol: 1, start: { T_K, V_m3 }, steps,
});

const notesFor = (id: string, d: Design) => {
  const level = getLevel(id)!;
  const result = simulate(d, environmentOf(level));
  return diagnose(level, result, evaluate(level, result));
};

describe("tiered hints (spec 4.7)", () => {
  it("are written for the pilot levels, with every tier and one to three prerequisites", () => {
    expect(LEVELS.filter(hasTieredHints).map((l) => l.id)).toEqual(PILOT);
    for (const id of PILOT) {
      const level = getLevel(id)!;
      if (!hasTieredHints(level)) throw new Error(id);
      for (const tier of Object.values(level.hints)) expect(tier.length).toBeGreaterThan(60);
      expect(level.prerequisites!.length).toBeGreaterThanOrEqual(1);
      expect(level.prerequisites!.length).toBeLessThanOrEqual(3);
    }
  });

  it("1-3: the worked example's numbers come out of the physics model, and it only works forwards", () => {
    const t = simulate(design("x", 400, 0.01, [{ process: "isothermal", V_ratio: 3 }]), {}).paths[0]!.totals;
    expect(t.w_J).toBeCloseTo(-3654, 0);
    expect(t.q_J).toBeCloseTo(3654, 0);
    // The example must not show solving for the ratio, which is the whole level.
    const level = getLevel("1-3")!;
    if (!hasTieredHints(level)) throw new Error("1-3");
    expect(level.hints.example).not.toMatch(/exp\(/);
  });

  it("2-1: the worked example's Carnot numbers come out of the physics model", () => {
    const env: Environment = { reservoirs: { hot_K: 800, cold_K: 400 } };
    const cycle = design("x", 800, 0.01, [
      { process: "isothermal", V_ratio: 1.5 },
      { process: "adiabatic", T_end_K: 400 },
      { process: "isothermal", V_ratio: Math.round((1 / 1.5) * 1e4) / 1e4 },
      { process: "adiabatic", T_end_K: 800 },
    ]);
    const m = simulate(cycle, env).paths[0]!.metrics;
    expect(m.heatIn_J).toBeCloseTo(2697, 0);
    expect(m.netWorkOut_J).toBeCloseTo(1348, -1);
    expect(m.efficiency!).toBeCloseTo(0.5, 2);
  });

  it("2-5: the worked example's time and power come out of the rate model", () => {
    const env: Environment = { reservoirs: { hot_K: 500, cold_K: 250 }, heatTransfer: { kappa_hot_W_per_K: 10, kappa_cold_W_per_K: 10 } };
    const cycle = design("x", 450, 0.01, [
      { process: "isothermal", V_ratio: 2 },
      { process: "adiabatic", T_end_K: 300 },
      { process: "isothermal", V_ratio: 0.5 },
      { process: "adiabatic", T_end_K: 450 },
    ]);
    const p = simulate(cycle, env).paths[0]!;
    expect(p.steps[0]!.duration_s!).toBeCloseTo(5.19, 2);
    expect(p.steps[2]!.duration_s!).toBeCloseTo(3.46, 2);
    expect(p.metrics.efficiency!).toBeCloseTo(1 / 3, 6);
    expect(p.metrics.power_W!).toBeCloseTo(100, 1);
    // The strategy tier says the volume ratio does not change the power.
    const r3 = { ...cycle, steps: cycle.steps!.map((st) => (st.V_ratio === 2 ? { ...st, V_ratio: 3 } : st.V_ratio === 0.5 ? { ...st, V_ratio: 0.3333 } : st)) };
    const p3 = simulate(r3, env).paths[0]!;
    expect(p3.metrics.netWorkOut_J).toBeGreaterThan(p.metrics.netWorkOut_J * 1.5);
    expect(p3.metrics.power_W!).toBeCloseTo(p.metrics.power_W!, 1);
  });
});

describe("failure diagnosis (spec 4.7)", () => {
  it("says nothing for a passing run or for a level without tiered hints", () => {
    for (const id of PILOT) expect(notesFor(id, getLevel(id)!.referenceSolution)).toEqual([]);
    const l11 = getLevel("1-1")!;
    const wrong = { ...l11.referenceSolution, steps: [{ process: "isobaric" as const, V_ratio: 1.01 }] };
    expect(notesFor("1-1", wrong)).toEqual([]);
  });

  it("1-3: points at compression, and at a shortfall without giving the ratio", () => {
    const { T_K, V_m3 } = getLevel("1-3")!.start;
    expect(notesFor("1-3", design("1-3", T_K, V_m3, [{ process: "isothermal", V_ratio: 0.5 }])).join(" ")).toMatch(/compressed/);
    const short = notesFor("1-3", design("1-3", T_K, V_m3, [{ process: "isothermal", V_ratio: 1.5 }])).join(" ");
    expect(short).toMatch(/short of the goal/);
    expect(short).not.toMatch(/1\.82/);
  });

  it("2-1: names the step where heat crosses a temperature gap, and an unclosed volume or temperature", () => {
    const { T_K, V_m3 } = getLevel("2-1")!.start;
    const leaky: StepSpec[] = [
      { process: "isothermal", V_ratio: 2 },
      { process: "isochoric", T_end_K: 300 },
      { process: "isothermal", V_ratio: 0.5 },
      { process: "isochoric", T_end_K: 500 },
    ];
    const gap = notesFor("2-1", design("2-1", T_K, V_m3, leaky)).join(" ");
    expect(gap).toMatch(/Step 2 releases heat while its temperature changes from 500\.0 K to 300\.0 K/);
    expect(gap).toMatch(/Carnot limit of 40\.0%/);
    expect(notesFor("2-1", design("2-1", T_K, V_m3, leaky.slice(0, 3))).join(" ")).toMatch(/ends at 300\.0 K but started at 500\.0 K/);
    const volume: StepSpec[] = [
      { process: "isothermal", V_ratio: 2 },
      { process: "adiabatic", T_end_K: 300 },
      { process: "isothermal", V_ratio: 0.6 },
      { process: "adiabatic", T_end_K: 500 },
    ];
    const open = notesFor("2-1", design("2-1", T_K, V_m3, volume));
    expect(open.join(" ")).toMatch(/volume ends at/);
    expect(open.join(" ")).not.toMatch(/no efficiency/);
  });

  it("2-5: explains zero power at the reservoir temperature and the efficiency cap of far isotherms", () => {
    const V = getLevel("2-5")!.start.V_m3;
    const cycle = (T1: number, T2: number): StepSpec[] => [
      { process: "isothermal", V_ratio: 2 },
      { process: "adiabatic", T_end_K: T2 },
      { process: "isothermal", V_ratio: 0.5 },
      { process: "adiabatic", T_end_K: T1 },
    ];
    expect(notesFor("2-5", design("2-5", 600, V, cycle(600, 368))).join(" ")).toMatch(/takes forever/);
    expect(notesFor("2-5", design("2-5", 450, V, cycle(450, 368))).join(" ")).toMatch(/cap the efficiency at 1 − T₂\/T₁ = 18\.2%/);
  });
});
