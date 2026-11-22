<script lang="ts">
  import { describeTarget, type Level } from "@thermo/levels";
  import type { LevelSession } from "../game/session.svelte";

  let { level, session, completed, onexit }: { level: Level; session: LevelSession; completed: boolean; onexit: () => void } = $props();

  const goals = $derived(level.targets.map((t) => describeTarget(t)));
  const status = $derived((i: number): "pass" | "fail" | "pending" => {
    const ev = session.evaluation;
    if (!ev || session.phase !== "done" || session.stale) return "pending";
    return ev.targets[i]!.pass ? "pass" : "fail";
  });
</script>

<section class="panel mission">
  <div class="head">
    <button onclick={onexit} aria-label="Back to level list">← Levels</button>
    <h1><span class="num id">{level.id}</span> {level.title}</h1>
    {#if completed}<span class="done">✓ Completed</span>{/if}
  </div>
  <p class="briefing">{level.briefing}</p>
  <ul class="targets" aria-label="Targets">
    {#each goals as g, i (i)}
      {@const s = status(i)}
      <li class={s}>
        <span class="mark" aria-hidden="true">{s === "pass" ? "✓" : s === "fail" ? "✗" : "○"}</span>
        <span>{g.label}: <span class="num">{g.goal}</span></span>
        <span class="sr-only">{s === "pending" ? "not checked yet" : s === "pass" ? "met" : "not met"}</span>
      </li>
    {/each}
  </ul>
  {#if level.quiz}
    <p class="quiz-note">This order may be impossible. Run some designs, then give your verdict below the diagram.</p>
  {/if}
</section>

<style>
  .head {
    display: flex;
    align-items: center;
    gap: 12px;
  }
  h1 {
    font-size: 20px;
  }
  .id {
    color: var(--accent);
    margin-right: 4px;
  }
  .done {
    margin-left: auto;
    color: var(--ok);
    font-weight: 600;
  }
  .briefing {
    margin: 8px 0 10px;
    max-width: 900px;
  }
  .targets {
    list-style: none;
    padding: 0;
    margin: 0;
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  .targets li {
    display: flex;
    gap: 6px;
    align-items: baseline;
    border: 1px solid var(--line);
    border-radius: 999px;
    padding: 3px 12px;
    font-size: 14px;
  }
  .targets li.pass {
    background: var(--ok-bg);
    border-color: var(--ok);
  }
  .targets li.fail {
    background: var(--bad-bg);
    border-color: var(--bad);
  }
  .quiz-note {
    margin: 8px 0 0;
    font-size: 14px;
    color: var(--muted);
  }
  .mark {
    font-weight: 700;
  }
  li.pass .mark {
    color: var(--ok);
  }
  li.fail .mark {
    color: var(--bad);
  }
</style>
