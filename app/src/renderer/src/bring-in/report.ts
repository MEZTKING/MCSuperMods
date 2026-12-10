/**
 * **What this pack is made of** (ADR 0151 D4, D5, D6) as a model: the plan's files counted in
 * the picker's groups, what it changes of Minecraft's and of other mods', **Kept as is** and
 * **Left out** with their reasons, the version line, and the plain sentences the review shows
 * (comments not kept, files MSM thinks are wrong, settings Minecraft does not read, older
 * folders renamed, overlays). B1244's review and B1248's page read it. No id or path is in a
 * sentence; the lists keep the paths for **Show the files** under More options. Pure.
 *
 * @packageDocumentation
 */

import { type BringInGroupId, bringInGroupLabel, bringInGroupOrder } from './groups';
import type { BringInPlan, FileOutcome, KeptOutcome } from './map';
import type { KeptReasonId, LeftOutReasonId } from './reasons';
import { madeForWords } from './versions';

/** One group of the files that come in as elements or assets. */
export interface MadeOfGroup {
  readonly id: BringInGroupId;
  readonly label: string;
  readonly count: number;
  /** Of them, how many change one of Minecraft's own files. */
  readonly changesMinecraft: number;
}

/** Files kept or left out for one reason. */
export interface MadeOfReason<Id extends string> {
  readonly id: Id;
  readonly words: string;
  readonly count: number;
  /** Their paths in the pack, sorted. */
  readonly paths: readonly string[];
}

/** The report. */
export interface MadeOfReport {
  /** The version line (D5). */
  readonly versionLine: string;
  /** The groups with something in them, in the report's order. */
  readonly groups: readonly MadeOfGroup[];
  /** Files that come in (elements and assets). */
  readonly comingIn: number;
  /** Files that change one of Minecraft's own (ADR 0150 D8). */
  readonly changesMinecraft: number;
  /** Other mods whose things the pack changes, by namespace, most files first. */
  readonly otherMods: readonly { readonly namespace: string; readonly count: number }[];
  /** **Kept as is**, by reason, most files first. */
  readonly kept: readonly MadeOfReason<KeptReasonId>[];
  readonly keptCount: number;
  /** **Left out**, by reason, most files first. */
  readonly leftOut: readonly MadeOfReason<LeftOutReasonId>[];
  readonly leftOutCount: number;
  /** Files kept because MSM thinks they are wrong (D6), each with **Make it editable**. */
  readonly thinksWrong: number;
  /**
   * Files kept because another file of the pack took their name first in an id space their kind
   * shares (ADR 0156 D8): files of different kinds share names freely, so a pack has none.
   */
  readonly sameName: number;
  /** Files that come in editable with settings Minecraft does not read (D6 amended). */
  readonly unknownSettings: number;
  /** Files read with comments, which are not kept. */
  readonly commentsNotKept: number;
  /** Files with a key written twice (the last one is kept). */
  readonly keysTwice: number;
  /** Structure templates read when first opened. */
  readonly readLater: number;
  /** The plain sentences under the groups, in order. */
  readonly sentences: readonly string[];
}

/** `1 file` or `N files`. */
export function filesWords(count: number): string {
  return count === 1 ? '1 file' : `${count.toLocaleString('en-GB')} files`;
}

/** `single` for one, `plural` for any other count. */
function one(count: number, single: string, plural: string): string {
  return count === 1 ? single : plural;
}

/**
 * Whether a kept file is kept because MSM thinks it is wrong (D6), so it can be made editable. A
 * file kept for its name (`same-name`, ADR 0156 D8) is not: making it editable would clash.
 */
export function isThinksWrong(outcome: KeptOutcome): boolean {
  return (
    outcome.wouldBe !== undefined &&
    outcome.reason.id !== 'same-name' &&
    outcome.reason.id !== 'cannot-read' &&
    outcome.reason.id !== 'not-json'
  );
}

/** Files grouped by their reason's words, most first, then by words. */
function byReason<Id extends string>(
  outcomes: readonly { path: string; reason: { id: Id; words: string } }[],
): MadeOfReason<Id>[] {
  const held = new Map<string, { id: Id; words: string; paths: string[] }>();
  for (const outcome of outcomes) {
    const found = held.get(outcome.reason.words);
    if (found === undefined) {
      held.set(outcome.reason.words, {
        id: outcome.reason.id,
        words: outcome.reason.words,
        paths: [outcome.path],
      });
    } else found.paths.push(outcome.path);
  }
  return [...held.values()]
    .map((entry) => ({ ...entry, count: entry.paths.length, paths: entry.paths.sort() }))
    .sort((a, b) => b.count - a.count || a.words.localeCompare(b.words));
}

/** The version line (D5) from the plan. */
function versionLineOf(plan: BringInPlan, thinksWrong: number, isMod: boolean): string {
  const { target } = plan;
  const on = `Minecraft ${target.mcVersion}`;
  const made = target.madeFor === null ? null : madeForWords(target.madeFor);
  switch (target.why) {
    case 'covers':
      return made === null ? `It comes in on ${on}.` : `Made for ${made}. It comes in on ${on}.`;
    case 'older': {
      const madeFor = made === null ? 'an older Minecraft' : made;
      if (plan.validated && thinksWrong > 0) {
        return `Made for ${madeFor}: ${filesWords(thinksWrong)} may not work on ${target.mcVersion} and ${one(thinksWrong, 'is kept as it is', 'are kept as they are')}.`;
      }
      return `Made for ${madeFor}. It comes in on ${on}${plan.renamed > 0 ? ', its folders renamed for it' : ''}.`;
    }
    case 'newer':
      return `Made for a newer Minecraft than MCSuperMods knows. It comes in on ${on}.`;
    default:
      return isMod
        ? `It comes in on ${on}.`
        : `It does not say which Minecraft it is for. It comes in on ${on}.`;
  }
}

