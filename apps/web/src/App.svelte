<script lang="ts">
  import type { Design } from "@thermo/physics";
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

  function onDesignChange(id: string, design: Design, passed: boolean) {
    progress.designs[id] = design;
    if (passed && !progress.completed.includes(id)) progress.completed.push(id);
    saveProgress($state.snapshot(progress));
  }
</script>

<header class="top">
  <button class="brand" onclick={() => (current = null)} aria-label="Back to level list">Thermo Cycle</button>
  <span class="tag">Prototype M1 · 4 of 12 levels</span>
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
        onchange={(d, passed) => onDesignChange(level.id, d, passed)}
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
