/**
 * The version and licence written into the mod before a publish (ADR 0152 D5, D6): one change
 * of the `msm:mod` element, applied as one undo step labelled "Set the version for Modrinth", so
 * the jar says the version Modrinth shows. A mod without an `msm:mod` element gets one with the id
 * and name its `fabric.mod.json` already had, so the mod keeps its id.
 *
 * @packageDocumentation
 */

import type { Element, Json, JsonObject, Project, ResourceLocation } from '@msm/core';
import { sanitiseModId } from '@msm/exporters';
import type { ChangeItem } from '../changeset/changeset';
import type { ApplyChangesetResult, ProjectSession } from '../session/project-session';

/** The undo label of the change. */
export const SET_VERSION_LABEL = 'Set the version for Modrinth';

/** The kind of the mod's own settings. */
const MOD_KIND = 'msm:mod';

/** The id the content jar falls back to when nothing else gives one. */
const FALLBACK_MOD_ID = 'msm_mod';

const isObject = (value: Json | undefined): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** The mod's `msm:mod` element, if it has one. */
export function modElementOf(project: Project): Element | undefined {
  for (const namespace of project.namespaces) {
    const found = namespace.elements.find((element) => element.kind === MOD_KIND);
    if (found !== undefined) return found;
  }
  return undefined;
}

/** The first namespace of the mod's own (not `minecraft`). */
function ownNamespace(project: Project): string | undefined {
  return project.namespaces.find((namespace) => namespace.name !== 'minecraft')?.name;
}

/**
 * The mod id the content jar writes into `fabric.mod.json`: the `msm:mod` element's, else the
 * one the exporter makes when there is none (the mod's name, else its first namespace, else
 * `msm_mod`).
 */
export function currentModId(project: Project): string {
  const data = modElementOf(project)?.data;
  if (isObject(data) && typeof data.mod_id === 'string' && data.mod_id !== '') return data.mod_id;
  const namespace = ownNamespace(project);
  return (
    sanitiseModId(project.name) ??
    (namespace === undefined ? undefined : sanitiseModId(namespace)) ??
    FALLBACK_MOD_ID
  );
}

/** The mod's version and licence as its `msm:mod` element holds them. */
export function modFacts(project: Project): { version: string | null; licence: string | null } {
  const data = modElementOf(project)?.data;
  const read = (key: string): string | null =>
    isObject(data) && typeof data[key] === 'string' && data[key] !== '' ? data[key] : null;
  return { version: read('version'), licence: read('licence') };
}

/** What a publish writes into the mod. */
export interface ModElementInput {
  readonly version: string;
  /** The licence id; left as it is when absent. */
  readonly licence?: string;
}

/**
 * The change of the `msm:mod` element that writes `input`, as one changeset item: an update of
 * the element, or a new one (`<namespace>:mod`, with the mod id and name `fabric.mod.json` had).
 * `null` when the element already says the same.
 */
export function modElementChange(project: Project, input: ModElementInput): ChangeItem | null {
  const element = modElementOf(project);
  const base: ChangeItem = {
    itemId: 'publish-mod',
    op: 'update',
    kind: MOD_KIND,
    accepted: true,
    problems: [],
  };
  if (element !== undefined) {
    const before = isObject(element.data) ? element.data : {};
    const after: JsonObject = { ...before, version: input.version };
    if (input.licence !== undefined) after.licence = input.licence;
    if (before.version === after.version && before.licence === after.licence) return null;
    return { ...base, elementId: element.id, before: element.data, after };
  }
  const modId = currentModId(project);
  const name = project.name.trim() === '' ? modId : project.name;
  const after: JsonObject = { mod_id: modId, name, version: input.version };
  if (input.licence !== undefined) after.licence = input.licence;
  const id = `${ownNamespace(project) ?? modId}:mod` as ResourceLocation;
  return { ...base, op: 'create', elementId: id, after };
}

/**
 * Writes the version and licence into the mod as one undo step labelled
 * {@link SET_VERSION_LABEL}; nothing when the mod already says the same.
 */
export async function setVersionForModrinth(
  session: Pick<ProjectSession, 'applyChangeset'>,
  project: Project,
  input: ModElementInput,
): Promise<ApplyChangesetResult | null> {
  const item = modElementChange(project, input);
  return item === null ? null : session.applyChangeset([item], SET_VERSION_LABEL);
}
