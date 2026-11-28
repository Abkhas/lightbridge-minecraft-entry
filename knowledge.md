# knowledge.md

## What this is

**LIGHTBRIDGE** — a hand-in for the make.fun bounty. It is a 3D voxel browser game (no engine, no
libraries, no network): a valley at golden hour where you mine sun crystals, rotate mirrors to bend
sunlight, pair prisms to harden a beam into a walkable light bridge, and reach six Sun Relics before
the dark tide rises.

- `game/` — the playable game, plain static ES modules. Openable offline from `game/index.html`.
- `main.ts` — the hand-in program: copies `game/` + `screenshots/` to `/output` and writes
  `/output/dossier.json` via the vendored library.
- `vendor/makefun-game.ts` — make.fun's library (copied verbatim; do not edit). The judge runs the
  same file, so `dossier.json` must equal its `buildDossier` output exactly.
- `serve.ts` — dev-only static server for `game/`.
- `screenshots/` — the 4 submitted JPEGs; `1-lightbridge.jpg` is the cover (first by name).
- `shots.json` — names + staged query for each screenshot (`?shot=start|play|tide|end`).
- `.tools/` — local Puppeteer helpers (untracked, not part of the entry).

## Run / build / verify

Requires Node 22+ (TypeScript runs by type-stripping; no build step, no install for the game).

```sh
node serve.ts                      # play at http://localhost:8080 (--port N for another)
MAKEFUN_OUTPUT_DIR=out node main.ts  # build the hand-in into ./out
cd .tools && npm install && node shot.mjs   # regenerate screenshots/ from headless Chrome
node .tools/probe.mjs '?shot=tide' # dump live game state + probe.jpg / probe2.jpg
```

There is no test suite, linter, or bundler. Verification is: the game loads with no console errors
(`shot.mjs` prints them and writes `.tools/last-run.json`), and `node main.ts` exits cleanly.

Note `shot.mjs`/`probe.mjs` hardcode `C:/Program Files/Google/Chrome/Application/chrome.exe`.

## Code map (`game/src/`)

- `main.js` — owns state, loop, camera, input actions (mine/place/rotate), `recompute()`, end
  conditions. Exposes `window.__lightbridge` and sets `window.__shotReady` after 3 frames.
- `world.js` — block ids `B`, `BLOCK_DEFS`, grid `W×D×H` (48×48×24, x east, y up, z south),
  generation, `raycast`, `heightAt`, `facingAt`. Chasm spans z 19–30; `PILLARS` hold the relics.
- `beams.js` — `traceLight(world)` → beams, `bridges`, `beamCells`, `litRelics`.
- `relics.js`, `tide.js` — relic states/names and the rising tide (`TIDE_INTERVAL = 15s`).
- `player.js` — movement/collision/camera; walks on `bridges` plus solids.
- `render.js` — custom WebGL renderer, one shader, hand-written mat4 helpers (no three.js).
- `hud.js` (2D canvas HUD/title/win/lose), `input.js`, `audio.js` (WebAudio, no files).
- `shots.js` — stages the four screenshot scenes; only runs when `?shot=` is present.

## Conventions & gotchas

- **No dependencies, no network, no assets.** Everything (audio, favicon) is generated in code.
  Keep it that way; a library would have to be vendored under `game/vendor/`.
- Match the existing style: 2-space indent, single quotes, semicolons, short "why" comments in
  prose at the top of each module.
- Screenshot caps: 3–4 images, PNG/JPEG, ≤ 256 KiB each, 1280×720. `shot.mjs` lowers JPEG quality
  until under the cap. Staged scenes must follow any change to world/layout fixtures.
- Submission caps that `buildDossier` enforces: 163840 text bytes, 993 files in `game/`, 48 MiB,
  1000-byte path limit. `dossier.json` must be reproducible from the submitted tree.
- `game/` must contain `index.html` and only regular files (no symlinks/special files).
- Coordinates are voxel cells; `GROUND = 9`, player eye at `player.y + 1.5`. Beams travel in six
  axis directions (`DIRS`), so mirrors/prisms are oriented by `facing` (0–5).
- `.tools/node_modules` is large and untracked; avoid staging it in commits.
