import { describe, expect, it } from "vitest";
import { FLUIDS, R, gamma, simulate, validateDesign, InvalidDesignError, type Design, type StepSpec } from "../src/index";

const carnot = (Th: number, Tc: number, r: number, fluid: "air" | "helium" = "air"): Design => ({
  schemaVersion: 1,
  level: "test",
  fluid,
  amount_mol: 1,
  start: { T_K: Th, V_m3: 0.01 },
  steps: [
    { process: "isothermal", V_ratio: r },
    { process: "adiabatic", T_end_K: Tc },
    { process: "isothermal", V_ratio: 1 / r },
    { process: "adiabatic", T_end_K: Th },
  ],
});

const reservoirs = { hot_K: 600, cold_K: 300 };

describe("Carnot cycle (spec 4.5 example)", () => {
  const res = simulate(carnot(600, 300, 2), { reservoirs });
  const path = res.paths[0]!;

  it("matches the analytic work and efficiency", () => {
    expect(path.steps[0]!.w_J).toBeCloseTo(-R * 600 * Math.log(2), 6); // −3458 J
    expect(path.totals.w_J).toBeCloseTo(-R * 300 * Math.log(2), 6); // −1729 J
    expect(path.metrics.efficiency).toBeCloseTo(0.5, 9);
  });

  it("is closed, conserves energy, and is reversible", () => {
    expect(path.closed).toBe(true);
    expect(path.totals.dU_J).toBeCloseTo(0, 6);
    expect(path.totals.dS_sys_J_per_K).toBeCloseTo(0, 9);
    expect(path.totals.dS_univ_J_per_K).toBeCloseTo(0, 9);
    expect(path.metrics.clausiusSum_J_per_K).toBeCloseTo(0, 9); // q_h/T_h + q_c/T_c = 0
    expect(res.violations).toEqual([]);
  });

  it("has the same efficiency for helium (Carnot's theorem)", () => {
    const he = simulate(carnot(600, 300, 2, "helium"), { reservoirs }).paths[0]!;
    expect(he.metrics.efficiency).toBeCloseTo(0.5, 9);
  });
});

describe("first law in every step", () => {
  const steps: StepSpec[] = [
    { process: "isobaric", V_ratio: 1.7 },
    { process: "isochoric", T_end_K: 350 },
    { process: "isothermal", V_ratio: 0.4 },
    { process: "adiabatic", T_end_K: 900 },
    { process: "isobaric", V_ratio: 0.6 },
  ];
  for (const fluid of ["air", "helium"] as const) {
    it(`ΔU = q + w and ΔU = n Cv,m ΔT for ${fluid}`, () => {
      const path = simulate({ schemaVersion: 1, level: "t", fluid, amount_mol: 2, start: { T_K: 300, V_m3: 0.02 }, steps }).paths[0]!;
      for (const s of path.steps) {
        expect(s.dU_J).toBeCloseTo(s.q_J + s.w_J, 6);
        expect(s.dU_J).toBeCloseTo(2 * FLUIDS[fluid].Cv_m * (s.end.T_K - s.start.T_K), 6);
        expect(s.dH_J - s.dU_J).toBeCloseTo(2 * R * (s.end.T_K - s.start.T_K), 6);
      }
    });
  }

  it("isobaric work is −PΔV and heat is n Cp,m ΔT", () => {
    const s = simulate({ schemaVersion: 1, level: "t", fluid: "air", amount_mol: 1, start: { T_K: 300, V_m3: 0.025 }, steps: [{ process: "isobaric", V_ratio: 1.5 }] }).paths[0]!.steps[0]!;
    expect(s.w_J).toBeCloseTo(-s.start.P_Pa * (s.end.V_m3 - s.start.V_m3), 9);
    expect(s.q_J).toBeCloseTo(3.5 * R * 150, 6);
  });

  it("reversible adiabats keep P V^γ constant", () => {
    const s = simulate({ schemaVersion: 1, level: "t", fluid: "helium", amount_mol: 1, start: { T_K: 500, V_m3: 0.01 }, steps: [{ process: "adiabatic", T_end_K: 250 }] }).paths[0]!.steps[0]!;
    const g = gamma(FLUIDS.helium);
    const k0 = s.samples[0]!.P_Pa * s.samples[0]!.V_m3 ** g;
    for (const p of s.samples) expect(p.P_Pa * p.V_m3 ** g / k0).toBeCloseTo(1, 9);
    expect(s.q_J).toBe(0);
    expect(s.w_J).toBeCloseTo(1.5 * R * -250, 6);
  });
});

