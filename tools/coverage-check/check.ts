/**
 * The coverage check (ADR 0148 D4): for each built-in target, every folder of vanilla's data
 * and resource packs and every data-driven registry, matched to the kind of a built-in plugin
 * that writes it, or to a reason in `reasons.json` saying why none does.
 *
 * What is checked on a target:
 *
 * - **Data folders**: the folders under `data/minecraft/` of the target's vendored file list
 *   (`vendor/mcmeta/files.json`, its listed and left-out paths), with the tag and world
 *   generation folders one level deeper (`tags/item`, `worldgen/biome`) and the world
 *   generation tag folders two (`tags/worldgen/biome`).
 * - **Asset folders**: the folders under `assets/minecraft/` of the same list.
 * - **Registries**: the registries of the vendored `registries.json` that a data pack fills or
 *   names by tag: those with a data folder of their own (a tag registry `tag/x` by `tags/x`),
 *   every registry a tag registry tags, the folders the game loads with the world
 *   (`TargetFacts.dev.worldDataFolders`), and every registry a built-in kind names.
 *
 * A folder is matched by a `minecraft:` kind whose lowered file lies in it (each kind is
 * lowered once with its new-element data on the target, so the folder is the one the kind
 * really writes); a registry by any kind whose `registry` (or id without `minecraft:`) is it.
 * On a target that reads some data paths under other names (`TargetFacts.folders.dataRenamed`,
 * ADR 0158 A4), the lowered paths and the kinds' registries are renamed as the host renames
 * them, so `worldgen/feature`'s kind matches 1.21.11's `worldgen/configured_feature`.
 *
 * Pure but for the file reads of {@link loadTargetInput}; the plugins and targets are passed in.
 *
 * @packageDocumentation
 */

import { readFile } from 'node:fs/promises';
import type { ElementKind, Plugin, TargetFacts } from '@msm/plugin-api';

/** What one entry is: a folder of vanilla's data pack, of its resource pack, or a registry. */
export type EntryType = 'data' | 'assets' | 'registry';

/** Why an entry has no kind. */
export type ReasonKind = 'cut' | 'waits' | 'code-only' | 'covered-by';

/** One line of `reasons.json`. */
export interface Reason {
  /** The entry's key, such as `data/wolf_sound_variant` or `registry/game_event`. */
  entry: string;
  reason: ReasonKind;
  /** The ADR that decided it, such as `0064`; required for `cut`. */
  adr?: string;
  /** For `waits`: what it waits on. For `covered-by`: the kind id or asset route that writes it. */
  on?: string;
  /** One plain sentence. */
  why: string;
}

/** The vendored data of one target the check reads. */
export interface TargetInput {
  facts: TargetFacts;
  /** Every path of `files.json` (`files` keys and `leftOut` patterns). */
  paths: readonly string[];
  /** The registry names of `registries.json`. */
  registries: readonly string[];
}

/** One row of the table. */
export interface Row {
  /** `data/<folder>`, `assets/<folder>` or `registry/<name>`. */
  entry: string;
  type: EntryType;
  target: string;
  /** The kind ids that match it, sorted; empty when none does. */
  kinds: readonly string[];
  /** The reason, when no kind matches and `reasons.json` has a line for it. */
  reason?: Reason;
}

/** The result of the check over every target. */
export interface CoverageResult {
  rows: readonly Row[];
  /** Entries with no kind and no reason, as `<entry> on <target>`. */
  unexplained: readonly string[];
  /** Reasons whose entry exists unmatched on no target (gone, or now matched). */
  stale: readonly string[];
  /** Reasons that break the file's rules (a `cut` without an ADR, a duplicate, an unknown kind). */
  invalid: readonly string[];
}

const PROBE_NAMESPACE = 'msm_coverage_probe';
const REASON_KINDS: readonly ReasonKind[] = ['cut', 'waits', 'code-only', 'covered-by'];

