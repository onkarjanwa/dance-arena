# Dance Arena: notes for Claude

- Source code lives here. The spec, decisions, request log, QA log and TODO ticks live in the vault repo
  `onkarjanwa/claude-vault` under `projects/dance-arena/`. Update both when a TODO is finished.
- Follow `notes/working-preferences.md` in the vault: TypeScript everywhere, log decisions, validate each
  TODO twice (unit-test review + real-browser QA with screenshots), never weaken tests to pass.
- npm workspaces: `packages/core` (game rules), `apps/web` (the game page), `apps/api` (the server).
- Game rules are pure TypeScript in `packages/core/src/` and must stay DOM-free and unit-tested. The server
  replays Dance-Off runs with the same code, so anything that changes a score bumps `RULES_VERSION`.
- In `apps/web`: DOM, animation, canvas and sound live in `src/ui/`, drawings in `src/art/`, the API client in
  `src/net/`, wiring in `src/game.ts`.
- Time-based rules on the server use the injected app clock (`now`), never `Date.now()` or the database's
  `now()` directly, so tests with a fake clock and both stores agree.
- Before a PR: `npm run check` (typecheck, tests, build, size budget) and `npm run qa` (needs Chrome). For
  server changes also run the Docker stack: `docker compose --profile prod up --build`, then
  `npm run smoke` and `QA_URL=http://localhost:8788/ QA_FULL_RUN=1 npm run qa`.
- The game page must stay one self-contained `apps/web/dist/index.html` under 350 KB. Its only network
  requests are to its own `/api`, plus Google Analytics after the player says yes.
- Never commit `.env`; secrets come from the environment (see `.env.example`).
