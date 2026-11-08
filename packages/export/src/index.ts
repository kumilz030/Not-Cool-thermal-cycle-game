import { FLUIDS, PHYSICS_MODEL_VERSION, R, getPaths, type Design, type Environment, type StepSpec } from "@thermo/physics";

export interface ExportOptions {
  design: Design;
  env: Environment;
  /** Shown in the script header, e.g. 'Level 2-2 "Open the Entropy Ledger"'. */
  title?: string;
}

const num = (x: number) => (Number.isInteger(x) ? `${x}.0` : String(x));
const py = (x: number | undefined) => (x === undefined ? "None" : num(x));

function stepLiteral(s: StepSpec): string {
  const value = s.process === "isobaric" || s.process === "isothermal" ? s.V_ratio : s.T_end_K;
  return `("${s.process}", ${num(value as number)})`;
}

/** A standalone Python 3 script (standard library only) that recomputes the design's ledger. */
export function exportPython({ design, env, title }: ExportOptions): string {
  const fluid = FLUIDS[design.fluid];
  const paths = getPaths(design);
  const res = env.reservoirs;
  const ht = env.heatTransfer;
  const pathLines = paths
    .map((steps) => `    [\n${steps.map((s) => `        ${stepLiteral(s)},`).join("\n")}\n    ],`)
    .join("\n");

  return `#!/usr/bin/env python3
"""Thermodynamic cycle design exported from the Thermo Cycle game${title ? `: ${title}` : ""}.

Physics model version ${PHYSICS_MODEL_VERSION}. Sign convention (IUPAC): q is the heat absorbed
by the gas and w is the work done ON the gas, so dU = q + w. All values are in SI units.
Assumptions: ideal gas with constant heat capacity; every step is reversible inside the gas.

Runs with Python 3.8 or newer and needs no extra packages:
    python3 this_file.py
Change the numbers below and run it again to explore other designs.
"""
import math

R = ${num(R)}  # molar gas constant, J K^-1 mol^-1
n = ${num(design.amount_mol)}  # amount of gas, mol
Cv_m = ${num(fluid.Cv_m / R)} * R  # ${fluid.name}: ${fluid.note}
Cp_m = Cv_m + R

# Reservoir temperatures in K (None = ideal surroundings that exchange heat reversibly)
T_HOT = ${py(res?.hot_K)}
T_COLD = ${py(res?.cold_K)}
# Finite-rate heat transfer in W/K: heat flows at KAPPA * (T_reservoir - T_gas) (None = not modelled)
KAPPA_HOT = ${py(ht?.kappa_hot_W_per_K)}
KAPPA_COLD = ${py(ht?.kappa_cold_W_per_K)}

T_START = ${num(design.start.T_K)}  # K
V_START = ${num(design.start.V_m3)}  # m^3

# Each path is a list of (process, parameter):
#   isobaric / isothermal -> volume ratio V_end / V_start
#   isochoric / adiabatic -> end temperature in K
PATHS = [
${pathLines}
]


def pressure(T, V):
    return n * R * T / V


def step(process, x, T1, V1):
    """Return T2, V2, q, w, dS_sys for one reversible ideal-gas step."""
    if process == "isobaric":
        V2, T2 = V1 * x, T1 * x
        return T2, V2, n * Cp_m * (T2 - T1), -pressure(T1, V1) * (V2 - V1), n * Cp_m * math.log(T2 / T1)
    if process == "isochoric":
        T2 = x
        return T2, V1, n * Cv_m * (T2 - T1), 0.0, n * Cv_m * math.log(T2 / T1)
    if process == "isothermal":
        V2 = V1 * x
        w = -n * R * T1 * math.log(x)
        return T1, V2, -w, w, n * R * math.log(x)
    if process == "adiabatic":
        T2 = x
        V2 = V1 * (T1 / T2) ** (Cv_m / R)  # T V^(gamma - 1) = constant
        return T2, V2, 0.0, n * Cv_m * (T2 - T1), 0.0
    raise ValueError("unknown process: " + process)


def surroundings(q, dS_sys):
    """Entropy change of the surroundings and the reservoir used."""
    if T_HOT is None:
        return -dS_sys, "ideal" if q != 0 else "none"
    if q > 0:
        return -q / T_HOT, "hot"
    if q < 0:
        return -q / T_COLD, "cold"
    return 0.0, "none"


def duration(process, q, T_gas, reservoir):
    """Time for the heat transfer of an isothermal step; adiabatic steps take no time."""
    if q == 0:
        return 0.0
    if process != "isothermal":
        return None  # not needed for the levels that use the rate model
    T_res = T_HOT if reservoir == "hot" else T_COLD
    kappa = KAPPA_HOT if reservoir == "hot" else KAPPA_COLD
    gap = (T_res - T_gas) if q > 0 else (T_gas - T_res)
    return math.inf if gap <= 1e-6 else abs(q) / (kappa * gap)


def run_path(name, steps):
    T, V = T_START, V_START
    totals = dict(q=0.0, w=0.0, dU=0.0, dS_sys=0.0, dS_surr=0.0)
    q_in, cycle_time = 0.0, 0.0
    print(f"\\n{name}")
    print(f"{'step':<5}{'process':<12}{'T_end/K':>10}{'V_end/L':>10}{'q/J':>12}{'w/J':>12}{'dU/J':>12}"
          f"{'dS_sys/(J/K)':>14}{'dS_surr/(J/K)':>15}")
    for i, (process, x) in enumerate(steps, start=1):
        T2, V2, q, w, dS = step(process, x, T, V)
        dU = n * Cv_m * (T2 - T)
        dS_surr, reservoir = surroundings(q, dS)
        if KAPPA_HOT is not None:
            t = duration(process, q, T, reservoir)
            cycle_time = None if (t is None or cycle_time is None) else cycle_time + t
        print(f"{i:<5}{process:<12}{T2:>10.3f}{V2 * 1000:>10.3f}{q:>12.3f}{w:>12.3f}{dU:>12.3f}{dS:>14.5f}{dS_surr:>15.5f}")
        for key, value in (("q", q), ("w", w), ("dU", dU), ("dS_sys", dS), ("dS_surr", dS_surr)):
            totals[key] += value
        q_in += max(q, 0.0)
        T, V = T2, V2
    print(f"Totals: q = {totals['q']:.3f} J, w = {totals['w']:.3f} J, dU = {totals['dU']:.3f} J, "
          f"dS_univ = {totals['dS_sys'] + totals['dS_surr']:.5f} J/K")
    work_out = -totals["w"]
    print(f"Net work output -w = {work_out:.3f} J")
    closed = len(steps) > 1 and abs(T - T_START) / T_START < 1e-3 and abs(V - V_START) / V_START < 1e-3
    if closed and q_in > 0 and work_out > 0:
        print(f"Efficiency -w/q_h = {100 * work_out / q_in:.3f} %")
    if T_HOT is not None:
        print(f"Clausius sum q/T_reservoir = {-totals['dS_surr']:.5f} J/K")
    if KAPPA_HOT is not None and closed and cycle_time is not None:
        power = 0.0 if math.isinf(cycle_time) else work_out / cycle_time
        print(f"Cycle time = {cycle_time:.3f} s, power = {power:.3f} W")


if __name__ == "__main__":
    for index, steps in enumerate(PATHS):
        run_path(f"Path {chr(65 + index)}" if len(PATHS) > 1 else "Cycle", steps)
`;
}
