// Submission builder for LIGHTBRIDGE.
//
// The deliverable is a plain folder: game/ (static ES modules the browser runs with no network and
// no engine), screenshots/ (the four JPEGs the judges see) and dossier.json (the machine-readable
// summary produced by the vendored make.fun library). This script assembles that folder and then
// gets out of the way.
//
// The judge regenerates dossier.json with the same vendor/makefun-game.ts, so the caps below are
// copied from its gate: only text_max_bytes changes the dossier's contents, while the rest merely
// reject a submission the judge would also reject.
//
// Usage:
//   node serve.ts                        play the game locally
//   MAKEFUN_OUTPUT_DIR=out node main.ts  assemble the submission into ./out
//   node main.ts                         assemble it into /output (the judge's own path)

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DossierError, buildDossier, type DossierCaps } from './vendor/makefun-game.ts';

// Source tree is wherever this script lives, so it works from any current directory.
const projectRoot = dirname(fileURLToPath(import.meta.url));

// Outside the grading container there is no /output, so allow an override for local builds.
const targetRoot = process.env.MAKEFUN_OUTPUT_DIR || '/output';

// The gate limits a valid entry must respect; see vendor/makefun-game.ts for what each one counts.
const gateCaps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

// Copies a directory only if it actually exists, so a missing screenshots/ never turns into an
// empty one that the dossier then complains about.
function copyIfPresent(name: string, destination: string): void {
  const source = join(projectRoot, name);
  if (!existsSync(source)) return;
  cpSync(source, join(destination, name), { recursive: true });
}

function assemble(): void {
  mkdirSync(targetRoot, { recursive: true });

  copyIfPresent('game', targetRoot);
  copyIfPresent('screenshots', targetRoot);

  const dossier = buildDossier(targetRoot, gateCaps);
  writeFileSync(join(targetRoot, 'dossier.json'), dossier);
}

try {
  assemble();
  console.log(`LIGHTBRIDGE submission assembled in ${targetRoot}`);
  process.exit(0);
} catch (cause) {
  // A DossierError already explains which limit or which file the gate refused.
  const detail = cause instanceof DossierError ? `${cause.message} (limit: ${cause.limit ?? 'input'})` : String(cause);
  console.error(`main.ts: submission could not be built: ${detail}`);
  process.exit(1);
}
