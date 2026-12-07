# Not Cool

**Play it:** https://kumilz030.github.io/Not-Cool-thermal-cycle-game/

A free, open-source browser game for second-year physical chemistry and chemical-engineering
thermodynamics. Players design paths and cycles from ideal-gas processes, run them, and check
the energy and entropy ledgers. Finished designs export to a Python script that reproduces the numbers.

**Status:** all twelve levels of chapters 1 and 2 are playable and export Python scripts.
The CoolProp levels of chapters 3–4 (M3) are not built yet.

**Leaderboard:** there is no shared leaderboard yet. Each player's progress, last design per
level and personal bests (levels 2-5, 2-6 and 2-7) are kept only in their own browser, so they
are not shared with others and do not carry over to another browser or device. An anonymous
global leaderboard is planned for milestone M2.

**Codex:** an achievement codex collects illustrated cards. They unlock when you pass levels and
also when a run makes an instructive mistake or does something rare. The first batch has eight
cards, three of them illustrated so far. Like all progress, the codex stays in the browser; a
progress code can back it up and restore it.

## How it was made

The game was built with vibe coding (AI-assisted development), and its physics was checked by
hand calculation. More content and improvements are on the way.

## Run it

Requires Node.js 22.12 or newer. Python 3 is needed only for the export tests.

```bash
npm install
npm run dev      # http://localhost:5173
npm run check    # type-check, tests, production build
```

## Layout

```
apps/web/          Svelte + Vite front end (ui, render, game)
packages/physics/  physics core: pure TypeScript, no DOM
packages/levels/   level JSON, rules and target evaluation
packages/export/   Python script generator
```

Dependencies only point down: `web` → `levels`/`export` → `physics`.

## Physics conventions

- IUPAC signs: q is heat absorbed by the gas, w is work done **on** the gas, ΔU = q + w.
- SI units inside the code; the interface shows litres and kilopascals.
- Ideal gases with constant heat capacity: air (Cv,m = 5R/2) and helium (Cv,m = 3R/2).
- Free expansion is the only irreversible process (q = w = 0, ΔS_sys = nR ln r).
- Heat is taken from the coldest reservoir at least as hot as the gas and released to the hottest
  reservoir at least as cold, so heat pumps (level 2-6) work.
- Levels 2-5 and 2-7 use an endoreversible finite-rate heat-transfer model that is still pending physics review.
- `PHYSICS_MODEL_VERSION` in `packages/physics/src/constants.ts` must increase whenever a calculated value changes.

## Notes

- `.npmrc` sets `legacy-peer-deps` because npm 10 crashes while resolving Vitest's optional peers.
- Pushing to `main` runs the checks and, if they pass, deploys `apps/web/dist` to GitHub Pages.

## Licence

Code: [MIT](LICENSE). Level content in `packages/levels/data/`: [CC BY 4.0](LICENSE-CONTENT.md).
