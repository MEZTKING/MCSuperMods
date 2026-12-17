/**
 * Makes a target folder from the newest one, or re-pins one (ADR 0136 D11): copy, vendor the
 * new version's data, recompute the derived facts, write the generated change set and its draft,
 * draft the upstream facts and write `VERIFY.md`. Everything is built in a work folder first; a
 * real run then moves the new folder into `packages/targets/`, or copies back only the vendored
 * data, the change set and the drafts of a re-pin. A dry run leaves the work folder where it is,
 * outside the repository.
 *
 * @packageDocumentation
 */

import { cp, mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { additionsText, changeSetText, diffTargets, readTarget } from '../diff-targets/diff.ts';
import { draftText } from '../diff-targets/draft.ts';
import type { TargetChange } from '../diff-targets/types.ts';
import {
  diffVanillaFiles,
  readFileIndex,
  type VanillaFileChanges,
  vanillaFilesCounts,
  vanillaFilesText,
} from '../diff-targets/vanilla-files.ts';
import {
  CLIENT_SEAMS,
  OVERLAY_FILE,
  overlaySource,
  overlayText,
  parseOverlay,
  seamsModule,
  type TargetOverlay,
} from '../sync-runtime-sources/index.ts';
import {
  compareFacts,
  type FactComparison,
  factDiffLines,
  type Json,
  onLine,
  plainFacts,
  readVendored,
  releaseLine,
  targetIdOf,
  VERSION_PATTERN,
} from './derive.ts';
import { draftUpstream, neoforgeKeysOf, propertiesDraft } from './fabric-meta.ts';
import {
  d9Rows,
  featureLine,
  hookSummaries,
  type LeftOut,
  leftOutFacts,
  leftOutHooks,
  OLDER_ADR,
  PLUGIN_API_TARGET,
  pruneLeftOut,
  reachable,
  removeHookBlocks,
  removeMember,
  removeUnused,
  sourceHooks,
  splitIdentity,
} from './older.ts';
import {
  type FetchText,
  javaVersionOf,
  type Manifest,
  readManifest,
  type Syncers,
} from './upstream.ts';
import {
  type ChangeSetSummary,
  factPaths,
  NOT_PARITY_FIXTURES,
  type OverlayState,
  subjectWords,
  verifyText,
} from './verify.ts';

/** Folders never copied: installs and build output. */
const NEVER_COPIED = new Set(['node_modules', 'dist-types', '.turbo']);

/**
 * Files that describe the step from the previous target to this one; a new target starts
 * without them (its own step is drafted in `src/changes/generated.json`).
 */
export const STEP_FILES = [
  'src/migrate.ts',
  'src/removed-ids.ts',
  'src/changes',
  'test/migrate.test.ts',
  'test/removed-ids.test.ts',
  'test/changes.test.ts',
  'VERIFY.md',
  'CHANGES-draft.md',
  'drafts',
];

/** The vanilla files list beside the generated change set (B823). */
export const VANILLA_FILES_LIST = 'src/changes/generated.vanilla-files.json';

/** What a re-pin copies back into the real folder: everything else stays as it was. */
export const REPIN_OUTPUTS = [
  'vendor',
  'src/changes/generated.json',
  'src/changes/generated.additions.json',
  VANILLA_FILES_LIST,
  'CHANGES-draft.md',
  'VERIFY.md',
  'drafts',
];

/** The vanilla noise settings files (`data/<namespace>/worldgen/noise_settings/...`). */
const NOISE_SETTINGS_FILE = /^data\/[^/]+\/worldgen\/noise_settings\//;

/** Every path a vanilla files list names: added, removed, moved (both ends) and changed. */
export function changedPaths(list: VanillaFileChanges): string[] {
  return [
    ...list.added,
    ...list.removed,
    ...Object.keys(list.moved),
    ...Object.values(list.moved),
    ...list.changed,
  ];
}

/**
 * Whether changes and vanilla file paths touch the vanilla noise settings (their format or
 * files) or any block state, which `@msm/terrain` and `@msm/sim` follow (ADR 0136 F11).
 */
export function touchesOf(
  changes: readonly TargetChange[],
  paths: readonly string[],
): { noiseSettings: boolean; blockStates: boolean } {
  return {
    noiseSettings:
      paths.some((p) => NOISE_SETTINGS_FILE.test(p)) ||
      changes.some((c) => `${c.registry ?? ''} ${c.subject}`.includes('noise_settings')),
    blockStates: changes.some((c) => c.area === 'block-states'),
  };
}

/** Loads a target folder's facts (its `src/index.ts` `target`), hooks left out. */
export type LoadFacts = (folder: string) => Promise<Record<string, Json>>;

export const loadFacts: LoadFacts = async (folder) => {
  const module = (await import(pathToFileURL(join(folder, 'src', 'index.ts')).href)) as {
    target?: unknown;
  };
  if (module.target === undefined) throw new Error(`${folder}/src/index.ts exports no target`);
  return plainFacts(module.target);
};

export interface RunOptions {
  /** The repository root (the folder holding `packages/targets/`). */
  root: string;
  /**
   * `new`: make `mc-<line of version>` from `base`; `repin`: refresh `base` to `version`;
   * `older`: make `mc-<version>`, an older target, from `base`, the oldest current target, with
   * the change set from it to `base` written as `base`'s vendored data (ADR 0158 A11).
   */
  mode: 'new' | 'repin' | 'older';
  base: string;
  version: string;
  /** The vanilla-mcdoc commit to vendor; the newest on its default branch when left out. */
  mcdocRef?: string;
  /** Write everything here, outside the repository, and nothing into it. */
  dryRunOut?: string;
  /** The date written into the drafts (`YYYY-MM-DD`); today when left out. */
  date?: string;
  syncers: Syncers;
  fetcher: FetchText;
  loadFacts?: LoadFacts;
  log?: (line: string) => void;
}

export interface RunResult {
  /** Where the target folder now is (in the repository, or the dry run's folder). */
  folder: string;
  id: string;
  facts: FactComparison[];
  /** Facts set in `target.ts` (new targets only) and the ones the tool could not set. */
  applied: string[];
  notApplied: string[];
  /** The paths written, relative to `folder`. */
  written: string[];
  /** `--older`: the facts and hooks left out, and the change set's files in the oldest target. */
  older?: {
    leftOut: LeftOut[];
    deleted: string[];
    /** Relative to the repository; in a dry run, under the dry run's folder instead. */
    changeSetFiles: string[];
  };
}

/** Where the change set from an older target is written, in the oldest current target (A6). */
export const OLDER_CHANGE_SET = {
  changes: 'vendor/changes/generated.json',
  additions: 'vendor/changes/generated.additions.json',
  vanillaFiles: 'vendor/changes/generated.vanilla-files.json',
  draft: 'CHANGES-draft.md',
} as const;

/** A target folder's data version, from its vendored `version.json`. */
async function dataVersionOf(folder: string): Promise<number | undefined> {
  try {
    const v = JSON.parse(
      await readFile(join(folder, 'vendor', 'mcmeta', 'version.json'), 'utf8'),
    ) as { data_version?: unknown };
    return typeof v.data_version === 'number' ? v.data_version : undefined;
  } catch {
    return undefined;
  }
}

/**
 * The oldest current target (not `support: 'older'`) among `packages/targets/mc-*`, by data
 * version; `undefined` when none has vendored data.
 */
export async function oldestCurrentTarget(targets: string): Promise<string | undefined> {
  let best: { id: string; dataVersion: number } | undefined;
  for (const name of (await readdir(targets)).sort()) {
    if (!name.startsWith('mc-')) continue;
    const folder = join(targets, name);
    const dataVersion = await dataVersionOf(folder);
    if (dataVersion === undefined) continue;
    let older = false;
    for (const rel of ['src/identity.ts', 'src/target.ts']) {
      try {
        if (/^\s*support: 'older',/m.test(await readFile(join(folder, rel), 'utf8'))) older = true;
      } catch {
        // Not there.
      }
    }
    if (older) continue;
    if (best === undefined || dataVersion < best.dataVersion) best = { id: name, dataVersion };
  }
  return best?.id;
}

async function exists(path: string): Promise<boolean> {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
}

const posix = (path: string): string => path.split(sep).join('/');

/** Whether `path` is `folder` or inside it. */
export function isInside(path: string, folder: string): boolean {
  const rel = relative(resolve(folder), resolve(path));
  return rel === '' || (!rel.startsWith('..') && !rel.startsWith(sep) && !/^[a-zA-Z]:/.test(rel));
}

/** Copies a target folder, leaving out installs, build output and (for `new`) the step files. */
export async function copyTargetFolder(
  from: string,
  to: string,
  mode: 'new' | 'repin',
): Promise<void> {
  const skipped = mode === 'new' ? new Set(STEP_FILES) : new Set<string>();
  await cp(from, to, {
    recursive: true,
    verbatimSymlinks: true,
    filter: (source) => {
      const rel = posix(relative(from, source));
      if (rel === '') return true;
      if (rel.split('/').some((part) => NEVER_COPIED.has(part))) return false;
      return !skipped.has(rel);
    },
  });
}

/**
 * Replaces the first capture group of the one match of `pattern` with `value`; `undefined` when
 * the pattern matches none or more than one place.
 */
export function replaceOnce(text: string, pattern: RegExp, value: string): string | undefined {
  const flags = [...new Set(`${pattern.flags}gd`)].join('');
  const matches = [...text.matchAll(new RegExp(pattern.source, flags))];
  if (matches.length !== 1) return undefined;
  const span = (matches[0] as RegExpMatchArray & { indices: [number, number][] }).indices[1];
  if (span === undefined) return undefined;
  return text.slice(0, span[0]) + value + text.slice(span[1]);
}

const quote = (value: string): string =>
  `'${value.replaceAll('\\', '\\\\').replaceAll("'", "\\'")}'`;

/** Where each identity fact is written in a `target.ts`, most specific first. */
const LITERALS: readonly { fact: string; patterns: RegExp[]; write: (v: Json) => string }[] = [
  {
    fact: 'id',
    patterns: [/\bconst ID = '([^']*)'/, /^ {2}id: '([^']*)',/m],
    write: (v) => quote(String(v)).slice(1, -1),
  },
  {
    fact: 'mcVersion',
    patterns: [/\bconst MC_VERSION = '([^']*)'/, /^ {2}mcVersion: '([^']*)',/m],
    write: (v) => quote(String(v)).slice(1, -1),
  },
  { fact: 'channel', patterns: [/^ {2}channel: '([^']*)',/m], write: (v) => String(v) },
  { fact: 'mcdocRef', patterns: [/^ {2}mcdocRef: '([^']*)',/m], write: (v) => String(v) },
  { fact: 'mcmetaRef', patterns: [/^ {2}mcmetaRef: '([^']*)',/m], write: (v) => String(v) },
  { fact: 'dataVersion', patterns: [/^ {2}dataVersion: (\d+),/m], write: (v) => String(v) },
  {
    fact: 'packFormats.resource',
    patterns: [/\bresource: (\{ major: \d+, minor: \d+ \})/],
    write: (v) => {
      const f = v as { major: number; minor: number };
      return `{ major: ${f.major}, minor: ${f.minor} }`;
    },
  },
  {
    fact: 'packFormats.data',
    patterns: [/\bdata: (\{ major: \d+, minor: \d+ \})/],
    write: (v) => {
      const f = v as { major: number; minor: number };
      return `{ major: ${f.major}, minor: ${f.minor} }`;
    },
  },
  {
    fact: 'worldgen.noiseSettingsDefaultBlock',
    patterns: [
      /\bconst NOISE_SETTINGS_DEFAULT_BLOCK = (true|false)\b/,
      /^ {4}noiseSettingsDefaultBlock: (true|false),/m,
    ],
    write: (v) => String(v),
  },
];

/** Removes the import lines of the step files and the `changes` and `migrateFrom` members. */
export function removeStepWiring(text: string): { text: string; removed: string[] } {
  const removed: string[] = [];
  let out = text.replace(
    /^import[^;]*?from '\.\/(?:migrate|removed-ids|changes)(?:\/[^']*)?';\r?\n/gm,
    (line) => {
      removed.push(line.trim().replace(/\s+/g, ' '));
      return '';
    },
  );
  for (const name of ['changes', 'migrateFrom']) {
    const lines = out.split('\n');
    const start = lines.findIndex((l) => new RegExp(`^ {2}${name}(,|:)`).test(l));
    if (start < 0) continue;
    let end = start;
    let depth = 0;
    for (let i = start; i < lines.length; i++) {
      const code = (lines[i] as string).replace(/'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"/g, "''");
      for (const ch of code) {
        if ('([{'.includes(ch)) depth++;
        else if (')]}'.includes(ch)) depth--;
      }
      end = i;
      if (depth <= 0 && code.trimEnd().endsWith(',')) break;
    }
    removed.push(`${name} member`);
    lines.splice(start, end - start + 1);
    out = lines.join('\n');
  }
  return { text: out, removed };
}

