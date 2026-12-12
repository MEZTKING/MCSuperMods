/**
 * The add-on's record and Play's field (ADR 0151 D11; B1252), apart from `add-on.ts` so Play
 * (in the first paint) loads only this small chunk, and only for an add-on.
 *
 * @packageDocumentation
 */

import type { Json, Project } from '@msm/core';
import type { PlayAddOn, TestInMinecraftChangedCopy } from '../../../shared/platform';
import {
  readSourceRecord,
  SOURCE_SETTING,
  type SourceBase,
  type SourceRecord,
} from './source-record';

/** The project setting that holds what the add-on changes beyond its source record. */
export const ADD_ON_SETTING = 'msm.addOn';

/** An add-on as its project says it. */
export interface AddOn {
  /** The source record of the mod it changes, with its `base`. */
  readonly record: SourceRecord;
  readonly base: SourceBase;
  /** The mod's name, as the words say it ("This changes Lumen itself"). */
  readonly name: string;
  /** The mod's namespaces: the add-on's files there are its changes to the mod. */
  readonly namespaces: readonly string[];
}

/** Every readable record of `settings['msm.source']` (one record or a list of them). */
function recordsOf(settings: Readonly<Record<string, Json>>): SourceRecord[] {
  const value = settings[SOURCE_SETTING];
  const entries = value === undefined ? [] : Array.isArray(value) ? value : [value];
  return entries.flatMap((entry) => {
    const read = readSourceRecord({ [SOURCE_SETTING]: entry });
    return read.state === 'ok' ? [read.record] : [];
  });
}

function isObject(value: Json | undefined): value is { [key: string]: Json } {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The namespaces of `settings['msm.addOn']`, or `undefined` when they are not a list of names. */
function namespacesOf(value: Json | undefined): string[] | undefined {
  if (!isObject(value) || !Array.isArray(value.namespaces)) return undefined;
  const names = value.namespaces.filter(
    (name): name is string => typeof name === 'string' && /^[a-z0-9_.-]{1,64}$/.test(name),
  );
  return names.length === 0 || names.length !== value.namespaces.length ? undefined : names;
}

/**
 * The add-on a project is, or `undefined` for any other mod: a source record with a `base` (the
 * mod it changes) and `settings['msm.addOn']` naming the mod's namespaces.
 */
export function addOnOf(project: Pick<Project, 'settings'>): AddOn | undefined {
  const record = recordsOf(project.settings).find((each) => each.base !== undefined);
  const namespaces = namespacesOf(project.settings[ADD_ON_SETTING]);
  if (record?.base === undefined || namespaces === undefined) return undefined;
  return { record, base: record.base, name: record.name, namespaces };
}

/**
 * The changed copy Play installs in place of the mod (ADR 0151 R2; B1258, **Play with it**): made
 * afresh at every Play from the add-on as it is then, so an edit since never plays an old copy.
 * A sentence when it cannot be made (Play then stops with it).
 */
export type ChangedCopyMaker = () => Promise<{ fileName: string; data: Uint8Array } | string>;

/**
 * The mod's own file as the add-on's base names it (D11): the Modrinth pin's file, or the copy in
 * `original/`, with the SHA-512 a game's `mods/` finds it by (the pin's for a Modrinth base,
 * B1350; the one brought in for a copy).
 */
export function baseFileOf(addOn: Pick<AddOn, 'base' | 'record'>): {
  fileName: string;
  sha512: string;
} {
  if ('modrinth' in addOn.base) {
    return {
      fileName: addOn.base.modrinth.fileName,
      sha512: addOn.base.modrinth.sha512.toLowerCase(),
    };
  }
  const path = addOn.base.original;
  return { fileName: path.slice(path.lastIndexOf('/') + 1), sha512: addOn.record.sha512 };
}

/** The add-ons that Play with their changed copy this session, by {@link addOnKey}. */
const playWithCopy = new Map<string, ChangedCopyMaker>();
const copyListeners = new Set<() => void>();

/** One add-on's key: the mod it changes (its SHA-512) and its namespaces. */
export const addOnKey = (addOn: Pick<AddOn, 'record' | 'namespaces'>): string =>
  `${addOn.record.sha512} ${addOn.namespaces.join(' ')}`;

/** Play with the add-on's changed copy (a maker), or with the add-on above the mod (`null`). */
export function setPlayWithChangedCopy(
  addOn: Pick<AddOn, 'record' | 'namespaces'>,
  maker: ChangedCopyMaker | null,
): void {
  if (maker === null) playWithCopy.delete(addOnKey(addOn));
  else playWithCopy.set(addOnKey(addOn), maker);
  for (const listener of copyListeners) listener();
}

/** Whether Play puts the add-on's changed copy in. */
export function playsWithChangedCopy(addOn: Pick<AddOn, 'record' | 'namespaces'>): boolean {
  return playWithCopy.has(addOnKey(addOn));
}

/** Calls `listener` when an add-on's choice changes; returns the way to stop. */
export function onPlayWithChangedCopy(listener: () => void): () => void {
  copyListeners.add(listener);
  return () => {
    copyListeners.delete(listener);
  };
}

/** What {@link playAddOnOf} reads: a file of the add-on's folder, or `null` when missing. */
export type ReadProjectFile = (path: string) => Promise<Uint8Array | null>;

/**
 * Play's add-on field (D11): the mod's namespaces and where its file comes from: the Modrinth
 * file pinned in the record, or the add-on's copy in `original/` with the SHA-512 it was brought
 * in with (main checks it before installing), and the changed copy when the add-on plays with
 * it (R2), from either base. A sentence when the copy is missing or the changed copy cannot be made.
 */
export async function playAddOnOf(
  addOn: AddOn,
  readProject: ReadProjectFile,
): Promise<PlayAddOn | string> {
  const namespaces = [...addOn.namespaces];
  let field: PlayAddOn;
  if ('modrinth' in addOn.base) {
    field = { namespaces, base: { modrinth: { ...addOn.base.modrinth } } };
  } else {
    const data = await readProject(addOn.base.original).catch(() => null);
    if (data === null) {
      return `Your add-on's copy of ${addOn.name} is missing from its original folder, so Play cannot put ${addOn.name} in.`;
    }
    const { fileName } = baseFileOf(addOn);
    field = { namespaces, base: { original: { fileName, sha512: addOn.record.sha512, data } } };
  }
  // **Play with it** (B1258): the changed copy in place of the mod, made now, from either base
  // (a Modrinth-pinned one since B1350).
  const maker = playWithCopy.get(addOnKey(addOn));
  if (maker === undefined) return field;
  const copy = await maker();
  return typeof copy === 'string' ? copy : { ...field, changed: copy };
}

/**
 * Test in Minecraft's changed copy (ADR 0151 R2 decision 4; B1349): when the add-on plays with
 * its changed copy, the copy made now by the same maker as Play's, with the mod's own file name
 * it goes in place of; `undefined` for any other mod or an add-on without one.
 *
 * @throws Error With the sentence why, when the copy cannot be made (nothing is installed).
 */
export async function testChangedCopyOf(
  project: Pick<Project, 'settings'>,
): Promise<TestInMinecraftChangedCopy | undefined> {
  const addOn = addOnOf(project);
  const maker = addOn === undefined ? undefined : playWithCopy.get(addOnKey(addOn));
  if (addOn === undefined || maker === undefined) return undefined;
  const copy = await maker();
  if (typeof copy === 'string') throw new Error(copy);
  return { fileName: copy.fileName, data: copy.data, replaces: baseFileOf(addOn).fileName };
}
