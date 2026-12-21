/**
 * Bedrock's own things in the assembler (ADR 0160 D4 as found, B1433): Bedrock extras merged
 * into their element's file with their components checked, Bedrock files of your own checked and
 * written as written (every refused path), the shared lists merged with the add-on's (a clash a
 * warning, the add-on's entry kept), and a kept structure written byte for byte. The things a
 * file of your own declares answer references and keep their words, and the pictures its lists
 * name are copied (FX11). The card's plan
 * and the files say the same; a project without them is untouched (the goldens).
 */

import { type BedrockLowering, bedrockRef, type Json } from '@msm/plugin-api';
import { beforeAll, describe, expect, it } from 'vitest';
import { build, plan } from '../../src/bedrock-addon/assemble';
import { mergeSharedList } from '../../src/bedrock-addon/lists';
import {
  checkOwnFile,
  OWN_FILE_MAX_BYTES,
  parseBedrockJson,
} from '../../src/bedrock-addon/own-files';
import {
  blockLowering,
  element,
  inputOf,
  loadAddons,
  picture,
  recipeLowering,
  type TargetAddon,
  targetAddon,
} from './helpers';

beforeAll(...loadAddons);

const EXTRAS = 'msm:bedrock_extras';
const FILE = 'msm:bedrock_file';

/** An extras element's lowering, as `@msm/plugin-bedrock` gives it. */
function extras(forId: string, file: string, merge: Json): BedrockLowering {
  return {
    files: [
      {
        pack: file === 'client_entity' ? 'resources' : 'behaviour',
        path: 'extras.json',
        contents: { json: { file, for: forId, merge } },
      },
    ],
    entries: [],
    leftOut: [],
  };
}

/** A Bedrock file of your own's lowering. */
function own(pack: 'behaviour' | 'resources', path: string, text: string): BedrockLowering {
  return { files: [{ pack, path, contents: { text } }], entries: [], leftOut: [] };
}

const decoder = new TextDecoder();

/** A built file's text, by its pack and path (the `folders` output). */
function textOf(
  files: readonly { path: string; bytes: Uint8Array }[],
  pack: 'behaviour' | 'resources',
  path: string,
): string | undefined {
  const found = files.find((file) => file.path === `Ruby Mod ${pack}/${path}`);
  return found === undefined ? undefined : decoder.decode(found.bytes);
}

/** Each element's status in the plan, `kind id status`. */
function statuses(result: ReturnType<typeof plan>): string[] {
  return result.elements.map((one) => `${one.kind} ${one.id} ${one.status}`);
}

