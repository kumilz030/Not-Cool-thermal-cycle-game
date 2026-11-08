import type { Palette } from "./canvas";

/** Spec 8.2: at most 2,000 particles; fewer on slow devices. The numbers never depend on them. */
export const MAX_PARTICLES = 2000;

export interface PistonFrame {
  T_K: number;
  /** Gas height as a fraction of the cylinder, 0..1. */
  fill: number;
  /** Heat flowing into (+1) or out of (−1) the gas during the current step, 0 for none. */
  heat: -1 | 0 | 1;
  palette: Palette;
}

/**
 * Illustrative particles in a cylinder (spec 5.3). Positions live in fixed typed arrays,
 * so a long session never allocates per frame.
 */
export class PistonParticles {
  private readonly x: Float32Array;
  private readonly y: Float32Array;
  private readonly vx: Float32Array;
  private readonly vy: Float32Array;
  count: number;

  constructor(count = 160) {
    this.count = Math.min(count, MAX_PARTICLES);
    this.x = new Float32Array(MAX_PARTICLES);
    this.y = new Float32Array(MAX_PARTICLES);
    this.vx = new Float32Array(MAX_PARTICLES);
    this.vy = new Float32Array(MAX_PARTICLES);
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.x[i] = Math.random();
      this.y[i] = Math.random();
      const a = Math.random() * Math.PI * 2;
      this.vx[i] = Math.cos(a);
      this.vy[i] = Math.sin(a);
    }
  }

  /** Halve the particle count when frames are slow (keeps at least 40). */
  shed(): void {
    this.count = Math.max(40, Math.floor(this.count / 2));
  }

  step(dt: number, T_K: number): void {
    // Mean speed grows as √T; positions are in cylinder-relative units per second.
    const speed = 0.45 * Math.sqrt(T_K / 300);
    for (let i = 0; i < this.count; i++) {
      let x = this.x[i]! + this.vx[i]! * speed * dt;
      let y = this.y[i]! + this.vy[i]! * speed * dt;
      if (x < 0 || x > 1) {
        this.vx[i] = -this.vx[i]!;
        x = Math.min(1, Math.max(0, x));
      }
      if (y < 0 || y > 1) {
        this.vy[i] = -this.vy[i]!;
        y = Math.min(1, Math.max(0, y));
      }
      this.x[i] = x;
      this.y[i] = y;
    }
  }

  draw(ctx: CanvasRenderingContext2D, w: number, h: number, f: PistonFrame): void {
    const p = f.palette;
    const cx = 20;
    const cw = w - 40;
    const top = 30;
    const bottom = h - 46;
    const full = bottom - top;
    const gasTop = bottom - Math.max(0.05, Math.min(1, f.fill)) * full;

    // heat source / sink under the cylinder
    if (f.heat !== 0) {
      ctx.fillStyle = f.heat > 0 ? p.hot : p.cold;
      ctx.globalAlpha = 0.85;
      ctx.fillRect(cx, bottom + 8, cw, 12);
      ctx.globalAlpha = 1;
      ctx.font = "12px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.fillText(f.heat > 0 ? "heat in ↑" : "heat out ↓", w / 2, bottom + 24);
    } else {
      ctx.fillStyle = p.grid;
      ctx.fillRect(cx, bottom + 8, cw, 12);
      ctx.fillStyle = p.muted;
      ctx.font = "12px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.fillText("insulated", w / 2, bottom + 24);
    }

    // gas particles, coloured from cold (blue) to hot (orange)
    const warm = Math.min(1, Math.max(0, (f.T_K - 250) / 400));
    ctx.fillStyle = warm > 0.5 ? p.hot : p.cold;
    ctx.globalAlpha = 0.35 + 0.5 * Math.abs(warm - 0.5) * 2;
    for (let i = 0; i < this.count; i++) {
      const px = cx + 4 + this.x[i]! * (cw - 8);
      const py = gasTop + 4 + this.y[i]! * (bottom - gasTop - 8);
      ctx.fillRect(px - 1.5, py - 1.5, 3, 3);
    }
    ctx.globalAlpha = 1;

    // cylinder, piston and rod
    ctx.strokeStyle = p.ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx, top - 10);
    ctx.lineTo(cx, bottom);
    ctx.lineTo(cx + cw, bottom);
    ctx.lineTo(cx + cw, top - 10);
    ctx.stroke();
    ctx.fillStyle = p.muted;
    ctx.fillRect(cx + 2, gasTop - 10, cw - 4, 10);
    ctx.fillRect(w / 2 - 4, 0, 8, gasTop - 10);
  }
}
