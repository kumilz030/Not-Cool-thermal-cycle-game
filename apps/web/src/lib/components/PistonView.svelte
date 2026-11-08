<script lang="ts">
  import { R } from "@thermo/physics";
  import type { Level } from "@thermo/levels";
  import type { LevelSession } from "../game/session.svelte";
  import { pointAt } from "../game/playback";
  import { fmtK, fmtKPa, fmtL } from "../game/format";
  import { fitCanvas, readPalette } from "../render/canvas";
  import { PistonParticles } from "../render/piston";

  let { level, session }: { level: Level; session: LevelSession } = $props();

  let canvas: HTMLCanvasElement | undefined = $state();

  /** Current gas state: the playback point while running, the end of the run after it, else the start. */
  const now = $derived.by(() => {
    const pts = session.points;
    const pt = session.phase === "editing" || pts.length === 0 ? null : pointAt(pts, session.phase === "running" ? session.progress : 1);
    if (pt) return { T: pt.sample.T_K, V: pt.sample.V_m3, P: pt.sample.P_Pa, q: pt.step?.q_J ?? 0, running: session.phase === "running" };
    const s = session.design.start;
    return { T: s.T_K, V: s.V_m3, P: (level.amount_mol * R * s.T_K) / s.V_m3, q: 0, running: false };
  });
  const Vmax = $derived(Math.max(session.design.start.V_m3 * 2.4, ...session.points.map((p) => p.sample.V_m3 * 1.08)));

  $effect(() => {
    if (!canvas) return;
    const el = canvas;
    const particles = new PistonParticles(160);
    const palette = readPalette(el);
    let raf = 0;
    let last = performance.now();
    let slow = 0;
    const frame = (t: number) => {
      const dt = Math.min(0.05, (t - last) / 1000);
      slow = dt > 0.04 ? slow + dt : Math.max(0, slow - dt);
      if (slow > 1) {
        particles.shed();
        slow = 0;
      }
      last = t;
      const cur = now;
      particles.step(dt, cur.T);
      const { ctx, w, h } = fitCanvas(el);
      particles.draw(ctx, w, h, {
        T_K: cur.T,
        fill: cur.V / Vmax,
        heat: cur.running && cur.q !== 0 ? (cur.q > 0 ? 1 : -1) : 0,
        palette,
      });
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  });
</script>

<div class="wrap">
  <canvas bind:this={canvas} aria-hidden="true"></canvas>
  <dl class="num">
    <div><dt>T</dt><dd>{fmtK(now.T)} K</dd></div>
    <div><dt>V</dt><dd>{fmtL(now.V)} L</dd></div>
    <div><dt>P</dt><dd>{fmtKPa(now.P)} kPa</dd></div>
  </dl>
  <p class="note">Particles are illustrative: far fewer than real molecules. Their speed grows with √T. All numbers come from the physics model.</p>
</div>

<style>
  .wrap {
    display: flex;
    flex-direction: column;
    height: 100%;
  }
  canvas {
    flex: 1;
    width: 100%;
    min-height: 0;
  }
  dl {
    margin: 4px 0 0;
    display: grid;
    gap: 2px;
    font-size: 13px;
  }
  dl div {
    display: flex;
    justify-content: space-between;
  }
  dt {
    color: var(--muted);
  }
  dd {
    margin: 0;
  }
  .note {
    font-size: 11.5px;
    color: var(--muted);
    margin: 6px 0 0;
  }
</style>