/** Sets the identity facts and the new target's own lines in a copied `target.ts`. */
export function rewriteTargetSource(
  text: string,
  facts: readonly FactComparison[],
  options: {
    /** The previous target; `undefined` for an older target, which has none (ADR 0158 A1). */
    previous: string | undefined;
    version: string;
    base: string;
    date: string;
    /** An older target's Java, from the version JSON (ADR 0158 A1). */
    java?: number;
  },
): { text: string; applied: string[]; notApplied: string[] } {
  const applied: string[] = [];
  const notApplied: string[] = [];
  let out = text;
  const header =
    options.previous === undefined
      ? `/**\n * Facts for Minecraft Java ${options.version}, an older target (ADR 0158). Drafted by\n * \`tools/new-target --older\` on ${options.date} from ${options.base}: the identity facts are in\n * \`./identity.ts\`; every other value is still ${options.base}'s until \`VERIFY.md\` has been worked\n * through, and the facts ${options.base} measured on its own version are left out (ADR 0158 A1).\n */\n`
      : `/**\n * Facts for Minecraft Java ${releaseLine(options.version)}, pinned to ${options.version}. Drafted by\n * \`tools/new-target\` on ${options.date} from ${options.base}: every value but the identity facts is\n * still ${options.base}'s until \`VERIFY.md\` has been worked through (ADR 0136 D11).\n */\n`;
  if (out.startsWith('/**')) {
    const close = out.indexOf('*/');
    out = header + out.slice(close + 2).replace(/^\r?\n/, '');
  } else out = header + out;
  for (const literal of LITERALS) {
    const fact = facts.find((f) => f.fact === literal.fact);
    if (fact === undefined || fact.after === undefined || fact.after === null) {
      notApplied.push(literal.fact);
      continue;
    }
    const value = literal.write(fact.after);
    const next = literal.patterns
      .map((p) => replaceOnce(out, p, value))
      .find((t) => t !== undefined);
    if (next === undefined) notApplied.push(literal.fact);
    else {
      out = next;
      applied.push(literal.fact);
    }
  }
  if (options.previous === undefined) {
    out = out.replace(/^ {2}previous: '[^']*',\r?\n/m, '');
    applied.push('previous');
  } else {
    const previous = replaceOnce(out, /^ {2}previous: '([^']*)',/m, options.previous);
    if (previous === undefined) notApplied.push('previous');
    else {
      out = previous;
      applied.push('previous');
    }
  }
  if (options.java !== undefined) {
    const java = replaceOnce(out, /^ {2}java: (\d+),/m, String(options.java));
    if (java === undefined) notApplied.push('java');
    else {
      out = java;
      applied.push('java');
    }
  }
  const wiring = removeStepWiring(out);
  return { text: wiring.text, applied, notApplied };
}

