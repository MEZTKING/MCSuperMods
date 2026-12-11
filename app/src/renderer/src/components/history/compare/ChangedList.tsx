/**
 * What changed between the two sides of **Compare** (ADR 0153 D7; B1280): the things added,
 * removed, renamed and changed, grouped as the element list groups them, then the pictures and
 * sounds, then the mod's own changes, in words with counts, never ids or hashes. Each entry
 * opens its pair (`pairs.tsx`); one pair is open at a time.
 *
 * Test ids: `history-compare-list`, `history-compare-group` (with `data-group`),
 * `history-compare-thing` (with `data-change`), `history-compare-open-<key>`,
 * `history-compare-mod`.
 *
 * @packageDocumentation
 */

import {
  defaultAssetName,
  defaultElementName,
  type HistoryDiff,
  type PointAssetRef,
  type PointElementRef,
} from '@msm/core';
import type { ReactNode } from 'react';
import { groupLabel, groupOf } from '../../ElementSidebar';
import { usePair } from '../../upgrade/before-after/sides';
import { changeGroups } from '../history-words';

/** How a thing differs between the sides. */
export type Change = 'added' | 'removed' | 'changed' | 'renamed';

/** One changed thing or file. */
export type ChangedEntry =
  | {
      readonly type: 'thing';
      readonly key: string;
      readonly change: Change;
      readonly name: string;
      /** The thing on the older side (absent when added). */
      readonly before?: PointElementRef;
      /** The thing on the newer side (absent when removed). */
      readonly after?: PointElementRef;
    }
  | {
      readonly type: 'file';
      readonly key: string;
      readonly change: Exclude<Change, 'renamed'>;
      readonly name: string;
      readonly asset: PointAssetRef;
    };

/** One group of the list. */
export interface ChangedGroup {
  /** The element list's group key, or `files` for pictures and sounds. */
  readonly group: string;
  readonly heading: string;
  readonly entries: readonly ChangedEntry[];
}

/** The heading of the pictures and sounds. */
export const FILES_HEADING = 'Pictures and sounds';

const CHANGE_ORDER: Readonly<Record<Change, number>> = {
  changed: 0,
  added: 1,
  renamed: 2,
  removed: 3,
};

/** The groups of what changed, in the element list's words; pictures and sounds last. */
export function changedGroups(diff: HistoryDiff): ChangedGroup[] {
  const groups = new Map<string, ChangedEntry[]>();
  const put = (group: string, entry: ChangedEntry): void => {
    const list = groups.get(group);
    if (list === undefined) groups.set(group, [entry]);
    else list.push(entry);
  };
  const thing = (change: Change, before?: PointElementRef, after?: PointElementRef): void => {
    const ref = (after ?? before) as PointElementRef;
    put(groupOf(ref.kind ?? ''), {
      type: 'thing',
      key: `${before?.path ?? ''}>${after?.path ?? ''}`,
      change,
      name:
        change === 'renamed'
          ? `${defaultElementName(before as PointElementRef)} to ${defaultElementName(ref)}`
          : defaultElementName(ref),
      ...(before === undefined ? {} : { before }),
      ...(after === undefined ? {} : { after }),
    });
  };
  for (const ref of diff.elements.changed) thing('changed', ref, ref);
  for (const ref of diff.elements.added) thing('added', undefined, ref);
  for (const { from, to } of diff.elements.renamed) thing('renamed', from, to);
  for (const ref of diff.elements.removed) thing('removed', ref);
  const out: ChangedGroup[] = [...groups.entries()]
    .map(([group, entries]) => ({ group, heading: groupLabel(group), entries }))
    .sort((a, b) => a.heading.localeCompare(b.heading));
  const files: ChangedEntry[] = [];
  for (const change of ['changed', 'added', 'removed'] as const) {
    for (const asset of diff.assets[change]) {
      files.push({
        type: 'file',
        key: asset.path,
        change,
        name: defaultAssetName(asset),
        asset,
      });
    }
  }
  if (files.length > 0) out.push({ group: 'files', heading: FILES_HEADING, entries: files });
  for (const group of out) {
    (group.entries as ChangedEntry[]).sort(
      (a, b) => CHANGE_ORDER[a.change] - CHANGE_ORDER[b.change] || a.name.localeCompare(b.name),
    );
  }
  return out;
}

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