describe('Bedrock extras', () => {
  it('merge into their block file, the name and format kept, unknown components warned', async () => {
    const addon: TargetAddon = await targetAddon('plain');
    const facts = addon.facts;
    const input = inputOf(
      addon,
      [
        element('msm:block', 'ruby_mod:lamp', blockLowering(facts, 'ruby_mod:lamp')),
        element(
          EXTRAS,
          'ruby_mod:lamp',
          extras('ruby_mod:lamp', 'block', {
            format_version: '9.9.9',
            'minecraft:block': {
              description: { identifier: 'other:lamp' },
              components: {
                'minecraft:redstone_conductivity': { redstone_conductor: false, glows: true },
                'minecraft:made_up_component': 3,
                'tag:shiny': {},
              },
            },
          }),
        ),
      ],
      {
        output: 'folders',
        assets: [{ path: 'assets/ruby_mod/textures/block/lamp.png', bytes: picture() }],
      },
    );
    expect(facts.components?.blocks.redstone_conductivity).toBeDefined();
    const planned = plan(input);
    const result = build(input);
    expect(statuses(planned)).toEqual([
      `${EXTRAS} ruby_mod:lamp changes`,
      'msm:block ruby_mod:lamp goes',
    ]);
    expect(statuses(result.plan)).toEqual(statuses(planned));
    expect(result.plan.leftOut).toEqual(planned.leftOut);
    const lines = planned.leftOut.map((line) => [line.part, line.reason, line.at]);
    expect(lines).toEqual([
      ['its change to format_version', 'identifier-clash', '/merge/format_version'],
      [
        'its change to minecraft:block.description.identifier',
        'identifier-clash',
        '/merge/minecraft:block/description/identifier',
      ],
      [
        'the component minecraft:made_up_component',
        'not-checked',
        '/merge/minecraft:block/components/minecraft:made_up_component',
      ],
      [
        'the field glows of the component minecraft:redstone_conductivity',
        'not-checked',
        '/merge/minecraft:block/components/minecraft:redstone_conductivity/glows',
      ],
    ]);
    const written = JSON.parse(
      textOf(result.files, 'behaviour', `${facts.paths.behaviour.blocks}/ruby_mod/lamp.json`) ??
        'null',
    ) as { format_version: string; 'minecraft:block': { components: Json; description: Json } };
    expect(written.format_version).toBe(facts.formatVersions.block);
    expect(written['minecraft:block'].description).toEqual({ identifier: 'ruby_mod:lamp' });
    expect(written['minecraft:block'].components).toEqual({
      'minecraft:made_up_component': 3,
      'minecraft:redstone_conductivity': { glows: true, redstone_conductor: false },
      'tag:shiny': {},
    });
    // The extras write nothing of their own.
    expect(result.files.some((file) => file.path.endsWith('extras.json'))).toBe(false);
    expect(
      result.origins.filter(
        (origin) => 'element' in origin.from && origin.from.element.kind === EXTRAS,
      ),
    ).toEqual([]);
  });

  it('are left out at the field when what they add to is missing, left out or has no such file', async () => {
    const addon = await targetAddon('plain');
    const facts = addon.facts;
    const result = plan(
      inputOf(addon, [
        element('msm:block', 'ruby_mod:lamp', blockLowering(facts, 'ruby_mod:lamp')),
        element('msm:block', 'ruby_mod:gone', {
          ...blockLowering(facts, 'ruby_mod:gone'),
          leftOut: [
            {
              element: { id: 'ruby_mod:gone', kind: 'msm:block' },
              reason: 'needs-code',
              words: 'No.',
            },
          ],
        }),
        element(EXTRAS, 'ruby_mod:a', extras('', 'block', {})),
        element(EXTRAS, 'ruby_mod:b', extras('ruby_mod:nothing', 'block', {})),
        element(EXTRAS, 'ruby_mod:c', extras('ruby_mod:gone', 'block', {})),
        element(EXTRAS, 'ruby_mod:d', extras('ruby_mod:lamp', 'spawn_rules', {})),
        element(EXTRAS, 'ruby_mod:e', extras('ruby_mod:lamp', 'advancement', {})),
        element(EXTRAS, 'ruby_mod:f', extras('ruby_mod:lamp', 'block', [1, 2])),
        element(EXTRAS, 'ruby_mod:g', extras('ruby_mod:lamp', 'recipe', {})),
      ]),
    );
    const lines =
      plan === undefined ? [] : result.leftOut.filter((line) => line.element.kind === EXTRAS);
    expect(lines.map((line) => [line.element.id, line.part, line.words, line.at])).toEqual([
      [
        'ruby_mod:a',
        undefined,
        'It names no block, item, mob, recipe, loot table or function to add to.',
        '/for',
      ],
      ['ruby_mod:b', undefined, 'The project has nothing called ruby_mod:nothing.', '/for'],
      ['ruby_mod:c', undefined, 'What it adds to does not go to Bedrock.', '/for'],
      ['ruby_mod:d', undefined, 'ruby_mod:lamp has no Bedrock spawn rules.', '/file'],
      [
        'ruby_mod:e',
        undefined,
        'It names no Bedrock file that a block, item, mob, recipe, loot table or function has.',
        '/file',
      ],
      ['ruby_mod:f', undefined, 'What it adds is not a set of fields.', '/merge'],
      ['ruby_mod:g', undefined, 'The project has no recipe called ruby_mod:lamp.', '/for'],
    ]);
    expect(statuses(result).filter((line) => line.startsWith(EXTRAS))).toEqual(
      ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((id) => `${EXTRAS} ruby_mod:${id} left-out`),
    );
  });
});

