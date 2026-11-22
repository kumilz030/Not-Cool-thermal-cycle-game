<script lang="ts">
  import { FLUIDS, LIMITS, R, validateDesign, type FluidId, type ProcessKind } from "@thermo/physics";
  import { isCycleLevel, routeName, type Level } from "@thermo/levels";
  import type { LevelSession } from "../game/session.svelte";
  import { RUN_DURATION_MS } from "../game/session.svelte";
  import { cleanDesign, defaultStep, stepParam, usesRatio, withParam } from "../game/design";
  import { PROCESS_LABEL, fmtK, fmtKPa, fmtL } from "../game/format";

  let { level, session }: { level: Level; session: LevelSession } = $props();

  const running = $derived(session.phase === "running");
  const paths = $derived(session.design.paths ?? []);
  const startP = $derived((level.amount_mol * R * session.design.start.T_K) / session.design.start.V_m3);
  const editableT = $derived(level.start.editable?.T_K);

  /** Range and decimal-place problems, shown next to the field as the player types. */
  const fieldErrors = $derived(validateDesign(cleanDesign(session.design)));
  const stepError = (p: number, i: number) => fieldErrors.find((e) => e.path === p && e.step === i)?.message;
  const startError = $derived(fieldErrors.find((e) => e.field === "start.T_K")?.message);
  const D = LIMITS.decimals;

  function changeProcess(p: number, i: number, value: string) {
    session.setStep(p, i, defaultStep(value as ProcessKind, session.design.start.T_K));
  }
  function changeParam(p: number, i: number, el: HTMLInputElement) {
    session.setStep(p, i, withParam(paths[p]![i]!, el.valueAsNumber));
  }
  function addStep(p: number) {
    session.edit((d) => {
      d.paths![p]!.push(defaultStep(level.allowedProcesses[0]!, d.start.T_K));
    });
  }
  function removeStep(p: number, i: number) {
    session.edit((d) => {
      d.paths![p]!.splice(i, 1);
    });
  }
  function setStartT(el: HTMLInputElement) {
    const v = el.valueAsNumber;
    session.edit((d) => (d.start.T_K = v));
  }
  function setFluid(id: string) {
    session.edit((d) => (d.fluid = id as FluidId));
  }
</script>

