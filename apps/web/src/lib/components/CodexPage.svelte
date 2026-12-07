<script lang="ts">
  import { CODEX } from "@thermo/levels";
  import { exportCode, importCode, type Progress } from "../game/storage";
  import CodexCard from "./CodexCard.svelte";

  let { progress, onimport }: { progress: Progress; onimport: (p: Progress) => void } = $props();

  const count = $derived(CODEX.filter((c) => progress.codex[c.id]).length);

  let code = $state("");
  let pasted = $state("");
  let message = $state("");
  let error = $state("");

  function makeCode() {
    code = exportCode($state.snapshot(progress) as Progress);
    message = "";
  }
  async function copyCode() {
    try {
      await navigator.clipboard.writeText(code);
      message = "Code copied.";
    } catch {
      message = "Copying was blocked; select the code and copy it by hand.";
    }
  }
  function restore() {
    const p = importCode(pasted);
    if (!p) {
      error = "That is not a valid progress code. Paste the whole code, starting with NOTCOOL1:.";
      return;
    }
    error = "";
    if (!confirm("Replace the progress in this browser with the progress in this code?")) return;
    onimport(p);
    pasted = "";
    message = "Progress restored.";
  }
</script>

<section class="intro">
  <h1>Codex <span class="count">{count} of {CODEX.length} cards</span></h1>
  <p class="muted">
    Cards unlock when you pass levels, and also when a run makes an instructive mistake or does something rare.
    Each locked card shows a hint. The codex is kept in this browser only and never affects rankings.
  </p>
</section>

<div class="grid">
  {#each CODEX as card (card.id)}
    <CodexCard {card} entry={progress.codex[card.id]} />
  {/each}
</div>

<details class="backup panel">
  <summary>Back up or restore progress</summary>
  <p class="muted small">
    Progress lives in this browser. Save a code somewhere safe so you can restore it after clearing site data or on another
    device. The code holds your completed levels, designs, personal bests and codex.
  </p>
  <div class="row">
    <button onclick={makeCode}>Create a code</button>
    {#if code}<button onclick={copyCode}>Copy</button>{/if}
  </div>
  {#if code}
    <label class="sr-only" for="export-code">Your progress code</label>
    <textarea id="export-code" readonly rows="3" value={code}></textarea>
  {/if}
  <label for="import-code">Restore from a code</label>
  <textarea id="import-code" rows="3" bind:value={pasted} placeholder="NOTCOOL1:…" aria-invalid={!!error} aria-describedby={error ? "import-error" : undefined}></textarea>
  {#if error}<p class="error" id="import-error" role="alert">{error}</p>{/if}
  <button onclick={restore} disabled={!pasted.trim()}>Restore</button>
  {#if message}<p class="ok" role="status">{message}</p>{/if}
</details>

<style>
  .intro {
    max-width: 760px;
    margin: 8px 0 16px;
  }
  h1 {
    font-size: 24px;
    margin-bottom: 6px;
  }
  .count {
    font-size: 15px;
    font-weight: 500;
    color: var(--muted);
    margin-left: 8px;
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
    gap: 14px;
  }
  .backup {
    margin-top: 20px;
    max-width: 760px;
  }
  summary {
    cursor: pointer;
    color: var(--accent);
    font-weight: 600;
  }
  .small {
    font-size: 13.5px;
  }
  .row {
    display: flex;
    gap: 8px;
    margin: 8px 0;
  }
  textarea {
    width: 100%;
    font: 12px/1.4 var(--mono);
    border: 1px solid var(--line);
    border-radius: 6px;
    padding: 6px;
    margin: 4px 0 8px;
    word-break: break-all;
  }
  label {
    display: block;
    margin-top: 8px;
    font-size: 14px;
  }
  .error {
    color: var(--bad);
    font-size: 13.5px;
    margin: 0 0 6px;
  }
  .ok {
    color: var(--ok);
    font-size: 13.5px;
  }
</style>