describe('Bedrock files of your own', () => {
  it('go as written, comments and all, under Other things', async () => {
    const addon = await targetAddon('plain');
    const text = '{\n  // trades of my own\n  "tiers": []\n}\n';
    const input = inputOf(
      addon,
      [
        element(FILE, 'ruby_mod:trades', own('behaviour', 'trading/ruby_mod/trades.json', text)),
        element(FILE, 'ruby_mod:look', own('resources', 'animations/ruby_mod/a.json', '{}')),
      ],
      { output: 'folders' },
    );
    const result = build(input);
    expect(textOf(result.files, 'behaviour', 'trading/ruby_mod/trades.json')).toBe(text);
    expect(textOf(result.files, 'resources', 'animations/ruby_mod/a.json')).toBe('{}');
    expect(statuses(result.plan)).toEqual([
      `${FILE} ruby_mod:look goes`,
      `${FILE} ruby_mod:trades goes`,
    ]);
    expect(result.plan.counts.other).toBe(2);
    expect(result.origins).toContainEqual({
      pack: 'behaviour',
      path: 'trading/ruby_mod/trades.json',
      from: { element: { id: 'ruby_mod:trades', kind: FILE } },
    });
  });

  it.each([
    ['behaviour', '../trading/a.json', '{}', 'not-checked', '/path'],
    ['behaviour', 'trading/a b.json', '{}', 'not-checked', '/path'],
    ['behaviour', 'manifest.json', '{}', 'identifier-clash', '/path'],
    ['behaviour', 'pack_icon.png', '', 'identifier-clash', '/path'],
    ['behaviour', 'texts/en_US.lang', 'a=b', 'identifier-clash', '/path'],
    ['behaviour', 'scripts/main.js', '', 'not-yet', '/path'],
    ['behaviour', 'nowhere/a.json', '{}', 'not-checked', '/path'],
    ['behaviour', 'trading/a.txt', '', 'not-checked', '/path'],
    ['behaviour', 'structures/ruby_mod/hut.mcstructure', '', 'not-checked', '/path'],
    ['behaviour', 'trading/a.json', '{ "tiers": ', 'not-checked', '/text'],
    [
      'behaviour',
      'entities/pig.json',
      '{"minecraft:entity":{"description":{"identifier":"minecraft:pig"}}}',
      'minecraft-content',
      '/text',
    ],
    [
      'behaviour',
      'entities/a.json',
      '{"minecraft:entity":{"description":{"identifier":"ruby_mod:Big-Boar"}}}',
      'identifier-changed',
      '/text',
    ],
    ['resources', 'blocks.json', '{}', 'identifier-clash', '/path'],
    ['resources', 'texts/languages.json', '[]', 'identifier-clash', '/path'],
    ['resources', 'render_controllers/a.json', '{}', 'not-checked', '/path'],
    ['resources', 'entity/ruby_mod/boar.json', '{}', 'not-checked', '/path'],
    ['resources', 'textures/blocks/ruby_mod/a.json', '{}', 'not-checked', '/path'],
  ] as const)('refuses %s %s (%s)', async (pack, path, text, reason, at) => {
    const addon = await targetAddon('plain');
    const check = checkOwnFile({ pack, path, text }, addon.facts);
    expect(check.ok).toBe(false);
    if (check.ok) return;
    expect([check.line.reason, check.line.at]).toEqual([reason, at]);
    const planned = plan(inputOf(addon, [element(FILE, 'ruby_mod:mine', own(pack, path, text))]));
    expect(statuses(planned)).toEqual([`${FILE} ruby_mod:mine left-out`]);
    expect(planned.leftOut).toEqual([
      { element: { id: 'ruby_mod:mine', kind: FILE }, ...check.line },
    ]);
  });

  it('refuses a file over the size cap, at its text', async () => {
    const addon = await targetAddon('plain');
    const check = checkOwnFile(
      { pack: 'behaviour', path: 'trading/big.json', text: ' '.repeat(OWN_FILE_MAX_BYTES + 1) },
      addon.facts,
    );
    expect(check).toMatchObject({ ok: false, line: { reason: 'too-large', at: '/text' } });
  });

  it('takes the folders, files and endings the facts name, and every shared list', async () => {
    const addon = await targetAddon('plain');
    const ok = (pack: 'behaviour' | 'resources', path: string, text = '{}') =>
      checkOwnFile({ pack, path, text }, addon.facts);
    expect(ok('behaviour', 'functions/ruby_mod/hello.mcfunction', 'say hi')).toEqual({
      ok: true,
      list: false,
    });
    expect(ok('behaviour', 'cameras/presets/ruby_mod/look.json')).toEqual({
      ok: true,
      list: false,
    });
    expect(ok('resources', 'entity/ruby_mod/boar.entity.json')).toEqual({ ok: true, list: false });
    expect(ok('resources', 'models/entity/ruby_mod/boar.geo.json')).toEqual({
      ok: true,
      list: false,
    });
    for (const path of [
      'textures/terrain_texture.json',
      'textures/item_texture.json',
      'textures/flipbook_textures.json',
      'sounds/sound_definitions.json',
      'sounds.json',
    ]) {
      expect(ok('resources', path), path).toEqual({ ok: true, list: true });
    }
    // The tick list is merged with the add-on's, never in its place (FX11).
    expect(ok('behaviour', addon.facts.paths.behaviour.tickList)).toEqual({ ok: true, list: true });
  });

  it('answer references to the things they declare and keep the lines naming them (FX11, G1)', async () => {
    const addon = await targetAddon('plain');
    const facts = addon.facts;
    const keys = facts.languages.keys;
    const key = (form: string, id: string): string => form.replace('<identifier>', id);
    const file = (kind: string, id: string): string =>
      JSON.stringify({ [`minecraft:${kind}`]: { description: { identifier: id } } });
    const line = (lineKey: string, text: string) => ({
      kind: 'language' as const,
      pack: 'resources' as const,
      code: 'en_US',
      key: lineKey,
      text,
    });
    const words: BedrockLowering = {
      files: [],
      entries: [
        line(key(keys.block, 'ruby_mod:lamp'), 'Lamp'),
        // A Java spawn egg's line, as the language file lowers it when it sees no mob element.
        line(key(keys.item, 'ruby_mod:boar_spawn_egg'), 'Boar Egg'),
        line(key(keys.item, 'ruby_mod:ruby'), 'Ruby'),
        line(key(keys.entity, 'ruby_mod:gone'), 'Gone'),
      ],
      leftOut: [],
    };
    const b = facts.paths.behaviour;
    const input = inputOf(
      addon,
      [
        element(
          FILE,
          'ruby_mod:lamp_file',
          own('behaviour', `${b.blocks}/ruby_mod/lamp.json`, file('block', 'ruby_mod:lamp')),
        ),
        element(
          FILE,
          'ruby_mod:boar_file',
          own('behaviour', `${b.entities}/ruby_mod/boar.json`, file('entity', 'ruby_mod:boar')),
        ),
        element('minecraft:lang', 'ruby_mod:en_us', words),
        element(
          'minecraft:recipe',
          'ruby_mod:lamp_recipe',
          recipeLowering(facts, 'ruby_mod:lamp_recipe', {
            result: { item: bedrockRef('item', 'ruby_mod:lamp') },
          }),
        ),
      ],
      { output: 'folders' },
    );
    const result = build(input);
    expect(statuses(result.plan)).toEqual([
      'minecraft:lang ruby_mod:en_us goes',
      'minecraft:recipe ruby_mod:lamp_recipe goes',
      `${FILE} ruby_mod:boar_file goes`,
      `${FILE} ruby_mod:lamp_file goes`,
    ]);
    const lang = textOf(result.files, 'resources', `${facts.paths.texts}/en_US.lang`) ?? '';
    expect(lang).toContain(`${key(keys.block, 'ruby_mod:lamp')}=Lamp\n`);
    expect(lang).toContain(`${key(keys.spawnEgg, 'ruby_mod:boar')}=Boar Egg\n`);
    // A thing nothing declares keeps the old rule: its line is not written.
    expect(lang).not.toContain('ruby_mod:ruby');
    expect(lang).not.toContain('ruby_mod:gone');
    expect(plan(input).leftOut).toEqual(result.plan.leftOut);
  });

  it('bring the pictures their lists and mob looks name, at the place named (FX11, G2)', async () => {
    const addon = await targetAddon('plain');
    const r = addon.facts.paths.resources;
    const terrain = JSON.stringify({
      resource_pack_name: 'Ruby Mod',
      texture_data: {
        'ruby_mod:lamp': { textures: ['textures/blocks/ruby_mod/lamp'] },
        'ruby_mod:stone': { textures: 'textures/blocks/stone' },
        'ruby_mod:both': { textures: [{ path: 'textures/blocks/ruby_mod/both' }] },
      },
      texture_name: addon.facts.textures.atlases.terrain,
    });
    const items = JSON.stringify({
      texture_data: { 'ruby_mod:ruby': { textures: 'textures/items/ruby_mod/ruby' } },
    });
    const look = JSON.stringify({
      'minecraft:client_entity': {
        description: {
          identifier: 'ruby_mod:boar',
          textures: { default: 'textures/entity/ruby_mod/boar', pig: 'textures/entity/pig/pig' },
        },
      },
    });
    const pictures = {
      lamp: picture(16, 16, [1, 2, 3, 255]),
      both: picture(16, 16, [4, 5, 6, 255]),
      ruby: picture(16, 16, [7, 8, 9, 255]),
      boar: picture(64, 32, [10, 11, 12, 255]),
    };
    const result = build(
      inputOf(
        addon,
        [
          element(FILE, 'ruby_mod:terrain', own('resources', r.terrainTextureList, terrain)),
          element(FILE, 'ruby_mod:items', own('resources', r.itemTextureList, items)),
          element(
            FILE,
            'ruby_mod:boar',
            own('resources', `${r.clientEntities}/ruby_mod/boar.entity.json`, look),
          ),
        ],
        {
          output: 'folders',
          assets: [
            { path: 'assets/ruby_mod/textures/block/lamp.png', bytes: pictures.lamp },
            { path: 'assets/ruby_mod/textures/block/both.png', bytes: pictures.both },
            { path: 'assets/ruby_mod/textures/item/ruby.png', bytes: pictures.ruby },
            { path: 'assets/ruby_mod/textures/entity/boar.png', bytes: pictures.boar },
            // A picture no file names stays out.
            { path: 'assets/ruby_mod/textures/block/unused.png', bytes: picture() },
          ],
        },
      ),
    );
    const png = (path: string) =>
      result.files.find((file) => file.path === `Ruby Mod resources/${path}.png`)?.bytes;
    expect(png(`${r.blockTextures}/ruby_mod/lamp`)).toEqual(pictures.lamp);
    expect(png(`${r.blockTextures}/ruby_mod/both`)).toEqual(pictures.both);
    expect(png(`${r.itemTextures}/ruby_mod/ruby`)).toEqual(pictures.ruby);
    expect(png(`${r.entityTextures}/ruby_mod/boar`)).toEqual(pictures.boar);
    // Bedrock's own pictures (stone, the pig) are the game's: nothing is written or said.
    const written = result.files.map((file) => file.path).filter((path) => path.endsWith('.png'));
    expect(written.filter((path) => !path.endsWith('pack_icon.png')).sort()).toEqual(
      [
        `${r.blockTextures}/ruby_mod/both`,
        `${r.blockTextures}/ruby_mod/lamp`,
        `${r.entityTextures}/ruby_mod/boar`,
        `${r.itemTextures}/ruby_mod/ruby`,
      ].map((path) => `Ruby Mod resources/${path}.png`),
    );
    expect(result.plan.leftOut).toEqual([]);
    expect(textOf(result.files, 'resources', r.terrainTextureList)).toBe(terrain);
  });

  it('leaves out a file of your own and an element writing one path, both', async () => {
    const addon = await targetAddon('plain');
    const facts = addon.facts;
    const result = plan(
      inputOf(addon, [
        element('msm:block', 'ruby_mod:lamp', blockLowering(facts, 'ruby_mod:lamp')),
        element(
          FILE,
          'ruby_mod:mine',
          own('behaviour', `${facts.paths.behaviour.blocks}/ruby_mod/lamp.json`, '{}'),
        ),
      ]),
    );
    expect(statuses(result)).toEqual([
      `${FILE} ruby_mod:mine left-out`,
      'msm:block ruby_mod:lamp left-out',
    ]);
  });
});

