/**
 * Helpers of the assembler's tests (B1303): each built-in target's add-on facts and measured
 * tables, made-up elements and their lowerings (MSM's own, nothing of Mojang's), and an input.
 */

import type {
  BedrockAddonFacts,
  BedrockBlockTables,
  BedrockFile,
  BedrockItemTables,
  BedrockLowering,
  BedrockSharedEntry,
  Json,
  Target,
} from '@msm/plugin-api';
import { encodePng } from '../../src/bedrock-addon/icon';
import type { BedrockAddonElement, BedrockAddonInput } from '../../src/bedrock-addon/index';
import { bedrockTargets } from '../targets-with';

/** What the host loads through a target's hooks. */
export interface TargetAddon {
  target: Target;
  facts: BedrockAddonFacts;
  blockTables: BedrockBlockTables;
  itemTables: BedrockItemTables;
}

let loaded: Promise<TargetAddon[]> | undefined;

/**
 * The add-on facts and tables of every built-in target that has them (`bedrockTargets`), loaded once. A test file loads them in its
 * `beforeAll` (`loadAddons`), so the first test is never timed with the one-time load, which
 * takes several seconds on a busy machine.
 */
export function allAddons(): Promise<TargetAddon[]> {
  loaded ??= Promise.all(
    bedrockTargets().map(async ({ target }) => {
      if (target.loadBedrockAddonFacts === undefined || target.loadConversionFacts === undefined) {
        throw new Error(`${target.id} has no Bedrock facts`);
      }
      const conversion = await target.loadConversionFacts();
      const itemTables = await conversion.bedrock.loadItemTables?.();
      if (itemTables === undefined) throw new Error(`${target.id} has no item tables`);
      return {
        target,
        facts: await target.loadBedrockAddonFacts(),
        blockTables: await conversion.bedrock.loadBlockTables(),
        itemTables,
      };
    }),
  );
  return loaded;
}

/**
 * A built-in target's add-on facts and tables: `plain`, one whose names all exist in its paired
 * Bedrock version, or `ahead`, one with names only a newer Bedrock has (ADR 0155 A2). Chosen by
 * the facts, so no version is written here.
 */
export async function targetAddon(which: 'plain' | 'ahead'): Promise<TargetAddon> {
  const found = (await allAddons()).find(
    (addon) => addon.facts.notInPairedVersion.blocks.length > 0 === (which === 'ahead'),
  );
  if (found === undefined) throw new Error(`no built-in target is ${which}`);
  return found;
}

/** The paired Bedrock version as the sentences name it. */
export function versionWords(addon: TargetAddon): string {
  return `${addon.facts.version[1]}.${addon.facts.version[2]}`;
}

/** Fixed UUIDs, so the bytes do not change between runs. */
export const UUIDS = {
  behaviour: '11111111-1111-4111-8111-111111111111',
  behaviourData: '22222222-2222-4222-8222-222222222222',
  resources: '33333333-3333-4333-8333-333333333333',
  resourcesModule: '44444444-4444-4444-8444-444444444444',
};

/** A 16-pixel picture of one colour (MSM's own). */
export function picture(width = 16, height = 16, rgba = [200, 30, 60, 255]): Uint8Array {
  const pixels = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i++) pixels.set(rgba, i * 4);
  return encodePng({ width, height, pixels });
}

/** An input over the target's facts with the given elements. */
export function inputOf(
  addon: TargetAddon,
  elements: readonly BedrockAddonElement[],
  extra: Partial<BedrockAddonInput> = {},
): BedrockAddonInput {
  return {
    facts: addon.facts,
    target: addon.target,
    blockTables: addon.blockTables,
    itemTables: addon.itemTables,
    projectName: 'Ruby Mod',
    description: 'Rubies and more.',
    msmVersion: '1.5.32',
    elements,
    assets: [],
    output: 'mcaddon',
    uuids: UUIDS,
    writeMcstructure: (job) => Uint8Array.from([job.size[0], job.size[1], job.size[2]]),
    ...extra,
  };
}

/** `ns` and `path` of a Java id. */
function split(id: string): [string, string] {
  const colon = id.indexOf(':');
  return [id.slice(0, colon), id.slice(colon + 1)];
}

/** A made-up block's lowering: its block file, its picture and its name. */
export function blockLowering(
  facts: BedrockAddonFacts,
  bedrockId: string,
  components: { [key: string]: Json } = {},
): BedrockLowering {
  const [ns, name] = split(bedrockId);
  const entries: BedrockSharedEntry[] = [
    {
      kind: 'picture',
      list: 'terrain',
      name: bedrockId,
      java: `assets/${ns}/textures/block/${name}.png`,
    },
    {
      kind: 'language',
      pack: 'resources',
      code: 'en_US',
      key: facts.languages.keys.block.replace('<identifier>', bedrockId),
      text: name,
    },
  ];
  return {
    files: [
      {
        pack: 'behaviour',
        path: `${facts.paths.behaviour.blocks}/${ns}/${name}.json`,
        contents: {
          json: {
            format_version: facts.formatVersions.block,
            'minecraft:block': { description: { identifier: bedrockId }, components },
          },
        },
      },
    ],
    entries,
    leftOut: [],
  };
}

/** A made-up item's lowering: its item file. */
export function itemLowering(
  facts: BedrockAddonFacts,
  bedrockId: string,
  components: { [key: string]: Json } = {},
): BedrockLowering {
  const [ns, name] = split(bedrockId);
  return {
    files: [
      {
        pack: 'behaviour',
        path: `${facts.paths.behaviour.items}/${ns}/${name}.json`,
        contents: {
          json: {
            format_version: facts.formatVersions.item,
            'minecraft:item': { description: { identifier: bedrockId }, components },
          },
        },
      },
    ],
    entries: [],
    leftOut: [],
  };
}

/** A made-up recipe's lowering naming a result and its ingredients by reference. */
export function recipeLowering(
  facts: BedrockAddonFacts,
  bedrockId: string,
  body: { [key: string]: Json },
): BedrockLowering {
  const [ns, name] = split(bedrockId);
  const file: BedrockFile = {
    pack: 'behaviour',
    path: `${facts.paths.behaviour.recipes}/${ns}/${name}.json`,
    contents: {
      json: {
        format_version: facts.formatVersions.recipe,
        'minecraft:recipe_shapeless': { description: { identifier: bedrockId }, ...body },
      },
    },
  };
  return { files: [file], entries: [], leftOut: [] };
}

/** An element of a kind with its lowering. */
export function element(
  kind: string,
  id: string,
  lowering?: BedrockLowering,
  name?: string,
): BedrockAddonElement {
  return {
    element: { id, kind },
    ...(lowering !== undefined ? { lowering } : {}),
    ...(name !== undefined ? { name } : {}),
  };
}

/** The bytes of a file of a build by path. */
export function fileOf(
  files: readonly { path: string; bytes: Uint8Array }[],
  path: string,
): Uint8Array {
  const file = files.find((candidate) => candidate.path === path);
  if (file === undefined) throw new Error(`no ${path} in ${files.map((f) => f.path).join(', ')}`);
  return file.bytes;
}

/** For a file's `beforeAll`: the one-time load of every target's add-on facts, with its own time. */
export const loadAddons = [() => allAddons().then(() => undefined), 120_000] as const;
