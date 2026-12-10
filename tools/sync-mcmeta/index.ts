/**
 * Vendors misode/mcmeta summary data for one target.
 *
 * Usage:
 *   node tools/sync-mcmeta/index.ts --version <mc-version> --out <dir>
 *
 * Downloads `version.json`, `registries/data.min.json`, `commands/data.min.json`
 * and `blocks/data.min.json` from the tag `<version>-summary`
 * (raw.githubusercontent.com, falling back to jsDelivr), validates them and
 * writes `version.json`, `registries.json`, `commands.json`, `blocks.json` and
 * `SOURCE.json` into `<dir>` with sorted keys and 2-space indent, atomically.
 *
 * mcmeta's command report changed format at `26.4-snapshot-8` (the argument nested under
 * `argument`, renamed argument types, `permissions` on every node). `commands.ts` converts such a
 * report back to the parser-and-properties format the vendored Spyglass reads before it is
 * checked and written, and `SOURCE.json` then records `commands` (what the adapter did).
 *
 * It also writes `files.json`, the index of the version's own data and resource pack files
 * (paths and blob hashes from the trees of the tags `<version>-data` and `<version>-assets`, no
 * contents; `files.ts`), which `tools/diff-targets` compares between two targets. With
 * `--only files` it writes that index alone and leaves the summary files as they are.
 *
 * With `--only versions` it writes `versions.json` alone, the pack history (ADR 0151 D15,
 * `versions.ts`): mcmeta's `versions/data.json` of the summary tag compacted to releases and cut
 * at the version, recorded in `SOURCE.json` `versions`. A full run keeps that record.
 *
 * Everything downloaded is untrusted data: it is parsed, validated and
 * written, never executed.
 */
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import {
  type FetchedFile,
  fetchGitHubFile,
  type GitHubRepository,
  nowIso,
  parseJsonStrict,
  stringifySorted,
  writeFileAtomic,
} from '../shared/download.ts';
import { adaptCommandReport, type CommandAdaptation } from './commands.ts';
import {
  FILE_INDEX_NAME,
  gitReadTree,
  type ReadTree,
  readFileIndex,
  type VanillaFileIndex,
  writeFileIndex,
} from './files.ts';
import { type PackHistorySource, type VendoredPackHistory, writePackHistory } from './versions.ts';

export {
  adaptCommandReport,
  type CommandAdaptation,
  type CommandReportFormat,
  type CommandReportNode,
  commandReportFormat,
  legacyArgument,
} from './commands.ts';
export { FILE_INDEX_NAME, type ReadTree, type VanillaFileIndex } from './files.ts';
export {
  compactVersions,
  PACK_HISTORY_NAME,
  PACK_HISTORY_PATH,
  type PackHistorySource,
  RELEASE_COLUMNS,
  type VendoredPackHistory,
  type VendoredRelease,
} from './versions.ts';

export const REPOSITORY: GitHubRepository = 'misode/mcmeta';
export const REPOSITORY_URL = `https://github.com/${REPOSITORY}`;
export const MIN_REGISTRY_COUNT = 100;
export const REQUIRED_REGISTRIES = ['item', 'block', 'recipe_serializer'] as const;

/** Commands every vendored command tree must contain (sanity check, not a full schema). */
export const REQUIRED_COMMANDS = ['execute', 'function', 'give'] as const;
export const MIN_COMMAND_COUNT = 50;
/** Blocks every vendored block-state summary must contain. */
export const REQUIRED_BLOCKS = ['stone', 'oak_stairs'] as const;
export const MIN_BLOCK_COUNT = 500;

/** One vendored file: its name in the output folder and its path in the summary tag. */
export interface McmetaFile {
  /** File name written into the output folder, e.g. `commands.json`. */
  name: string;
  /** Path inside the `<version>-summary` tag, e.g. `commands/data.min.json`. */
  path: string;
}