<section class="panel" aria-label="Your design">
  <h2>Your design</h2>

  <div class="start">
    <div class="row">
      <label for="fluid">Working gas</label>
      {#if level.fluids.length > 1}
        <select id="fluid" value={session.design.fluid} disabled={running} onchange={(e) => setFluid(e.currentTarget.value)}>
          {#each level.fluids as f (f)}<option value={f}>{FLUIDS[f].name}</option>{/each}
        </select>
      {:else}
        <span id="fluid">{FLUIDS[session.design.fluid].name}</span>
      {/if}
    </div>
    <p class="muted small">{FLUIDS[session.design.fluid].note}</p>
    <div class="row">
      <label for="startT">Start temperature</label>
      {#if editableT}
        <span>
          <input id="startT" class="num" type="number" inputmode="decimal" step="any" min={editableT[0]} max={editableT[1]}
            value={Number.isFinite(session.design.start.T_K) ? session.design.start.T_K : ""} disabled={running}
            aria-invalid={!!startError} aria-describedby={startError ? "startT-error" : undefined}
            oninput={(e) => setStartT(e.currentTarget)} /> K
        </span>
      {:else}
        <span id="startT" class="num">{session.design.start.T_K} K</span>
      {/if}
    </div>
    {#if startError}<p class="field-error" id="startT-error">{startError}</p>{/if}
    <p class="muted small num">
      {level.amount_mol} mol · V = {fmtL(session.design.start.V_m3)} L · P = {fmtKPa(startP)} kPa
    </p>
    {#if level.reservoirs}
      <p class="small">
        {#if level.reservoirs.hot_K === level.reservoirs.cold_K}
          Heat bath: <span class="num">{level.reservoirs.hot_K} K</span>
        {:else}
          Reservoirs: <span class="hot num">{level.reservoirs.hot_K} K</span> and <span class="cold num">{level.reservoirs.cold_K} K</span>
        {/if}
      </p>
    {/if}
  </div>

  {#each paths as steps, p (p)}
    <fieldset disabled={running}>
      <legend>{routeName(p, paths.length, isCycleLevel(level))}</legend>
      {#if paths.length > 1}
        <p class="from">Starts at state A ({fmtK(session.design.start.T_K)} K, {fmtL(session.design.start.V_m3)} L). Use “+ Add step” to continue this route.</p>
      {/if}
      <p class="muted small">Volume ratios: up to {D.V_ratio} decimal places. Temperatures: up to {D.T_K}.</p>
      <ol>
        {#each steps as step, i (i)}
          {@const err = stepError(p, i)}
          {@const value = stepParam(step)}
          <li>
            <select aria-label={`Step ${i + 1} process`} value={step.process} onchange={(e) => changeProcess(p, i, e.currentTarget.value)}>
              {#each level.allowedProcesses as proc (proc)}<option value={proc}>{PROCESS_LABEL[proc]}</option>{/each}
            </select>
            <label class="param">
              <span>{usesRatio(step.process) ? "V_end / V_start" : "T_end (K)"}</span>
              <input class="num" type="number" inputmode="decimal" step="any"
                min={step.process === "freeExpansion" ? LIMITS.freeExpansionRatio[0] : usesRatio(step.process) ? LIMITS.V_ratio[0] : LIMITS.T_K[0]}
                max={usesRatio(step.process) ? LIMITS.V_ratio[1] : LIMITS.T_K[1]}
                value={value !== undefined && Number.isFinite(value) ? value : ""}
                aria-invalid={!!err} aria-describedby={err ? `err-${p}-${i}` : undefined}
                oninput={(e) => changeParam(p, i, e.currentTarget)} />
            </label>
            {#if err}<p class="field-error" id={`err-${p}-${i}`}>{err}</p>{/if}
            {#if steps.length > 1}
              <button class="remove" onclick={() => removeStep(p, i)} aria-label={`Remove step ${i + 1}`}>✕</button>
            {/if}
          </li>
        {/each}
      </ol>
      {#if steps.length < level.maxSteps}
        <button class="add" onclick={() => addStep(p)}>+ Add step</button>
      {:else}
        <p class="muted small">Maximum {level.maxSteps} step{level.maxSteps > 1 ? "s" : ""}.</p>
      {/if}
    </fieldset>
  {/each}

  {#if session.errors.length > 0}
    <ul class="errors" role="alert">
      {#each session.errors as e (e)}<li>{e}</li>{/each}
    </ul>
  {/if}

  <button class="primary run" onclick={() => session.run()} disabled={running}>
    {running ? "Running…" : `Run (${RUN_DURATION_MS / 1000} s)`}
  </button>
  <p class="muted small">No previews: the results appear after the run. Runs are unlimited.</p>

  <details>
    <summary>Hints</summary>
    <ul>{#each level.hints as h (h)}<li>{h}</li>{/each}</ul>
  </details>
  <details>
    <summary>Model assumptions</summary>
    <ul>{#each level.assumptions as a (a)}<li>{a}</li>{/each}</ul>
  </details>
</section>

<style>
  h2 {
    font-size: 16px;
    margin-bottom: 8px;
  }
  .row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
  }
  .small {
    font-size: 13px;
    margin: 2px 0 6px;
  }
  .hot {
    color: var(--hot);
    font-weight: 600;
  }
  .cold {
    color: var(--cold);
    font-weight: 600;
  }
  input#startT {
    width: 90px;
  }
  fieldset {
    border: 1px solid var(--line);
    border-radius: var(--radius);
    margin: 10px 0;
    padding: 6px 10px 10px;
  }
  legend {
    font-weight: 600;
    padding: 0 4px;
  }
  ol {
    margin: 0;
    padding-left: 20px;
  }
  li {
    display: grid;
    grid-template-columns: 1fr auto;
    gap: 4px 6px;
    padding: 6px 0;
    border-bottom: 1px dashed var(--line);
  }
  li select {
    grid-column: 1 / -1;
    width: 100%;
  }
  .param {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
    font-size: 13px;
    color: var(--muted);
  }
  .param input {
    width: 100px;
  }
  .from {
    margin: 0 0 4px;
    font-size: 13px;
    font-weight: 600;
  }
  .field-error {
    grid-column: 1 / -1;
    margin: 0;
    font-size: 13px;
    color: var(--bad);
  }
  input[aria-invalid="true"] {
    border-color: var(--bad);
    background: var(--bad-bg);
  }
  .remove {
    padding: 2px 8px;
  }
  .add {
    margin-top: 8px;
  }
  .errors {
    color: var(--bad);
    background: var(--bad-bg);
    border-radius: var(--radius);
    padding: 8px 8px 8px 24px;
    font-size: 14px;
  }
  .run {
    width: 100%;
    margin-top: 6px;
    padding: 9px;
  }
  details {
    margin-top: 6px;
    font-size: 14px;
  }
  summary {
    cursor: pointer;
    color: var(--accent);
  }
  details ul {
    padding-left: 18px;
    margin: 4px 0;
  }
</style>