/**
 * The folder key of a path under `data/<ns>/` or `assets/<ns>/`, or `undefined` for a file
 * directly under the namespace. Tag and world generation folders go one level deeper, world
 * generation tags two; the folder names come from the target's facts.
 */
export function folderOf(path: string, facts: TargetFacts): string | undefined {
  const parts = path.split('/');
  const side = parts[0];
  if (side !== 'data' && side !== 'assets') return undefined;
  const rest = parts.slice(2, -1);
  if (rest.length === 0) return undefined;
  if (side === 'assets') return `assets/${rest[0]}`;
  const tags = facts.folders.data.tags;
  const worldgen = facts.folders.data.worldgen;
  let depth = 1;
  if (rest[0] === tags || rest[0] === worldgen) depth = 2;
  if (rest[0] === tags && rest[1] === worldgen) depth = 3;
  if (rest.length < depth) return `data/${rest.join('/')}`;
  return `data/${rest.slice(0, depth).join('/')}`;
}

/** Vanilla's folders on one target, from its file list. */
export function vanillaFolders(input: TargetInput): string[] {
  const folders = new Set<string>();
  for (const raw of input.paths) {
    const path = raw.replace('<namespace>', 'minecraft');
    if (!path.startsWith('data/minecraft/') && !path.startsWith('assets/minecraft/')) continue;
    const folder = folderOf(path, input.facts);
    if (folder !== undefined) folders.add(folder);
  }
  return [...folders].sort();
}

/** The registry a kind names: its `registry`, or its id without `minecraft:`. */
export function kindRegistry(kind: ElementKind): string | undefined {
  if (kind.registry !== undefined) return kind.registry;
  return kind.id.startsWith('minecraft:') ? kind.id.slice('minecraft:'.length) : undefined;
}

/**
 * A data path under `data/<namespace>/` as the target names it (`folders.dataRenamed`): the
 * longest key that is a whole-segment prefix of the path is replaced by its value, as the host
 * moves lowered files. Any other path comes back unchanged.
 */
export function renamedPath(rest: string, facts: TargetFacts): string {
  const renamed = facts.folders.dataRenamed;
  if (renamed === undefined) return rest;
  let best: string | undefined;
  for (const key of Object.keys(renamed)) {
    if (rest !== key && !rest.startsWith(`${key}/`)) continue;
    if (best === undefined || key.length > best.length) best = key;
  }
  if (best === undefined) return rest;
  return `${renamed[best]}${rest.slice(best.length)}`;
}

/** A lowered file's path as the target's game reads it (see {@link renamedPath}). */
function renamedFilePath(path: string, facts: TargetFacts): string {
  const parts = path.split('/');
  if (parts[0] !== 'data' || parts.length < 3) return path;
  return `${parts[0]}/${parts[1]}/${renamedPath(parts.slice(2).join('/'), facts)}`;
}

/**
 * The registry a kind fills on a target: {@link kindRegistry} renamed as the target renames its
 * data folder (`worldgen/feature` is `worldgen/configured_feature` on 1.21.11; a tag registry
 * `tag/x` by its `tags/x` folder).
 */
export function kindRegistryOn(kind: ElementKind, facts: TargetFacts): string | undefined {
  const registry = kindRegistry(kind);
  if (registry === undefined) return undefined;
  if (registry.startsWith('tag/')) {
    const folder = renamedPath(`tags/${registry.slice(4)}`, facts);
    return folder.startsWith('tags/') ? `tag/${folder.slice(5)}` : registry;
  }
  return renamedPath(registry, facts);
}

/** The data folder of a registry name: `tag/x` is `tags/x`; any other is its own name. */
function registryFolder(name: string, facts: TargetFacts): string {
  return name.startsWith('tag/')
    ? `data/${facts.folders.data.tags}/${name.slice(4)}`
    : `data/${name}`;
}

