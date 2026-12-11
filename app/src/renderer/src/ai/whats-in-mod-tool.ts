/**
 * The AI helper's `whats_in_mod` (ADR 0151 D14, D16; B1255): the page **What this mod does**
 * (`whats-in-mod/model.ts`, B1248) for the open mod, read part by part, with **What runs when**
 * (B1249's graph). The overview gives the mod's name, its one sentence and every part with its
 * count and first names; a part gives its lines in full, each with its name, what it is, the
 * things it opens (id and kind), its sentence and the thing that made it.
 *
 * Names and words only: no line carries a file's bytes, a kept file says only its name and its
 * reason, and the source records give their name, authors, version, link and licence in words,
 * never the file name of the original copy (`original/<file>`). Loaded only when the helper first
 * calls the tool (a lazy chunk). Pure: the function graph comes from the caller
 * (`whats-in-mod-runs.ts` in the window, the live views worker's lane).
 *
 * @packageDocumentation
 */

import type { ElementRef, Project } from '@msm/core';
import { licenceWords } from '../bring-in/licences';
import type { SourceRecord } from '../bring-in/source-record';
import {
  type FunctionGraph,
  functionWords,
  RUNS_GROUP_LABELS,
  type RunsFunction,
  type RunsGroupKey,
  type RunsNode,
  runsTree,
} from '../liveviews/functions/starters';
import type { MinecraftChangesView } from '../session/minecraft-changes';
import {
  type ModGroup,
  type ModLine,
  type WhatsInModModel,
  whatsInModModel,
} from '../whats-in-mod/model';

/** The page's name, as its links say it. */
export const WHATS_IN_MOD_PAGE = 'What this mod does';

/** How many names the overview gives of each part. */
export const WHATS_IN_MOD_FIRST_NAMES = 8;

/** The parts the tool reads, in the page's order (the tool's `part` values). */
export type WhatsInModPartKey =
  | 'adds'
  | 'changes_minecraft'
  | 'other_mods'
  | 'runs'
  | 'recipes'
  | 'drops'
  | 'worldgen'
  | 'pictures'
  | 'sounds'
  | 'words'
  | 'kept'
  | 'credit';

/** Each part's heading, as the page shows it. */
export const WHATS_IN_MOD_PART_LABELS: Readonly<Record<WhatsInModPartKey, string>> = Object.freeze({
  adds: 'Adds',
  changes_minecraft: 'Changes Minecraft’s',
  other_mods: 'Changes for other mods',
  runs: 'What runs when',
  recipes: 'Recipes',
  drops: 'Drops',
  worldgen: 'World generation',
  pictures: 'Pictures',
  sounds: 'Sounds',
  words: 'Words',
  kept: 'Kept as is',
  credit: 'Credit and licence',
});

const PART_ORDER = Object.keys(WHATS_IN_MOD_PART_LABELS) as WhatsInModPartKey[];

/** One line as the tool gives it. */
export interface WhatsInModItem {
  readonly name: string;
  readonly what: string;
  /** The group it is under, for a part of groups (Adds by kind, other mods, world generation). */
  readonly group?: string;
  /** The things it opens, the main one first. */
  readonly opens?: readonly ElementRef[];
  readonly sentence?: string;
  readonly note?: string;
  /** The thing that made it (an expander, such as a rule book), when another thing did. */
  readonly madeBy?: string;
}

/** A function of **What runs when**. */
export interface WhatsInModRunsItem {
  /** What starts it: the group's heading ("Every tick"). */
  readonly group: string;
  readonly function: string;
  readonly name: string;
  /** Why it is in its group, in words. */
  readonly startedBy?: string;
  /** Its first sentence: its own comment, else its first command in words. */
  readonly sentence?: string;
  /** The thing it opens (its own element, or the thing that wrote it). */
  readonly opens?: ElementRef;
  /** The functions it runs or schedules, by id. */
  readonly runs: readonly string[];
  /** It runs itself again through others. */
  readonly loop?: boolean;
}

