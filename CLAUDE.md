# Dance Arena: notes for Claude

- Source code lives here. The spec, decisions, request log, QA log and TODO ticks live in the vault repo
  `onkarjanwa/claude-vault` under `projects/dance-arena/`. Update both when a TODO is finished.
- Follow `notes/working-preferences.md` in the vault: TypeScript everywhere, log decisions, validate each
  TODO twice (unit-test review + real-browser QA with screenshots), never weaken tests to pass.
- Game rules are pure TypeScript in `src/core/` and must stay DOM-free and unit-tested.
  DOM, animation, canvas and sound live in `src/ui/`, drawings in `src/art/`, wiring in `src/game.ts`.
- Before a PR: `npm run check` (typecheck, tests, build, size budget) and `npm run qa` (needs Chrome).
- The build must stay one self-contained `dist/index.html` under 300 KB, with no network requests.
