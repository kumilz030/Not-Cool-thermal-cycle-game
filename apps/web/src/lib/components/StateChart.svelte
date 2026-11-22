<script lang="ts">
  import { FLUIDS } from "@thermo/physics";
  import type { Level } from "@thermo/levels";
  import type { LevelSession } from "../game/session.svelte";
  import { fitCanvas, readPalette } from "../render/canvas";
  import { drawChart, type ChartMode } from "../render/chart";

  let { level, session }: { level: Level; session: LevelSession } = $props();

  let mode: ChartMode = $state("PV");
  let canvas: HTMLCanvasElement | undefined = $state();
  let size = $state(0); // bumps on resize to trigger a redraw

  const goal = $derived.by(() => {
    const t = level.targets.find((x) => x.type === "reachState");
    return t && t.type === "reachState" ? { T_K: t.T_K, V_m3: t.V_m3 } : undefined;
  });

  $effect(() => {
    if (!canvas) return;
    const ro = new ResizeObserver(() => (size += 1));
    ro.observe(canvas);
    return () => ro.disconnect();
  });

  $effect(() => {
    void size;
    if (!canvas) return;
    const { ctx, w, h } = fitCanvas(canvas);
    drawChart(ctx, w, h, {
      mode,
      points: session.points,
      progress: session.phase === "running" ? session.progress : 1,
      done: session.phase === "done",
      stale: session.stale,
      amount_mol: level.amount_mol,
      Cv_m: FLUIDS[session.design.fluid].Cv_m,
      start: session.design.start,
      reservoirs: level.reservoirs,
      goal,
      pathCount: session.result?.paths.length ?? 1,
      palette: readPalette(canvas),
    });
  });
</script>

<div class="wrap">
  <div class="bar">
    <div class="toggle" role="group" aria-label="Diagram">
      <button class:on={mode === "PV"} aria-pressed={mode === "PV"} onclick={() => (mode = "PV")}>P–V</button>
      <button class:on={mode === "TS"} aria-pressed={mode === "TS"} onclick={() => (mode = "TS")}>T–S</button>
    </div>
    <ul class="legend">
      <li><span class="sw hot"></span>heat in (q &gt; 0)</li>
      <li><span class="sw cold"></span>heat out (q &lt; 0)</li>
      <li><span class="sw adia"></span>no heat (q = 0)</li>
      {#if level.allowedProcesses.includes("freeExpansion")}<li><span class="sw irr"></span>irreversible</li>{/if}
    </ul>
    {#if session.stale}<span class="stale">Design changed — run again</span>{/if}
  </div>
  <canvas bind:this={canvas} aria-label={mode === "PV" ? "Pressure–volume diagram of your last run" : "Temperature–entropy diagram of your last run"}></canvas>
</div>

<style>
  .wrap {
    display: flex;
    flex-direction: column;
    height: 100%;
  }
  .bar {
    display: flex;
    align-items: center;
    gap: 12px;
    flex-wrap: wrap;
    padding: 0 4px 6px;
  }
  .toggle button {
    padding: 3px 10px;
  }
  .toggle button.on {
    background: var(--accent);
    color: var(--accent-ink);
    border-color: var(--accent);
  }
  .legend {
    display: flex;
    gap: 12px;
    list-style: none;
    margin: 0;
    padding: 0;
    font-size: 12.5px;
    color: var(--muted);
  }
  .legend li {
    display: flex;
    align-items: center;
    gap: 5px;
  }
  .sw {
    display: inline-block;
    width: 18px;
    height: 0;
    border-top: 3px solid;
  }
  .sw.hot {
    border-color: var(--hot);
  }
  .sw.cold {
    border-color: var(--cold);
  }
  .sw.adia {
    border-color: var(--adiabatic);
    border-top-style: dashed;
  }
  .sw.irr {
    border-color: var(--ink);
    border-top-style: dotted;
  }
  .stale {
    margin-left: auto;
    font-size: 12.5px;
    background: var(--warn-bg);
    border-radius: 6px;
    padding: 1px 8px;
  }
  canvas {
    flex: 1;
    width: 100%;
    min-height: 0;
  }
</style>
