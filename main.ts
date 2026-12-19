// main.ts — hand-in program for Sundara Wings (best-flight-game-20261219-1200).
// Copies game/ and screenshots/ from this repository to the output directory
// (MAKEFUN_OUTPUT_DIR, or /output in the grader) and writes dossier.json
// with buildDossier from the kit's vendor library. Deterministic: files are
// copied in sorted order with fixed modes, and the dossier is a pure
// function of the tree, so two runs produce byte-identical output. The
// repository is only ever read, never written.

import { copyFileSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-game.ts";

const repoDir = dirname(fileURLToPath(import.meta.url));
const outputDir = resolve(process.env.MAKEFUN_OUTPUT_DIR || "/output");

// This bounty's dossier caps: 160 KiB of source text, at most 4 screenshots
// of at most 256 KiB each.
const DOSSIER_CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
};

function listFilesSorted(root: string): string[] {
  const found: string[] = [];
  const walk = (dir: string): void => {
    const entries = readdirSync(dir, { withFileTypes: true })
      .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    for (const entry of entries) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile()) found.push(full);
    }
  };
  walk(root);
  return found;
}

function copyTree(name: string): number {
  const source = join(repoDir, name);
  if (!existsSync(source) || !statSync(source).isDirectory()) {
    throw new Error(`main.ts: expected a ${name}/ directory beside main.ts`);
  }
  let copied = 0;
  for (const file of listFilesSorted(source)) {
    const dest = join(outputDir, name, relative(source, file));
    mkdirSync(dirname(dest), { recursive: true });
    copyFileSync(file, dest);
    copied += 1;
  }
  return copied;
}

function main(): void {
  mkdirSync(outputDir, { recursive: true });
  const gameFiles = copyTree("game");
  const screenshots = copyTree("screenshots");
  const dossier = buildDossier(repoDir, DOSSIER_CAPS);
  writeFileSync(join(outputDir, "dossier.json"), dossier);
  console.log(
    `Sundara Wings handed in: ${gameFiles} game files, ${screenshots} screenshots, ` +
    `dossier.json ${dossier.byteLength} bytes -> ${outputDir}`,
  );
}

main();