/** Every file vendored from the summary tag, in write order (sorted by `name`). */
export const MCMETA_FILES: readonly McmetaFile[] = Object.freeze([
  { name: 'blocks.json', path: 'blocks/data.min.json' },
  { name: 'commands.json', path: 'commands/data.min.json' },
  { name: 'registries.json', path: 'registries/data.min.json' },
  { name: 'version.json', path: 'version.json' },
]);

export interface McmetaSource {
  repository: string;
  refs: { summary: string; registries: string };
  /** Every vendored file with the upstream path it came from (within `refs.summary`). */
  files: McmetaFile[];
  fetchedAt: string;
  /**
   * Present only when the upstream command report came in the nested-argument format and was
   * converted (`commands.ts`): what the adapter did. A report in the old format leaves it out.
   */
  commands?: CommandAdaptation & { adapter: string };
  /** Present once `--only versions` has run: where `versions.json` came from (B1241). */
  versions?: PackHistorySource;
}

/** The adapter's path, recorded in `SOURCE.json` `commands.adapter`. */
export const COMMAND_ADAPTER = 'tools/sync-mcmeta/commands.ts';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Tag names for a game version, e.g. `26.3-summary` and `26.3-registries`. */
export function mcmetaRefs(version: string): McmetaSource['refs'] {
  return { summary: `${version}-summary`, registries: `${version}-registries` };
}

/** Returns problems with `version.json`; empty means valid. */
export function validateVersion(value: unknown, version: string): string[] {
  if (!isRecord(value)) return ['version.json: expected a JSON object'];
  if (value.id !== version) {
    return [`version.json: id is ${JSON.stringify(value.id)}, expected ${JSON.stringify(version)}`];
  }
  return [];
}

/** Returns problems with the registries summary; empty means valid. */
export function validateRegistries(value: unknown): string[] {
  if (!isRecord(value)) return ['registries.json: expected a JSON object'];
  const problems: string[] = [];
  const count = Object.keys(value).length;
  if (count < MIN_REGISTRY_COUNT) {
    problems.push(`registries.json: ${count} registries, expected at least ${MIN_REGISTRY_COUNT}`);
  }
  for (const name of REQUIRED_REGISTRIES) {
    if (!(name in value)) problems.push(`registries.json: missing registry "${name}"`);
  }
  return problems;
}

/** Returns problems with the command tree (`commands/data.min.json`); empty means valid. */
export function validateCommands(value: unknown): string[] {
  if (!isRecord(value)) return ['commands.json: expected a JSON object'];
  if (value.type !== 'root') {
    return [`commands.json: type is ${JSON.stringify(value.type)}, expected "root"`];
  }
  const children = value.children;
  if (!isRecord(children)) return ['commands.json: expected a "children" object'];
  const problems: string[] = [];
  const count = Object.keys(children).length;
  if (count < MIN_COMMAND_COUNT) {
    problems.push(`commands.json: ${count} commands, expected at least ${MIN_COMMAND_COUNT}`);
  }
  for (const name of REQUIRED_COMMANDS) {
    if (!(name in children)) problems.push(`commands.json: missing command "${name}"`);
  }
  const unread = argumentNodesWithoutParser(value);
  if (unread.length > 0) {
    problems.push(
      `commands.json: ${unread.length} argument nodes have no "parser" (first: ${unread[0]}); the vendored checker could not read them`,
    );
  }
  return problems;
}

/** Paths of argument nodes with no `parser`, which the vendored checker cannot parse. */
function argumentNodesWithoutParser(root: Record<string, unknown>): string[] {
  const found: string[] = [];
  const walk = (node: Record<string, unknown>, path: string[]) => {
    const children = node.children;
    if (!isRecord(children)) return;
    for (const [name, child] of Object.entries(children)) {
      if (!isRecord(child)) continue;
      const here = [...path, name];
      if (child.type === 'argument' && typeof child.parser !== 'string') found.push(here.join(' '));
      walk(child, here);
    }
  };
  walk(root, []);
  return found;
}

