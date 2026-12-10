/**
 * The command line of `tools/measure-bedrock-blocks` (see README.md).
 *
 * Only erasable TypeScript syntax (run under plain `node` after `../shared/workspace-hooks.ts`).
 */
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ConversionFacts } from '@msm/plugin-api';
import { builtInTargets, readVendoredJson, type TargetBundle, targetById } from '@msm/targets';
import { cachedChunker, chunkerDownloader } from '../../packages/interop/src/index.ts';
import { createNodeInstallFileSystem } from '../../packages/interop/src/node.ts';
import { unpackItemTables } from '../../packages/targets/mc-26.3/src/conversion-facts/tables/items-unpack.ts';
import { unpackBlockTables } from '../../packages/targets/mc-26.3/src/conversion-facts/tables/unpack.ts';
import type { BlockList } from '../measure-building-facts/states.ts';
import { serverJar } from '../run-fabric-server/vanilla-datapack.ts';
import { deriveItems, deriveRows } from './derive.ts';
import {
  type ItemTableRow,
  itemsModule,
  packItems,
  packTables,
  type TableRow,
  tablesModule,
} from './encode.ts';
import { type Measured, measure } from './measure.ts';
import { itemPlaces } from './plan.ts';
import { candidates, sameAsRows, sameItemsAsRows, summarise, summariseItems } from './report.ts';

export const USAGE = `Usage: node tools/measure-bedrock-blocks/index.ts [options]

  --target <id|all>   the target to write the tables of (default: all)
  --check             measure again and fail when the committed files differ
  --work <dir>        scratch folder for the server and the converter (default: a fresh folder
                      in the temp folder)
  --cache <dir>       where the server jar and the converter are kept
                      (default: ~/.cache/msm-fabric-server)
  --chunker <jar>     the pinned converter's jar, already downloaded (its size and SHA-256 are
                      checked against the target's facts); downloaded into the cache otherwise
  --java <path>       java executable of a JDK (default: $JAVA_HOME/bin/java, else java)
  --keep              keep the scratch folder
  --echo              print the server's console
  --dump <file>       also write what was measured as readable JSON (one file a measured
                      target: the target's id is put before the file's ending)
  --from-dump <file>  pack a dump made earlier instead of measuring (the same naming)
`;

