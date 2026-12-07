<script lang="ts">
  import type { Design, Metrics, SimulationResult } from "@thermo/physics";
  import { CODEX, LEVELS, codexUnlocks, getLevel, type CodexCard, type Evaluation } from "@thermo/levels";
  import LevelSelect from "./lib/components/LevelSelect.svelte";
  import LevelPlay from "./lib/components/LevelPlay.svelte";
  import CodexPage from "./lib/components/CodexPage.svelte";
  import { loadProgress, saveProgress, type Progress } from "./lib/game/storage";

  let progress: Progress = $state(loadProgress());
  let current: string | null = $state(null);
  let page: "levels" | "codex" = $state("levels");
  /** Cards unlocked by the latest run, shown as a notice. */
  let fresh: CodexCard[] = $state([]);
  let freshTimer: ReturnType<typeof setTimeout> | undefined;
  const codexCount = $derived(CODEX.filter((c) => progress.codex[c.id]).length);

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

  /** Spec 4.6: unlock checks reuse the run's own simulation and evaluation. */
  function onRun(id: string, result: SimulationResult, evaluation: Evaluation) {
    const level = getLevel(id)!;
    const cards = codexUnlocks({ level, result, evaluation, completed: progress.completed, levels: LEVELS }).filter((c) => !progress.codex[c.id]);
    if (cards.length === 0) return;
    const at = new Date().toISOString();
    for (const c of cards) progress.codex[c.id] = { level: id, at };
    saveProgress($state.snapshot(progress));
    fresh = cards;
    clearTimeout(freshTimer);
    freshTimer = setTimeout(() => (fresh = []), 8000);
  }

  function openCodex() {
    current = null;
    page = "codex";
    fresh = [];
  }

  function onImport(p: Progress) {
    progress = p;
    saveProgress($state.snapshot(progress));
  }

  $effect(() => () => clearTimeout(freshTimer));
</script>

<svelte:head>
  <title>{level ? `${level.id} ${level.title} · Not Cool` : page === "codex" ? "Codex · Not Cool" : "Not Cool"}</title>
</svelte:head>

<header class="top">
  <button class="brand" onclick={() => { current = null; page = "levels"; }} aria-label="Back to level list">Not Cool</button>
  <span class="tag">Prototype · chapters 1–2 · 12 levels</span>
  <nav aria-label="Main">
    <button class:on={!level && page === "levels"} onclick={() => { current = null; page = "levels"; }}>Levels</button>
    <button class:on={!level && page === "codex"} onclick={openCodex}>Codex <span class="num">{codexCount}/{CODEX.length}</span></button>
  </nav>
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
        onrun={(r, e) => onRun(level.id, r, e)}
        onexit={() => (current = null)}
        onnext={nextId ? () => (current = nextId) : undefined}
      />
    {/key}
  {:else if page === "codex"}
    <CodexPage {progress} onimport={onImport} />
  {:else}
    <LevelSelect levels={LEVELS} completed={progress.completed} onpick={(id) => (current = id)} />
  {/if}
</main>

<div class="notices" aria-live="polite">
  {#if fresh.length > 0}
    <div class="notice" role="status">
      <strong>New codex card{fresh.length > 1 ? "s" : ""}:</strong> {fresh.map((c) => c.title).join(", ")}
      <div class="notice-actions">
        <button onclick={openCodex}>Open codex</button>
        <button onclick={() => (fresh = [])} aria-label="Dismiss">✕</button>
      </div>
    </div>
  {/if}
</div>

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
  nav {
    display: flex;
    gap: 6px;
    margin-left: 8px;
  }
  nav button {
    padding: 3px 12px;
  }
  nav button.on {
    background: var(--accent);
    border-color: var(--accent);
    color: var(--accent-ink);
  }
  .crumb {
    margin-left: auto;
    color: var(--muted);
  }
  .notices {
    position: fixed;
    right: 16px;
    bottom: 16px;
    z-index: 10;
    max-width: min(380px, calc(100vw - 32px));
  }
  .notice {
    background: var(--panel);
    border: 2px solid var(--ok);
    border-radius: var(--radius);
    padding: 10px 12px;
    box-shadow: 0 4px 16px rgba(0, 0, 0, 0.15);
  }
  .notice-actions {
    display: flex;
    gap: 6px;
    margin-top: 8px;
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
