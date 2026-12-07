import { simulate, validateDesign, type Design, type Metrics, type SimulationResult, type StepSpec } from "@thermo/physics";
import { checkDesignAgainstLevel, environmentOf, evaluate, type Evaluation, type Level } from "@thermo/levels";
import { cleanDesign, editableDesign } from "./design";
import { flatten, type PlaybackPoint } from "./playback";

export type Phase = "editing" | "running" | "done";

/** Spec 4.1: each run plays a short piston animation before the results appear. */
export const RUN_DURATION_MS = 3000;

export type ChangeHandler = (design: Design, passed: boolean, metrics?: Metrics) => void;
/** Called after every finished run, so the codex can check its unlock conditions (spec 4.6). */
export type RunHandler = (result: SimulationResult, evaluation: Evaluation) => void;

/** One attempt at a level. Results appear only after a run: the game never previews a design. */
export class LevelSession {
  design: Design = $state() as Design;
  phase: Phase = $state("editing");
  result: SimulationResult | null = $state.raw(null);
  points: PlaybackPoint[] = $state.raw([]);
  evaluation: Evaluation | null = $state.raw(null);
  errors: string[] = $state([]);
  /** The design changed after the last run, so the shown results are out of date. */
  stale = $state(false);
  progress = $state(0);
  runs = $state(0);
  /** Quiz levels: the choice the player submitted, and whether it was right. */
  quizChoice: number | null = $state(null);
  quizCorrect = $state(false);

  private raf = 0;

  constructor(
    readonly level: Level,
    saved: Design | undefined,
    private readonly onChange: ChangeHandler,
    private readonly onRun: RunHandler = () => {},
  ) {
    this.design = editableDesign(level, saved);
  }

  /** Apply an edit to the design. */
  edit(mutate: (d: Design) => void): void {
    if (this.phase === "running") return;
    mutate(this.design);
    this.errors = [];
    if (this.result) this.stale = true;
    this.onChange(cleanDesign($state.snapshot(this.design) as Design), false);
  }

  setStep(path: number, index: number, step: StepSpec): void {
    this.edit((d) => {
      d.paths![path]![index] = step;
    });
  }

  run(): void {
    if (this.phase === "running") return;
    const design = cleanDesign($state.snapshot(this.design) as Design);
    const errors = [...validateDesign(design).map((e) => e.message), ...checkDesignAgainstLevel(this.level, design)];
    if (errors.length > 0) {
      this.errors = [...new Set(errors)];
      return;
    }
    this.errors = [];
    const result = simulate(design, environmentOf(this.level));
    this.result = result;
    this.points = flatten(result);
    this.evaluation = null;
    this.stale = false;
    this.phase = "running";
    this.progress = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      this.progress = Math.min(1, (now - t0) / RUN_DURATION_MS);
      if (this.progress < 1) {
        this.raf = requestAnimationFrame(tick);
        return;
      }
      this.raf = 0;
      const evaluation = evaluate(this.level, result);
      this.evaluation = evaluation;
      this.phase = "done";
      this.runs += 1;
      this.onChange(design, evaluation.passed, evaluation.passed ? result.paths[0]?.metrics : undefined);
      this.onRun(result, evaluation);
    };
    this.raf = requestAnimationFrame(tick);
  }

  /** Quiz levels pass once the player has tried at least one design and picks the right explanation. */
  answerQuiz(choice: number): void {
    const quiz = this.level.quiz;
    if (!quiz || this.runs === 0) return;
    this.quizChoice = choice;
    this.quizCorrect = choice === quiz.answer;
    if (this.quizCorrect) this.onChange(cleanDesign($state.snapshot(this.design) as Design), true);
  }

  /** Stop the animation loop; called when the level screen is unmounted. */
  dispose(): void {
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
  }
}
