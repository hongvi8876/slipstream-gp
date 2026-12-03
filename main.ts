// Slipstream GP — entrypoint. Packs the game for the grader: copies game/
// and screenshots/ into the output directory, then writes dossier.json
// from what was copied, so the dossier always describes the exact files
// the grader will judge. Run with Node 22 or later, no dependencies.
//
//   node main.ts
//
// The output directory is MAKEFUN_OUTPUT_DIR when set, else /output.

import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const REPO_ROOT = dirname(fileURLToPath(import.meta.url));
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The bounty's own caps, from the starter's layout.
const CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

/** Copy a directory tree into `to`, skipping dotfiles and directories. */
function copyTree(from: string, to: string): { files: number; bytes: number } {
  let files = 0;
  let bytes = 0;
  for (const entry of readdirSync(from)) {
    if (entry.startsWith('.')) continue;
    const src = join(from, entry);
    const dst = join(to, entry);
    const stat = statSync(src);
    if (stat.isDirectory()) {
      mkdirSync(dst, { recursive: true });
      const sub = copyTree(src, dst);
      files += sub.files;
      bytes += sub.bytes;
    } else if (stat.isFile()) {
      mkdirSync(dirname(dst), { recursive: true });
      copyFileSync(src, dst);
      files += 1;
      bytes += stat.size;
    }
  }
  return { files, bytes };
}

/** Fail when any text file under `dir` mentions http:// or https://. */
function checkNoNetwork(dir: string): void {
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    const stat = statSync(path);
    if (stat.isDirectory()) {
      checkNoNetwork(path);
    } else if (stat.isFile() && /\.(html|js|css|json)$/.test(entry)) {
      const text = readFileSync(path, 'utf8');
      const hit = text.match(/https?:\/\/[^\s"'<>]+/);
      if (hit) throw new Error(`${path} references the network: ${hit[0]}`);
    }
  }
}

function main(): void {
  const out = resolve(OUTPUT_DIR);
  mkdirSync(out, { recursive: true });

  const gameDir = join(REPO_ROOT, 'game');
  const shotDir = join(REPO_ROOT, 'screenshots');
  if (!existsSync(join(gameDir, 'index.html'))) {
    throw new Error(`game/index.html is missing under ${gameDir}`);
  }
  if (!existsSync(shotDir)) {
    throw new Error(`screenshots/ is missing under ${REPO_ROOT}`);
  }

  const game = copyTree(gameDir, join(out, 'game'));
  const shots = copyTree(shotDir, join(out, 'screenshots'));

  // The game must run with no network at all, so refuse to pack it if any
  // copied game file still mentions a web address. This catches a stray
  // link or CDN import here instead of in the grader.
  checkNoNetwork(join(out, 'game'));

  // The dossier needs three or four real screenshots; say so plainly when
  // there are fewer, rather than letting the dossier call fail cryptically.
  if (shots.files < 3 || shots.files > CAPS.screenshots.max) {
    throw new Error(`expected 3-${CAPS.screenshots.max} screenshots, found ${shots.files}`);
  }

  const dossier = buildDossier(out, CAPS);
  writeFileSync(join(out, 'dossier.json'), dossier);

  console.log(`Slipstream GP packed into ${out}`);
  console.log(`game/: ${game.files} files, ${game.bytes} bytes`);
  console.log(`screenshots/: ${shots.files} files, ${shots.bytes} bytes`);
  console.log(`dossier.json: ${dossier.byteLength} bytes`);
}

main();