/** The registries the check covers on one target (see the module comment). */
export function checkedRegistries(input: TargetInput, kinds: readonly ElementKind[]): string[] {
  const all = new Set(input.registries);
  const folders = new Set(vanillaFolders(input));
  const out = new Set<string>();
  for (const name of all) {
    if (folders.has(registryFolder(name, input.facts))) out.add(name);
    if (name.startsWith('tag/') && all.has(name.slice(4))) out.add(name.slice(4));
  }
  for (const folder of input.facts.dev?.worldDataFolders ?? [])
    if (all.has(folder)) out.add(folder);
  for (const kind of kinds) {
    const registry = kindRegistryOn(kind, input.facts);
    if (registry !== undefined && all.has(registry)) out.add(registry);
  }
  return [...out].sort();
}

/**
 * The vanilla folders each `minecraft:` kind writes on a target: the kind is lowered once with
 * its new-element data under a probe namespace, and the folder of each file under that
 * namespace is taken, its path renamed as the target renames it. A kind whose lowering refuses
 * the probe writes no folder.
 */
export async function kindFolders(
  kinds: readonly ElementKind[],
  facts: TargetFacts,
): Promise<Map<string, string[]>> {
  const byFolder = new Map<string, string[]>();
  for (const kind of kinds) {
    if (!kind.id.startsWith('minecraft:')) continue;
    let files: readonly { path: string }[] = [];
    try {
      const data = kind.defaultDataFor
        ? await kind.defaultDataFor(facts)
        : structuredClone(kind.defaultData ?? {});
      files = await kind.lower(
        {
          formatVersion: 1,
          id: `${PROBE_NAMESPACE}:probe`,
          kind: kind.id,
          data,
          meta: { createdAt: '2026-01-01T00:00:00.000Z' },
        },
        facts,
      );
    } catch {
      files = [];
    }
    for (const file of files) {
      const parts = file.path.split('/');
      if (parts[1] !== PROBE_NAMESPACE) continue;
      const folder = folderOf(renamedFilePath(file.path, facts), facts);
      if (folder === undefined) continue;
      const list = byFolder.get(folder) ?? [];
      if (!list.includes(kind.id)) list.push(kind.id);
      byFolder.set(folder, list);
    }
  }
  return byFolder;
}

/** The vendored files of a target bundle (`builtInTargets` of `@msm/targets`). */
export interface TargetFiles {
  target: TargetFacts;
  vendored: { mcmetaRegistries: URL };
}

/**
 * Reads one target's file list and registries. `files.json` sits beside `registries.json` in the
 * target's `vendor/mcmeta/` (written by `tools/sync-mcmeta`).
 */
export async function loadTargetInput(bundle: TargetFiles): Promise<TargetInput> {
  const registriesUrl = bundle.vendored.mcmetaRegistries;
  const filesUrl = new URL('files.json', registriesUrl);
  const files = JSON.parse(await readFile(filesUrl, 'utf8')) as {
    files: Record<string, string>;
    leftOut?: string[];
  };
  const registries = JSON.parse(await readFile(registriesUrl, 'utf8')) as Record<string, unknown>;
  return {
    facts: bundle.target,
    paths: [...Object.keys(files.files), ...(files.leftOut ?? [])],
    registries: Object.keys(registries),
  };
}

/** Every element kind of the plugins, in registration order. */
export function allKinds(plugins: readonly Plugin[]): ElementKind[] {
  return plugins.flatMap((plugin) => plugin.contributes.elementKinds ?? []);
}

/** Checks the rules of `reasons.json` itself; returns one line per broken rule. */
export function reasonProblems(reasons: readonly Reason[], kindIds: ReadonlySet<string>): string[] {
  const problems: string[] = [];
  const seen = new Set<string>();
  for (const reason of reasons) {
    if (seen.has(reason.entry)) problems.push(`${reason.entry}: listed twice`);
    seen.add(reason.entry);
    if (!/^(data|assets|registry)\/[a-z0-9_/.-]+$/.test(reason.entry)) {
      problems.push(`${reason.entry}: not a data/, assets/ or registry/ entry`);
    }
    if (!REASON_KINDS.includes(reason.reason)) {
      problems.push(`${reason.entry}: unknown reason ${String(reason.reason)}`);
    }
    if (reason.reason === 'cut' && !/^\d{4}$/.test(reason.adr ?? '')) {
      problems.push(`${reason.entry}: a cut names its ADR (four digits)`);
    }
    if ((reason.reason === 'waits' || reason.reason === 'covered-by') && !reason.on) {
      problems.push(`${reason.entry}: a ${reason.reason} says on what`);
    }
    if (reason.reason === 'covered-by' && reason.on?.includes(':') && !kindIds.has(reason.on)) {
      problems.push(
        `${reason.entry}: covered by ${reason.on}, which no built-in plugin contributes`,
      );
    }
    if (!reason.why || reason.why.trim() === '') problems.push(`${reason.entry}: no why`);
  }
  return problems;
}

