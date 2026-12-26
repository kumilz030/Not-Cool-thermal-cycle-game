<script lang="ts">
  import { hasTieredHints, type Level } from "@thermo/levels";

  let { level }: { level: Level } = $props();

  /** Spec 4.7: tiers open one at a time, from a pointer to the topic down to a worked example. */
  const TIERS = [
    { key: "concept", label: "Concept" },
    { key: "formula", label: "Formula" },
    { key: "strategy", label: "Strategy" },
    { key: "example", label: "Worked example" },
  ] as const;

  const tiered = $derived(hasTieredHints(level) ? level.hints : null);
  const list = $derived(Array.isArray(level.hints) ? level.hints : []);
  let shown = $state(0);
</script>

{#if level.prerequisites?.length}
  <details>
    <summary>Review first</summary>
    <dl class="pre">
      {#each level.prerequisites as p (p.term)}
        <dt>{p.term}</dt>
        <dd>{p.text}</dd>
      {/each}
    </dl>
  </details>
{/if}

<details>
  <summary>Hints</summary>
  {#if tiered}
    {@const hints = tiered}
    <p class="muted small">Open one hint at a time. Hints never affect passing or your records.</p>
    <ol class="tiers">
      {#each TIERS.slice(0, shown) as t, i (t.key)}
        <li><span class="tier">{i + 1}. {t.label}</span> {hints[t.key]}</li>
      {/each}
    </ol>
    {#if shown < TIERS.length}
      <button class="next" onclick={() => shown++}>Show hint {shown + 1} of {TIERS.length}: {TIERS[shown]!.label}</button>
    {/if}
  {:else}
    <ul>{#each list as h (h)}<li>{h}</li>{/each}</ul>
  {/if}
</details>

<style>
  .small {
    font-size: 13px;
    margin: 4px 0;
  }
  .tiers {
    list-style: none;
    padding: 0;
    margin: 4px 0 6px;
  }
  .tiers li {
    margin: 0 0 8px;
    font-size: 14px;
    line-height: 1.45;
  }
  .tier {
    display: block;
    font-weight: 600;
    font-size: 13px;
    color: var(--accent);
  }
  .next {
    font-size: 13px;
    padding: 3px 10px;
    margin-bottom: 4px;
  }
  .pre {
    margin: 4px 0 6px;
    font-size: 14px;
  }
  .pre dt {
    font-weight: 600;
  }
  .pre dd {
    margin: 0 0 6px;
    line-height: 1.45;
  }
</style>
