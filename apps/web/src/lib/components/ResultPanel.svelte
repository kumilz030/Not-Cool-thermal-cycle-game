<script lang="ts">
  import type { Design } from "@thermo/physics";
  import { diagnose, environmentOf, isCycleLevel, routeName, type Level } from "@thermo/levels";
  import { exportPython } from "@thermo/export";
  import type { LevelSession } from "../game/session.svelte";
  import { cleanDesign } from "../game/design";
  import { fmtJ, fmtPct, fmtS, fmtTime, fmtW } from "../game/format";
  import type { Best } from "../game/storage";

  let { level, session, onnext, best }: { level: Level; session: LevelSession; onnext?: () => void; best?: Best } = $props();

  const ev = $derived(session.phase === "done" && !session.stale ? session.evaluation : null);
  const result = $derived(session.result);
  const main = $derived(result?.paths[0]);
  /** Quiz levels are won by the right verdict, not by meeting the (impossible) order. */
  const won = $derived(!!ev && (ev.passed || session.quizCorrect));
  const pump = $derived(level.targets.some((t) => t.type === "performanceFactor"));
  const bath = $derived(!!level.reservoirs && level.reservoirs.hot_K === level.reservoirs.cold_K);
  /** Spec 4.7: what to check after a run that did not pass (pilot levels only). */
  const notes = $derived(ev && result && !session.quizCorrect ? diagnose(level, result, ev) : []);
  const showEntropy = $derived(level.ledgerColumns.includes("dS_univ"));
  const hasBest = $derived(!!best && (best.efficiency !== undefined || best.power_W !== undefined || best.performanceFactor !== undefined) && (level.metrics.includes("power") || level.metrics.includes("performanceFactor")));
  let picked: number | null = $state(null);
  const bestText = (b: Best) =>
    [
      b.efficiency !== undefined ? `efficiency ${fmtPct(b.efficiency)}` : null,
      b.power_W !== undefined ? `power ${fmtW(b.power_W)} W` : null,
      b.performanceFactor !== undefined ? `performance factor ${b.performanceFactor.toFixed(2)}` : null,
    ].filter(Boolean).join(" · ");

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
  <section class="panel result" class:win={won} aria-live="polite">
    {#if won}
      <h2 class="ok">Level complete</h2>
    {:else if !ev.physicsOk}
      <h2 class="bad">This design breaks the laws of thermodynamics</h2>
    {:else if level.quiz}
      <h2>The order is not met</h2>
    {:else}
      <h2>Physically possible, but not there yet</h2>
    {/if}
    {#if !ev.physicsOk}
      <ul class="violations">
        {#each result.violations as v, i (i)}
          <li><b>{routeName(v.path, result.paths.length, isCycleLevel(level))}, step {v.step + 1}:</b> {v.message}</li>
        {/each}
      </ul>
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

    {#if notes.length > 0}
      <div class="diagnosis">
        <h3>What to check</h3>
        <ul>{#each notes as n (n)}<li>{n}</li>{/each}</ul>
      </div>
    {/if}

    {#if result.paths.length > 1}
      <table class="compare num">
        <thead><tr><th scope="col">Route</th><th scope="col">q / J</th><th scope="col">w / J</th><th scope="col">ΔU / J</th>
          {#if showEntropy}<th scope="col">ΔS_sys / (J K⁻¹)</th><th scope="col">ΔS_univ / (J K⁻¹)</th>{/if}</tr></thead>
        <tbody>
          {#each result.paths as p (p.index)}
            <tr><th scope="row">{routeName(p.index, result.paths.length)}</th><td>{fmtJ(p.totals.q_J)}</td><td>{fmtJ(p.totals.w_J)}</td><td>{fmtJ(p.totals.dU_J)}</td>
              {#if showEntropy}<td>{fmtS(p.totals.dS_sys_J_per_K)}</td><td>{fmtS(p.totals.dS_univ_J_per_K)}</td>{/if}</tr>
          {/each}
        </tbody>
      </table>
    {:else}
    <dl class="facts num">
      {#if pump && level.reservoirs}
        <div><dt>Work put in w</dt><dd>{fmtJ(-main.metrics.netWorkOut_J)} J</dd></div>
        <div><dt>Heat from the cold side</dt><dd>{fmtJ(main.metrics.heatFromCold_J)} J</dd></div>
        <div><dt>Heat to the hot side</dt><dd>{fmtJ(main.metrics.heatToHot_J)} J</dd></div>
        <div><dt>Performance factor</dt><dd>{main.metrics.performanceFactor === null ? "—" : main.metrics.performanceFactor.toFixed(2)}</dd></div>
        <div><dt>Reversible limit T_h/(T_h − T_c)</dt><dd>{(level.reservoirs.hot_K / (level.reservoirs.hot_K - level.reservoirs.cold_K)).toFixed(2)}</dd></div>
      {:else}
        <div><dt>Work delivered −w</dt><dd>{fmtJ(main.metrics.netWorkOut_J)} J</dd></div>
        <div><dt>Heat absorbed q_h</dt><dd>{fmtJ(main.metrics.heatIn_J)} J</dd></div>
        {#if main.metrics.efficiency !== null}<div><dt>Efficiency −w/q_h</dt><dd>{fmtPct(main.metrics.efficiency)}</dd></div>{/if}
        {#if level.reservoirs && !bath}
          <div><dt>Carnot limit 1 − T_c/T_h</dt><dd>{fmtPct(1 - level.reservoirs.cold_K / level.reservoirs.hot_K)}</dd></div>
        {/if}
      {/if}
      {#if level.reservoirs}
        <div><dt>Σ q/T_reservoir</dt><dd>{fmtS(main.metrics.clausiusSum_J_per_K ?? 0)} J K⁻¹</dd></div>
      {/if}
      {#if main.metrics.cycleTime_s !== null}
        <div><dt>Time per cycle</dt><dd>{fmtTime(main.metrics.cycleTime_s)} s</dd></div>
        <div><dt>Power</dt><dd>{fmtW(main.metrics.power_W)} W</dd></div>
      {/if}
    </dl>
    {/if}

    {#if level.quiz && session.runs > 0}
      <form class="quiz" onsubmit={(e) => { e.preventDefault(); if (picked !== null) session.answerQuiz(picked); }}>
        <fieldset>
          <legend>Your verdict: {level.quiz.question}</legend>
          {#each level.quiz.choices as c, i (i)}
            <label class:right={session.quizCorrect && i === level.quiz.answer} class:wrong={session.quizChoice === i && !session.quizCorrect}>
              <input type="radio" name="quiz" value={i} checked={picked === i} disabled={session.quizCorrect} onchange={() => (picked = i)} />
              {c}
            </label>
          {/each}
        </fieldset>
        {#if !session.quizCorrect}
          <button type="submit" disabled={picked === null}>Submit verdict</button>
          {#if session.quizChoice !== null}<p class="wrong-note" role="alert">Not quite. Look at your ledger and the Carnot limit, then try again.</p>{/if}
        {:else}
          <p class="explain">{level.quiz.explanation}</p>
        {/if}
      </form>
    {/if}

    {#if hasBest && best}
      <p class="best num">Personal best (passing runs): {bestText(best)}</p>
    {/if}

    {#if won}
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
  .diagnosis {
    background: var(--bg);
    border-left: 4px solid var(--accent);
    border-radius: var(--radius);
    padding: 6px 12px;
    margin: 4px 0 10px;
    max-width: 900px;
  }
  .diagnosis h3 {
    font-size: 14.5px;
    margin: 2px 0 4px;
  }
  .diagnosis ul {
    margin: 0;
    padding-left: 18px;
    font-size: 14px;
  }
  .diagnosis li {
    margin: 2px 0 4px;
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
  .quiz fieldset {
    border: 1px solid var(--line);
    border-radius: var(--radius);
    margin: 10px 0 6px;
    padding: 6px 12px 10px;
  }
  .quiz legend {
    font-weight: 600;
    padding: 0 4px;
  }
  .quiz label {
    display: flex;
    gap: 8px;
    align-items: baseline;
    padding: 4px 6px;
    border-radius: 6px;
  }
  .quiz label.right {
    background: var(--ok-bg);
  }
  .quiz label.wrong {
    background: var(--bad-bg);
  }
  .wrong-note {
    color: var(--bad);
    font-size: 14px;
    margin: 6px 0 0;
  }
  .explain {
    margin: 6px 0 0;
    max-width: 900px;
  }
  .best {
    font-size: 13.5px;
    color: var(--muted);
    margin: 6px 0;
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