/** Returns problems with the block-state summary (`blocks/data.min.json`); empty means valid. */
export function validateBlocks(value: unknown): string[] {
  if (!isRecord(value)) return ['blocks.json: expected a JSON object'];
  const problems: string[] = [];
  const count = Object.keys(value).length;
  if (count < MIN_BLOCK_COUNT) {
    problems.push(`blocks.json: ${count} blocks, expected at least ${MIN_BLOCK_COUNT}`);
  }
  for (const name of REQUIRED_BLOCKS) {
    const entry = value[name];
    if (entry === undefined) problems.push(`blocks.json: missing block "${name}"`);
    else if (!Array.isArray(entry) || entry.length !== 2) {
      problems.push(`blocks.json: block "${name}" is not a [properties, defaults] pair`);
    }
  }
  return problems;
}

/** Downloads one file of a GitHub repository at a ref; injectable for tests. */
export type FetchFile = (
  repository: GitHubRepository,
  ref: string,
  path: string,
  log: (message: string) => void,
) => Promise<FetchedFile>;

export interface SyncMcmetaOptions {
  version: string;
  out: string;
  log?: (message: string) => void;
  /** Defaults to `fetchGitHubFile` (raw.githubusercontent.com, then jsDelivr). */
  fetchFile?: FetchFile;
  /**
   * Reads a tag's file tree for `files.json`. Defaults to `gitReadTree` when `fetchFile` is not
   * given either (a real run); when only `fetchFile` is given (a test or a fixture upstream) the
   * index is skipped unless a reader is given too. `false` always skips it.
   */
  readTree?: ReadTree | false;
}

/** The tree reader a run uses, or `undefined` to skip `files.json`. */
function treeReaderOf(options: SyncMcmetaOptions): ReadTree | undefined {
  if (options.readTree === false) return undefined;
  if (options.readTree !== undefined) return options.readTree;
  return options.fetchFile === undefined ? gitReadTree : undefined;
}

const VERSION_PATTERN = /^[0-9]+(\.[0-9]+)*(-(snapshot|pre|rc)-[0-9]+)?$/;

function checkVersion(version: string): void {
  // Releases (26.3, 26.3.1) and development versions (26.4-snapshot-7, 26.4-pre-1, 26.4-rc-1).
  if (!VERSION_PATTERN.test(version)) {
    throw new Error(`--version must look like 26.3, 26.3.1 or 26.4-snapshot-7, got ${version}`);
  }
}

/**
 * Writes only `files.json` (the vanilla file index) into `options.out`, leaving the summary
 * files alone: for a target vendored before the index existed.
 */
export async function syncFileIndex(options: {
  version: string;
  out: string;
  log?: (message: string) => void;
  readTree?: ReadTree;
}): Promise<VanillaFileIndex> {
  checkVersion(options.version);
  const log = options.log ?? (() => {});
  const index = await readFileIndex({
    repository: REPOSITORY,
    version: options.version,
    readTree: options.readTree ?? gitReadTree,
    log,
  });
  await writeFileIndex(options.out, index);
  return index;
}

/**
 * Writes only `versions.json` (the pack history, cut at `options.version`) into `options.out`
 * and records its source in `SOURCE.json` `versions`, leaving the other files alone.
 */
export async function syncPackHistory(options: {
  version: string;
  out: string;
  log?: (message: string) => void;
  fetchFile?: FetchFile;
}): Promise<VendoredPackHistory> {
  checkVersion(options.version);
  return writePackHistory({
    repository: REPOSITORY,
    ref: mcmetaRefs(options.version).summary,
    version: options.version,
    out: options.out,
    fetchFile: options.fetchFile ?? fetchGitHubFile,
    log: options.log ?? (() => {}),
  });
}