describe("entropy", () => {
  it("is a state function: two paths between the same states give the same ΔS_sys", () => {
    const res = simulate({
      schemaVersion: 1, level: "t", fluid: "air", amount_mol: 1, start: { T_K: 300, V_m3: 0.025 },
      paths: [
        [{ process: "isobaric", V_ratio: 2 }, { process: "isochoric", T_end_K: 450 }],
        [{ process: "isochoric", T_end_K: 225 }, { process: "isobaric", V_ratio: 2 }],
      ],
    });
    const [a, b] = res.paths;
    expect(a!.end.T_K).toBeCloseTo(b!.end.T_K, 9);
    expect(a!.totals.dU_J).toBeCloseTo(b!.totals.dU_J, 9);
    expect(a!.totals.dS_sys_J_per_K).toBeCloseTo(b!.totals.dS_sys_J_per_K, 9);
    expect(Math.abs(a!.totals.q_J - b!.totals.q_J)).toBeGreaterThan(100); // q and w depend on the path
  });

  it("heat crossing a finite temperature difference creates entropy", () => {
    const res = simulate(carnot(550, 330, 2), { reservoirs });
    expect(res.violations).toEqual([]);
    expect(res.paths[0]!.totals.dS_univ_J_per_K).toBeGreaterThan(0);
    expect(res.paths[0]!.metrics.efficiency!).toBeLessThan(0.5);
  });

  it("flags heat flowing from the cold reservoir into a hotter gas", () => {
    const res = simulate(carnot(650, 300, 2), { reservoirs });
    expect(res.violations.some((v) => v.code === "heatDirection" && v.step === 0)).toBe(true);
    expect(res.violations.some((v) => v.code === "secondLaw" && v.step === 0)).toBe(true);
  });
});

describe("finite-rate heat transfer (level 2-5 model)", () => {
  const env = { reservoirs, heatTransfer: { kappa_hot_W_per_K: 10, kappa_cold_W_per_K: 10 } };
  const power = (Thw: number, Tcw: number) => simulate(carnot(Thw, Tcw, 2), env).paths[0]!.metrics.power_W!;

  it("gives zero power for the reversible Carnot cycle", () => {
    expect(power(600, 300)).toBe(0);
  });

  it("matches the analytic power of an endoreversible cycle", () => {
    const Thw = 520;
    const Tcw = 360;
    const t = (Thw / (10 * (600 - Thw)) + Tcw / (10 * (Tcw - 300))) * R * Math.log(2);
    expect(power(Thw, Tcw)).toBeCloseTo((R * Math.log(2) * (Thw - Tcw)) / t, 6);
  });

  it("peaks at the maximum-power efficiency 1 − √(Tc/Th)", () => {
    // With equal conductances the optimum is T_hw = √Th (√Th + √Tc)/2 and T_cw = √Tc (√Th + √Tc)/2.
    // Rounded to the 0.1 K a player can enter.
    const s = Math.sqrt(600) + Math.sqrt(300);
    const Thw = Math.round((Math.sqrt(600) * s) / 2 * 10) / 10;
    const Tcw = Math.round((Math.sqrt(300) * s) / 2 * 10) / 10;
    const best = simulate(carnot(Thw, Tcw, 2), env).paths[0]!.metrics;
    expect(best.efficiency!).toBeCloseTo(1 - Math.sqrt(0.5), 3);
    for (const [dh, dc] of [[5, 0], [-5, 0], [0, 5], [0, -5]] as const) {
      expect(power(Thw + dh, Tcw + dc)).toBeLessThan(best.power_W!);
    }
  });
});

describe("free expansion (irreversible)", () => {
  const res = simulate(
    { schemaVersion: 1, level: "t", fluid: "air", amount_mol: 1, start: { T_K: 300, V_m3: 0.02 }, steps: [{ process: "freeExpansion", V_ratio: 2 }] },
    { reservoirs: { hot_K: 300, cold_K: 300 } },
  );
  const s = res.paths[0]!.steps[0]!;

  it("does no work, takes no heat and keeps the temperature of an ideal gas", () => {
    expect([s.q_J, s.w_J, s.dU_J]).toEqual([0, 0, 0]);
    expect(s.end.T_K).toBe(300);
    expect(s.irreversible).toBe(true);
  });

  it("creates entropy nR ln r, the same ΔS_sys as the reversible isotherm", () => {
    expect(s.dS_sys_J_per_K).toBeCloseTo(R * Math.log(2), 9);
    expect(s.dS_surr_J_per_K).toBe(0);
    expect(s.dS_univ_J_per_K).toBeCloseTo(R * Math.log(2), 9);
    expect(res.violations).toEqual([]);
  });

  it("cannot compress", () => {
    const bad: Design = { schemaVersion: 1, level: "t", fluid: "air", amount_mol: 1, start: { T_K: 300, V_m3: 0.02 }, steps: [{ process: "freeExpansion", V_ratio: 0.5 }] };
    expect(validateDesign(bad).map((e) => e.field)).toEqual(["V_ratio"]);
  });
});

