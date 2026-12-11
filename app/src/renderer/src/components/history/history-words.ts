/**
 * The timeline's words (ADR 0153 D5; B1278): days and times in the user's locale, each kind's
 * mark, a point's counts, and what changed between two points in names, never ids or hashes.
 *
 * @packageDocumentation
 */

import {
  defaultAssetName,
  defaultElementName,
  type HistoryDiff,
  type HistoryPointKind,
  type PointCounts,
} from '@msm/core';

/** The view's name, as its links, the menu and the palette say it. */
export const HISTORY_TITLE = 'History';

/** The mark beside a point's words, or `null` for a point made on save. */
export function kindMark(kind: HistoryPointKind): string | null {
  switch (kind) {
    case 'named':
      return 'Named';
    case 'before':
      return 'Before a change';
    case 'published':
      return 'Published';
    case 'outside':
      return 'Changed outside';
    case 'git':
      return 'From Git';
    default:
      return null;
  }
}

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

/** "12 things, 3 pictures and 1 sound" (what the mod held at the point). */
export function countsWords(counts: PointCounts): string {
  const parts = [plural(counts.elements, 'thing', 'things')];
  if (counts.pictures > 0) parts.push(plural(counts.pictures, 'picture', 'pictures'));
  if (counts.sounds > 0) parts.push(plural(counts.sounds, 'sound', 'sounds'));
  if (counts.otherAssets > 0) parts.push(plural(counts.otherAssets, 'other file', 'other files'));
  if (parts.length === 1) return parts[0] as string;
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

/** The local day of `date` as a number, for grouping. */
export function dayKey(date: Date): number {
  return date.getFullYear() * 10_000 + (date.getMonth() + 1) * 100 + date.getDate();
}

/** "Today", "Yesterday" or the date in the user's locale ("Monday 7 December 2026"). */
export function dayWords(date: Date, now: Date, locale?: string): string {
  const day = dayKey(date);
  if (day === dayKey(now)) return 'Today';
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (day === dayKey(yesterday)) return 'Yesterday';
  return date.toLocaleDateString(locale, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

/** The time of day in the user's locale ("14:05"). */
export function timeWords(date: Date, locale?: string): string {
  return date.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
}

/** One group of what changed: its heading with the count, and the names. */
export interface ChangeGroup {
  readonly heading: string;
  readonly names: readonly string[];
}

/** What changed from one point to the next, in groups of names (empty when nothing did). */
export function changeGroups(diff: HistoryDiff): ChangeGroup[] {
  const groups: ChangeGroup[] = [];
  const add = (heading: string, names: readonly string[]): void => {
    if (names.length > 0) groups.push({ heading: `${heading} (${names.length})`, names });
  };
  add('Added', diff.elements.added.map(defaultElementName));
  add('Changed', diff.elements.changed.map(defaultElementName));
  add('Removed', diff.elements.removed.map(defaultElementName));
  add(
    'Renamed',
    diff.elements.renamed.map(
      ({ from, to }) => `${defaultElementName(from)} to ${defaultElementName(to)}`,
    ),
  );
  add('Pictures and sounds added', diff.assets.added.map(defaultAssetName));
  add('Pictures and sounds changed', diff.assets.changed.map(defaultAssetName));
  add('Pictures and sounds removed', diff.assets.removed.map(defaultAssetName));
  const mod: string[] = [];
  if (diff.name !== undefined) mod.push(`Renamed to ${diff.name.to}`);
  if (diff.targets !== undefined) mod.push('Minecraft version changed');
  if (diff.namespaces.added.length + diff.namespaces.removed.length > 0) {
    mod.push('Namespaces changed');
  }
  if (
    diff.settings.added.length + diff.settings.removed.length + diff.settings.changed.length >
    0
  ) {
    mod.push('Settings changed');
  }
  if (diff.plugins !== undefined) mod.push('Plugins changed');
  if (mod.length > 0) groups.push({ heading: 'The mod', names: mod });
  return groups;
}
