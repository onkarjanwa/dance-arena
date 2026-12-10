# Dance Arena

A neon arcade toy for kids and grown-ups. Click, tap or type and an original cartoon character dances.
Flick tomatoes, water balloons, cake, snowballs or paint balloons at it and watch it react.

Version 2 adds a 60-second **Dance-Off** with a beat, prompts and a score, a **Daily** challenge where
everyone gets the same moves, and **daily, weekly and all-time leaderboards** with auto-generated
player names. Scores are checked on the server by replaying every run, so they can't be typed in.

## Play

| Do this | What happens |
| --- | --- |
| Click or tap the stage | The dancer hops there, with confetti. Tap the dancer itself to tickle it. |
| Type any key | A random dance move; letters pop out in a speech bubble |
| Space / Enter | Party move / shout the word you typed |
| Drag and flick, or swipe | Throw the item picked in the tray. Press the picked item again to lob it. |
| 1 to 7 | Switch dancer (Blobby, Bolt, Sprout, Puff, Zib, Gloop, Tock) |
| Arrow keys | Walk left and right, jump, squash |
| Keep going fast | Fill the combo bar for a super dance |

**Free Play** is the v1 toy: 16 secret words, moods, rare surprises, duo moments, and unlockable hats,
moves and dancers. **Dance-Off** lasts one minute: tap on the beat for Perfects, and follow the prompts
("Type GROOVE!", "Hit it with a tomato!") for bonus points. There are 21 badges to earn.
Progress stays in the browser; only Dance-Off scores and the generated name go to the server.

## Run it locally with Docker

You need Docker with Compose v2. No `.env` is needed for local runs.

| Command | What you get |
| --- | --- |
| `docker compose up` | Dev mode with live reload: game on http://localhost:5173, API on http://localhost:8787, Postgres |
| `docker compose --profile prod up --build` | The production image behind Caddy: https://localhost:8443 (self-signed), or http://localhost:8788 direct |
| `docker compose --profile test run --rm test` | All unit and API tests, including the Postgres store |
| `docker compose --profile qa run --rm --build qa` | Browser QA with a full ranked Dance-Off against the production image; screenshots land in `qa-shots/` |
| `docker compose down -v` | Stop everything and wipe the local database |

To try the analytics consent banner locally, start with `GA_MEASUREMENT_ID=G-TEST0000 docker compose up`.
The admin page at `/admin` is off until `ADMIN_PASSWORD_HASH` is set (see `.env.example`).

Behind a TLS-inspecting proxy, pass its CA to the build:
`docker build --secret id=extra_ca,src=/path/to/ca.crt --target runtime -t dance-arena:local .`

`compose.prod.yaml` and `deploy/` hold a starting point for a self-hosted server (Caddy with automatic
HTTPS, Postgres, nightly backups). Production hosting is not set up yet.

## Develop without Docker

```bash
npm ci
npm run dev        # the game on Vite; /api is proxied to API_URL or http://localhost:8787
npm run dev:api    # the API; uses an in-memory store when DATABASE_URL is not set
npm run check      # typecheck, unit tests, build, 350 KB size budget
npm run qa         # drives the built page in Chrome and saves screenshots to apps/web/qa-shots/
npm run smoke      # one real ranked run against SMOKE_URL (default http://localhost:8788)
```

`npm run qa` opens `apps/web/dist/index.html` from disk by default, where the leaderboard shows as offline.
Set `QA_URL=http://localhost:8788/` to test against a running server, and `QA_FULL_RUN=1` to also play a
full ranked minute. It uses `/usr/bin/google-chrome`; set `CHROME_PATH` for another Chrome or Chromium.
Set `TEST_DATABASE_URL` to run the Postgres store tests outside Docker.

## Layout

| Path | What it holds |
| --- | --- |
| `packages/core/` | Game rules in plain TypeScript, no DOM, shared by the game and the server: the deterministic Dance-Off engine, replay checks and rate limits, names, badges, profile, moves, combos, moods, secret words, unlocks, throw physics |
| `apps/web/` | The game page: `src/art/` drawings, `src/ui/` animation, sound and effects, `src/net/` API client, `src/game.ts` wiring, `public/` site pages, icons and service worker |
| `apps/api/` | Hono server: runs, replay validation, leaderboards, bot check, moderation, admin page, Postgres store and migrations |
| `deploy/` | Caddy configs, database init and the backup script |
| `Dockerfile`, `compose*.yaml` | Images and stacks for dev, tests, QA and production |

The spec, decision log and QA log are kept in the `claude-vault` repo under `projects/dance-arena/`.
