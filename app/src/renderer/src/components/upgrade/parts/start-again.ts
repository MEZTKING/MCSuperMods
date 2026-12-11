/**
 * **Start again from the new one** (ADR 0150 D10, B1230): on a move to a newer Minecraft, a change
 * the project makes to one of Minecraft's own files that the newer version changed can start
 * again from Minecraft's newer file. The newer file becomes the change (an element's data, or a
 * picture and its sidecar), and the user's old change is kept by the caller to show beside it;
 * Undo brings it back, as one undo step through `applyChangeset`.
 *
 * Pure: the caller reads Minecraft's newer file from the user's own game (never kept) and the
 * old change's bytes, and applies the result. Only a whole-file change of a file Minecraft
 * changed is offered: a change merged by key (a language, sounds, a tag) holds only the user's
 * lines and has nothing to start again from, and a moved or removed file has no newer one at
 * that place.
 *
 * @packageDocumentation
 */

import { findElement, type Json, type Project, type ResourceLocation, utf8 } from '@msm/core';
import type { ChangeAsset, ChangeItem } from '../../../changeset/changeset';

/** The namespace of Minecraft's own files. */
const MINECRAFT = 'minecraft';

/** What a row starts again: a thing (by id and kind, ADR 0156) or a file of the project. */
export type StartAgainSubject =
  | { readonly elementId: string; readonly kind: string }
  | { readonly asset: { readonly namespace: string; readonly path: string } };

/** A row of the report, as far as starting again needs it. */
export interface StartAgainHit {
  readonly elementId?: string;
  readonly kind?: string;
  readonly asset?: { readonly namespace: string; readonly path: string };
  readonly path: string;
  readonly change: 'added' | 'removed' | 'moved' | 'changed';
  readonly how: 'replaces' | 'adds-to';
}

/** The subject of a row that can start again, or `null` (see the module comment). */
export function startAgainSubject(hit: StartAgainHit): StartAgainSubject | null {
  if (hit.change !== 'changed' || hit.how !== 'replaces') return null;
  if (hit.asset !== undefined) {
    return hit.asset.namespace === MINECRAFT ? { asset: hit.asset } : null;
  }
  if (hit.elementId === undefined || hit.kind === undefined) return null;
  if (!hit.elementId.startsWith(`${MINECRAFT}:`) || !hit.path.endsWith('.json')) return null;
  return { elementId: hit.elementId, kind: hit.kind };
}

/** One Start again, ready for `applyChangeset(items, label, { writes, removes })`. */
export interface StartAgainChange {
  readonly items: ChangeItem[];
  readonly writes: ChangeAsset[];
  readonly removes: { readonly namespace: string; readonly path: string }[];
  readonly label: string;
}

/** Thrown when Minecraft's newer file cannot be used. */
export class StartAgainError extends Error {
  override readonly name = 'StartAgainError';
}

function recorded(project: Project, namespace: string, path: string): boolean {
  return (
    project.namespaces
      .find((entry) => entry.name === namespace)
      ?.assets.some((asset) => asset.path === path) ?? false
  );
}

/** The items that put `bytes` at `assets/<namespace>/<path>` (a write over a recorded file). */
function assetChange(
  project: Project,
  namespace: string,
  path: string,
  bytes: Uint8Array,
): { items: ChangeItem[]; writes: ChangeAsset[] } {
  const asset = { namespace, path, bytes };
  if (recorded(project, namespace, path)) return { items: [], writes: [asset] };
  return {
    items: [
      {
        itemId: `start-again:asset:${namespace}:${path}`,
        op: 'asset',
        asset,
        accepted: true,
        problems: [],
      },
    ],
    writes: [],
  };
}

/**
 * The change that makes Minecraft's newer file the project's change. `newer` is that file; for a
 * picture, `newerSidecar` is Minecraft's newer `.png.mcmeta` (`null` when it has none, so the
 * project's own goes in the same step). `name` names the thing in the undo label.
 *
 * @throws StartAgainError When the thing is gone or the newer file is not JSON for a thing.
 */
export function startAgainChange(
  project: Project,
  subject: StartAgainSubject,
  newer: Uint8Array,
  name: string,
  newerSidecar?: Uint8Array | null,
): StartAgainChange {
  const label = `Start ${name} again from Minecraft's new one`;
  if ('asset' in subject) {
    const { namespace, path } = subject.asset;
    const picture = assetChange(project, namespace, path, newer);
    const items = [...picture.items];
    const writes = [...picture.writes];
    const removes: { namespace: string; path: string }[] = [];
    if (path.endsWith('.png') && newerSidecar !== undefined) {
      const sidecar = `${path}.mcmeta`;
      if (newerSidecar !== null) {
        const meta = assetChange(project, namespace, sidecar, newerSidecar);
        items.push(...meta.items);
        writes.push(...meta.writes);
      } else if (recorded(project, namespace, sidecar)) {
        removes.push({ namespace, path: sidecar });
      }
    }
    return { items, writes, removes, label };
  }
  const element = findElement(project, subject.elementId as ResourceLocation, subject.kind);
  if (element === undefined) throw new StartAgainError(`${name} is no longer in your mod.`);
  let after: Json;
  try {
    after = JSON.parse(utf8.decode(newer)) as Json;
  } catch {
    throw new StartAgainError(`Minecraft's new ${name} could not be read.`);
  }
  return {
    items: [
      {
        itemId: `start-again:${element.kind} ${element.id}`,
        op: 'update',
        elementId: element.id,
        kind: element.kind,
        before: element.data,
        after,
        accepted: true,
        problems: [],
      },
    ],
    writes: [],
    removes: [],
    label,
  };
}

/** The old change's bytes, to show beside the new one: an element's data as its file reads. */
export function oldChangeBytes(project: Project, subject: StartAgainSubject): Uint8Array | null {
  if ('asset' in subject) return null;
  const element = findElement(project, subject.elementId as ResourceLocation, subject.kind);
  return element === undefined ? null : utf8.encode(`${JSON.stringify(element.data, null, 2)}\n`);
}
