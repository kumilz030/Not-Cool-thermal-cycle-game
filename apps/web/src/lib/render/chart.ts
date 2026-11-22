import { R, type Reservoirs, type Sample, type StepResult } from "@thermo/physics";
import type { PlaybackPoint } from "../game/playback";
import { niceTicks, type Palette } from "./canvas";

export type ChartMode = "PV" | "TS";

export interface ChartInput {
  mode: ChartMode;
  points: PlaybackPoint[];
  /** 0..1: how much of the run has been played. */
  progress: number;
  done: boolean;
  stale: boolean;
  amount_mol: number;
  Cv_m: number;
  start: { T_K: number; V_m3: number };
  reservoirs?: Reservoirs;
  /** Target state to mark (level 1-5). */
  goal?: { T_K: number; V_m3: number };
  pathCount: number;
  palette: Palette;
}

const PAD = { l: 58, r: 16, t: 14, b: 42 };

function xy(mode: ChartMode, s: { T_K: number; V_m3: number; P_Pa: number; S_J_per_K: number }): [number, number] {
  return mode === "PV" ? [s.V_m3 * 1000, s.P_Pa / 1000] : [s.S_J_per_K, s.T_K];
}

function stepColor(step: StepResult | null, p: Palette): { color: string; dash: number[] } {
  // An irreversible step has no equilibrium path: show only a dotted link between its end states.
  if (step?.irreversible) return { color: p.ink, dash: [2, 5] };
  if (!step || step.q_J === 0) return { color: p.adiabatic, dash: [6, 4] };
  return step.q_J > 0 ? { color: p.hot, dash: [] } : { color: p.cold, dash: [] };
}

