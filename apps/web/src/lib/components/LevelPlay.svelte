<script lang="ts">
  import type { Design, Metrics, SimulationResult } from "@thermo/physics";
  import type { Evaluation } from "@thermo/levels";
  import type { Best } from "../game/storage";
  import type { Level } from "@thermo/levels";
  import { LevelSession } from "../game/session.svelte";
  import MissionBar from "./MissionBar.svelte";
  import DesignPanel from "./DesignPanel.svelte";
  import StateChart from "./StateChart.svelte";
  import PistonView from "./PistonView.svelte";
  import Ledger from "./Ledger.svelte";
  import ResultPanel from "./ResultPanel.svelte";

  let {
    level,
    saved,
    completed,
    best,
    onchange,
    onrun,
    onexit,
    onnext,
  }: {
    level: Level;
    saved: Design | undefined;
    completed: boolean;
    best?: Best;
    onchange: (design: Design, passed: boolean, metrics?: Metrics) => void;
    onrun?: (result: SimulationResult, evaluation: Evaluation) => void;
    onexit: () => void;
    onnext?: () => void;
  } = $props();

  // The session is created once per level; App remounts this component when the level changes.
  // svelte-ignore state_referenced_locally
  const session = new LevelSession(level, saved, (d, passed, m) => onchange(d, passed, m), (r, e) => onrun?.(r, e));

  $effect(() => () => session.dispose());
</script>

<div class="play">
  <div class="mission"><MissionBar {level} {session} {completed} {onexit} /></div>
  <div class="design"><DesignPanel {level} {session} /></div>
  <div class="chart panel"><StateChart {level} {session} /></div>
  <div class="piston panel"><PistonView {level} {session} /></div>
  <div class="results">
    <ResultPanel {level} {session} {onnext} {best} />
    <Ledger {level} {session} />
  </div>
</div>

<style>
  .play {
    display: grid;
    grid-template-columns: minmax(280px, 330px) minmax(0, 1fr) 220px;
    grid-template-areas:
      "mission mission mission"
      "design chart piston"
      "design results results";
    gap: 12px;
    align-items: start;
  }
  .mission {
    grid-area: mission;
  }
  .design {
    grid-area: design;
  }
  .chart {
    grid-area: chart;
    height: 400px;
    padding: 8px;
  }
  .piston {
    grid-area: piston;
    height: 400px;
    padding: 8px;
  }
  .results {
    grid-area: results;
    display: flex;
    flex-direction: column;
    gap: 12px;
    min-width: 0;
  }
  @media (max-width: 1000px) {
    .play {
      grid-template-columns: minmax(0, 1fr);
      grid-template-areas: "mission" "design" "chart" "piston" "results";
    }
    .chart {
      height: 340px;
    }
    .piston {
      height: 260px;
    }
  }
</style>
