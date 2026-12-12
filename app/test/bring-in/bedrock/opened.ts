/**
 * Test only: MSM's own made-up Bedrock packs (B1260's helpers) as `bringIn:open` answers them
 * (B1344): a whole `BringInOpened` with each file's size and kind, and a reader over the files,
 * for the dialog's tests. Nothing of anyone else's.
 */

import type { BedrockAddonFacts } from '@msm/plugin-api';
import type { MadeUpFiles } from '../../../../packages/interop/test/helpers/made-up-packs';
import type { BringInOpened } from '../../../src/shared/bring-in';
import { openedBedrock } from './made-up';

/** A made-up Bedrock pack or add-on opened, and its files' reader. */
export interface OpenedBedrockPack {
  readonly opened: BringInOpened;
  readonly read: (path: string) => Promise<Uint8Array>;
  /** Every file by its path in what was opened. */
  readonly files: ReadonlyMap<string, Uint8Array>;
}

/** Packs by folder (`''` for one pack at the top) opened as main answers them. */
export function openedBedrockPack(
  name: string,
  packs: Readonly<Record<string, MadeUpFiles>>,
  facts: BedrockAddonFacts,
): OpenedBedrockPack {
  // The packs as main names them, from their manifests alone (a list may be made broken).
  const manifests = Object.fromEntries(
    Object.entries(packs).map(([folder, each]) => [
      folder,
      { [facts.paths.manifest]: each[facts.paths.manifest] as string },
    ]),
  );
  const { bedrock } = openedBedrock(manifests, facts);
  const files = new Map<string, Uint8Array>();
  for (const [folder, each] of Object.entries(packs)) {
    for (const [path, value] of Object.entries(each)) {
      files.set(
        `${folder}${path}`,
        typeof value === 'string' ? new TextEncoder().encode(value) : value,
      );
    }
  }
  const entries = [...files]
    .map(([path, bytes]) => ({
      path,
      size: bytes.byteLength,
      kind: 'other' as const,
      nested: false,
      tooLarge: false,
    }))
    .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  const totalBytes = entries.reduce((sum, entry) => sum + entry.size, 0);
  return {
    files,
    read: async (path) => {
      const bytes = files.get(path);
      if (bytes === undefined) throw new Error('Not there.');
      return bytes;
    },
    opened: {
      handle: `made-up-${name.replace(/[^A-Za-z0-9]/g, '')}`,
      name,
      source: 'archive',
      fileBytes: totalBytes,
      sha512: 'a'.repeat(128),
      sha1: 'b'.repeat(40),
      identity: { kind: 'bedrock-pack', hasPackMeta: false, hasData: false, hasAssets: false },
      rootPrefix: '',
      packMeta: null,
      mod: null,
      entries,
      junk: [],
      outside: [],
      totalBytes,
      originalKeepable: true,
      bedrock,
    },
  };
}
