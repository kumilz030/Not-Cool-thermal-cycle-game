const MINUS = "−";

function signed(x: number, digits: number): string {
  if (Object.is(x, -0) || Math.abs(x) < 0.5 * 10 ** -digits) return (0).toFixed(digits);
  const s = Math.abs(x).toFixed(digits);
  return x < 0 ? MINUS + s : s;
}

export const fmtJ = (x: number) => signed(x, 1);
export const fmtS = (x: number) => signed(x, 3);
export const fmtK = (x: number) => x.toFixed(1);
export const fmtL = (V_m3: number) => (V_m3 * 1000).toFixed(2);
export const fmtKPa = (P_Pa: number) => (P_Pa / 1000).toFixed(1);
export const fmtPct = (x: number | null) => (x === null ? "—" : `${(x * 100).toFixed(1)}%`);
export const fmtTime = (s: number | null) => (s === null ? "—" : Number.isFinite(s) ? s.toFixed(2) : "∞");
export const fmtW = (x: number | null) => (x === null ? "—" : x.toFixed(1));

export const PROCESS_LABEL: Record<string, string> = {
  isobaric: "Isobaric (constant P)",
  isochoric: "Isochoric (constant V)",
  isothermal: "Isothermal (constant T)",
  adiabatic: "Reversible adiabatic (q = 0)",
};

export const pathName = (i: number, total: number) => (total > 1 ? `Path ${String.fromCharCode(65 + i)}` : "Cycle");