/**
 * Runs the check over the targets' inputs with the plugins' kinds and the reasons.
 *
 * @param targets - One input per target, newest first as `builtInTargets` lists them.
 * @param plugins - The built-in plugins.
 * @param reasons - The lines of `reasons.json`.
 */
export async function checkCoverage(
  targets: readonly TargetInput[],
  plugins: readonly Plugin[],
  reasons: readonly Reason[],
): Promise<CoverageResult> {
  const kinds = allKinds(plugins);
  const kindIds = new Set(kinds.map((kind) => kind.id));
  const byEntry = new Map(reasons.map((reason) => [reason.entry, reason]));
  const rows: Row[] = [];
  const unexplained: string[] = [];
  const unmatchedSomewhere = new Set<string>();
  for (const input of targets) {
    const target = input.facts.id;
    const written = await kindFolders(kinds, input.facts);
    const push = (entry: string, type: EntryType, matched: string[]) => {
      const sorted = [...new Set(matched)].sort();
      const row: Row = { entry, type, target, kinds: sorted };
      if (sorted.length === 0) {
        unmatchedSomewhere.add(entry);
        const reason = byEntry.get(entry);
        if (reason === undefined) unexplained.push(`${entry} on ${target}`);
        else row.reason = reason;
      }
      rows.push(row);
    };
    for (const folder of vanillaFolders(input)) {
      push(folder, folder.startsWith('data/') ? 'data' : 'assets', written.get(folder) ?? []);
    }
    for (const registry of checkedRegistries(input, kinds)) {
      push(
        `registry/${registry}`,
        'registry',
        kinds
          .filter((kind) => kindRegistryOn(kind, input.facts) === registry)
          .map((kind) => kind.id),
      );
    }
  }
  const stale = reasons
    .filter((reason) => !unmatchedSomewhere.has(reason.entry))
    .map((reason) => reason.entry);
  return { rows, unexplained, stale, invalid: reasonProblems(reasons, kindIds) };
}

/** Counts the reasons used on each target, by reason kind. */
export function reasonCounts(rows: readonly Row[]): Record<string, Record<ReasonKind, number>> {
  const counts: Record<string, Record<ReasonKind, number>> = {};
  for (const row of rows) {
    if (row.reason === undefined) continue;
    const forTarget = counts[row.target] ?? { cut: 0, waits: 0, 'code-only': 0, 'covered-by': 0 };
    counts[row.target] = forTarget;
    forTarget[row.reason.reason] += 1;
  }
  return counts;
}

/** The table as Markdown: entry, target, and the kinds or the reason. */
export function formatTable(result: CoverageResult): string {
  const lines = ['| Folder or registry | Target | Kind or reason |', '|---|---|---|'];
  for (const row of result.rows) {
    let cell: string;
    if (row.kinds.length > 0) cell = row.kinds.map((id) => `\`${id}\``).join(', ');
    else if (row.reason !== undefined) {
      const { reason, adr, on } = row.reason;
      cell = [reason, on ? `(${on})` : '', adr ? `ADR ${adr}` : ''].filter(Boolean).join(' ');
    } else cell = '**no kind, no reason**';
    lines.push(`| \`${row.entry}\` | ${row.target} | ${cell} |`);
  }
  return lines.join('\n');
}
