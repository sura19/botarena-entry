// BotArena entry program (Node 22, standard library only).
// Hands the app in: copies game/ (static files, index.html at its root, no build
// step, no network) and screenshots/ from beside this file into the output
// directory, then writes dossier.json with make.fun's vendored buildDossier —
// the exact summary the gate rebuilds and compares byte for byte.
// In the grader the output is /output; locally MAKEFUN_OUTPUT_DIR stands in:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Serve the app itself with `node serve.ts`, then open http://localhost:8080.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, type DossierCaps } from './vendor/makefun-game.ts';

const entryDir = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The dossier caps this bounty grades under: 160 KiB of game source text,
// at most 4 screenshots of at most 256 KiB, game/ within the platform limits.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function handInBotArena(): void {
  // Fail loudly on a half-built entry instead of handing in a dossier the gate
  // would refuse: the app shell and its screenshots must sit beside this file.
  const gameDir = join(entryDir, 'game');
  const shotsDir = join(entryDir, 'screenshots');
  if (!existsSync(join(gameDir, 'index.html'))) {
    throw new Error(`BotArena: game/index.html missing beside main.ts (looked in ${gameDir})`);
  }
  if (!existsSync(shotsDir)) {
    throw new Error(`BotArena: screenshots/ missing beside main.ts (looked in ${shotsDir})`);
  }
  mkdirSync(outputDir, { recursive: true });
  cpSync(gameDir, join(outputDir, 'game'), { recursive: true });
  mkdirSync(join(outputDir, 'screenshots'), { recursive: true });
  cpSync(shotsDir, join(outputDir, 'screenshots'), { recursive: true });
  const dossier = buildDossier(outputDir, caps);
  writeFileSync(join(outputDir, 'dossier.json'), dossier);
  console.log(`BotArena handed in: game/ + screenshots/ + dossier.json (${dossier.length} bytes) -> ${outputDir}`);
}

handInBotArena();