interface Options {
  targets: string[];
  check: boolean;
  workDir: string | undefined;
  cacheDir: string;
  chunker: string | undefined;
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
    chunker: undefined,
    java:
      env.JAVA_HOME === undefined || env.JAVA_HOME === ''
        ? 'java'
        : join(env.JAVA_HOME, 'bin', 'java'),
    keep: false,
    echo: false,
    dump: undefined,
    fromDump: undefined,
  };
  const valued = ['--target', '--work', '--cache', '--chunker', '--java', '--dump', '--from-dump'];
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i] as string;
    if (flag === '--check') options.check = true;
    else if (flag === '--keep') options.keep = true;
    else if (flag === '--echo') options.echo = true;
    else if (valued.includes(flag)) {
      const value = argv[++i];
      if (value === undefined) return `${flag} needs a value`;
      if (flag === '--target') {
        if (value !== 'all') {
          if (targetById(value) === undefined) return `no target ${value}`;
          options.targets = [value];
        }
      } else if (flag === '--work') options.workDir = resolve(value);
      else if (flag === '--cache') options.cacheDir = resolve(value);
      else if (flag === '--chunker') options.chunker = resolve(value);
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

/** The module the tables of a target are written to, from the repository root. */
export function tablesPath(root: string, id: string): string {
  return join(
    root,
    ...'packages/targets'.split('/'),
    id,
    ...'src/conversion-facts/tables/measured.generated.ts'.split('/'),
  );
}

/** The module the item tables of a target are written to, from the repository root. */
export function itemsPath(root: string, id: string): string {
  return join(
    root,
    ...'packages/targets'.split('/'),
    id,
    ...'src/conversion-facts/tables/items.generated.ts'.split('/'),
  );
}

/** The numbers and candidates of every target, from the repository root. */
export function measuredPath(root: string): string {
  return join(root, 'tools', 'measure-bedrock-blocks', 'measured.json');
}

const read = async (url: URL): Promise<Uint8Array> => new Uint8Array(await readFile(url));

/** The pinned converter's jar: the one given, checked, else the cache's (downloaded once). */
async function chunkerJar(facts: ConversionFacts, options: Options): Promise<string> {
  const release = facts.chunker;
  if (options.chunker !== undefined) {
    const bytes = await readFile(options.chunker);
    const sha256 = createHash('sha256').update(bytes).digest('hex');
    if (bytes.length !== release.size || sha256 !== release.sha256) {
      throw new Error(`${options.chunker} is not the pinned ${release.asset} (SHA-256 ${sha256})`);
    }
    return options.chunker;
  }
  const cached = await cachedChunker(release, {
    files: createNodeInstallFileSystem(),
    cacheDir: options.cacheDir,
    download: chunkerDownloader(release),
  });
  if (!cached.ok) throw new Error(`the pinned converter cannot be had: ${cached.message}`);
  return cached.jarPath;
}

/** What the measured biomes say against the target's facts; empty when they agree. */
export function biomeDifferences(measured: Measured, facts: ConversionFacts): string[] {
  const { biomeIds, biomesWithoutId, fallbackBiome } = facts.bedrock;
  const out: string[] = [];
  for (const biome of measured.biomes) {
    const known = biomeIds[biome.java];
    if (biome.back === biome.java) {
      if (known !== biome.bedrock)
        out.push(`${biome.java} is ${biome.bedrock}, the facts say ${known}`);
    } else if (
      known !== undefined ||
      !biomesWithoutId.includes(biome.java) ||
      biome.bedrock !== fallbackBiome.id ||
      biome.back !== fallbackBiome.java
    ) {
      out.push(`${biome.java} became ${biome.bedrock} and came back as ${biome.back}`);
    }
  }
  for (const name of Object.keys(biomeIds)) {
    if (!measured.biomes.some((biome) => biome.java === name)) out.push(`${name} was not measured`);
  }
  return out;
}

interface TargetInput {
  bundle: TargetBundle;
  blocks: BlockList;
  /** Every item of the target's item registry, namespaced, sorted. */
  items: string[];
  facts: ConversionFacts;
}

async function inputOf(id: string): Promise<TargetInput> {
  const bundle = targetById(id);
  if (bundle === undefined) throw new Error(`no target ${id}`);
  const facts = await bundle.target.loadConversionFacts?.();
  if (facts === undefined) throw new Error(`${id} has no conversion facts`);
  const registries = (await readVendoredJson(bundle, 'mcmetaRegistries', read)) as Record<
    string,
    string[]
  >;
  return {
    bundle,
    blocks: (await readVendoredJson(bundle, 'mcmetaBlocks', read)) as BlockList,
    items: (registries.item as string[]).map((name) => `minecraft:${name}`).sort(),
    facts,
  };
}

export async function main(argv: readonly string[]): Promise<number> {
  const options = parseArgs(argv, process.env);
  if (typeof options === 'string') {
    process.stderr.write(`${options}\n\n${USAGE}`);
    return 2;
  }
  const root = resolve(fileURLToPath(new URL('../..', import.meta.url)));
  const log =
    (id: string) =>
    (message: string): void => {
      process.stdout.write(`[measure-bedrock-blocks ${id}] ${message}\n`);
    };

  // A target whose format the converter has is measured; any other takes the rows of the
  // measured target that has the format its worlds are read and written as.
  const inputs = new Map<string, TargetInput>();
  for (const bundle of builtInTargets)
    inputs.set(bundle.target.id, await inputOf(bundle.target.id));
  const baseOf = (input: TargetInput): TargetInput => {
    if (input.facts.formats.javaIsOwn) return input;
    const base = [...inputs.values()].find(
      (other) =>
        other.facts.formats.javaIsOwn &&
        other.facts.formats.java.format === input.facts.formats.java.format,
    );
    if (base === undefined)
      throw new Error(`no target has the format of ${input.bundle.target.id}`);
    return base;
  };

  const measuredById = new Map<string, Measured>();
  const measuredOf = async (input: TargetInput): Promise<Measured> => {
    const { target } = input.bundle;
    let measured = measuredById.get(target.id);
    if (measured !== undefined) return measured;
    if (options.fromDump !== undefined) {
      measured = JSON.parse(
        await readFile(perTarget(options.fromDump, target.id), 'utf8'),
      ) as Measured;
      if (!Array.isArray(measured.items)) {
        throw new Error(`the dump of ${target.id} has no items: it was made before the item pass`);
      }
    } else {
      const registries = (await readVendoredJson(input.bundle, 'mcmetaRegistries', read)) as Record<
        string,
        string[]
      >;
      measured = await measure(
        {
          id: target.id,
          packFormat: target.packFormats.data,
          functionFolder: target.folders.data.function,
          blocks: input.blocks,
          biomes: (registries['worldgen/biome'] as string[])
            .map((name) => `minecraft:${name}`)
            .sort(),
          items: input.items,
          facts: input.facts,
        },
        {
          workDir: join(
            options.workDir ?? (await mkdtemp(join(tmpdir(), 'msm-bedrock-blocks-'))),
            target.id,
          ),
          serverJar: await serverJar({ minecraft: target.mcVersion, cacheDir: options.cacheDir }),
          chunkerJar: await chunkerJar(input.facts, options),
          java: options.java,
          keep: options.keep,
          echo: options.echo,
          log: log(target.id),
        },
      );
    }
    if (options.dump !== undefined) {
      await writeFile(perTarget(options.dump, target.id), `${JSON.stringify(measured, null, 1)}\n`);
    }
    measuredById.set(target.id, measured);
    return measured;
  };

  const report: Record<string, unknown> = {};
  const written = new Map<string, string>();
  let wrongBiomes = 0;
  for (const id of options.targets) {
    const input = inputs.get(id) as TargetInput;
    const base = baseOf(input);
    const measured = await measuredOf(base);
    let rows: readonly TableRow[] = measured.rows;
    let itemRows: readonly ItemTableRow[] = measured.items.map(({ java, bedrock, back }) => ({
      java,
      bedrock,
      back,
    }));
    let note: string;
    let itemNote: string;
    if (base === input) {
      const differences = biomeDifferences(measured, input.facts);
      for (const difference of differences) log(id)(`biome: ${difference}`);
      wrongBiomes += differences.length;
      const placed = itemPlaces(input.items).map(({ item }) => item);
      if (placed.join(' ') !== measured.items.map(({ java }) => java).join(' ')) {
        throw new Error(`the measured items of ${id} are not the items of its registry`);
      }
      note = "measured on the target's own dedicated server and the pinned converter.";
      itemNote = note;
      report[id] = {
        summary: summarise(measured),
        candidates: candidates(measured, input.blocks),
        items: summariseItems(measured.items),
      };
    } else {
      const derived = deriveRows(
        base.blocks,
        measured.rows,
        input.blocks,
        input.facts.standIns.blocks,
      );
      rows = derived.rows;
      const items = deriveItems(
        itemRows,
        itemPlaces(input.items).map(({ item }) => item),
        input.facts.standIns.blocks,
      );
      itemRows = items.rows;
      note = `from the rows measured on ${base.bundle.target.id} (Minecraft ${base.bundle.target.mcVersion}): the converter has no format of this target, so a block that format lacks takes its stand-in's rows and a property it lacks is dropped.`;
      itemNote = `from the rows measured on ${base.bundle.target.id} (Minecraft ${base.bundle.target.mcVersion}): the converter has no format of this target, so an item that format lacks takes the rows of its stand-in block's item, or reaches Bedrock as nothing.`;
      report[id] = {
        from: base.bundle.target.id,
        javaStates: rows.length,
        standIns: derived.standIns,
        droppedProperties: derived.droppedProperties,
        items: {
          javaItems: itemRows.length,
          standIns: items.standIns,
          notInFormat: items.notInFormat,
        },
      };
    }
    const packed = packTables(input.blocks, rows);
    const wrong = sameAsRows(unpackBlockTables(packed), rows);
    if (wrong.length > 0) {
      throw new Error(
        `the packed tables of ${id} do not say what was measured: ${wrong.slice(0, 5).join('; ')}`,
      );
    }
    const text = tablesModule(id, input.bundle.target.mcVersion, note, packed);
    written.set(tablesPath(root, id), text);
    log(id)(`${rows.length} states packed into ${text.length} bytes`);
    const packedItems = packItems(input.blocks, itemRows);
    const wrongItems = sameItemsAsRows(unpackItemTables(packedItems, packed), itemRows);
    if (wrongItems.length > 0) {
      throw new Error(
        `the packed item tables of ${id} do not say what was measured: ${wrongItems.slice(0, 5).join('; ')}`,
      );
    }
    const itemsText = itemsModule(id, input.bundle.target.mcVersion, itemNote, packedItems);
    written.set(itemsPath(root, id), itemsText);
    log(id)(`${itemRows.length} items packed into ${itemsText.length} bytes`);
  }
  // The numbers file holds every target's; a run for one target keeps the others' entries.
  const numbers = measuredPath(root);
  const before = JSON.parse(await readFile(numbers, 'utf8').catch(() => '{}')) as Record<
    string,
    unknown
  >;
  const all = { ...before, ...report };
  written.set(
    numbers,
    `${JSON.stringify(
      Object.fromEntries(
        Object.keys(all)
          .sort()
          .map((id) => [id, all[id]]),
      ),
      null,
      2,
    )}\n`,
  );

  let differing = wrongBiomes;
  for (const [path, text] of written) {
    if (options.check) {
      const committed = await readFile(path, 'utf8').catch(() => '');
      if (committed !== text) {
        differing += 1;
        process.stdout.write(`[measure-bedrock-blocks] ${path} differs from what was measured\n`);
      }
    } else {
      await writeFile(path, text);
      process.stdout.write(`[measure-bedrock-blocks] wrote ${path}\n`);
    }
  }
  if (options.check && differing === 0) {
    process.stdout.write('[measure-bedrock-blocks] the committed files are what was measured\n');
  }
  return differing === 0 ? 0 : 1;
}