/** A source record as the tool gives it. */
export interface WhatsInModCredit {
  readonly name: string;
  readonly what: string;
  readonly authors: readonly string[];
  readonly version?: string;
  readonly link?: string;
  readonly licence: string;
  readonly licenceSentence: string;
  readonly broughtIn: string;
}

/** What **What runs when** knows of the mod, or why it does not. */
export type WhatsInModRuns =
  | {
      readonly graph: FunctionGraph;
      /** By function id: the thing a function opens. */
      readonly owners: ReadonlyMap<string, { readonly ref: ElementRef }>;
      /** By function id: its first sentence. */
      readonly sentence: (id: string) => string;
    }
  | { readonly unavailable: string };

/** One part in the overview. */
export interface WhatsInModPartCount {
  readonly part: WhatsInModPartKey;
  readonly label: string;
  readonly count: number;
  readonly first: readonly string[];
}

/** The overview. */
export interface WhatsInModOverview {
  readonly page: string;
  readonly name: string;
  readonly summary: string;
  readonly parts: readonly WhatsInModPartCount[];
  /** Why **What runs when** could not be read, when it could not. */
  readonly runsUnavailable?: string;
}

/** What the tool reads of the window's session. */
export interface WhatsInModSource {
  /** The saved project. */
  readonly project: Project;
  /** The expanded project and its origins; the saved one when it cannot be made. */
  expanded(): Promise<{
    project: Project;
    origins?: ReadonlyMap<string, { readonly elementId: string; readonly elementKind?: string }>;
  }>;
  /** The session's changes to Minecraft, once a pass found any. */
  readonly minecraftChanges?: MinecraftChangesView | undefined;
}

/** The page's model for the open mod, as the page builds it (without Make it editable). */
export async function whatsInModOf(source: WhatsInModSource): Promise<WhatsInModModel> {
  let project = source.project;
  let origins: Awaited<ReturnType<WhatsInModSource['expanded']>>['origins'];
  try {
    const expansion = await source.expanded();
    project = expansion.project;
    origins = expansion.origins;
  } catch {
    // No schemas yet: the saved project as it is, as the page does.
  }
  const changes = source.minecraftChanges;
  return whatsInModModel({
    project,
    saved: source.project,
    ...(origins === undefined ? {} : { origins }),
    ...(changes === undefined
      ? {}
      : { minecraftChanges: changes.records, minecraftListed: changes.listed }),
  });
}

function itemOf(line: ModLine, group?: string): WhatsInModItem {
  return {
    name: line.name,
    what: line.what,
    ...(group === undefined ? {} : { group }),
    ...(line.open.length === 0 ? {} : { opens: line.open.map(({ id, kind }) => ({ id, kind })) }),
    ...(line.sentence === undefined || line.sentence === '' ? {} : { sentence: line.sentence }),
    ...(line.note === undefined ? {} : { note: line.note }),
    ...(line.madeBy === undefined ? {} : { madeBy: line.madeBy }),
  };
}

const grouped = (groups: readonly ModGroup[]): WhatsInModItem[] =>
  groups.flatMap((group) => group.lines.map((line) => itemOf(line, group.label)));

/** A source record in words; never the original copy's file name or its hash. */
export function creditOf(record: SourceRecord): WhatsInModCredit {
  const words = licenceWords(record.licence.id ?? null, {
    name: record.licence.name ?? null,
    author: record.authors[0] ?? null,
  });
  return {
    name: record.name,
    what: record.kind.endsWith('-mod') ? 'Mod' : 'Pack',
    authors: [...record.authors],
    ...(record.version === undefined ? {} : { version: record.version }),
    ...(record.link === undefined ? {} : { link: record.link }),
    licence: words.name,
    licenceSentence: words.sentence,
    broughtIn: record.broughtIn,
  };
}

