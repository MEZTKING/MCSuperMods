/**
 * Test only: made-up Bedrock packs (B1260's helpers in `@msm/interop`'s tests) as the open job
 * answers them and as the window reads them: their entries, their packs and their lists parsed by
 * `@msm/interop`, so `places.ts` is tested without main. MSM's own files only.
 */

import {
  type BedrockLang,
  bedrockPackFile,
  readBedrockFlipbooks,
  readBedrockLangBytes,
  readBedrockManifest,
  readBedrockSoundDefinitions,
  readBedrockTextureList,
} from '@msm/interop';
import type { BedrockAddonFacts } from '@msm/plugin-api';
import type { MadeUpFiles } from '../../../../packages/interop/test/helpers/made-up-packs';
import type { BedrockPackRead } from '../../../src/renderer/src/bring-in/bedrock/places';
import type { BringInBedrock, BringInBedrockPack } from '../../../src/shared/bring-in';

const bytesOf = (value: string | Uint8Array): Uint8Array =>
  typeof value === 'string' ? new TextEncoder().encode(value) : value;

const jsonOf = (value: string | Uint8Array): never =>
  JSON.parse(new TextDecoder().decode(bytesOf(value))) as never;

/** One pack of an opened thing, from its files' manifest. */
function packOf(folder: string, files: MadeUpFiles, facts: BedrockAddonFacts): BringInBedrockPack {
  const read = readBedrockManifest(bytesOf(files[facts.paths.manifest] as string));
  if (!read.ok) throw new Error(read.reason);
  const manifest = read.manifest;
  return {
    folder,
    from: folder === '' ? 'top' : 'mcpack',
    name: manifest.name,
    description: manifest.description,
    uuid: manifest.uuid,
    version: manifest.version,
    minEngineVersion: manifest.minEngineVersion,
    moduleTypes: [...new Set(manifest.modules.map((module) => module.type))].sort(),
    authors: manifest.authors,
    generatedWith: manifest.generatedWith,
  };
}

/** What the window reads of a resource pack's files. */
function readOf(files: MadeUpFiles, facts: BedrockAddonFacts): BedrockPackRead {
  const read: BedrockPackRead = {};
  const languages: Record<string, BedrockLang> = {};
  const comment = facts.reading?.langComment ?? '';
  for (const [path, value] of Object.entries(files)) {
    const file = bedrockPackFile(path, facts, false);
    if (file.role === 'texture-list') {
      read[file.list === 'item' ? 'items' : 'terrain'] = readBedrockTextureList(
        jsonOf(value),
        facts,
      );
    } else if (file.role === 'flipbook-list') {
      read.flipbooks = readBedrockFlipbooks(jsonOf(value), facts);
    } else if (file.role === 'sound-definitions') {
      read.sounds = readBedrockSoundDefinitions(jsonOf(value));
    } else if (file.role === 'language') {
      languages[path] = readBedrockLangBytes(bytesOf(value), comment);
    }
  }
  read.languages = languages;
  return read;
}

/** Packs by folder (`''` for one pack at the top), as opened and read. */
export function openedBedrock(
  packs: Readonly<Record<string, MadeUpFiles>>,
  facts: BedrockAddonFacts,
  extra: string[] = [],
): {
  entries: { path: string }[];
  bedrock: BringInBedrock;
  read: Record<string, BedrockPackRead>;
} {
  const entries: { path: string }[] = extra.map((path) => ({ path }));
  const bedrock: BringInBedrock = { addon: Object.keys(packs).length > 1, packs: [], refused: [] };
  const read: Record<string, BedrockPackRead> = {};
  for (const [folder, files] of Object.entries(packs)) {
    for (const path of Object.keys(files)) entries.push({ path: `${folder}${path}` });
    bedrock.packs.push(packOf(folder, files, facts));
    read[folder] = readOf(files, facts);
  }
  return { entries, bedrock, read };
}
