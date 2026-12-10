/**
 * Made-up packs and mods for the bring-in tests (ADR 0151): files with MSM's own words, pictures
 * from `makePng`, structure templates MSM's own lowering writes and `pack.mcmeta` formats taken
 * from the targets' facts and pack history, never typed. Each pack is opened the way B1240 opens
 * one, through B1238's `findPackRoot`, `identifyPack` and `readPackMeta`, so the mapping sees
 * exactly the reader's answer. Nothing of anyone else's is used.
 */

import { createElement, type ResourceLocation } from '@msm/core';
import {
  findPackRoot,
  identifyPack,
  isNestedArchivePath,
  type PackEntry,
  readPackMeta,
} from '@msm/interop';
import type { PackFormat, PackHistory, Target, TargetFacts } from '@msm/plugin-api';
import { builtInTargets, defaultTargetId } from '@msm/targets';
import type { MapPackOptions, OpenedPackForMapping } from '../../src/renderer/src/bring-in/map';
import { makePng } from '../helpers/synthetic-jar';
import { KINDS, TARGETS } from '../minecraft-files/fixture';

export { defaultTargetId, KINDS, makePng, TARGETS };

/** The default target (MSM's newest release). */
export const DEFAULT_TARGET = TARGETS.find(
  (target) => target.id === defaultTargetId,
) as TargetFacts;

/** The newest target. */
export const NEWEST_TARGET = TARGETS[0] as TargetFacts;

/** The oldest target. */
export const OLDEST_TARGET = TARGETS[TARGETS.length - 1] as TargetFacts;

/** The newest target's pack history (B1241). */
export async function history(): Promise<PackHistory> {
  const target = builtInTargets[0]?.target as Target;
  const loaded = await target.loadPackHistory?.();
  if (loaded === undefined) throw new Error('The newest target has no pack history.');
  return loaded;
}

/** A made-up file: text, bytes, or a value written as JSON. */
export type MadeUpFile = string | Uint8Array | { readonly json: unknown };

const encoder = new TextEncoder();

function bytesOf(file: MadeUpFile): Uint8Array {
  if (typeof file === 'string') return encoder.encode(file);
  if (file instanceof Uint8Array) return file;
  return encoder.encode(JSON.stringify(file.json, null, 2));
}

/** `pack.mcmeta` saying `min` to `max` (one format when `max` is left out). */
export function packMcmeta(min: PackFormat, max: PackFormat = min, extra: object = {}): MadeUpFile {
  return {
    json: {
      pack: {
        description: 'A pack made up for MCSuperMods tests',
        pack_format: min.major,
        min_format: [min.major, min.minor],
        max_format: [max.major, max.minor],
      },
      ...extra,
    },
  };
}

/** A structure template written by MSM's own lowering of the kind's starting data. */
export async function madeUpStructure(target: TargetFacts = DEFAULT_TARGET): Promise<Uint8Array> {
  const kind = KINDS.find((each) => each.id === 'minecraft:structure_template');
  if (kind === undefined) throw new Error('No structure template kind.');
  const data =
    kind.defaultDataFor !== undefined
      ? await kind.defaultDataFor(target)
      : structuredClone(kind.defaultData ?? {});
  const element = createElement({
    id: 'msm_test:hut' as ResourceLocation,
    kind: kind.id,
    data,
    now: () => '1970-01-01T00:00:00.000Z',
  });
  const [file] = await kind.lower(element, target as Target);
  if (file === undefined || !(file.contents instanceof Uint8Array)) {
    throw new Error('The structure template kind wrote no bytes.');
  }
  return file.contents;
}

/** A pack opened as B1240 opens one, and a reader that counts what it is asked for. */
export interface OpenedMadeUp {
  readonly opened: OpenedPackForMapping;
  readonly read: (path: string) => Promise<Uint8Array>;
  /** The paths read, relative to the root. */
  readonly reads: string[];
}

/** Opens made-up files as a pack (through B1238's root, identity and `pack.mcmeta` readers). */
export function openMadeUp(
  files: Readonly<Record<string, MadeUpFile>>,
  extra: Partial<OpenedPackForMapping> = {},
): OpenedMadeUp {
  const bytes = new Map(Object.entries(files).map(([path, file]) => [path, bytesOf(file)]));
  const entries: PackEntry[] = [...bytes].map(([path, value]) => ({
    path,
    size: value.length,
    nested: isNestedArchivePath(path),
    tooLarge: false,
  }));
  const root = findPackRoot(entries);
  const identity = identifyPack(root.entries.map((entry) => entry.path));
  const metaBytes = bytes.get(`${root.prefix}pack.mcmeta`);
  const metaRead = metaBytes === undefined ? null : readPackMeta(metaBytes);
  const reads: string[] = [];
  return {
    opened: {
      kind: identity.kind,
      hasData: identity.hasData,
      hasAssets: identity.hasAssets,
      meta: metaRead?.ok === true ? metaRead.meta : null,
      entries: root.entries,
      junk: root.junk,
      outside: root.outside,
      ...extra,
    },
    reads,
    read: async (path) => {
      reads.push(path);
      const found = bytes.get(`${root.prefix}${path}`);
      if (found === undefined) throw new Error(`No made-up file ${path}.`);
      return found;
    },
  };
}

/** The mapping's options over every built-in kind and target. */
export async function mapOptions(extra: Partial<MapPackOptions> = {}): Promise<MapPackOptions> {
  return {
    kinds: KINDS,
    targets: TARGETS,
    defaultTargetId,
    history: await history(),
    ...extra,
  };
}

/** A data pack format of an older release than every rename's `since` (from the history). */
export async function olderDataFormat(): Promise<{ format: PackFormat; name: string }> {
  const known = await history();
  const before = known.releases.find((release) =>
    known.renames.every(
      (rename) =>
        release.data.major < rename.since.major ||
        (release.data.major === rename.since.major && release.data.minor < rename.since.minor),
    ),
  );
  if (before === undefined) throw new Error('No release before the renames.');
  return { format: before.data, name: before.name };
}
