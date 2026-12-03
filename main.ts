// Ember Ridge GP entry (Node 22, standard library only): the game is this
// directory's game/ folder, plain static files a desktop browser loads
// offline, and the program hands it in. It copies game/ and screenshots/
// from beside this file to /output and writes /output/dossier.json, the
// summary the judge reads, with the vendored make.fun library.
//
// Serve it locally with `node serve.ts`, then open http://localhost:8080.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync, readdirSync, lstatSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, GAME_PATH_MAX_BYTES, INDEX_HTML_MAX_BYTES } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

// The scorer's own caps: game/ holds at most 993 entries and 48 MiB, the
// page at most 1 MiB, and screenshots/ at most 4 images of 256 KiB each.
const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  console.error(listProblems(out).join('\n'));
  process.exitCode = 1;
}

/** Every problem buildDossier could be refusing on, one line each. */
function listProblems(dir) {
  const found = [];
  const gameDir = join(dir, 'game');
  const shotsDir = join(dir, 'screenshots');
  let entries = 0;
  let bytes = 0;
  const walk = (path) => {
    for (const e of readdirSync(path, { withFileTypes: true })) {
      const full = join(path, e.name);
      const rel = full.slice(gameDir.length + 1);
      entries += 1;
      if (Buffer.byteLength(rel) > GAME_PATH_MAX_BYTES) found.push(`dossier: game/${rel} is over ${GAME_PATH_MAX_BYTES} bytes as a path`);
      if (e.isDirectory()) walk(full);
      else if (e.isFile()) bytes += lstatSync(full).size;
      else found.push(`dossier: game/${rel} is not a plain file`);
    }
  };
  if (!existsSync(gameDir)) found.push('dossier: game/ is missing');
  else {
    walk(gameDir);
    if (entries > caps.game_max_files) found.push(`dossier cap: game/ has ${entries} entries (max ${caps.game_max_files})`);
    if (bytes > caps.game_max_bytes) found.push(`dossier cap: game/ is ${bytes} bytes (max ${caps.game_max_bytes})`);
    const index = join(gameDir, 'index.html');
    if (!existsSync(index)) found.push('dossier: game/index.html is missing');
    else if (lstatSync(index).size > INDEX_HTML_MAX_BYTES) found.push('dossier: game/index.html is over 1 MiB');
  }
  if (!existsSync(shotsDir)) found.push('dossier: screenshots/ is missing');
  else {
    const shots = readdirSync(shotsDir).filter((n) => !n.startsWith('.')).sort();
    if (shots.length === 0) found.push('dossier: screenshots/ holds no image');
    if (shots.length > 4) found.push(`dossier cap: screenshots/ has ${shots.length} images (max 4)`);
    for (const name of shots) {
      if (lstatSync(join(shotsDir, name)).size > 262144) found.push(`dossier cap: screenshots/${name} is over 256 KiB`);
    }
  }
  return found;
}