describe("heat pump (reversed Carnot cycle)", () => {
  const Th = 300;
  const Tc = 270;
  const pump: Design = {
    schemaVersion: 1, level: "t", fluid: "air", amount_mol: 1, start: { T_K: Tc, V_m3: 0.02 },
    steps: [
      { process: "isothermal", V_ratio: 2 },
      { process: "adiabatic", T_end_K: Th },
      { process: "isothermal", V_ratio: 0.5 },
      { process: "adiabatic", T_end_K: Tc },
    ],
  };
  const path = simulate(pump, { reservoirs: { hot_K: Th, cold_K: Tc } }).paths[0]!;

  it("takes heat from the cold reservoir and delivers it to the hot one", () => {
    expect(path.steps[0]!.reservoir).toBe("cold");
    expect(path.steps[2]!.reservoir).toBe("hot");
    expect(path.metrics.heatFromCold_J).toBeCloseTo(R * Tc * Math.log(2), 6);
    expect(path.metrics.heatToHot_J).toBeCloseTo(R * Th * Math.log(2), 6);
    expect(path.totals.dS_univ_J_per_K).toBeCloseTo(0, 9);
  });

  it("reaches the maximum performance factor T_h/(T_h − T_c)", () => {
    expect(path.metrics.netWorkOut_J).toBeLessThan(0); // work goes in
    expect(path.metrics.efficiency).toBeNull();
    expect(path.metrics.performanceFactor).toBeCloseTo(Th / (Th - Tc), 9);
  });

  it("leaves heat engines unchanged: heat in at the hot side, out at the cold side", () => {
    const engine = simulate(carnot(600, 300, 2), { reservoirs }).paths[0]!;
    expect(engine.steps.map((s) => s.reservoir)).toEqual(["hot", "none", "cold", "none"]);
    expect(engine.metrics.performanceFactor).toBeNull();
  });
});

describe("validation", () => {
  it("rejects out-of-range parameters", () => {
    const bad = { ...carnot(600, 300, 2), steps: [{ process: "isothermal" as const, V_ratio: 0 }] };
    expect(validateDesign(bad).length).toBe(1);
    expect(() => simulate(bad)).toThrow(InvalidDesignError);
  });

  it("limits decimal places: 4 for volume ratios, 1 for temperatures", () => {
    const one = (step: StepSpec, T_K = 600): Design => ({ ...carnot(600, 300, 2), start: { T_K, V_m3: 0.01 }, steps: [step] });
    const fields = (d: Design) => validateDesign(d).map((e) => e.field);
    expect(fields(one({ process: "isothermal", V_ratio: 1.2345 }))).toEqual([]);
    expect(fields(one({ process: "isothermal", V_ratio: 1.23456 }))).toEqual(["V_ratio"]);
    expect(fields(one({ process: "adiabatic", T_end_K: 300.2 }))).toEqual([]);
    expect(fields(one({ process: "adiabatic", T_end_K: 300.25 }))).toEqual(["T_end_K"]);
    expect(fields(one({ process: "adiabatic", T_end_K: 300 }, 600.05))).toEqual(["start.T_K"]);
    expect(fields(one({ process: "isobaric", V_ratio: 0.1 + 0.2 }))).toEqual([]); // floating-point noise is not a decimal place
    expect(validateDesign(one({ process: "isothermal", V_ratio: 1.23456 }))[0]!.message).toBe("Volume ratio may have at most 4 decimal places.");
  });

  it("rejects an empty path and unknown fluids", () => {
    const bad = { ...carnot(600, 300, 2), fluid: "steam" as never, steps: [] };
    expect(validateDesign(bad).map((e) => e.field).sort()).toEqual(["fluid", "steps"]);
  });
});
