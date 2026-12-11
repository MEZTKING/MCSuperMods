/**
 * **Compare with Minecraft's** (ADR 0150 D7, B1225): Minecraft's file, read from the user's own
 * game when asked, and the user's change side by side in the kind's own view where one takes two
 * subjects (`compare/`), and the two files' text under More options for every file that is text.
 * Nothing read here is kept: the bytes go when the view closes.
 *
 * @packageDocumentation
 */

import { type Project, utf8 } from '@msm/core';
import { useEffect, useState } from 'react';
import type {
  MinecraftChangeRecord,
  MinecraftChangesView,
} from '../../../session/minecraft-changes';
import { MoreOptions } from '../../ui/MoreOptions';
import { type CompareSubject, compareViewsFor } from '../compare';

/** Props of {@link CompareView}. */
export interface CompareViewProps {
  readonly view: MinecraftChangesView;
  readonly record: MinecraftChangeRecord;
  readonly project: Project;
  /** The mod an add-on changes, in words (ADR 0151 D11); Minecraft when absent. */
  readonly base?: string;
}

/**
 * The element holding `record`'s change: by its kind as well when the record names one (ADR 0156
 * D7: a block state and an item definition of one name are two things), else the first of its id.
 */
export function changeElementOf(project: Project, record: MinecraftChangeRecord) {
  const kind = (record as { readonly kind?: string }).kind;
  for (const namespace of project.namespaces) {
    const element = namespace.elements.find(
      (entry) => entry.id === record.element && (kind === undefined || entry.kind === kind),
    );
    if (element !== undefined) return element;
  }
  return undefined;
}

/** The user's side of an element's change: its data as JSON text. */
function elementBytes(project: Project, record: MinecraftChangeRecord): Uint8Array | null {
  const element = changeElementOf(project, record);
  return element === undefined ? null : utf8.encode(JSON.stringify(element.data));
}

/** Reads both sides of `record`. */
async function subjectOf(
  view: MinecraftChangesView,
  record: MinecraftChangeRecord,
  project: Project,
): Promise<CompareSubject> {
  const minecraft = await view.readMinecraft(record.packPath).catch(() => null);
  if (record.asset !== undefined) {
    const picture = record.asset.endsWith('.png');
    const [yours, minecraftMeta, yoursMeta] = await Promise.all([
      view.readAsset(record.asset).catch(() => null),
      picture ? view.readMinecraft(`${record.packPath}.mcmeta`).catch(() => null) : null,
      picture ? view.readAsset(`${record.asset}.mcmeta`).catch(() => null) : null,
    ]);
    return { packPath: record.packPath, minecraft, yours, minecraftMeta, yoursMeta };
  }
  const kindId = changeElementOf(project, record)?.kind;
  return {
    packPath: record.packPath,
    ...(kindId === undefined ? {} : { kindId }),
    minecraft,
    yours: elementBytes(project, record),
  };
}

/** Minecraft's file and the user's side by side. */
export default function CompareView({ view, record, project, base }: CompareViewProps) {
  const owner = base ?? 'Minecraft';
  const [subject, setSubject] = useState<CompareSubject | null>(null);
  // The user's side follows each edit; Minecraft's is read again with it (small, when asked).
  const data = record.element === undefined ? undefined : changeElementOf(project, record)?.data;
  useEffect(() => {
    let live = true;
    void subjectOf(view, record, project).then((next) => {
      if (live) setSubject(next);
    });
    return () => {
      live = false;
    };
  }, [view, record.packPath, record.asset, record.element, data]);
  if (subject === null) {
    return (
      <p className="text-muted text-sm" data-testid="compare-loading">
        Reading {owner}&apos;s own file…
      </p>
    );
  }
  const { sideBySide, text } = compareViewsFor(subject);
  const SideBySide = sideBySide?.component;
  return (
    <section
      aria-label={`Compare with ${owner}'s`}
      className="flex flex-col gap-2"
      data-testid="compare-view"
    >
      {!view.listed && base === undefined && (
        <p className="text-muted text-sm" data-testid="compare-not-set-up">
          Minecraft&apos;s files come from your own Minecraft: set up the Minecraft folder first.
        </p>
      )}
      {SideBySide !== undefined ? (
        <SideBySide subject={subject} />
      ) : (
        <p className="text-muted text-sm" data-testid="compare-as-text-only">
          Both files are shown under More options.
        </p>
      )}
      {text.length > 0 && (
        <MoreOptions storageKey="compare-with-minecraft">
          {text.map((entry) => {
            const Text = entry.component;
            return <Text key={entry.id} subject={subject} />;
          })}
        </MoreOptions>
      )}
    </section>
  );
}