describe('the shared lists', () => {
  const lamp = (addon: TargetAddon) =>
    element('msm:block', 'ruby_mod:lamp', blockLowering(addon.facts, 'ruby_mod:lamp'));
  const assets = [{ path: 'assets/ruby_mod/textures/block/lamp.png', bytes: picture() }];

  it("merge a terrain list of your own with the add-on's, the add-on's entry kept on a clash", async () => {
    const addon = await targetAddon('plain');
    const path = addon.facts.paths.resources.terrainTextureList;
    const mine = JSON.stringify({
      resource_pack_name: 'Ruby Mod',
      texture_data: {
        'ruby_mod:lamp': { textures: ['textures/blocks/elsewhere'] },
        'ruby_mod:old': { textures: ['textures/blocks/ruby_mod/old'] },
      },
    });
    const input = inputOf(
      addon,
      [lamp(addon), element(FILE, 'ruby_mod:list', own('resources', path, mine))],
      { output: 'folders', assets },
    );
    const planned = plan(input);
    const result = build(input);
    expect(JSON.parse(textOf(result.files, 'resources', path) ?? 'null')).toEqual({
      resource_pack_name: 'Ruby Mod',
      texture_data: {
        'ruby_mod:lamp': { textures: ['textures/blocks/ruby_mod/lamp'] },
        'ruby_mod:old': { textures: ['textures/blocks/ruby_mod/old'] },
      },
      texture_name: addon.facts.textures.atlases.terrain,
    });
    const clash = {
      element: { id: 'ruby_mod:list', kind: FILE },
      part: `the entry /texture_data/ruby_mod:lamp/textures of ${path}`,
      reason: 'identifier-clash',
      words: "MCSuperMods writes this entry for the add-on's own things, so yours is not used.",
      at: '/text',
    };
    expect(planned.leftOut).toContainEqual(clash);
    expect(result.plan.leftOut).toEqual(planned.leftOut);
    expect(statuses(planned)).toContain(`${FILE} ruby_mod:list changes`);
    expect(result.problems).toContainEqual(
      expect.objectContaining({ severity: 'warning', code: 'bedrock.path-conflict', file: path }),
    );
  });

  it('is written as written when the add-on writes no such list', async () => {
    const addon = await targetAddon('plain');
    const path = addon.facts.paths.resources.soundsList;
    const mine = '{ "entity_sounds": { "entities": {} } }\n';
    const result = build(
      inputOf(addon, [element(FILE, 'ruby_mod:sounds', own('resources', path, mine))], {
        output: 'folders',
      }),
    );
    expect(textOf(result.files, 'resources', path)).toBe(mine);
    expect(statuses(result.plan)).toEqual([`${FILE} ruby_mod:sounds goes`]);
  });

  it('leaves a project without them exactly as before (the same plan with the parts in build mode)', async () => {
    const addon = await targetAddon('plain');
    const input = inputOf(addon, [lamp(addon)], { assets });
    expect(plan(input)).toEqual(build(input).plan);
  });
});