/** **What this pack is made of** for a plan. */
export function madeOfReport(plan: BringInPlan): MadeOfReport {
  const groups = new Map<BringInGroupId, { count: number; changesMinecraft: number }>();
  const otherMods = new Map<string, number>();
  const kept: KeptOutcome[] = [];
  const leftOut: Extract<FileOutcome, { outcome: 'left-out' }>[] = [];
  let comingIn = 0;
  let changesMinecraft = 0;
  let unknownSettings = 0;
  let commentsNotKept = 0;
  let keysTwice = 0;
  let readLater = 0;
  for (const outcome of plan.files) {
    if (outcome.outcome === 'kept') {
      kept.push(outcome);
      continue;
    }
    if (outcome.outcome === 'left-out') {
      leftOut.push(outcome);
      continue;
    }
    comingIn += 1;
    const group = groups.get(outcome.group) ?? { count: 0, changesMinecraft: 0 };
    group.count += 1;
    if (outcome.changes?.of === 'minecraft') {
      group.changesMinecraft += 1;
      changesMinecraft += 1;
    } else if (outcome.changes?.of === 'other-mod') {
      otherMods.set(outcome.changes.namespace, (otherMods.get(outcome.changes.namespace) ?? 0) + 1);
    }
    groups.set(outcome.group, group);
    if (outcome.outcome === 'element') {
      if (outcome.notes?.unknownFields !== undefined) unknownSettings += 1;
      if (outcome.notes?.comments === true) commentsNotKept += 1;
      if ((outcome.notes?.duplicateKeys ?? 0) > 0) keysTwice += 1;
      if (outcome.data === undefined) readLater += 1;
    }
  }
  const thinksWrong = kept.filter(isThinksWrong).length;
  const sameName = kept.filter((outcome) => outcome.reason.id === 'same-name').length;
  const isMod = plan.kind.endsWith('-mod');
  const { target } = plan;
  const sentences: string[] = [];
  if (target.listedFor !== undefined) {
    const says =
      target.madeFor === null ? `Minecraft ${target.mcVersion}` : madeForWords(target.madeFor);
    sentences.push(
      `Listed online for Minecraft ${target.listedFor}, but the pack says it is for ${says}.`,
    );
  }
  if (target.moveTo !== undefined) {
    sentences.push(
      `After it is in, you can move it to Minecraft ${target.moveTo.mcVersion}, the version of your mod.`,
    );
  }
  if (changesMinecraft > 0) {
    sentences.push(`It changes ${filesWords(changesMinecraft)} of Minecraft’s own.`);
  }
  if (otherMods.size > 0) {
    const files = [...otherMods.values()].reduce((sum, count) => sum + count, 0);
    sentences.push(
      otherMods.size === 1
        ? `${filesWords(files)} ${one(files, 'changes', 'change')} things of another mod.`
        : `${filesWords(files)} ${one(files, 'changes', 'change')} things of ${otherMods.size} other mods.`,
    );
  }
  if (plan.renamed > 0) {
    sentences.push(
      `${filesWords(plan.renamed)} ${one(plan.renamed, 'was', 'were')} in folders older versions of Minecraft used, and come in where ${target.mcVersion} reads them.`,
    );
  }
  if (plan.overlays.laidOver.length > 0) {
    sentences.push(
      `It has its own files for Minecraft ${target.mcVersion}: they come in in place of the others.`,
    );
  }
  if (plan.overlays.kept.length > 0) {
    sentences.push(
      'Its files for other versions of Minecraft are kept as they are, so it still works there.',
    );
  }
  if (thinksWrong > 0 && !(target.why === 'older' && plan.validated)) {
    sentences.push(
      one(
        thinksWrong,
        '1 file MCSuperMods thinks is wrong is kept as it is. You can make it editable.',
        `${filesWords(thinksWrong)} MCSuperMods thinks are wrong are kept as they are. You can make each one editable.`,
      ),
    );
  }
  if (unknownSettings > 0) {
    sentences.push(
      one(
        unknownSettings,
        '1 file has settings Minecraft does not read: it comes in editable, with those settings kept as they are.',
        `${filesWords(unknownSettings)} have settings Minecraft does not read: they come in editable, with those settings kept as they are.`,
      ),
    );
  }
  if (commentsNotKept > 0) {
    sentences.push(
      `${filesWords(commentsNotKept)} ${one(commentsNotKept, 'has', 'have')} notes written in ${one(commentsNotKept, 'it', 'them')}, which are not kept.`,
    );
  }
  if (keysTwice > 0) {
    sentences.push(
      `${filesWords(keysTwice)} ${one(keysTwice, 'says', 'say')} one setting twice: the last one is kept, as the game reads it.`,
    );
  }
  return {
    versionLine: versionLineOf(plan, thinksWrong, isMod),
    groups: [...groups]
      .map(([id, group]) => ({ id, label: bringInGroupLabel(id), ...group }))
      .sort((a, b) => bringInGroupOrder(a.id) - bringInGroupOrder(b.id)),
    comingIn,
    changesMinecraft,
    otherMods: [...otherMods]
      .map(([namespace, count]) => ({ namespace, count }))
      .sort((a, b) => b.count - a.count || a.namespace.localeCompare(b.namespace)),
    kept: byReason(kept),
    keptCount: kept.length,
    leftOut: byReason(leftOut),
    leftOutCount: leftOut.length,
    thinksWrong,
    sameName,
    unknownSettings,
    commentsNotKept,
    keysTwice,
    readLater,
    sentences,
  };
}
