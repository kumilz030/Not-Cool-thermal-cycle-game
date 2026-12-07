<script lang="ts">
  import { getLevel, type CodexCard } from "@thermo/levels";
  import type { CodexEntry } from "../game/storage";
  import { ART } from "../codex/art";

  let { card, entry }: { card: CodexCard; entry?: CodexEntry } = $props();

  let showBack = $state(false);
  const unlocked = $derived(!!entry);
  /** Only unlocked cards show (and download) their illustration; locked cards show a "?". */
  const art = $derived(entry && card.art ? ART[card.art] : undefined);
  const CATEGORY: Record<string, string> = { law: "Law", myth: "Myth", milestone: "Milestone", hidden: "Hidden" };
  const title = $derived(unlocked || card.category !== "hidden" ? card.title : "???");
  const where = $derived(entry ? getLevel(entry.level) : undefined);
</script>

<article class="card" class:locked={!unlocked} aria-label={`${title}, ${CATEGORY[card.category]} card, ${unlocked ? "unlocked" : "locked"}`}>
  <div class="face">
    {#if unlocked && showBack}
      <div class="back">
        <p>{card.back}</p>
        {#if where}<p class="where">Unlocked in level {where.id} · {where.title}</p>{/if}
      </div>
    {:else if art}
      <img class="art" src={art} alt={card.alt} width="1024" height="1024" loading="lazy" />
    {:else}
      <div class="placeholder" role="img" aria-label={unlocked ? "Illustration in progress" : "Locked card"}>
        <span class="mark" aria-hidden="true">?</span>
        {#if unlocked}<span class="soon">Illustration in progress</span>{/if}
      </div>
    {/if}
  </div>
  <div class="meta">
    <div class="row">
      <h3>{title}</h3>
      <span class="cat cat-{card.category}">{CATEGORY[card.category]}</span>
    </div>
    {#if unlocked}
      <button class="flip" aria-pressed={showBack} onclick={() => (showBack = !showBack)}>{showBack ? "Show front" : "Show back"}</button>
    {:else}
      <p class="hint"><span class="lock">Locked.</span> {card.hint}</p>
    {/if}
  </div>
</article>

<style>
  .card {
    background: var(--panel);
    border: 1px solid var(--line);
    border-radius: var(--radius);
    overflow: hidden;
    display: flex;
    flex-direction: column;
  }
  .face {
    aspect-ratio: 1;
    background: #f1e4cc;
    position: relative;
  }
  .art {
    display: block;
    width: 100%;
    height: auto;
  }
  .placeholder {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 8px;
  }
  .mark {
    font: 700 96px/1 system-ui, sans-serif;
    color: #141414;
  }
  .soon {
    font-size: 13px;
    color: #5f5a50;
  }
  .back {
    position: absolute;
    inset: 0;
    padding: 18px;
    display: flex;
    flex-direction: column;
    justify-content: center;
    color: #141414;
    font-size: 14.5px;
    line-height: 1.5;
  }
  .back p {
    margin: 0 0 10px;
  }
  .where {
    font-size: 13px;
    color: #5f5a50;
  }
  .meta {
    padding: 10px 12px 12px;
  }
  .row {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 8px;
  }
  h3 {
    font-size: 15px;
  }
  .cat {
    font-size: 11.5px;
    border: 1px solid var(--line);
    border-radius: 999px;
    padding: 0 8px;
    color: var(--muted);
    white-space: nowrap;
  }
  .flip {
    margin-top: 8px;
    padding: 3px 10px;
    font-size: 13px;
  }
  .hint {
    margin: 6px 0 0;
    font-size: 13px;
    color: var(--muted);
  }
  .lock {
    font-weight: 600;
    color: var(--ink);
  }
</style>
