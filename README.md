# Dance Arena

A neon arcade toy for kids and grown-ups. Click, tap or type and an original cartoon character dances.
Flick tomatoes, water balloons, cake, flowers, balls or banana peels at it and watch it react.

It is a single page with no server, no tracking and no network requests. The build is one
self-contained `index.html` (about 180 KB) that opens straight from disk.

## Play

| Do this | What happens |
| --- | --- |
| Click or tap the stage | The dancer hops there, with confetti. Tap the dancer itself to tickle it. |
| Type any key | A random dance move; letters pop out in a speech bubble |
| Space / Enter | Party move / shout the word you typed |
| Drag and flick, or swipe | Throw the item picked in the tray. Press the picked item again to lob it. |
| 1 to 5 | Switch dancer (Blobby, Bolt, Sprout, Puff, Zib) |
| Arrow keys | Walk left and right, jump, squash |
| Keep going fast | Fill the combo bar for a super dance |

There are 16 secret words to find, moods (it gets bored, sleepy or dizzy), rare surprises, duo moments,
and unlockable hats, moves and dancers. Progress is saved in the browser.

## Develop

```bash
npm ci
npm run dev        # local dev server
npm run check      # typecheck, unit tests, build, 300 KB size budget
npm run qa         # drives the built page in Chrome and saves screenshots to qa-shots/
```

`npm run qa` uses `/usr/bin/google-chrome`; set `CHROME_PATH` to use another Chrome or Chromium.

## Layout

| Path | What it holds |
| --- | --- |
| `src/core/` | Game rules in plain TypeScript, no DOM: move queue, combos, moods, secret words, unlocks, saves, throw physics and reactions |
| `src/art/` | The SVG characters, hats and throwables |
| `src/ui/` | Actor animation, particles, sound synthesis, stage effects, throwing |
| `src/game.ts` | Wires everything to the page |
| `tests/` | Vitest unit tests for `src/core` and the art |
| `scripts/` | Browser QA and the size check |

The spec, decision log and QA log are kept in the `claude-vault` repo under `projects/dance-arena/`.