/** The new target's `CHANGES.md` until facts are verified. */
export function changesStub(
  id: string,
  version: string,
  base: string,
  date: string,
  older = false,
): string {
  return [
    `# Target ${id} — changes and facts`,
    '',
    `Minecraft Java ${releaseLine(version)}, pinned to \`${version}\`. Made by \`tools/new-target\` on ${date} from \`${base}\`.`,
    '',
    '## Verified facts',
    '',
    `None yet. Work through \`VERIFY.md\`: move each fact here once it has been read on \`${version}\`, with its date and source, as in ${base}'s \`CHANGES.md\`.`,
    '',
    '| Fact | Value | Source |',
    '|---|---|---|',
    '',
    '## Vendored data',
    '',
    '- `vendor/vanilla-mcdoc/symbols.json`: Spyglass symbol export, regenerated by `tools/sync-mcdoc`.',
    '- `vendor/mcmeta/`: `version.json`, `registries.json`, `commands.json`, `blocks.json`, regenerated by `tools/sync-mcmeta`.',
    '- `vendor/worldgen/feature-order.json`: regenerated by `tools/sync-feature-order`.',
    '',
    ...(older
      ? [
          `## What changes from here to ${base}`,
          '',
          `An older target has no \`previous\` (ADR 0158 A1): the change set runs from it to ${base} and is ${base}'s vendored data (\`packages/targets/${base}/vendor/changes/generated.json\`; in words in \`packages/targets/${base}/CHANGES-draft.md\`).`,
          '',
        ]
      : [
          `## What changed from ${base}`,
          '',
          '`src/changes/generated.json` (written by `tools/diff-targets`; in words in `CHANGES-draft.md`).',
          '',
        ]),
  ].join('\n');
}

