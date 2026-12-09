/**
 * The command line of `tools/measure-block-states`: packs every built-in target's sweep into its
 * generated modules, or with `--check` fails when a committed module differs from what its sweep
 * packs to.
 */
import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { builtInTargets } from '@msm/targets';
import {
  deflatedBase64,
  differences,
  differencesComment,
  generatedModule,
  measuredComment,
  pack,
  readSweep,
} from './pack.ts';

export const USAGE = 'usage: node tools/measure-block-states/index.ts [--check]\n';

/** The preview facts folder of a target, from the repository root. */
export function factsFolder(root: string, id: string): string {
  return join(root, 'packages', 'targets', id, 'src', 'preview-facts');
}

/** One file the tool writes: its path and text. */
export interface Output {
  path: string;
  text: string;
}

/**
 * The files every built-in target's sweep packs to: `measured.generated.ts` with the full facts
 * for a target without a previous one (or whose previous target has no sweep), else the
 * differences from the previous target's, with `base.generated.ts` a copy of the previous
 * target's own module.
 */
export async function outputs(root: string): Promise<Output[]> {
  const files: Output[] = [];
  const full = new Map<string, { text: string; packed: ReturnType<typeof pack> }>();
  // The oldest first, so a target's previous one is packed before it.
  const targets = [...builtInTargets].reverse();
  for (const { target } of targets) {
    const folder = factsFolder(root, target.id);
    const sweepPath = join(folder, 'measured.jsonl');
    if (!existsSync(sweepPath)) continue;
    const sweep = readSweep(await readFile(sweepPath, 'utf8'));
    const ownSets = target.blocks?.soundModel === 'block_sound_set';
    const packed = pack(sweep, !ownSets);
    const previous = target.previous === undefined ? undefined : full.get(target.previous);
    if (previous === undefined || target.previous === undefined) {
      const text = generatedModule(measuredComment(target.id), 'MEASURED', deflatedBase64(packed));
      files.push({ path: join(folder, 'measured.generated.ts'), text });
      full.set(target.id, { text, packed });
    } else {
      files.push({ path: join(folder, 'base.generated.ts'), text: previous.text });
      const text = generatedModule(
        differencesComment(target.id, target.previous),
        'DIFFERENCES',
        deflatedBase64(differences(previous.packed, packed)),
      );
      files.push({ path: join(folder, 'measured.generated.ts'), text });
    }
  }
  return files;
}

export async function main(argv: readonly string[]): Promise<number> {
  const check = argv.includes('--check');
  if (argv.some((arg) => arg !== '--check')) {
    process.stderr.write(USAGE);
    return 2;
  }
  const root = resolve(fileURLToPath(new URL('../..', import.meta.url)));
  let differing = 0;
  for (const { path, text } of await outputs(root)) {
    const shown = path.slice(root.length + 1);
    const before = existsSync(path) ? await readFile(path, 'utf8') : undefined;
    if (before === text) {
      process.stdout.write(
        `[measure-block-states] ${shown}: as committed (${text.length} bytes)\n`,
      );
    } else if (check) {
      differing++;
      process.stdout.write(
        `[measure-block-states] ${shown}: differs from what its sweep packs to\n`,
      );
    } else {
      await writeFile(path, text, 'utf8');
      process.stdout.write(`[measure-block-states] ${shown}: written (${text.length} bytes)\n`);
    }
  }
  if (differing > 0) {
    process.stderr.write(
      `${differing} file(s) differ: run node tools/measure-block-states/index.ts\n`,
    );
    return 1;
  }
  return 0;
}
