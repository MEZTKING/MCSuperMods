/**
 * **Fill it in for me** for **What changed** (ADR 0152 D5): a draft of the changelog from the
 * project's history (ADR 0153): the names and labels of the points since the last "Published"
 * point, then the things added, changed and removed between that point and now, as Markdown
 * grouped Added, Changed and Removed with the things' names. Without history (none kept, none
 * published from, or it cannot be read) the draft compares the things in the mod with the
 * record's list of what the last publish held; without a record, every thing is new.
 *
 * Things are elements; pictures and sounds are not listed (the history's point of now is made
 * from memory, where a picture's bytes are not). `changelogDraft` is pure; `historyChanges`
 * reads main's history and hashes the mod in memory with Web Crypto.
 *
 * @packageDocumentation
 */

import {
  defaultElementName,
  diffPoints,
  type Element,
  type ElementKindRegistry,
  elementBodyBytes,
  type HistoryPoint,
  type PointElementRef,
  type PointFile,
  type Project,
  projectFilesOf,
  summaryOf,
} from '@msm/core';
import type { HistoryPlatform } from '../../../../shared/history';
import { FIRST_POINT_LABEL, NOTHING_CHANGED_LABEL, SAVED_LABEL } from '../../session/history-run';
import { displayNameOf } from '../../session/plain-problems';
import type { PublishRecord } from '../record';

/** Kinds that are the mod's frame, not a thing of it (as the record leaves them out). */
const FRAME: ReadonlySet<string> = new Set(['msm:mod', 'minecraft:pack_mcmeta']);

/** Labels that say nothing a player wants to read. */
const QUIET: ReadonlySet<string> = new Set([FIRST_POINT_LABEL, NOTHING_CHANGED_LABEL, SAVED_LABEL]);

/** The most point labels a draft lists. */
const MAX_LABELS = 20;

/** A thing by id and kind (the kind unknown for a folder no kind owns). */
export interface ChangedThing {
  id: string;
  kind: string | undefined;
}

/** What changed since the last publish, as {@link historyChanges} reads it. */
export interface HistoryChanges {
  /** The names and labels of the points since the published one, oldest first. */
  labels: string[];
  added: ChangedThing[];
  changed: ChangedThing[];
  removed: ChangedThing[];
}

/** What {@link changelogDraft} reads. */
export interface ChangelogInput {
  /** The mod now. */
  project: Project;
  /** Where it was published before. */
  record: PublishRecord;
  /** What the history says, or `null` without history. */
  history: HistoryChanges | null;
}

/** A kind in words: `msm:block` is "block", a list kind "list". */
function kindWords(kind: string): string {
  const path = kind.slice(kind.indexOf(':') + 1);
  return path.startsWith('tag/') ? 'list' : (path.split('/').pop() ?? path).replace(/_/g, ' ');
}

function nameIn(project: Project, thing: ChangedThing): string {
  for (const namespace of project.namespaces) {
    const found = namespace.elements.find(
      (element) =>
        element.id === thing.id && (thing.kind === undefined || element.kind === thing.kind),
    );
    if (found !== undefined) return displayNameOf(found);
  }
  return defaultElementName(thing);
}

function lines(project: Project, things: readonly ChangedThing[]): string[] {
  return things
    .filter((thing) => thing.kind === undefined || !FRAME.has(thing.kind))
    .map((thing) => {
      const name = nameIn(project, thing);
      return thing.kind === undefined ? `- ${name}` : `- ${name} (${kindWords(thing.kind)})`;
    })
    .sort((a, b) => a.localeCompare(b));
}

const key = (thing: ChangedThing): string => `${thing.kind ?? ''} ${thing.id}`;

/** The changes from the record's list of things, without history. */
function fromRecord(project: Project, record: PublishRecord): HistoryChanges {
  const now: ChangedThing[] = project.namespaces
    .flatMap((namespace) => namespace.elements)
    .filter((element: Element) => !FRAME.has(element.kind))
    .map((element) => ({ id: element.id, kind: element.kind }));
  const before = record.modrinth?.things;
  if (before === undefined) return { labels: [], added: now, changed: [], removed: [] };
  const was = new Set(before.map(key));
  const is = new Set(now.map(key));
  return {
    labels: [],
    added: now.filter((thing) => !was.has(key(thing))),
    changed: [],
    removed: before.filter((thing) => !is.has(key(thing))),
  };
}

/** The draft of **What changed**, as Markdown; see the module comment. */
export function changelogDraft(input: ChangelogInput): string {
  const { project, record } = input;
  const changes = input.history ?? fromRecord(project, record);
  const parts: string[] = [];
  const labels = [...new Set(changes.labels.filter((label) => !QUIET.has(label)))];
  if (labels.length > 0) {
    parts.push(
      `### Since the last version\n\n${labels
        .slice(-MAX_LABELS)
        .map((label) => `- ${label}`)
        .join('\n')}`,
    );
  }
  for (const [heading, things] of [
    ['Added', changes.added],
    ['Changed', changes.changed],
    ['Removed', changes.removed],
  ] as const) {
    const listed = lines(project, things);
    if (listed.length > 0) parts.push(`### ${heading}\n\n${listed.join('\n')}`);
  }
  if (parts.length > 0) return `${parts.join('\n\n')}\n`;
  return record.modrinth === undefined
    ? 'The first version.\n'
    : 'Nothing in the mod changed since the last version.\n';
}

async function sha256(bytes: Uint8Array): Promise<string> {
  const digest = new Uint8Array(
    await crypto.subtle.digest('SHA-256', bytes as Uint8Array<ArrayBuffer>),
  );
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

const thingOf = (element: PointElementRef): ChangedThing => ({
  id: element.id,
  kind: element.kind,
});

/**
 * What changed from the newest "Published" point to the mod in memory, or `null` when there is
 * no history, no published point or the history cannot be read (the draft then uses the record).
 */
export async function historyChanges(
  history: Pick<HistoryPlatform, 'list' | 'read'> | undefined,
  project: Project,
  registry: ElementKindRegistry,
): Promise<HistoryChanges | null> {
  if (history === undefined) return null;
  try {
    const list = await history.list();
    if (!list.ok || !list.enabled) return null;
    const published = list.points.find((point) => point.kind === 'published');
    if (published === undefined) return null;
    const read = await history.read({ id: published.id, paths: [] });
    if (!read.ok) return null;
    const base: HistoryPoint = read.point;
    const files: Record<string, PointFile> = {};
    for (const [path, bytes] of projectFilesOf(project, registry)) {
      const file: PointFile = { sha256: await sha256(bytes), size: bytes.byteLength };
      const body = base.files[path] === undefined ? elementBodyBytes(bytes) : undefined;
      if (body !== undefined) file.bodySha256 = await sha256(body);
      files[path] = file;
    }
    const diff = diffPoints(base, { files, project: summaryOf(project) }, registry);
    const labels = list.points
      .filter(
        (point) =>
          point.sequence > published.sequence && point.kind !== 'published' && point.kind !== 'git',
      )
      .reverse()
      .map((point) => point.name ?? point.label);
    return {
      labels,
      added: diff.elements.added.map(thingOf),
      changed: [
        ...diff.elements.changed.map(thingOf),
        ...diff.elements.renamed.map(({ to }) => thingOf(to)),
      ],
      removed: diff.elements.removed.map(thingOf),
    };
  } catch {
    return null;
  }
}