/** The runtime overlay `tools/sync-runtime-sources` reads for target `id` (`mc-<line>`). */
export function ownOverlay(id: string): string {
  return `engine-mod/src/mc/${id.replace(/^mc-/, '')}/java/dev/mcsupermods/runtime`;
}

/**
 * The new target's record for `tools/sync-runtime-sources` (ADR 0157 F3): the copied folder
 * carries the base's `src/java-project/runtime-overlay.json` and the client seams generated from
 * it. When the repository at `root` already has the new line's runtime overlay with every client
 * seam (in the overlay or in the line's Fabric seams, `engine-mod/src/loader/fabric/mc/<line>/`,
 * B1408) and the base's version-only Mixins, the record is pointed at it and the seams module is
 * written again from it, as the sync writes it; otherwise both stay the base's, byte for byte,
 * and `VERIFY.md` says what to change. `undefined` when the base has no Java generator.
 */
export async function retargetOverlay(
  root: string,
  work: string,
  id: string,
  written: string[],
): Promise<OverlayState | undefined> {
  const recordPath = join(work, OVERLAY_FILE);
  if (!(await exists(recordPath))) return undefined;
  const base = parseOverlay(OVERLAY_FILE, await readFile(recordPath, 'utf8'));
  const own = ownOverlay(id);
  if (base.overlay === own) return { overlay: own, own: true };
  const needed = [...CLIENT_SEAMS, ...base.versionMixins];
  // A seam is in the line's shared overlay or in its Fabric seams (`engine-mod/src/loader/fabric/
  // mc/<line>/`, ADR 0159 D2), where `seamsModule` reads it from: the Java project is Fabric's.
  const present = await Promise.all(
    needed.map((name) => exists(join(root, overlaySource(root, own, name)))),
  );
  if (present.some((p) => !p)) return { overlay: base.overlay, own: false };
  const record: TargetOverlay = { overlay: own, versionMixins: base.versionMixins };
  await write(work, OVERLAY_FILE, overlayText(record), written);
  const module = seamsModule(root, id, record);
  const prefix = `packages/targets/${id}/`;
  if (!module.path.startsWith(prefix)) throw new Error(`unexpected seams path ${module.path}`);
  await write(work, module.path.slice(prefix.length), module.text, written);
  return { overlay: own, own: true };
}

