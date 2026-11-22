import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { simulate } from "@thermo/physics";
import { LEVELS, environmentOf } from "@thermo/levels";
import { exportPython } from "../src/index";

function hasPython(): boolean {
  try {
    execFileSync("python3", ["--version"]);
    return true;
  } catch {
    return false;
  }
}

const grab = (out: string, label: RegExp) => [...out.matchAll(label)].map((m) => Number(m[1]));

describe.skipIf(!hasPython())("exported Python reproduces the game's numbers", () => {
  const dir = mkdtempSync(join(tmpdir(), "thermo-export-"));
  for (const level of LEVELS) {
    it(`level ${level.id}`, () => {
      const env = environmentOf(level);
      const design = level.referenceSolution;
      const file = join(dir, `level-${level.id}.py`);
      writeFileSync(file, exportPython({ design, env, title: `Level ${level.id}` }));
      const out = execFileSync("python3", ["-I", file], { encoding: "utf8" });
      const result = simulate(design, env);

      const work = grab(out, /Net work output -w = (-?[\d.]+) J/g);
      const totalsQ = grab(out, /Totals: q = (-?[\d.]+) J/g);
      expect(work.length).toBe(result.paths.length);
      result.paths.forEach((p, i) => {
        expect(work[i]).toBeCloseTo(p.metrics.netWorkOut_J, 2);
        expect(totalsQ[i]).toBeCloseTo(p.totals.q_J, 2);
      });
      const m = result.paths[0]!.metrics;
      if (m.efficiency !== null) expect(grab(out, /Efficiency -w\/q_h = ([\d.]+) %/g)[0]).toBeCloseTo(m.efficiency * 100, 2);
      if (m.clausiusSum_J_per_K !== null) expect(grab(out, /Clausius sum q\/T_reservoir = (-?[\d.]+)/g)[0]).toBeCloseTo(m.clausiusSum_J_per_K, 4);
      if (m.performanceFactor !== null) expect(grab(out, /Performance factor q_hot\/w = ([\d.]+)/g)[0]).toBeCloseTo(m.performanceFactor, 3);
      if (m.power_W !== null) expect(grab(out, /power = ([\d.]+) W/g)[0]).toBeCloseTo(m.power_W, 2);
    });
  }
});