/**
 * **What runs when** of a graph, what each function opens and its first sentence (the page's
 * `functionSentence`, given by the caller so this module stays free of the page's views).
 */
export function runsOfGraph(
  graph: FunctionGraph,
  owners: ReadonlyMap<string, { readonly ref: ElementRef }>,
  sentenceOf: (fn: RunsFunction | undefined) => string,
): WhatsInModRuns {
  const byId = new Map(graph.functions.map((fn) => [fn.id, fn]));
  return { graph, owners, sentence: (id) => sentenceOf(byId.get(id)) };
}

/** The functions of **What runs when**, each root of each group with what it runs. */
export function runsItems(runs: WhatsInModRuns): WhatsInModRunsItem[] {
  if ('unavailable' in runs) return [];
  const out: WhatsInModRunsItem[] = [];
  const add = (group: RunsGroupKey, node: RunsNode): void => {
    const sentence = runs.sentence(node.id);
    const owner = runs.owners.get(node.id);
    out.push({
      group: RUNS_GROUP_LABELS[group],
      function: node.id,
      name: functionWords(node.id),
      ...(node.cause === undefined ? {} : { startedBy: node.cause }),
      ...(sentence === '' ? {} : { sentence }),
      ...(owner === undefined ? {} : { opens: { id: owner.ref.id, kind: owner.ref.kind } }),
      runs: [...new Set((runs.graph.out[node.id] ?? []).map((edge) => edge.to))],
      ...(node.loop ? { loop: true } : {}),
    });
  };
  for (const group of runsTree(runs.graph, 1)) {
    for (const root of group.roots) add(group.key, root);
  }
  return out;
}

/** The lines of one part. */
export function whatsInModPart(
  model: WhatsInModModel,
  part: WhatsInModPartKey,
  runs: WhatsInModRuns | null,
): readonly (WhatsInModItem | WhatsInModRunsItem | WhatsInModCredit)[] {
  switch (part) {
    case 'adds':
      return grouped(model.adds);
    case 'changes_minecraft':
      return model.changesMinecraft.map((line) => itemOf(line));
    case 'other_mods':
      return grouped(model.otherMods);
    case 'runs':
      return runs === null ? [] : runsItems(runs);
    case 'recipes':
      return model.recipes.map((line) => itemOf(line));
    case 'drops':
      return model.drops.map((line) => itemOf(line));
    case 'worldgen':
      return grouped(model.worldgen);
    case 'pictures':
      return model.pictures.map((line) => itemOf(line));
    case 'sounds':
      return model.sounds.map((line) => itemOf(line));
    case 'words':
      return model.words.map((line) => itemOf(line));
    case 'kept':
      // A kept file's name and reason only: its bytes are never read here.
      return model.kept.map((line) => ({
        name: line.name,
        what: line.what,
        ...(line.sentence === undefined ? {} : { sentence: line.sentence }),
      }));
    case 'credit':
      return model.sources.map(creditOf);
  }
}

const nameOfItem = (item: WhatsInModItem | WhatsInModRunsItem | WhatsInModCredit): string =>
  item.name;

/** Every part with its count and first names; a part with nothing is left out. */
export function whatsInModOverview(
  model: WhatsInModModel,
  runs: WhatsInModRuns | null,
): WhatsInModOverview {
  const parts: WhatsInModPartCount[] = [];
  for (const part of PART_ORDER) {
    const items = whatsInModPart(model, part, runs);
    const count = part === 'adds' ? model.addsCount : items.length;
    if (count === 0) continue;
    parts.push({
      part,
      label: WHATS_IN_MOD_PART_LABELS[part],
      count,
      first: [...new Set(items.map(nameOfItem))].slice(0, WHATS_IN_MOD_FIRST_NAMES),
    });
  }
  return {
    page: WHATS_IN_MOD_PAGE,
    name: model.name,
    summary: model.summary,
    parts,
    ...(runs !== null && 'unavailable' in runs ? { runsUnavailable: runs.unavailable } : {}),
  };
}