async function write(folder: string, rel: string, text: string, written: string[]): Promise<void> {
  const path = join(folder, rel);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, text);
  written.push(rel);
}

async function listNames(folder: string, keep: (name: string) => boolean): Promise<string[]> {
  try {
    return (await readdir(folder)).filter(keep).sort();
  } catch {
    return [];
  }
}

/** Runs `new` or `repin`; throws on anything that stops it, before the repository is touched. */
export async function runNewTarget(options: RunOptions): Promise<RunResult> {
  const log = options.log ?? (() => {});
  const { root, mode, base, version } = options;
  const date = options.date ?? new Date().toISOString().slice(0, 10);
  if (!VERSION_PATTERN.test(version)) {
    throw new Error(
      `--version must be a release (1.2, 1.2.1) or a test version (1.3-snapshot-4, 1.3-pre-1, 1.3-rc-1), got ${version}`,
    );
  }
  const targets = join(root, 'packages', 'targets');
  const baseFolder = join(targets, base);
  if (!(await exists(join(baseFolder, 'src', 'index.ts')))) {
    throw new Error(`no target folder ${posix(relative(root, baseFolder))}`);
  }
  const making = mode !== 'repin';
  const older = mode === 'older';
  // A patch release (`26.3.1`) is on its line's target and re-pins it (ADR 0136 F16). An older
  // target is named by its whole version (`mc-1.21.11`): its line is final (ADR 0158 A1).
  const lineTarget = mode === 'repin' && onLine(version, base.slice(3)) ? base : undefined;
  const id = lineTarget ?? (older ? `mc-${releaseLine(version)}` : targetIdOf(version));
  if (making && (await exists(join(targets, id)))) {
    throw new Error(`packages/targets/${id} exists: re-pin it with --repin ${id}`);
  }
  if (older) {
    const oldest = await oldestCurrentTarget(targets);
    if (oldest !== base) {
      throw new Error(
        `--older starts from the oldest current target (${oldest ?? 'none found'}), not ${base}`,
      );
    }
  }
  if (mode === 'repin' && id !== base) {
    throw new Error(`${version} is not on ${base}'s line: make ${id} with --from ${base}`);
  }
  if (options.dryRunOut !== undefined && isInside(options.dryRunOut, root)) {
    throw new Error('--out must be outside the repository');
  }
  const scratch =
    options.dryRunOut === undefined
      ? await mkdtemp(join(tmpdir(), 'msm-new-target-'))
      : resolve(options.dryRunOut);
  const work = join(scratch, id);
  if (await exists(work)) throw new Error(`${work} exists: choose an empty --out`);

  try {
    const load = options.loadFacts ?? loadFacts;
    log(`reading ${base}'s facts`);
    const before = await load(baseFolder);
    const baseVersion = String(before.mcVersion ?? '');
    let changesMd = '';
    try {
      changesMd = await readFile(join(baseFolder, 'CHANGES.md'), 'utf8');
    } catch {
      log(`${base} has no CHANGES.md`);
    }
    const oldData = mode === 'repin' ? await readTarget(baseFolder) : undefined;

    log(`copying ${base} to ${work}`);
    await copyTargetFolder(baseFolder, work, making ? 'new' : 'repin');
    const reachedBefore = older
      ? await reachable(join(work, 'src', 'index.ts'), join(work, 'src'))
      : new Set<string>();

    const mcdocRef = options.mcdocRef ?? (await options.syncers.latestMcdocRef(log));
    await options.syncers.mcmeta(version, join(work, 'vendor', 'mcmeta'), log);
    // An older target's pack history is its own, cut at its version (OQ2): the full run keeps
    // the copied record otherwise.
    if (older) await options.syncers.packHistory(version, join(work, 'vendor', 'mcmeta'), log);
    await options.syncers.mcdoc(mcdocRef, join(work, 'vendor', 'vanilla-mcdoc'), log);
    await options.syncers.featureOrder(
      version,
      join(work, 'vendor', 'worldgen', 'feature-order.json'),
      log,
    );

    // A patch release keeps its line's target id.
    const facts = compareFacts(before, await readVendored(work)).map((f) =>
      f.fact === 'id' && lineTarget !== undefined
        ? { ...f, after: lineTarget, state: f.before === lineTarget ? ('same' as const) : f.state }
        : f,
    );
    for (const line of factDiffLines(facts)) log(`fact ${line}`);
    if (older) {
      const own = await dataVersionOf(work);
      const theirs = await dataVersionOf(baseFolder);
      if (own === undefined || theirs === undefined || own >= theirs) {
        throw new Error(
          `${version} (data version ${own ?? '?'}) is not older than ${base} (${theirs ?? '?'}): make a newer target with --from`,
        );
      }
    }

    let manifest: Manifest | undefined;
    try {
      manifest = await readManifest(options.fetcher);
    } catch (error) {
      log(`Mojang's version manifest could not be read: ${(error as Error).message}`);
    }
    let java: number | undefined;
    if (older && manifest !== undefined) {
      try {
        java = await javaVersionOf(manifest, version, options.fetcher);
      } catch (error) {
        log(`${version}'s version JSON could not be read: ${(error as Error).message}`);
      }
    }

    const written: string[] = ['vendor/mcmeta', 'vendor/vanilla-mcdoc', 'vendor/worldgen'];
    let applied: string[] = [];
    let notApplied: string[] = [];
    let overlay: OverlayState | undefined;
    let leftOut: LeftOut[] = [];
    let deleted: string[] = [];
    let neoforgeLeftOut = false;
    if (making) {
      const targetPath = join(work, 'src', 'target.ts');
      const rewritten = rewriteTargetSource(await readFile(targetPath, 'utf8'), facts, {
        previous: older ? undefined : base,
        version,
        base,
        date,
        ...(java === undefined ? {} : { java }),
      });
      applied = rewritten.applied;
      notApplied = rewritten.notApplied;
      if (older && java === undefined) notApplied.push('java');
      let targetText = rewritten.text;
      // NeoForge's pin names the base's version, its installer and its launchers' answers (ADR 0159
      // D1): a new target starts without it and `VERIFY.md` says how to set it. An older target
      // leaves it out with the other measured facts (section 0).
      if (!older && /^ {2}neoforge: /m.test(targetText)) {
        const next = removeMember(targetText, 'neoforge');
        if (next === undefined) notApplied.push('left out: neoforge');
        else {
          targetText = next;
          neoforgeLeftOut = true;
          // The hook and its module go with the channel (plugin API 1.55.0: one is set exactly
          // when the other is).
          const indexPath = join(work, 'src', 'index.ts');
          const indexText = await readFile(indexPath, 'utf8');
          await write(
            work,
            'src/index.ts',
            removeHookBlocks(indexText, ['loadNeoForgeFacts']),
            written,
          );
          await rm(join(work, 'src', 'neoforge-facts.ts'), { force: true });
        }
      }
      if (older) {
        const apiSource = await readFile(join(root, PLUGIN_API_TARGET), 'utf8');
        const indexPath = join(work, 'src', 'index.ts');
        let indexText = await readFile(indexPath, 'utf8');
        const hooks = sourceHooks(indexText, targetText);
        leftOut = [
          ...leftOutFacts(before, apiSource),
          ...(await leftOutHooks(work, hooks, hookSummaries(apiSource))),
        ];
        for (const item of leftOut) {
          const hook = hooks.find((h) => h.name === item.path);
          if (hook?.file === 'src/index.ts') {
            indexText = removeHookBlocks(indexText, [item.path]);
            continue;
          }
          const next = removeMember(targetText, item.path);
          if (next === undefined) notApplied.push(`left out: ${item.path}`);
          else targetText = next;
        }
        targetText = removeUnused(targetText);
        await write(work, 'src/index.ts', removeUnused(indexText), written);
        const split = splitIdentity(
          targetText,
          {
            id,
            mcVersion: version,
            ...Object.fromEntries(
              facts
                .filter((f) => ['channel', 'dataVersion'].includes(f.fact) && f.after != null)
                .map((f) => [f.fact, f.after as Json]),
            ),
            ...(java === undefined ? {} : { java }),
          },
          [
            '/**',
            ` * The identity of Minecraft Java ${version}, an older target (ADR 0158 A2): plain data, the`,
            " * part of the facts the app's first paint holds; `./target.ts` spreads it, so the two never",
            ` * disagree. Drafted by \`tools/new-target --older\` on ${date} from ${base}: \`folders\` is still`,
            ` * ${base}'s until \`VERIFY.md\` has been worked through.`,
            ' */',
          ].join('\n'),
        );
        targetText = split.target;
        await write(work, 'src/identity.ts', split.identity, written);
      }
      await write(work, 'src/target.ts', targetText, written);
      if (older) {
        deleted = await pruneLeftOut(
          work,
          reachedBefore,
          leftOut.map((l) => l.path),
        );
        for (const path of deleted) log(`left out with them: ${path}`);
      }
      overlay = await retargetOverlay(root, work, id, written);
      if (overlay !== undefined) {
        log(
          overlay.own
            ? `java project: client seams from ${overlay.overlay}`
            : `java project: client seams still ${base}'s (${overlay.overlay}); no ${ownOverlay(id)} with every seam yet`,
        );
      }
      const pkgPath = join(work, 'package.json');
      let pkg = (await readFile(pkgPath, 'utf8')).replace(
        `"name": "@msm/target-${base}"`,
        `"name": "@msm/target-${id}"`,
      );
      if (older) {
        // The identity on its own (ADR 0158 A2): what the renderer's build imports statically.
        const json = JSON.parse(pkg) as { exports?: Record<string, unknown> };
        json.exports = {
          ...json.exports,
          './identity': { types: './src/identity.ts', default: './src/identity.ts' },
        };
        pkg = `${JSON.stringify(json, null, 2)}\n`;
      }
      await write(work, 'package.json', pkg, written);
      const indexPath = join(work, 'src', 'index.ts');
      const index = (await readFile(indexPath, 'utf8'))
        .split('\n')
        .map((l) =>
          /^\s*(\/\*\*|\*)/.test(l)
            ? l
                .replaceAll(baseVersion, version)
                .replaceAll(base, id)
                .replaceAll(releaseLine(baseVersion), releaseLine(version))
            : l,
        )
        .join('\n');
      await write(
        work,
        'src/index.ts',
        older && !index.includes("from './identity'")
          ? index.replace(
              "export { target } from './target';",
              "export { identity } from './identity';\nexport { target } from './target';",
            )
          : index,
        written,
      );
      await write(work, 'CHANGES.md', changesStub(id, version, base, date, older), written);
      log(`set in target.ts: ${applied.join(', ') || 'nothing'}`);
      if (notApplied.length > 0) log(`not set (do it by hand): ${notApplied.join(', ')}`);
    }

    const previous =
      mode === 'new'
        ? base
        : older
          ? undefined
          : /^ {2}previous: '([^']*)',/m.exec(
              await readFile(join(work, 'src', 'target.ts'), 'utf8'),
            )?.[1];
    let changeSet: ChangeSetSummary | undefined;
    const newData = await readTarget(work);
    const changeSetFiles: string[] = [];
    const oldestOut = join(scratch, base);
    if (older) {
      // From the older target to the oldest current one (OQ4 found the other way wrong), written
      // as that target's vendored data (A6).
      const baseData = await readTarget(baseFolder);
      const diff = diffTargets(newData, baseData);
      const files: [string, string][] = [
        [OLDER_CHANGE_SET.changes, changeSetText(diff)],
        [OLDER_CHANGE_SET.additions, additionsText(diff)],
        [OLDER_CHANGE_SET.draft, draftText(diff)],
      ];
      const set = diff.changeSet;
      const fromIndex = await readFileIndex(work, newData.version);
      const toIndex = await readFileIndex(baseFolder, baseData.version);
      let vanillaFiles: Record<string, number> | undefined;
      let vanillaPaths: string[] = [];
      if (fromIndex !== undefined && toIndex !== undefined) {
        const list = diffVanillaFiles(set.from, set.to, fromIndex, toIndex);
        vanillaPaths = changedPaths(list);
        files.push([OLDER_CHANGE_SET.vanillaFiles, vanillaFilesText(list)]);
        vanillaFiles = vanillaFilesCounts(list);
      } else
        log('no file index for both targets (vendor/mcmeta/files.json): no vanilla files list');
      const sink: string[] = [];
      for (const [rel, text] of files) {
        await write(oldestOut, rel, text, sink);
        changeSetFiles.push(`packages/targets/${base}/${rel}`);
      }
      changeSet = {
        from: set.from,
        to: set.to,
        changes: set.changes.length,
        manual: set.changes.filter((c) => c.handling === 'manual').length,
        subjects: [...new Set(set.changes.flatMap(subjectWords))].sort(),
        ...(vanillaFiles === undefined ? {} : { vanillaFiles }),
        touches: touchesOf(set.changes, vanillaPaths),
      };
      log(
        `change set ${set.from} to ${set.to}: ${set.changes.length} changes (${changeSet.manual} manual), into ${base}'s vendored data`,
      );
    } else if (previous !== undefined && (await exists(join(targets, previous, 'vendor')))) {
      const previousData = await readTarget(join(targets, previous));
      const diff = diffTargets(previousData, newData);
      await write(work, 'src/changes/generated.json', changeSetText(diff), written);
      await write(work, 'src/changes/generated.additions.json', additionsText(diff), written);
      await write(work, 'CHANGES-draft.md', draftText(diff), written);
      const set = diff.changeSet;
      // The vanilla files list (B823), from both targets' file indexes; an index read for
      // another version (a copied folder not re-synced) counts as none.
      const beforeIndex = await readFileIndex(join(targets, previous), previousData.version);
      const afterIndex = await readFileIndex(work, newData.version);
      let vanillaFiles: Record<string, number> | undefined;
      let vanillaPaths: string[] = [];
      if (beforeIndex !== undefined && afterIndex !== undefined) {
        const list = diffVanillaFiles(set.from, set.to, beforeIndex, afterIndex);
        vanillaPaths = changedPaths(list);
        await write(work, VANILLA_FILES_LIST, vanillaFilesText(list), written);
        vanillaFiles = vanillaFilesCounts(list);
        log(
          `vanilla files ${set.from} to ${set.to}: ${vanillaFiles.added} added, ${vanillaFiles.removed} removed, ${vanillaFiles.moved} moved, ${vanillaFiles.changed} changed`,
        );
      } else if (mode === 'repin' && (await exists(join(baseFolder, VANILLA_FILES_LIST)))) {
        throw new Error(
          `no file index for ${afterIndex === undefined ? version : previousData.version} (vendor/mcmeta/files.json): a re-pin would leave ${VANILLA_FILES_LIST} stale`,
        );
      } else {
        await rm(join(work, VANILLA_FILES_LIST), { force: true });
        log('no file index for both targets (vendor/mcmeta/files.json): no vanilla files list');
      }
      changeSet = {
        from: set.from,
        to: set.to,
        changes: set.changes.length,
        manual: set.changes.filter((c) => c.handling === 'manual').length,
        subjects: [...new Set(set.changes.flatMap(subjectWords))].sort(),
        ...(vanillaFiles === undefined ? {} : { vanillaFiles }),
        touches: touchesOf(set.changes, vanillaPaths),
      };
      log(`change set ${set.from} to ${set.to}: ${set.changes.length} changes`);
    } else log('no previous target folder: no change set');
    if (oldData !== undefined) {
      const since = diffTargets(oldData, newData);
      await write(work, `drafts/since-${oldData.version}.md`, draftText(since), written);
      log(`since ${oldData.version}: ${since.changeSet.changes.length} changes`);
      if (changeSet !== undefined) {
        // What moved since the old pin counts too: a re-pin within a line can change the
        // vanilla noise settings without a format change (B826 section 4).
        const oldIndex = await readFileIndex(baseFolder, oldData.version);
        const newIndex = await readFileIndex(work, newData.version);
        const sincePaths =
          oldIndex === undefined || newIndex === undefined
            ? []
            : changedPaths(diffVanillaFiles(oldData.id, newData.id, oldIndex, newIndex));
        const extra = touchesOf(since.changeSet.changes, sincePaths);
        const touches = changeSet.touches ?? { noiseSettings: false, blockStates: false };
        changeSet.touches = {
          noiseSettings: touches.noiseSettings || extra.noiseSettings,
          blockStates: touches.blockStates || extra.blockStates,
        };
      }
    }

    const loom = older ? ({ loom: 'remap' } as const) : {};
    const upstream = await draftUpstream(version, options.fetcher, manifest, loom);
    // A line with NeoForge facts (a re-pin keeps them) drafts its NeoForge keys from them, so
    // the copied draft still agrees with check 6 (ADR 0159 F11); a new target's are left out.
    let neoforgeFacts: string | undefined;
    try {
      neoforgeFacts = await readFile(join(work, 'src', 'neoforge-facts.ts'), 'utf8');
    } catch {
      neoforgeFacts = undefined;
    }
    await write(
      work,
      'drafts/engine-mod.properties',
      propertiesDraft(upstream, date, id.slice(3), {
        ...loom,
        ...(neoforgeFacts === undefined ? {} : { neoforge: neoforgeKeysOf(neoforgeFacts) }),
      }),
      written,
    );
    let adr = '';
    if (older) {
      try {
        adr = await readFile(join(root, OLDER_ADR), 'utf8');
      } catch {
        log(`${OLDER_ADR} could not be read: the left-out facts carry the plugin API's words only`);
      }
    }
    const rows = d9Rows(adr);

    const tests = await listNames(join(work, 'test'), (n) => n.endsWith('.test.ts'));
    const fixtures = await listNames(
      join(root, 'fixtures'),
      (n) => (n.startsWith('sample-') && !NOT_PARITY_FIXTURES.has(n)) || n.endsWith('-parity'),
    );
    await write(
      work,
      'VERIFY.md',
      verifyText({
        mode,
        id,
        version,
        base: { id: base, version: baseVersion },
        ...(previous === undefined ? {} : { previous }),
        date,
        changesMd,
        facts,
        paths: factPaths(before),
        upstream,
        applied,
        notApplied,
        ...(changeSet === undefined ? {} : { changeSet }),
        ...(overlay === undefined ? {} : { overlay }),
        ...(neoforgeLeftOut ? { neoforgeLeftOut } : {}),
        ...(older
          ? {
              older: {
                oldest: base,
                leftOut: leftOut.map((l) => ({
                  path: l.path,
                  kind: l.kind,
                  reason: l.reason,
                  line: featureLine(l, rows),
                })),
                deleted,
                changeSetFiles,
              },
            }
          : {}),
        tests,
        fixtures,
      }),
      written,
    );

    let folder = work;
    if (options.dryRunOut === undefined) {
      folder = join(targets, id);
      if (making) await cp(work, folder, { recursive: true, verbatimSymlinks: true });
      if (older) await cp(oldestOut, baseFolder, { recursive: true });
      else {
        for (const rel of REPIN_OUTPUTS) {
          const source = join(work, rel);
          if (!(await exists(source))) continue;
          if (rel === 'drafts') await rm(join(folder, rel), { recursive: true, force: true });
          await cp(source, join(folder, rel), { recursive: true });
        }
      }
    }
    log(`${making ? 'made' : 're-pinned'} ${posix(folder)}; read VERIFY.md next`);
    return {
      folder,
      id,
      facts,
      applied,
      notApplied,
      written: [...new Set(written)].sort(),
      ...(older ? { older: { leftOut, deleted, changeSetFiles } } : {}),
    };
  } finally {
    if (options.dryRunOut === undefined) await rm(scratch, { recursive: true, force: true });
  }
}