/** Draws the state diagram. Every line comes from computed samples (spec 5.3). */
export function drawChart(ctx: CanvasRenderingContext2D, w: number, h: number, inp: ChartInput): void {
  const { mode, points, palette: p } = inp;
  const n = inp.amount_mol;
  const startS: Sample = { T_K: inp.start.T_K, V_m3: inp.start.V_m3, P_Pa: (n * R * inp.start.T_K) / inp.start.V_m3, S_J_per_K: 0 };
  const goalS: Sample | null = inp.goal
    ? {
        T_K: inp.goal.T_K,
        V_m3: inp.goal.V_m3,
        P_Pa: (n * R * inp.goal.T_K) / inp.goal.V_m3,
        S_J_per_K: n * inp.Cv_m * Math.log(inp.goal.T_K / inp.start.T_K) + n * R * Math.log(inp.goal.V_m3 / inp.start.V_m3),
      }
    : null;

  // ---- bounds
  const xs: number[] = [];
  const ys: number[] = [];
  for (const s of [startS, ...(goalS ? [goalS] : []), ...points.map((q) => q.sample)]) {
    const [x, y] = xy(mode, s);
    xs.push(x);
    ys.push(y);
  }
  if (mode === "TS" && inp.reservoirs) ys.push(inp.reservoirs.hot_K, inp.reservoirs.cold_K);
  let x0 = Math.min(...xs);
  let x1 = Math.max(...xs);
  let y0 = Math.min(...ys);
  let y1 = Math.max(...ys);
  if (mode === "PV") {
    x0 = 0;
    y0 = 0;
    x1 = Math.max(x1 * 1.12, startS.V_m3 * 2000);
    y1 = Math.max(y1 * 1.15, 1);
  } else {
    const dx = Math.max(x1 - x0, 2);
    const dy = Math.max(y1 - y0, 50);
    x0 -= dx * 0.12;
    x1 += dx * 0.12;
    y0 = Math.max(0, y0 - dy * 0.15);
    y1 += dy * 0.15;
  }
  const px = (x: number) => PAD.l + ((x - x0) / (x1 - x0)) * (w - PAD.l - PAD.r);
  const py = (y: number) => h - PAD.b - ((y - y0) / (y1 - y0)) * (h - PAD.t - PAD.b);

  // ---- grid and axes
  ctx.font = "12px system-ui, sans-serif";
  ctx.lineWidth = 1;
  ctx.strokeStyle = p.grid;
  ctx.fillStyle = p.muted;
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  for (const t of niceTicks(x0, x1)) {
    ctx.beginPath();
    ctx.moveTo(px(t), PAD.t);
    ctx.lineTo(px(t), h - PAD.b);
    ctx.stroke();
    ctx.fillText(String(t), px(t), h - PAD.b + 6);
  }
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (const t of niceTicks(y0, y1)) {
    ctx.beginPath();
    ctx.moveTo(PAD.l, py(t));
    ctx.lineTo(w - PAD.r, py(t));
    ctx.stroke();
    ctx.fillText(String(t), PAD.l - 6, py(t));
  }
  ctx.strokeStyle = p.muted;
  ctx.beginPath();
  ctx.moveTo(PAD.l, PAD.t);
  ctx.lineTo(PAD.l, h - PAD.b);
  ctx.lineTo(w - PAD.r, h - PAD.b);
  ctx.stroke();
  ctx.fillStyle = p.ink;
  ctx.textAlign = "center";
  ctx.textBaseline = "bottom";
  ctx.fillText(mode === "PV" ? "V / L" : "S − S₀ / (J K⁻¹)", (PAD.l + w - PAD.r) / 2, h - 4);
  ctx.save();
  ctx.translate(14, (PAD.t + h - PAD.b) / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.textBaseline = "middle";
  ctx.fillText(mode === "PV" ? "P / kPa" : "T / K", 0, 0);
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.rect(PAD.l, PAD.t, w - PAD.l - PAD.r, h - PAD.t - PAD.b);
  ctx.clip();

  // ---- reservoir temperatures for reference
  const bath = !!inp.reservoirs && inp.reservoirs.hot_K === inp.reservoirs.cold_K;
  if (inp.reservoirs) {
    for (const [T, color, name] of [
      [inp.reservoirs.hot_K, p.hot, "hot reservoir"],
      [inp.reservoirs.cold_K, p.cold, "cold reservoir"],
    ] as const) {
      if (bath && name === "cold reservoir") continue;
      ctx.strokeStyle = color;
      ctx.globalAlpha = 0.55;
      ctx.setLineDash([2, 4]);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      if (mode === "TS") {
        ctx.moveTo(PAD.l, py(T));
        ctx.lineTo(w - PAD.r, py(T));
      } else {
        for (let i = 0; i <= 80; i++) {
          const V = x0 + ((x1 - x0) * (i + 0.5)) / 81;
          const P = (n * R * T) / (V / 1000) / 1000;
          if (i === 0) ctx.moveTo(px(V), py(P));
          else ctx.lineTo(px(V), py(P));
        }
      }
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
      ctx.fillStyle = color;
      ctx.textBaseline = "bottom";
      if (mode === "TS") {
        ctx.textAlign = "right";
        ctx.fillText(bath ? `${T} K heat bath` : `${T} K ${name}`, w - PAD.r - 4, py(T) - 2);
      } else {
        // P-V isotherms crowd together at large V, so label them in a small legend instead.
        const row = name === "hot reservoir" ? 0 : 1;
        const longest = ctx.measureText(`${inp.reservoirs.hot_K} K isotherm (cold reservoir)`).width;
        const lx = w - PAD.r - longest - 40;
        const ly = PAD.t + 14 + row * 18;
        ctx.strokeStyle = color;
        ctx.setLineDash([2, 4]);
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(lx, ly - 5);
        ctx.lineTo(lx + 22, ly - 5);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.textAlign = "left";
        ctx.fillText(bath ? `${T} K isotherm (heat bath)` : `${T} K isotherm (${name})`, lx + 28, ly);
      }
    }
  }

  // ---- played part of the path
  const shown = points.length === 0 ? 0 : Math.max(1, Math.round(inp.progress * (points.length - 1)) + 1);
  ctx.globalAlpha = inp.stale ? 0.35 : 1;
  if (inp.done && mode === "PV" && inp.pathCount === 1 && points.length > 1) {
    // Shade the work: area enclosed by a cycle, or area under an open path.
    const first = points[0]!.sample;
    const last = points[points.length - 1]!.sample;
    const closed = Math.abs(last.V_m3 - first.V_m3) / first.V_m3 < 1e-3 && Math.abs(last.T_K - first.T_K) / first.T_K < 1e-3;
    // "Area under the path" only means work for a single step; a multi-step open path may fold back.
    const singleStep = new Set(points.map((q) => q.step)).size === 1;
    ctx.fillStyle = closed || singleStep ? p.fill : "transparent";
    ctx.beginPath();
    points.forEach((q, i) => {
      const [x, y] = xy(mode, q.sample);
      if (i === 0) ctx.moveTo(px(x), closed ? py(y) : py(0));
      if (i === 0 && !closed) ctx.lineTo(px(x), py(y));
      else ctx.lineTo(px(x), py(y));
    });
    if (!closed) ctx.lineTo(px(last.V_m3 * 1000), py(0));
    ctx.closePath();
    ctx.fill();
  }
  ctx.lineWidth = 2.6;
  ctx.lineJoin = "round";
  // One polyline per step, so dash patterns run continuously along the step.
  let i = 1;
  while (i < shown) {
    const step = points[i]!.step;
    const path = points[i]!.path;
    if (points[i - 1]!.path !== path) {
      i++;
      continue;
    }
    const { color, dash } = stepColor(step, p);
    ctx.strokeStyle = color;
    ctx.setLineDash(dash);
    ctx.beginPath();
    const [sx, sy] = xy(mode, points[i - 1]!.sample);
    ctx.moveTo(px(sx), py(sy));
    let last = points[i - 1]!;
    while (i < shown && points[i]!.step === step && points[i]!.path === path) {
      last = points[i]!;
      // An irreversible step passes through no equilibrium states: draw one straight chord only.
      if (!step?.irreversible) {
        const [x, y] = xy(mode, last.sample);
        ctx.lineTo(px(x), py(y));
      }
      i++;
    }
    if (step?.irreversible) {
      const [x, y] = xy(mode, last.sample);
      ctx.lineTo(px(x), py(y));
    }
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;

  // ---- markers
  const dot = (s: Sample, label: string, filled: boolean, color: string) => {
    const [x, y] = xy(mode, s);
    ctx.beginPath();
    ctx.arc(px(x), py(y), 5, 0, Math.PI * 2);
    ctx.fillStyle = filled ? color : "#fff";
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = p.ink;
    ctx.textAlign = "left";
    ctx.textBaseline = "bottom";
    ctx.font = "bold 12px system-ui, sans-serif";
    ctx.fillText(label, px(x) + 7, py(y) - 4);
    ctx.font = "12px system-ui, sans-serif";
  };
  dot(startS, inp.goal ? "A" : "start", true, p.ink);
  if (goalS) dot(goalS, "B", false, p.accent);
  if (shown > 0 && !inp.done) {
    const cur = points[shown - 1]!.sample;
    const [x, y] = xy(mode, cur);
    ctx.beginPath();
    ctx.arc(px(x), py(y), 6, 0, Math.PI * 2);
    ctx.fillStyle = p.accent;
    ctx.fill();
  }
  if (inp.done && inp.pathCount > 1) {
    for (let k = 0; k < inp.pathCount; k++) {
      const pts = points.filter((q) => q.path === k);
      const mid = pts[Math.floor(pts.length * Math.min(0.9, 0.25 + 0.45 * k))];
      if (!mid) continue;
      let [x, y] = xy(mode, mid.sample);
      if (mid.step?.irreversible) {
        // Label the straight chord that is drawn, not the samples behind it.
        const own = pts.filter((q) => q.step === mid.step);
        const [ax, ay] = xy(mode, own[0]!.sample);
        const [bx, by] = xy(mode, own[own.length - 1]!.sample);
        [x, y] = [(ax + bx) / 2, (ay + by) / 2];
      }
      ctx.fillStyle = p.ink;
      ctx.font = "bold 12px system-ui, sans-serif";
      ctx.textAlign = "left";
      ctx.fillText(`route ${k + 1}`, px(x) + 6, py(y) - 6);
    }
  }
  ctx.restore();

  if (points.length === 0) {
    ctx.fillStyle = p.muted;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "14px system-ui, sans-serif";
    ctx.fillText("Run your design to see its path.", (PAD.l + w - PAD.r) / 2, (PAD.t + h - PAD.b) / 2);
  }
}
