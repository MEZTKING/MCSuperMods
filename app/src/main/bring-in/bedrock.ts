/**
 * Bedrock packs in the bring-in process (ADR 0151 R4, B1260): the add-on facts loaded once (the
 * shared part, the same bytes in every built-in target, ADR 0155 D16), a Bedrock pack or add-on
 * opened with `@msm/interop`'s reader (a `.mcpack` inside opened one level deep, inside D2's
 * limits), its packs named for the window, and a TGA picture turned into a PNG as it is copied
 * into the new mod (its bytes never cross to the window).
 *
 * Pure code and Node, like the rest of the jobs: no `electron`, no `platform/` module.
 *
 * @packageDocumentation
 */

import {
  archiveNestedReader,
  findPackRoot,
  folderNestedReader,
  type NestedArchiveReader,
  type OpenedPack,
  openBedrockPacks,
  type PackArchive,
  type PackFolder,
  type PackFolderReader,
  type RangeReader,
  readTga,
  TgaError,
} from '@msm/interop';
import type { BedrockAddonFacts } from '@msm/plugin-api';
import type { BringInBedrock } from '../../shared/bring-in';
import { encodePng } from '../ai-pictures/png';

let loaded: Promise<BedrockAddonFacts | null> | null = null;

/**
 * The add-on facts a reader needs, from the first built-in target that gives them with their
 * reading part (every target's shared part is the same file); `null` when none does. Loaded on
 * first use, once.
 */
export function bedrockReadingFacts(): Promise<BedrockAddonFacts | null> {
  loaded ??= (async () => {
    const { builtInTargets } = await import('@msm/targets');
    for (const bundle of builtInTargets) {
      const facts = await bundle.target.loadBedrockAddonFacts?.();
      if (facts?.reading !== undefined) return facts;
    }
    return null;
  })().catch(() => null);
  return loaded;
}

/** How the nested `.mcpack` files of what was opened are read. */
export function nestedReaderOf(
  pack: OpenedPack,
  archive: { read: RangeReader } | null,
  folders: PackFolderReader,
): NestedArchiveReader {
  return archive !== null
    ? archiveNestedReader(archive.read, pack as PackArchive)
    : folderNestedReader(folders, pack as PackFolder);
}

/** A Bedrock pack or add-on opened: every file, where its root is, and its packs. */
export interface OpenedBedrock {
  pack: OpenedPack;
  /** The folder every pack is in (`''` or `<folder>/`), as `findPackRoot` gives it. */
  prefix: string;
  bedrock: BringInBedrock;
}

/**
 * Opens the Bedrock packs of what was opened.
 *
 * @returns The packs, or `null` when there is none.
 * @throws PackReadError When an add-on's packs together are over D2's limits.
 */
export async function openBedrock(
  pack: OpenedPack,
  facts: BedrockAddonFacts,
  readNested: NestedArchiveReader,
): Promise<OpenedBedrock | null> {
  const found = await openBedrockPacks(pack, facts, { readNested });
  if (found === null) return null;
  const prefix = findPackRoot(found.pack.listing.entries).prefix;
  const packs: BringInBedrock['packs'] = [];
  for (const part of found.packs) {
    if (!part.manifest.ok || !part.folder.startsWith(prefix)) continue;
    const manifest = part.manifest.manifest;
    packs.push({
      folder: part.folder.slice(prefix.length),
      from: part.from,
      name: manifest.name,
      description: manifest.description,
      uuid: manifest.uuid,
      version: manifest.version,
      minEngineVersion: manifest.minEngineVersion,
      moduleTypes: [...new Set(manifest.modules.map((module) => module.type))].sort(),
      authors: manifest.authors,
      generatedWith: manifest.generatedWith,
    });
  }
  if (packs.length === 0) return null;
  return {
    pack: found.pack,
    prefix,
    bedrock: {
      addon: found.addon,
      packs,
      refused: found.refused.map(({ path, reason }) => ({
        path: path.startsWith(prefix) ? path.slice(prefix.length) : path,
        reason,
      })),
    },
  };
}

/** A TGA picture's bytes as a PNG's, or one sentence why it cannot be. */
export function tgaToPng(
  bytes: Uint8Array,
): { ok: true; png: Uint8Array } | { ok: false; reason: string } {
  try {
    const picture = readTga(bytes);
    return { ok: true, png: encodePng(picture.width, picture.height, picture.pixels) };
  } catch (error) {
    return {
      ok: false,
      reason: error instanceof TgaError ? error.message : 'MSM could not read this TGA picture.',
    };
  }
}
