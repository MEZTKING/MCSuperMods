/**
 * The record of where a mod was published (ADR 0152 D10): `settings['msm.publish']`, per site,
 * the Modrinth project's id, slug and title, every version MCSuperMods published with its route,
 * game versions, date and files, and the things the last publish held (for the changelog's draft
 * when there is no history). No token and nothing about the account but the project. Pure: a
 * reader that checks every field and a writer with sorted keys.
 *
 * @packageDocumentation
 */

import type { Json, JsonObject } from '@msm/core';
import type { ModrinthPublishAnswer, PublishPlan, PublishRoute } from '@msm/interop';
import { publishFileDigests } from '../../../shared/publish';

/** The project setting that holds the record. */
export const PUBLISH_SETTING = 'msm.publish';

/** Said when the record cannot be read; the dialog offers **Forget this record** beside it. */
export const BROKEN_RECORD =
  'MCSuperMods cannot read where this mod was published before, so it is not used.';

/** One file of a published version. */
export interface PublishedFile {
  name: string;
  /** 128 lower-case hexadecimal digits. */
  sha512: string;
}

/** One version MCSuperMods published. */
export interface PublishedVersion {
  /** Modrinth's version id. */
  id: string;
  number: string;
  route: PublishRoute;
  gameVersions: string[];
  /** ISO 8601 in UTC. */
  publishedAt: string;
  files: PublishedFile[];
}

/** A thing of the mod, by id and kind (ADR 0156). */
export interface PublishedThing {
  id: string;
  kind: string;
}

/** The mod on Modrinth. */
export interface ModrinthRecord {
  projectId: string;
  slug: string;
  title: string;
  /** Oldest first. */
  versions: PublishedVersion[];
  /** The things the last publish held. */
  things: PublishedThing[];
}

/** The whole record, one member a site. */
export interface PublishRecord {
  modrinth?: ModrinthRecord;
}

/** What {@link readPublishRecord} found. */
export type PublishRecordRead =
  | { state: 'none' }
  | { state: 'ok'; record: PublishRecord }
  | { state: 'invalid'; field: string; reason: string };

const ROUTES: ReadonlySet<string> = new Set([
  'fabric-mod',
  'neoforge-mod',
  'data-pack',
  'resource-pack',
  'paper-plugin',
]);
const ID = /^[A-Za-z0-9]{1,64}$/;
const HEX_512 = /^[0-9a-f]{128}$/;
const ISO_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/;
// biome-ignore lint/suspicious/noControlCharactersInRegex: control characters are what it refuses.
const CONTROL = /[\u0000-\u001f\u007f]/;
/** The most versions and things kept. */
const MAX_LIST = 1000;

class Invalid extends Error {
  readonly field: string;
  readonly reason: string;

  constructor(field: string, reason: string) {
    super(`${field}: ${reason}`);
    this.field = field;
    this.reason = reason;
  }
}

const isObject = (value: Json | undefined): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function text(value: Json | undefined, field: string, max = 256): string {
  if (typeof value !== 'string' || value.trim() === '') throw new Invalid(field, 'is not text');
  if (value.length > max || CONTROL.test(value)) throw new Invalid(field, 'is not plain text');
  return value;
}

function matching(value: Json | undefined, field: string, pattern: RegExp): string {
  const read = text(value, field);
  if (!pattern.test(read)) throw new Invalid(field, 'is not in its form');
  return read;
}

function list<T>(value: Json | undefined, field: string, read: (item: Json, at: string) => T): T[] {
  if (!Array.isArray(value)) throw new Invalid(field, 'is not a list');
  if (value.length > MAX_LIST) throw new Invalid(field, 'is too long');
  return value.map((item, index) => read(item, `${field}[${index}]`));
}

function record(value: Json, field: string): JsonObject {
  if (!isObject(value)) throw new Invalid(field, 'is not an object');
  return value;
}

function readVersion(value: Json, at: string): PublishedVersion {
  const entry = record(value, at);
  const route = text(entry.route, `${at}.route`);
  if (!ROUTES.has(route)) throw new Invalid(`${at}.route`, 'is not a route');
  const publishedAt = matching(entry.publishedAt, `${at}.publishedAt`, ISO_UTC);
  if (Number.isNaN(Date.parse(publishedAt))) {
    throw new Invalid(`${at}.publishedAt`, 'is not a date');
  }
  return {
    id: matching(entry.id, `${at}.id`, ID),
    number: text(entry.number, `${at}.number`, 64),
    route: route as PublishRoute,
    gameVersions: list(entry.gameVersions, `${at}.gameVersions`, (item, where) =>
      text(item, where, 64),
    ),
    publishedAt,
    files: list(entry.files, `${at}.files`, (item, where) => {
      const file = record(item, where);
      return {
        name: text(file.name, `${where}.name`),
        sha512: matching(file.sha512, `${where}.sha512`, HEX_512),
      };
    }),
  };
}

