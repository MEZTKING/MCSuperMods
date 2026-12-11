/**
 * The add-on record (ADR 0155 D9): the four UUIDs and the version kept in the project's
 * `settings['msm.bedrock']`, made at the first export and reused after it, so Bedrock replaces
 * the old add-on rather than listing two. Each export that writes files raises the patch number
 * by one (Bedrock takes a pack only when its version is higher); the user may set the version
 * and make new UUIDs under More options.
 *
 * Owner: B1303.
 */

import type { Json } from '@msm/plugin-api';
import type { BedrockAddonRecord } from './index';

/** The settings key the record is kept under. @experimental */
export const BEDROCK_RECORD_SETTING = 'msm.bedrock';

/** The version of the first export. */
const FIRST_VERSION: readonly [number, number, number] = [1, 0, 0];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

type Uuids = BedrockAddonRecord['uuids'];
const UUID_KEYS = ['behaviour', 'behaviourData', 'resources', 'resourcesModule'] as const;

function isVersion(value: unknown): value is [number, number, number] {
  return (
    Array.isArray(value) &&
    value.length === 3 &&
    value.every((part) => Number.isInteger(part) && part >= 0)
  );
}

/** Whether four UUIDs are well formed and all different. */
export function validUuids(value: unknown): value is Uuids {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const uuids = UUID_KEYS.map((key) => (value as Record<string, unknown>)[key]);
  return (
    uuids.every((uuid) => typeof uuid === 'string' && UUID.test(uuid)) &&
    new Set(uuids).size === UUID_KEYS.length
  );
}

/**
 * Reads the record from the project's settings value; `undefined` when absent or not a record
 * (then the export makes a new one). @experimental
 */
export function readRecord(value: Json | undefined): BedrockAddonRecord | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined;
  const { uuids, version } = value as { uuids?: unknown; version?: unknown };
  if (!validUuids(uuids) || !isVersion(version)) return undefined;
  const pick: Uuids = {
    behaviour: uuids.behaviour,
    behaviourData: uuids.behaviourData,
    resources: uuids.resources,
    resourcesModule: uuids.resourcesModule,
  };
  return { uuids: pick, version: [version[0], version[1], version[2]] };
}

/** The record as the settings value, keys sorted. @experimental */
export function recordJson(record: BedrockAddonRecord): Json {
  return {
    uuids: {
      behaviour: record.uuids.behaviour,
      behaviourData: record.uuids.behaviourData,
      resources: record.uuids.resources,
      resourcesModule: record.uuids.resourcesModule,
    },
    version: [...record.version],
  };
}

/** Four new random version 4 UUIDs. */
export function newUuids(): Uuids {
  const make = (): string => globalThis.crypto.randomUUID();
  return { behaviour: make(), behaviourData: make(), resources: make(), resourcesModule: make() };
}

/** What may change the record of this export. */
export interface RecordChoice {
  /** The record of the earlier export, if any. */
  previous?: BedrockAddonRecord;
  /** Make new UUIDs (**New UUIDs**). */
  renew?: boolean;
  /** UUIDs to use when new ones are made (the host's, so the card and the export agree). */
  uuids?: Uuids;
  /** The version the user set; otherwise the previous one's patch goes up by one. */
  version?: readonly [number, number, number];
}

/**
 * The record this export writes: the earlier one with its patch raised by one, or a new one at
 * version 1.0.0; the user's version and **New UUIDs** win. @experimental
 */
export function nextRecord(choice: RecordChoice): BedrockAddonRecord {
  const { previous } = choice;
  const uuids =
    previous !== undefined && choice.renew !== true
      ? previous.uuids
      : choice.uuids !== undefined && validUuids(choice.uuids)
        ? choice.uuids
        : newUuids();
  const version: readonly [number, number, number] =
    choice.version !== undefined && isVersion(choice.version)
      ? choice.version
      : previous === undefined
        ? FIRST_VERSION
        : [previous.version[0], previous.version[1], previous.version[2] + 1];
  return { uuids: { ...uuids }, version: [version[0], version[1], version[2]] };
}