describe('mergeSharedList', () => {
  it('merges objects by key and keeps the first list on a clash, naming the place', () => {
    expect(mergeSharedList({ a: { b: 1 }, c: 2 }, { a: { b: 3, d: 4 }, c: 2, e: 5 })).toEqual({
      json: { a: { b: 1, d: 4 }, c: 2, e: 5 },
      clashes: ['/a/b'],
    });
  });

  it('adds the entries of a list at the top that the first does not hold, by identity', () => {
    const first = [{ flipbook_texture: 'a', ticks_per_frame: 1 }];
    expect(
      mergeSharedList(
        first,
        [
          { flipbook_texture: 'a', ticks_per_frame: 2 },
          { flipbook_texture: 'b', ticks_per_frame: 1 },
          { ticks_per_frame: 1, flipbook_texture: 'a' },
        ],
        'flipbook_texture',
      ),
    ).toEqual({
      json: [
        { flipbook_texture: 'a', ticks_per_frame: 1 },
        { flipbook_texture: 'b', ticks_per_frame: 1 },
      ],
      clashes: ['/0'],
    });
  });

  it('reads Bedrock JSON with comments', () => {
    expect(parseBedrockJson('[1, /* two */ 2] // done')).toEqual([1, 2]);
  });
});

describe('kept structures (kept/bedrock/<pack>/<path>)', () => {
  it('go byte for byte; a kept file that is not a structure is named in the notes', async () => {
    const addon = await targetAddon('plain');
    const bytes = Uint8Array.from([10, 0, 0, 1, 2, 3]);
    const input = inputOf(addon, [], {
      output: 'folders',
      assets: [
        {
          path: 'assets/ruby_mod/kept/bedrock/behaviour/structures/ruby_mod/hut.mcstructure',
          bytes,
        },
        {
          path: 'assets/ruby_mod/kept/bedrock/behaviour/trading/a.json',
          bytes: Uint8Array.from([123, 125]),
        },
        {
          path: 'assets/ruby_mod/kept/datapack/data/ruby_mod/a.json',
          bytes: Uint8Array.from([123, 125]),
        },
      ],
    });
    const result = build(input);
    const hut = result.files.find(
      (file) => file.path === 'Ruby Mod behaviour/structures/ruby_mod/hut.mcstructure',
    );
    expect(hut?.bytes).toEqual(bytes);
    expect(result.files.some((file) => file.path.endsWith('trading/a.json'))).toBe(false);
    expect(result.origins).toContainEqual({
      pack: 'behaviour',
      path: 'structures/ruby_mod/hut.mcstructure',
      from: { asset: 'assets/ruby_mod/kept/bedrock/behaviour/structures/ruby_mod/hut.mcstructure' },
    });
    const note =
      'The kept file trading/a.json does not go: only a structure goes in as a kept file.';
    expect(result.plan.notes).toEqual([note]);
    expect(plan(input).notes).toEqual([note]);
  });
});
