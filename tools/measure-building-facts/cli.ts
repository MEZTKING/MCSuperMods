/**
 * The command line of `tools/measure-building-facts` (see README.md).
 *
 * Only erasable TypeScript syntax (run under plain `node` after `../shared/workspace-hooks.ts`).
 */
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { builtInTargets, readVendoredJson, targetById } from '@msm/targets';
import { serverJar } from '../run-fabric-server/vanilla-datapack.ts';
import { factsModule, packFacts } from './encode.ts';
import { type Measured, measure } from './measure.ts';
import { fetchReleases } from './releases.ts';
import type { BlockList } from './states.ts';

export const USAGE = `Usage: node tools/measure-building-facts/index.ts [options]

  --target <id|all>   the target to measure (default: all)
  --check             measure again and fail when the committed facts differ
  --work <dir>        scratch folder for the server (default: a fresh folder in the temp folder)
  --cache <dir>       where the server jar is kept (default: ~/.cache/msm-fabric-server)
  --java <path>       java executable of a JDK (default: $JAVA_HOME/bin/java, else java)
  --keep              keep the scratch folder
  --echo              print the server's console
  --dump <file>       also write what was measured as readable JSON (one file a target: the
                      target's id is put before the file's ending)
  --from-dump <file>  pack a dump made earlier instead of measuring (the same naming)
`;

interface Options {
  targets: string[];
  check: boolean;
  workDir: string | undefined;
  cacheDir: string;
  java: string;
  keep: boolean;
  echo: boolean;
  dump: string | undefined;
  fromDump: string | undefined;
}

export function parseArgs(argv: readonly string[], env: NodeJS.ProcessEnv): Options | string {
  const options: Options = {
    targets: builtInTargets.map((bundle) => bundle.target.id).sort(),
    check: false,
    workDir: undefined,
    cacheDir: join(homedir(), '.cache', 'msm-fabric-server'),
    java:
      env.JAVA_HOME === undefined || env.JAVA_HOME === ''
        ? 'java'
        : join(env.JAVA_HOME, 'bin', 'java'),
    keep: false,
    echo: false,
    dump: undefined,
    fromDump: undefined,
  };
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i] as string;
    if (flag === '--check') options.check = true;
    else if (flag === '--keep') options.keep = true;
    else if (flag === '--echo') options.echo = true;
    else if (['--target', '--work', '--cache', '--java', '--dump', '--from-dump'].includes(flag)) {
      const value = argv[++i];
      if (value === undefined) return `${flag} needs a value`;
      if (flag === '--target') {
        if (value !== 'all') {
          if (targetById(value) === undefined) return `no target ${value}`;
          options.targets = [value];
        }
      } else if (flag === '--work') options.workDir = resolve(value);
      else if (flag === '--cache') options.cacheDir = resolve(value);
      else if (flag === '--java') options.java = value;
      else if (flag === '--dump') options.dump = resolve(value);
      else options.fromDump = resolve(value);
    } else return `unknown option ${flag}`;
  }
  return options;
}

/** `facts.json` and `mc-1.0` give `facts.mc-1.0.json`. */
export function perTarget(path: string, id: string): string {
  return path.replace(/(\.[^./\\]+)?$/, (ending) => `.${id}${ending}`);
}

/** The module the facts of a target are written to, from the repository root. */
export function factsPath(root: string, id: string): string {
  return join(root, 'packages', 'targets', id, 'src', 'building-facts', 'measured.generated.ts');
}

export async function main(argv: readonly string[]): Promise<number> {
  const options = parseArgs(argv, process.env);
  if (typeof options === 'string') {
    process.stderr.write(`${options}\n\n${USAGE}`);
    return 2;
  }
  const root = resolve(fileURLToPath(new URL('../..', import.meta.url)));
  let differing = 0;
  for (const id of options.targets) {
    const bundle = targetById(id);
    if (bundle === undefined) throw new Error(`no target ${id}`);
    const { target } = bundle;
    const log = (message: string): void => {
      process.stdout.write(`[measure-building-facts ${id}] ${message}\n`);
    };
    const blocks = (await readVendoredJson(
      bundle,
      'mcmetaBlocks',
      async (url) => new Uint8Array(await readFile(url)),
    )) as BlockList;
    let measured: Measured;
    if (options.fromDump !== undefined) {
      measured = JSON.parse(await readFile(perTarget(options.fromDump, id), 'utf8')) as Measured;
    } else {
      const releases = await fetchReleases(target.dataVersion, log);
      log(`${releases.length} earlier releases, ${releases[0]?.id} to ${releases.at(-1)?.id}`);
      const jar = await serverJar({ minecraft: target.mcVersion, cacheDir: options.cacheDir });
      measured = await measure(
        {
          id,
          mcVersion: target.mcVersion,
          dataVersion: target.dataVersion,
          packFormat: target.packFormats.data,
          structureFolder: target.folders.data.structure,
          functionFolder: target.folders.data.function,
          blocks,
        },
        {
          workDir: options.workDir ?? (await mkdtemp(join(tmpdir(), 'msm-building-facts-'))),
          jar,
          java: options.java,
          releases,
          keep: options.keep,
          echo: options.echo,
          log,
        },
      );
    }
    if (options.dump !== undefined) {
      await writeFile(perTarget(options.dump, id), `${JSON.stringify(measured, null, 1)}\n`);
    }
    const text = factsModule(id, target.mcVersion, packFacts(measured, blocks));
    const path = factsPath(root, id);
    if (options.check) {
      const committed = await readFile(path, 'utf8').catch(() => '');
      if (committed === text) log('the committed facts are what the game answers');
      else {
        differing += 1;
        log(`${path} differs from what the game answers`);
      }
    } else {
      await writeFile(path, text);
      log(`wrote ${path}`);
    }
  }
  return differing === 0 ? 0 : 1;
}
