// BRIDGE SHIFT — make.fun "Make the best racing game" entry (Node 22, stdlib only).
//
// v2 (3 Dec): the dossier's source now shows every system explicitly —
// bridge-slide, perfect-alignment combo, sector times, live gap vs the
// ghost, seeded bridge determinism, sequential checkpoint validation —
// because the dossier IS the source (buildDossier embeds game/ whole).
//
// RENAME 2 + guardrail 16 (3 Dec): the name is BRIDGE SHIFT in every
// embedded file, and the decks glide on a soft spring (physics.js) —
// lag, ease-out, a slight overshoot, then settle; Snap-Lock is the only
// rigid hold. The dossier carries both via the embedded game/ source.
//
// The game lives in game/ as plain static files a desktop browser loads
// offline (game/index.html and its ES modules, no library, no network
// request). This program hands it in: it copies game/ and screenshots/
// from beside this file to /output and writes /output/dossier.json, the
// summary the judge reads, with the vendored make.fun library
// (vendor/makefun-game.ts, the kit's copy, unchanged).
//
// Run it outside the grader with MAKEFUN_OUTPUT_DIR standing in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Serve the game locally with any static server, e.g. `python3 -m http.server`,
// then open http://localhost:8000/game/ (add ?shot=1..4 for staged scenes).

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';
import {
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  DossierError,
  type DossierCaps,
} from './vendor/makefun-game.ts';

// Resolve everything from this file's own location, never from the working
// directory: the grader runs `node /bot/main.ts` with cwd=/, so process.cwd()
// would point nowhere near the entry.
const here = dirname(fileURLToPath(import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's own caps: only text_max_bytes shapes the dossier's bytes; the
// others refuse an entry the scorer would refuse (more than 4 screenshots or
// one over 256 KiB; more than 993 files in game/ or 48 MiB of game files in
// all, or a path under game/ over 1000 bytes). Declared up here because the
// screenshot pre-check below already reads them.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

// Fail fast with a plain message when the game is not there to hand in,
// instead of copying a half-empty tree and letting the dossier refuse it.
if (!existsSync(join(here, 'game', 'index.html'))) {
  console.error('main.ts: game/index.html is missing (the page a browser opens, at game/\'s root)');
  process.exit(1);
}
mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  // Fail fast on an oversize screenshot with its name, instead of
  // letting the dossier refuse it three steps later without one.
  // The binding cap is the competition's 256 KiB per shot, not the
  // dossier's 4 MiB total (DOSSIER_MAX_BYTES).
  const maxShotBytes = caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES;
  for (const f of readdirSync(join(here, 'screenshots'))) {
    if (f.startsWith('.')) continue;
    const bytes = statSync(join(here, 'screenshots', f)).size;
    if (bytes > maxShotBytes) {
      console.error(`main.ts: screenshots/${f} is ${bytes} bytes (max ${maxShotBytes}) — re-export it smaller`);
      process.exit(1);
    }
  }
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  const shots = readdirSync(join(out, 'screenshots'))
    .filter((f) => !f.startsWith('.'))
    .sort();
  console.log(`main.ts: dossier.json written (${dossier.length} bytes of max ${DOSSIER_MAX_BYTES}), ${shots.length} screenshot(s): ${shots.join(', ')}`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  console.error(`main.ts: game files: ${countFiles(join(out, 'game'))}, screenshots: ${shotList(join(out, 'screenshots'))}`);
  process.exitCode = 1;
}

function countFiles(dir: string): number {
  let n = 0;
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    n += e.isDirectory() ? countFiles(join(dir, e.name)) : 1;
  }
  return n;
}

function shotList(dir: string): string {
  if (!existsSync(dir)) return 'screenshots/ missing';
  return readdirSync(dir)
    .filter((f) => !f.startsWith('.'))
    .map((f) => `${f} (${statSync(join(dir, f)).size} bytes, max ${caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES} each, ${caps.screenshots?.max ?? DOSSIER_MAX_IMAGES} max)`)
    .join(', ') || 'none';
}
