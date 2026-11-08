<script lang="ts">
  import type { Level } from "@thermo/levels";

  let { levels, completed, onpick }: { levels: Level[]; completed: string[]; onpick: (id: string) => void } = $props();

  const chapters = $derived([1, 2].map((c) => ({ chapter: c, levels: levels.filter((l) => l.chapter === c) })));
  const CHAPTER_NAME: Record<number, string> = { 1: "Chapter 1 · First law", 2: "Chapter 2 · Second law" };
</script>

<section class="intro">
  <h1>Design heat engines that obey the laws of thermodynamics</h1>
  <p class="muted">
    Build a path or a cycle from ideal-gas processes, run it, and check the energy and entropy ledgers.
    The game does every calculation after you run — before that, the estimating is up to you.
  </p>
</section>

{#each chapters as ch (ch.chapter)}
  <h2 class="chapter">{CHAPTER_NAME[ch.chapter]}</h2>
  <div class="grid">
    {#each ch.levels as l (l.id)}
      <button class="card panel" onclick={() => onpick(l.id)}>
        <span class="id num">{l.id}</span>
        <span class="title">{l.title}</span>
        <span class="goal muted">{l.learningGoal}</span>
        <span class="status" class:done={completed.includes(l.id)}>
          {completed.includes(l.id) ? "✓ Completed" : "Not completed"}
        </span>
      </button>
    {/each}
  </div>
{/each}

<style>
  .intro {
    max-width: 760px;
    margin: 8px 0 20px;
  }
  .intro h1 {
    font-size: 24px;
    margin-bottom: 6px;
  }
  .chapter {
    font-size: 16px;
    margin: 18px 0 8px;
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
    gap: 12px;
  }
  .card {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 4px;
    text-align: left;
    padding: 14px;
  }
  .id {
    font-size: 13px;
    color: var(--accent);
    font-weight: 700;
  }
  .title {
    font-size: 17px;
    font-weight: 650;
  }
  .goal {
    font-size: 13.5px;
  }
  .status {
    margin-top: 6px;
    font-size: 13px;
    color: var(--muted);
  }
  .status.done {
    color: var(--ok);
    font-weight: 600;
  }
</style>
