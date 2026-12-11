/**
 * The add-on's record and Play's field (ADR 0151 D11; B1252), apart from `add-on.ts` so Play
 * (in the first paint) loads only this small chunk, and only for an add-on.
 *
 * @packageDocumentation
 */

import type { Json, Project } from '@msm/core';
import type { PlayAddOn } from '../../../shared/platform';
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

/** What {@link playAddOnOf} reads: a file of the add-on's folder, or `null` when missing. */
export type ReadProjectFile = (path: string) => Promise<Uint8Array | null>;

/**
 * Play's add-on field (D11): the mod's namespaces and where its file comes from: the Modrinth
 * file pinned in the record, or the add-on's copy in `original/` with the SHA-512 it was brought
 * in with (main checks it before installing). A sentence when the copy is missing.
 */
export async function playAddOnOf(
  addOn: AddOn,
  readProject: ReadProjectFile,
): Promise<PlayAddOn | string> {
  const namespaces = [...addOn.namespaces];
  if ('modrinth' in addOn.base)
    return { namespaces, base: { modrinth: { ...addOn.base.modrinth } } };
  const data = await readProject(addOn.base.original).catch(() => null);
  if (data === null) {
    return `Your add-on's copy of ${addOn.name} is missing from its original folder, so Play cannot put ${addOn.name} in.`;
  }
  const fileName = addOn.base.original.slice(addOn.base.original.lastIndexOf('/') + 1);
  return { namespaces, base: { original: { fileName, sha512: addOn.record.sha512, data } } };
}