function readModrinth(value: Json): ModrinthRecord {
  const entry = record(value, 'modrinth');
  return {
    projectId: matching(entry.projectId, 'modrinth.projectId', ID),
    slug: text(entry.slug, 'modrinth.slug', 64),
    title: text(entry.title, 'modrinth.title'),
    versions: list(entry.versions, 'modrinth.versions', readVersion),
    things: list(entry.things ?? [], 'modrinth.things', (item, at) => {
      const thing = record(item, at);
      return { id: text(thing.id, `${at}.id`), kind: text(thing.kind, `${at}.kind`) };
    }),
  };
}

function check(value: Json | undefined): PublishRecord {
  const entry = record(value ?? null, PUBLISH_SETTING);
  return entry.modrinth === undefined ? {} : { modrinth: readModrinth(entry.modrinth) };
}

/**
 * Reads the record from a project's settings, checking every field. Members it does not know are
 * ignored (a newer MCSuperMods may add some); a known member with a wrong value makes the whole
 * record `invalid`, said with {@link BROKEN_RECORD}.
 */
export function readPublishRecord(settings: Readonly<Record<string, Json>>): PublishRecordRead {
  const value = settings[PUBLISH_SETTING];
  if (value === undefined) return { state: 'none' };
  try {
    return { state: 'ok', record: check(value) };
  } catch (error) {
    if (error instanceof Invalid) {
      return { state: 'invalid', field: error.field, reason: error.reason };
    }
    throw error;
  }
}

function sorted(value: Json): Json {
  if (Array.isArray(value)) return value.map(sorted);
  if (!isObject(value)) return value;
  const out: JsonObject = {};
  for (const key of Object.keys(value).sort()) {
    const member = value[key];
    if (member !== undefined) out[key] = sorted(member);
  }
  return out;
}

/**
 * The record as JSON with its keys sorted at every level. Throws when a field is wrong, as
 * {@link readPublishRecord} would find it.
 */
export function publishRecordJson(value: PublishRecord): JsonObject {
  const json = sorted(JSON.parse(JSON.stringify(value)) as Json) as JsonObject;
  try {
    check(json);
  } catch (error) {
    if (error instanceof Invalid) {
      throw new Error(`The publish record's ${error.field} ${error.reason}.`);
    }
    throw error;
  }
  return json;
}

/** What one publish adds to the record besides Modrinth's answer. */
export interface RecordPublishInput {
  /** What reached Modrinth (all of it, or up to a stop or a refusal). */
  readonly answer: ModrinthPublishAnswer;
  /** The plan that was sent. */
  readonly plan: PublishPlan;
  /** The project's title and slug as Modrinth shows them (for a project found or made). */
  readonly title: string;
  readonly slug: string;
  /** The things the mod held. */
  readonly things: readonly PublishedThing[];
  /** When it was sent, ISO 8601 in UTC. */
  readonly publishedAt: string;
}

/**
 * The record after a publish (D10): the project, and one version for each version Modrinth made,
 * with the plan's file names and SHA-512s. Nothing changes when no project was made or named.
 */
export async function recordPublish(
  current: PublishRecord,
  input: RecordPublishInput,
): Promise<PublishRecord> {
  const { answer, plan } = input;
  const projectId =
    answer.projectId ?? (plan.project.kind === 'new' ? null : plan.project.projectId);
  if (projectId === null) return current;
  const digests = await publishFileDigests(plan);
  let at = plan.project.kind === 'new' && plan.project.icon !== null ? 1 : 0;
  const filesByRoute = new Map<PublishRoute, PublishedFile[]>();
  for (const version of plan.versions) {
    filesByRoute.set(
      version.route,
      version.files.map((file) => ({ name: file.fileName, sha512: digests[at++] ?? '' })),
    );
  }
  const before = current.modrinth?.projectId === projectId ? current.modrinth : undefined;
  const made: PublishedVersion[] = answer.versions.flatMap((version) => {
    const route = version.route;
    const planned = plan.versions.find((entry) => entry.route === route);
    if (route === null || planned === undefined) return [];
    return [
      {
        id: version.versionId,
        number: version.versionNumber,
        route,
        gameVersions: [...planned.data.gameVersions],
        publishedAt: input.publishedAt,
        files: filesByRoute.get(route) ?? [],
      },
    ];
  });
  return {
    ...current,
    modrinth: {
      projectId,
      slug: answer.slug ?? input.slug,
      title: input.title,
      versions: [...(before?.versions ?? []), ...made].slice(-MAX_LIST),
      things:
        made.length > 0
          ? input.things.map((thing) => ({ id: thing.id, kind: thing.kind }))
          : (before?.things ?? []),
    },
  };
}

/** New settings with the record written; the other settings are kept as they are. */
export function writePublishRecord(
  settings: Readonly<Record<string, Json>>,
  value: PublishRecord,
): Record<string, Json> {
  return { ...settings, [PUBLISH_SETTING]: publishRecordJson(value) };
}

/** New settings without the record (**Forget this record**). */
export function removePublishRecord(
  settings: Readonly<Record<string, Json>>,
): Record<string, Json> {
  const { [PUBLISH_SETTING]: _removed, ...rest } = settings;
  return rest;
}
