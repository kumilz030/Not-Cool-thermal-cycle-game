<script lang="ts">
  import { isCycleLevel, routeName, type LedgerColumn, type Level } from "@thermo/levels";
  import type { StepResult, Totals } from "@thermo/physics";
  import type { LevelSession } from "../game/session.svelte";
  import { PROCESS_LABEL, fmtJ, fmtK, fmtL, fmtS, fmtTime } from "../game/format";

  let { level, session }: { level: Level; session: LevelSession } = $props();

  const HEAD: Record<LedgerColumn, string> = {
    q: "q / J",
    w: "w / J",
    dU: "ΔU / J",
    dS_sys: "ΔS_sys / (J K⁻¹)",
    dS_surr: "ΔS_surr / (J K⁻¹)",
    dS_univ: "ΔS_univ / (J K⁻¹)",
    time: "time / s",
  };

  function cell(c: LedgerColumn, s: StepResult): string {
    switch (c) {
      case "q": return fmtJ(s.q_J);
      case "w": return fmtJ(s.w_J);
      case "dU": return fmtJ(s.dU_J);
      case "dS_sys": return fmtS(s.dS_sys_J_per_K);
      case "dS_surr": return fmtS(s.dS_surr_J_per_K);
      case "dS_univ": return fmtS(s.dS_univ_J_per_K);
      case "time": return fmtTime(s.duration_s);
    }
  }
  function total(c: LedgerColumn, t: Totals, steps: StepResult[]): string {
    switch (c) {
      case "q": return fmtJ(t.q_J);
      case "w": return fmtJ(t.w_J);
      case "dU": return fmtJ(t.dU_J);
      case "dS_sys": return fmtS(t.dS_sys_J_per_K);
      case "dS_surr": return fmtS(t.dS_surr_J_per_K);
      case "dS_univ": return fmtS(t.dS_univ_J_per_K);
      case "time": return fmtTime(steps.reduce((a, s) => a + (s.duration_s ?? 0), 0));
    }
  }

  const bath = $derived(!!level.reservoirs && level.reservoirs.hot_K === level.reservoirs.cold_K);
  const reservoirTag = (r: string) => (r === "hot" || r === "cold" ? (bath ? " · bath" : ` · ${r}`) : "");

  const visible = $derived(session.phase === "done" && session.result !== null);
  const bad = $derived(new Set((session.result?.violations ?? []).map((v) => `${v.path}:${v.step}`)));
</script>

<section class="panel ledger" class:stale={session.stale} aria-label="Ledger">
  <h2>Ledger</h2>
  {#if !visible}
    <p class="muted">{session.phase === "running" ? "Running… the ledger appears when the run finishes." : "Run your design to fill in the ledger."}</p>
  {:else}
    {#each session.result!.paths as path (path.index)}
      <div class="scroll">
        <table>
          <caption>{routeName(path.index, session.result!.paths.length, isCycleLevel(level))}{path.closed ? " · closed cycle" : ""}</caption>
          <thead>
            <tr>
              <th scope="col">Step</th>
              <th scope="col">Process</th>
              <th scope="col">T_end / K</th>
              <th scope="col">V_end / L</th>
              {#each level.ledgerColumns as c (c)}<th scope="col">{HEAD[c]}</th>{/each}
            </tr>
          </thead>
          <tbody>
            {#each path.steps as s (s.index)}
              <tr class:bad={bad.has(`${path.index}:${s.index}`)}>
                <td class="num">{s.index + 1}</td>
                <td>{PROCESS_LABEL[s.spec.process]}{reservoirTag(s.reservoir)}</td>
                <td class="num">{fmtK(s.end.T_K)}</td>
                <td class="num">{fmtL(s.end.V_m3)}</td>
                {#each level.ledgerColumns as c (c)}<td class="num">{cell(c, s)}</td>{/each}
              </tr>
            {/each}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row" colspan="4">Total</th>
              {#each level.ledgerColumns as c (c)}<td class="num">{total(c, path.totals, path.steps)}</td>{/each}
            </tr>
          </tfoot>
        </table>
      </div>
    {/each}
  {/if}
  <p class="convention">
    Sign convention (IUPAC): <b>q</b> is heat absorbed by the gas, <b>w</b> is work done <b>on</b> the gas, so ΔU = q + w.
    Expansion gives w &lt; 0.{#if level.ledgerColumns.includes("dS_univ")}{" "}ΔS_sys may be negative; only ΔS_univ = ΔS_sys + ΔS_surr may not.{/if}
  </p>
</section>

<style>
  h2 {
    font-size: 16px;
    margin-bottom: 6px;
  }
  .stale table {
    opacity: 0.45;
  }
  .scroll {
    overflow-x: auto;
    margin-bottom: 8px;
  }
  table {
    border-collapse: collapse;
    width: 100%;
    font-size: 13.5px;
  }
  caption {
    text-align: left;
    font-weight: 600;
    padding: 2px 0 4px;
  }
  th,
  td {
    padding: 4px 8px;
    border-bottom: 1px solid var(--grid);
    white-space: nowrap;
  }
  thead th {
    text-align: right;
    font-weight: 600;
    color: var(--muted);
    border-bottom: 1px solid var(--line);
  }
  thead th:nth-child(2),
  td:nth-child(2) {
    text-align: left;
  }
  td.num {
    text-align: right;
  }
  tfoot th {
    text-align: left;
  }
  tfoot td,
  tfoot th {
    border-top: 2px solid var(--line);
    font-weight: 700;
  }
  tr.bad td {
    background: var(--bad-bg);
    color: var(--bad);
  }
  .convention {
    font-size: 12.5px;
    color: var(--muted);
    margin: 4px 0 0;
  }
</style>