/** The `versions` record of an existing `SOURCE.json` in `out`, kept by a full run. */
async function existingVersionsRecord(out: string): Promise<PackHistorySource | undefined> {
  try {
    const source = JSON.parse(await readFile(resolve(out, 'SOURCE.json'), 'utf8')) as unknown;
    if (isRecord(source) && isRecord(source.versions)) {
      return source.versions as unknown as PackHistorySource;
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
  return undefined;
}

export async function syncMcmeta(options: SyncMcmetaOptions): Promise<McmetaSource> {
  const log = options.log ?? (() => {});
  checkVersion(options.version);
  const refs = mcmetaRefs(options.version);
  const fetchFile = options.fetchFile ?? fetchGitHubFile;

  const parsed = new Map<string, unknown>();
  for (const file of MCMETA_FILES) {
    log(`downloading ${file.path} from ${refs.summary}`);
    const text = (await fetchFile(REPOSITORY, refs.summary, file.path, log)).text;
    parsed.set(file.name, parseJsonStrict(text, file.name));
  }

  // The vendored checker reads only the parser-and-properties format (B831).
  let commandAdaptation: CommandAdaptation | undefined;
  const rawCommands = parsed.get('commands.json');
  if (isRecord(rawCommands)) {
    const { tree, adaptation } = adaptCommandReport(rawCommands);
    parsed.set('commands.json', tree);
    if (adaptation.format === 'nested-argument') {
      commandAdaptation = adaptation;
      log(
        `commands.json: converted ${adaptation.converted} arguments from the nested-argument format (${Object.keys(adaptation.renamed).length} type renames)`,
      );
    }
  }

  const problems = [
    ...validateVersion(parsed.get('version.json'), options.version),
    ...validateRegistries(parsed.get('registries.json')),
    ...validateCommands(parsed.get('commands.json')),
    ...validateBlocks(parsed.get('blocks.json')),
  ];
  if (problems.length > 0) throw new Error(`invalid mcmeta data:\n  ${problems.join('\n  ')}`);

  const readTree = treeReaderOf(options);
  const index =
    readTree === undefined
      ? undefined
      : await readFileIndex({ repository: REPOSITORY, version: options.version, readTree, log });
  if (index === undefined) log(`${FILE_INDEX_NAME} not read (no tree reader)`);

  const source: McmetaSource = {
    repository: REPOSITORY_URL,
    refs,
    files: MCMETA_FILES.map((file) => ({ ...file })),
    fetchedAt: nowIso(),
  };
  if (commandAdaptation !== undefined) {
    source.commands = { adapter: COMMAND_ADAPTER, ...commandAdaptation };
  }
  const versions = await existingVersionsRecord(options.out);
  if (versions !== undefined) source.versions = versions;
  for (const file of MCMETA_FILES) {
    await writeFileAtomic(resolve(options.out, file.name), stringifySorted(parsed.get(file.name)));
  }
  if (index !== undefined) await writeFileIndex(options.out, index);
  await writeFileAtomic(resolve(options.out, 'SOURCE.json'), stringifySorted(source));
  return source;
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: { version: { type: 'string' }, out: { type: 'string' }, only: { type: 'string' } },
    strict: true,
  });
  if (
    values.version === undefined ||
    values.out === undefined ||
    (values.only !== undefined && values.only !== 'files' && values.only !== 'versions')
  ) {
    throw new Error(
      'usage: node tools/sync-mcmeta/index.ts --version <mc-version> --out <dir> [--only files|versions]',
    );
  }
  const out = resolve(values.out);
  const log = (message: string) => console.log(`sync-mcmeta: ${message}`);
  if (values.only === 'versions') {
    const history = await syncPackHistory({ version: values.version, out, log });
    console.log(
      `sync-mcmeta: wrote ${resolve(out, 'versions.json')} (${history.releases.length} releases)`,
    );
    return;
  }
  if (values.only === 'files') {
    const index = await syncFileIndex({ version: values.version, out, log });
    console.log(
      `sync-mcmeta: wrote ${resolve(out, FILE_INDEX_NAME)} (${Object.keys(index.files).length} files)`,
    );
    return;
  }
  const source = await syncMcmeta({
    version: values.version,
    out,
    log,
  });
  console.log(`sync-mcmeta: wrote ${out} (ref ${source.refs.summary})`);
}

const invokedPath = process.argv[1];
if (invokedPath !== undefined && resolve(invokedPath) === fileURLToPath(import.meta.url)) {
  main().catch((error: unknown) => {
    console.error(`sync-mcmeta: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  });
}
