/**
 * The command line of `tools/measure-bedrock-recipes` (see README.md).
 *
 * Only erasable TypeScript syntax (run under plain `node` after `../shared/workspace-hooks.ts`).
 */
import { existsSync } from 'node:fs';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { builtInTargets } from '@msm/targets';
import {
  type ArchiveFile,
  cookedByStation,
  cookedFileText,
  NOTE,
  readBrarchive,
  serverVersionOf,
  stackedFurnaceRecipes,
  vanillaPacks,
} from './read.ts';

export const USAGE = `Usage: node tools/measure-bedrock-recipes/index.ts --server <folder> [options]

  --server <folder>          an unpacked Bedrock Dedicated Server (its behavior_packs/ are read;
                             nothing is downloaded and the server is not started)
  --server-version <version> the server's version, when the folder has no Dedicated_Server.txt
                             log naming it
  --check                    fail when a committed file differs instead of writing
`;

/** The file each target's facts load. */
export const FILE = 'src/bedrock-addon-facts/cooked-by-minecraft.json';

const ROOT = resolve(fileURLToPath(import.meta.url), '../../..');

interface Options {
  server: string;
  serverVersion: string | undefined;
  check: boolean;
}

export function parseArgs(argv: readonly string[]): Options | string {
  let server: string | undefined;
  let serverVersion: string | undefined;
  let check = false;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--check') check = true;
    else if (arg === '--server' || arg === '--server-version') {
      const value = argv[++i];
      if (value === undefined) return `${arg} needs a value`;
      if (arg === '--server') server = value;
      else serverVersion = value;
    } else return `unknown option ${arg}`;
  }
  if (server === undefined) return '--server is required';
  return { server: resolve(server), serverVersion, check };
}

export async function main(argv: readonly string[]): Promise<number> {
  const options = parseArgs(argv);
  if (typeof options === 'string') {
    process.stderr.write(`${options}\n\n${USAGE}`);
    return 2;
  }
  const packsDir = join(options.server, 'behavior_packs');
  if (!existsSync(packsDir)) {
    process.stderr.write(`${options.server} has no behavior_packs folder\n`);
    return 2;
  }
  const logFile = join(options.server, 'Dedicated_Server.txt');
  const server =
    options.serverVersion ??
    (existsSync(logFile) ? serverVersionOf(await readFile(logFile, 'utf8')) : undefined);
  if (server === undefined) {
    process.stderr.write('the server version is not known: pass --server-version\n');
    return 2;
  }
  const names = await readdir(packsDir);
  let failed = false;
  for (const bundle of builtInTargets) {
    const { target } = bundle;
    const facts = await target.loadBedrockAddonFacts?.();
    const tables = await (await target.loadConversionFacts?.())?.bedrock.loadItemTables?.();
    if (facts === undefined || tables === undefined) continue;
    const packs = vanillaPacks(names, facts.version);
    const archives: ArchiveFile[][] = [];
    const read: string[] = [];
    for (const pack of packs) {
      const file = join(packsDir, pack, '__brarchive', 'recipes.brarchive');
      if (!existsSync(file)) continue;
      archives.push(readBrarchive(await readFile(file)));
      read.push(pack);
    }
    const stations = [
      ...new Set(
        Object.values(facts.recipes.types)
          .filter((twin) => twin.definition === 'minecraft:recipe_furnace')
          .flatMap((twin) => twin.tags),
      ),
    ];
    const cooked = cookedByStation(stackedFurnaceRecipes(archives), stations, tables.toJava);
    const text = cookedFileText({
      measured: {
        server,
        pairedVersion: facts.version.join('.'),
        packs: read,
        olderNames: cooked.olderNames,
        tagsNotExpanded: cooked.tags,
        note: NOTE,
      },
      stations: cooked.stations,
    });
    const path = join(ROOT, 'packages', 'targets', target.id, FILE);
    const counts = Object.entries(cooked.stations)
      .map(([station, items]) => `${station} ${items.length}`)
      .join(', ');
    if (options.check) {
      const committed = existsSync(path) ? await readFile(path, 'utf8') : '';
      if (committed !== text) {
        process.stderr.write(`${target.id}: ${FILE} differs (${counts})\n`);
        failed = true;
      } else process.stdout.write(`${target.id}: the same (${counts})\n`);
    } else {
      await writeFile(path, text);
      process.stdout.write(`${target.id}: wrote ${FILE} (${counts})\n`);
    }
  }
  return failed ? 1 : 0;
}