/** "3 things changed, 1 added and 1 removed; 2 pictures or sounds" for the list's head. */
export function countWords(groups: readonly ChangedGroup[]): string {
  const counts: Record<Change, number> = { changed: 0, added: 0, renamed: 0, removed: 0 };
  let files = 0;
  for (const group of groups) {
    for (const entry of group.entries) {
      if (entry.type === 'file') files += 1;
      else counts[entry.change] += 1;
    }
  }
  const things = counts.changed + counts.added + counts.renamed + counts.removed;
  const parts: string[] = [];
  if (counts.changed > 0) parts.push(`${counts.changed} changed`);
  if (counts.added > 0) parts.push(`${counts.added} added`);
  if (counts.renamed > 0) parts.push(`${counts.renamed} renamed`);
  if (counts.removed > 0) parts.push(`${counts.removed} removed`);
  const words: string[] = [];
  if (things > 0) {
    const list =
      parts.length === 1
        ? (parts[0] as string)
        : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
    words.push(`${plural(things, 'thing', 'things')}: ${list}`);
  }
  if (files > 0) words.push(plural(files, 'picture or sound', 'pictures or sounds'));
  return words.join('; ');
}

const CHANGE_WORDS: Readonly<Record<Change, string>> = {
  changed: 'Changed',
  added: 'Added',
  renamed: 'Renamed',
  removed: 'Removed',
};

function Entry(props: {
  entry: ChangedEntry;
  pairKey: string;
  renderPair(entry: ChangedEntry): ReactNode;
}) {
  const { entry } = props;
  const [open, setOpen] = usePair(props.pairKey);
  return (
    <li
      className="flex flex-col gap-1.5"
      data-testid="history-compare-thing"
      data-change={entry.change}
    >
      <button
        type="button"
        className="flex cursor-pointer items-baseline gap-2 rounded px-1.5 py-0.5 text-left text-sm hover:bg-bg"
        aria-expanded={open}
        data-testid={`history-compare-open-${entry.key}`}
        onClick={() => setOpen(!open)}
      >
        <span className="text-muted text-xs">{CHANGE_WORDS[entry.change]}</span>
        <span>{entry.name}</span>
      </button>
      {open && props.renderPair(entry)}
    </li>
  );
}

/** Props of {@link ChangedList}. */
export interface ChangedListProps {
  readonly diff: HistoryDiff;
  /** Names the open compare, so its pairs' keys are its own. */
  readonly compareKey: string;
  /** Draws an entry's pair. */
  renderPair(entry: ChangedEntry): ReactNode;
}

/** The list; see the module comment. */
export function ChangedList(props: ChangedListProps) {
  const groups = changedGroups(props.diff);
  const mod = changeGroups(props.diff).find((group) => group.heading === 'The mod');
  return (
    <div className="flex flex-col gap-3" data-testid="history-compare-list">
      {groups.map((group) => (
        <section
          key={group.group}
          className="flex flex-col gap-1"
          data-testid="history-compare-group"
          data-group={group.group}
        >
          <h4 className="font-semibold text-muted text-sm">
            {`${group.heading} (${group.entries.length})`}
          </h4>
          <ul className="flex flex-col gap-1">
            {group.entries.map((entry) => (
              <Entry
                key={entry.key}
                entry={entry}
                pairKey={`history:${props.compareKey}:${entry.key}`}
                renderPair={props.renderPair}
              />
            ))}
          </ul>
        </section>
      ))}
      {mod !== undefined && (
        <p className="text-sm" data-testid="history-compare-mod">
          <span className="font-medium">The mod:</span> {mod.names.join(', ')}
        </p>
      )}
    </div>
  );
}
