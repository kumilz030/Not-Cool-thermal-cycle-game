<script lang="ts">
  import type { Design } from "@thermo/physics";
  import { environmentOf, type Level } from "@thermo/levels";
  import { exportPython } from "@thermo/export";
  import type { LevelSession } from "../game/session.svelte";
  import { cleanDesign } from "../game/design";
  import { fmtJ, fmtPct, fmtS, fmtTime, fmtW, pathName } from "../game/format";

  let { level, session, onnext }: { level: Level; session: LevelSession; onnext?: () => void } = $props();

  const ev = $derived(session.phase === "done" && !session.stale ? session.evaluation : null);
  const result = $derived(session.result);
  const main = $derived(result?.paths[0]);

  function download() {
    const design = cleanDesign($state.snapshot(session.design) as Design);
    const text = exportPython({ design, env: environmentOf(level), title: `Level ${level.id} "${level.title}"` });
    const url = URL.createObjectURL(new Blob([text], { type: "text/x-python" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `thermo-level-${level.id}.py`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
</script>

{#if ev && result && main}
  <section class="panel result" class:win={ev.passed} aria-live="polite">
    {#if !ev.physicsOk}
      <h2 class="bad">This design breaks the laws of thermodynamics</h2>
      <ul class="violations">
        {#each result.violations as v, i (i)}
          <li><b>{pathName(v.path, result.paths.length)}, step {v.step + 1}:</b> {v.message}</li>
        {/each}
      </ul>
    {:else if ev.passed}
      <h2 class="ok">Level complete</h2>
    {:else}
      <h2>Physically possible, but not there yet</h2>
    {/if}

    <table class="targets">
      <tbody>
        {#each ev.targets as t, i (i)}
          <tr class={t.pass ? "pass" : "fail"}>
            <td aria-hidden="true">{t.pass ? "✓" : "✗"}</td>
            <th scope="row">{t.label}</th>
            <td class="num">{t.actual}</td>
            <td class="num muted">goal {t.goal}</td>
          </tr>
        {/each}
      </tbody>
    </table>

    {#if result.paths.length > 1}
      <table class="compare num">
        <thead><tr><th scope="col">Path</th><th scope="col">q / J</th><th scope="col">w / J</th><th scope="col">ΔU / J</th></tr></thead>
        <tbody>
          {#each result.paths as p (p.index)}
            <tr><th scope="row">{pathName(p.index, result.paths.length)}</th><td>{fmtJ(p.totals.q_J)}</td><td>{fmtJ(p.totals.w_J)}</td><td>{fmtJ(p.totals.dU_J)}</td></tr>
          {/each}
        </tbody>
      </table>
    {:else}
    <dl class="facts num">
      <div><dt>Work delivered −w</dt><dd>{fmtJ(main.metrics.netWorkOut_J)} J</dd></div>
      <div><dt>Heat absorbed q_h</dt><dd>{fmtJ(main.metrics.heatIn_J)} J</dd></div>
      {#if main.metrics.efficiency !== null}<div><dt>Efficiency −w/q_h</dt><dd>{fmtPct(main.metrics.efficiency)}</dd></div>{/if}
      {#if level.reservoirs}
        <div><dt>Carnot limit 1 − T_c/T_h</dt><dd>{fmtPct(1 - level.reservoirs.cold_K / level.reservoirs.hot_K)}</dd></div>
        <div><dt>Σ q/T_reservoir</dt><dd>{fmtS(main.metrics.clausiusSum_J_per_K ?? 0)} J K⁻¹</dd></div>
      {/if}
      {#if main.metrics.cycleTime_s !== null}
        <div><dt>Time per cycle</dt><dd>{fmtTime(main.metrics.cycleTime_s)} s</dd></div>
        <div><dt>Power</dt><dd>{fmtW(main.metrics.power_W)} W</dd></div>
      {/if}
    </dl>
    {/if}

    {#if ev.passed}
      <div class="debrief">
        <h3>What happened</h3>
        {#each level.debrief as para (para)}<p>{para}</p>{/each}
      </div>
      <div class="actions">
        <button onclick={download}>Export Python script</button>
        {#if onnext}<button class="primary" onclick={onnext}>Next level →</button>{/if}
      </div>
    {/if}
  </section>
{:else if session.phase === "running"}
  <section class="panel result"><p class="muted">Running your design…</p></section>
{/if}

<style>
  h2 {
    font-size: 17px;
    margin-bottom: 8px;
  }
  h2.ok {
    color: var(--ok);
  }
  h2.bad {
    color: var(--bad);
  }
  .result.win {
    border-color: var(--ok);
  }
  .violations {
    background: var(--bad-bg);
    color: var(--bad);
    border-radius: var(--radius);
    padding: 8px 10px 8px 26px;
    margin: 0 0 10px;
  }
  .targets {
    border-collapse: collapse;
    font-size: 14px;
    margin-bottom: 8px;
  }
  .targets td,
  .targets th {
    padding: 3px 8px;
    text-align: left;
  }
  .targets th {
    font-weight: 600;
  }
  tr.pass td:first-child {
    color: var(--ok);
    font-weight: 700;
  }
  tr.fail td:first-child {
    color: var(--bad);
    font-weight: 700;
  }
  .facts {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
    gap: 4px 16px;
    margin: 6px 0;
    font-size: 13.5px;
  }
  .facts div {
    display: flex;
    justify-content: space-between;
    border-bottom: 1px dotted var(--line);
  }
  dt {
    color: var(--muted);
    font-family: system-ui, sans-serif;
  }
  dd {
    margin: 0;
  }
  .compare {
    border-collapse: collapse;
    font-size: 13.5px;
    margin: 6px 0;
  }
  .compare th,
  .compare td {
    padding: 3px 12px;
    text-align: right;
    border-bottom: 1px solid var(--grid);
  }
  .compare th[scope="row"],
  .compare thead th:first-child {
    text-align: left;
    font-family: system-ui, sans-serif;
  }
  .debrief {
    margin-top: 10px;
    border-top: 1px solid var(--line);
    padding-top: 8px;
  }
  .debrief h3 {
    font-size: 15px;
  }
  .debrief p {
    margin: 6px 0;
    max-width: 900px;
  }
  .actions {
    display: flex;
    gap: 8px;
    margin-top: 8px;
  }
</style>
