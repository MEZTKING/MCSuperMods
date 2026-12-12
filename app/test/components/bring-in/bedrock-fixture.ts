/**
 * A made-up Bedrock add-on as `bringIn:open` answers it, for the dialog's tests in the window's
 * environment (B1344, ADR 0151 R4): a resource pack of MSM's own pictures (`makePng`), a picture
 * list, an English language file, a made-up Ogg and a behaviour pack's files, every path and name
 * from the targets' Bedrock facts. The facts come from the newest target's facts module, as main
 * hands them to the window (the window's bundle leaves the target's own hook out). Nothing of
 * anyone else's.
 */

import type { BedrockAddonFacts } from '@msm/plugin-api';
import type { BringInBedrockPack, BringInOpened } from '../../../src/shared/bring-in';
import { makePng } from '../../helpers/synthetic-jar';
import type { MadeUpOpened } from './fixture';

/** The newest target's add-on facts, loaded by the module's path (main's own answer). */
export async function windowAddonFacts(): Promise<BedrockAddonFacts> {
  // By a path held in a variable: the window's type check leaves the target's own files out.
  const path = new URL(
    '../../../../packages/targets/mc-26.4/src/bedrock-addon-facts/index.ts',
    import.meta.url,
  ).pathname;
  const module = (await import(/* @vite-ignore */ path)) as {
    loadBedrockAddonFacts(): Promise<BedrockAddonFacts>;
  };
  return module.loadBedrockAddonFacts();
}

/** Made-up UUIDs (version 4 in form, MSM's own digits). */
const UUIDS = ['0d5e1a2b-3c4d-4e5f-8a6b-7c8d9e0f1a2b', '2d5e1a2b-3c4d-4e5f-8a6b-7c8d9e0f1a2b'];

/** A made-up add-on of a resource pack and a behaviour pack, opened. */
export function madeUpBedrockAddon(facts: BedrockAddonFacts): MadeUpOpened {
  const ending = facts.paths.extensions.pack;
  const r = facts.paths.resources;
  const b = facts.paths.behaviour;
  const png = facts.reading?.javaPictureForm ?? '';
  const ogg = facts.reading?.javaSoundForms[0] ?? '';
  const english = facts.languages.fromJava.en_us ?? '';
  const looks = `Looks${ending}/`;
  const rules = `Rules${ending}/`;
  const text = (value: unknown) =>
    new TextEncoder().encode(typeof value === 'string' ? value : JSON.stringify(value));
  const files = new Map<string, Uint8Array>([
    [`${looks}${facts.paths.manifest}`, text('{}')],
    [`${looks}${facts.paths.icon}`, makePng(4, 4)],
    [`${looks}${r.blockTextures}/soft_stone${png}`, makePng(16, 16)],
    [`${looks}${r.itemTextures}/soft_lump${png}`, makePng(16, 16)],
    [
      `${looks}${facts.paths.texts}/${english}${facts.paths.extensions.lang}`,
      text('pack.name=MSM made-up looks\ntile.msm_made_up:soft_stone.name=Soft stone\n'),
    ],
    [
      `${looks}${r.soundDefinitions}`,
      text({ sound_definitions: { 'msm_made_up.tone': { sounds: [`${r.sounds}/msm/tone`] } } }),
    ],
    [`${looks}${r.sounds}/msm/tone${ogg}`, text('OggS MSM made-up tone')],
    [`${rules}${facts.paths.manifest}`, text('{}')],
    [`${rules}${b.blocks}/soft_stone.json`, text({ msm: 'made up' })],
    [`${rules}${b.functions}/hello.mcfunction`, text('say MSM made-up words\n')],
  ]);
  const pack = (
    folder: string,
    name: string,
    uuid: string,
    module: string,
  ): BringInBedrockPack => ({
    folder,
    from: 'mcpack',
    name,
    description: 'Made up by MSM for its tests',
    uuid,
    version: '1.2.3',
    minEngineVersion: null,
    moduleTypes: [module],
    authors: ['MSM Tester'],
    generatedWith: [],
  });
  const entries = [...files]
    .map(([path, bytes]) => ({
      path,
      size: bytes.byteLength,
      kind: 'other' as const,
      nested: false,
      tooLarge: false,
    }))
    .sort((x, y) => (x.path < y.path ? -1 : x.path > y.path ? 1 : 0));
  const totalBytes = entries.reduce((sum, entry) => sum + entry.size, 0);
  const opened: BringInOpened = {
    handle: 'made-up-bedrock-addon',
    name: 'Made-up add-on.mcaddon',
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
    bedrock: {
      addon: true,
      packs: [
        pack(looks, 'MSM made-up looks', UUIDS[0] as string, facts.manifest.modules.resources),
        pack(rules, 'MSM made-up rules', UUIDS[1] as string, facts.manifest.modules.behaviour),
      ],
      refused: [],
    },
  };
  return {
    opened,
    read: async (path) => {
      const bytes = files.get(path);
      if (bytes === undefined) throw new Error('Not there.');
      return bytes;
    },
  };
}
