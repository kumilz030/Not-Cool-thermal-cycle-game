<script lang="ts">
  import type { Design, Metrics } from "@thermo/physics";
  import { LEVELS, getLevel } from "@thermo/levels";
  import LevelSelect from "./lib/components/LevelSelect.svelte";
  import LevelPlay from "./lib/components/LevelPlay.svelte";
  import { loadProgress, saveProgress, type Progress } from "./lib/game/storage";

  let progress: Progress = $state(loadProgress());
  let current: string | null = $state(null);

  const level = $derived(current ? getLevel(current) : undefined);
  const nextId = $derived.by(() => {
    const i = LEVELS.findIndex((l) => l.id === current);
    return i >= 0 && i < LEVELS.length - 1 ? LEVELS[i + 1]!.id : null;
  });

  function onDesignChange(id: string, design: Design, passed: boolean, m?: Metrics) {
    progress.designs[id] = design;
    if (passed && !progress.completed.includes(id)) progress.completed.push(id);
    if (passed && m) {
      const b = (progress.best[id] ??= {});
      const better = (old: number | undefined, x: number | null) => (x !== null && (old === undefined || x > old) ? x : old);
      b.efficiency = better(b.efficiency, m.efficiency);
      b.power_W = better(b.power_W, m.power_W);
      b.performanceFactor = better(b.performanceFactor, m.performanceFactor);
    }
    saveProgress($state.snapshot(progress));
  }
</script>

<svelte:head>
  <title>{level ? `${level.id} ${level.title} · Not Cool` : "Not Cool"}</title>
</svelte:head>

<header class="top">
  <button class="brand" onclick={() => (current = null)} aria-label="Back to level list">Not Cool</button>
  <span class="tag">Prototype · chapters 1–2 · 12 levels</span>
  {#if level}
    <span class="crumb">Level {level.id} · {level.title}</span>
  {/if}
</header>

<main>
  {#if level}
    {#key level.id}
      <LevelPlay
        {level}
        saved={progress.designs[level.id]}
        completed={progress.completed.includes(level.id)}
        best={progress.best[level.id]}
        onchange={(d, passed, m) => onDesignChange(level.id, d, passed, m)}
        onexit={() => (current = null)}
        onnext={nextId ? () => (current = nextId) : undefined}
      />
    {/key}
  {:else}
    <LevelSelect levels={LEVELS} completed={progress.completed} onpick={(id) => (current = id)} />
  {/if}
</main>

<style>
  .top {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 10px 20px;
    background: var(--panel);
    border-bottom: 1px solid var(--line);
  }
  .brand {
    border: none;
    padding: 0;
    font-size: 18px;
    font-weight: 700;
    color: var(--accent);
    background: none;
  }
  .tag {
    font-size: 12px;
    color: var(--muted);
    border: 1px solid var(--line);
    border-radius: 999px;
    padding: 1px 8px;
  }
  .crumb {
    margin-left: auto;
    color: var(--muted);
  }
  main {
    padding: 16px 20px 32px;
    max-width: 1400px;
    margin: 0 auto;
  }
  @media (max-width: 700px) {
    main {
      padding: 12px 16px 24px;
    }
    .crumb {
      display: none;
    }
  }
</style>
