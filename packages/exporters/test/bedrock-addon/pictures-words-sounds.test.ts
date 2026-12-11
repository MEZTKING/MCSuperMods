/**
 * Pictures, words and sounds of the Bedrock add-on (ADR 0155 D6, D10, A3, EL16; B1304): the
 * texture lists, flipbooks, mob pictures, language files and sound definitions, built through the
 * assembler with the real parts and each built-in target's facts, on MSM's own pictures, words
 * and a tone of its own.
 */

import type { BedrockAddonFacts, BedrockLowering, BedrockSharedEntry, Json } from '@msm/plugin-api';
import { unzipSync } from 'fflate';
import { beforeAll, describe, expect, it } from 'vitest';
import { decodePng } from '../../src/bedrock-addon/icon';
import { bedrockSoundEvent } from '../../src/bedrock-addon/identifiers';
import { build, plan } from '../../src/bedrock-addon/index';
import {
  blockLowering,
  element,
  fileOf,
  inputOf,
  itemLowering,
  loadAddons,
  picture,
  type TargetAddon,
  targetAddon,
} from './helpers';

beforeAll(...loadAddons);

const decoder = new TextDecoder();
const encoder = new TextEncoder();

/** The resource pack's files of a `.mcaddon` build. */
function resources(
  files: readonly { path: string; bytes: Uint8Array }[],
): Record<string, Uint8Array> {
  const outer = unzipSync(fileOf(files, 'Ruby Mod.mcaddon'));
  const pack = outer['Ruby Mod resources.mcpack'];
  if (pack === undefined) throw new Error('no resource pack');
  return unzipSync(pack);
}

function behaviour(
  files: readonly { path: string; bytes: Uint8Array }[],
): Record<string, Uint8Array> {
  const outer = unzipSync(fileOf(files, 'Ruby Mod.mcaddon'));
  const pack = outer['Ruby Mod behaviour.mcpack'];
  if (pack === undefined) throw new Error('no behaviour pack');
  return unzipSync(pack);
}

function json(files: Record<string, Uint8Array>, path: string): Json {
  const bytes = files[path];
  if (bytes === undefined) throw new Error(`no ${path} in ${Object.keys(files).join(', ')}`);
  return JSON.parse(decoder.decode(bytes)) as Json;
}

function text(files: Record<string, Uint8Array>, path: string): string {
  const bytes = files[path];
  if (bytes === undefined) throw new Error(`no ${path} in ${Object.keys(files).join(', ')}`);
  return decoder.decode(bytes);
}

/** A sheet of `frames` square frames, one above the other. */
function sheet(frames: number): Uint8Array {
  return picture(16, 16 * frames, [10, 200, 90, 255]);
}

/** A short tone of MSM's own, as the bytes of an `.ogg` file (copied as they are). */
const TONE = encoder.encode('OggS MSM test tone 440 Hz');

const mcmeta = (animation: Json): Uint8Array => encoder.encode(JSON.stringify({ animation }));

/** A mob's lowering: its behaviour file (with its families), its client entity and its hooks. */
function mobLowering(
  facts: BedrockAddonFacts,
  bedrockId: string,
  families: string[],
  hooks: Record<string, string>,
): BedrockLowering {
  const [ns, name] = bedrockId.split(':') as [string, string];
  const entries: BedrockSharedEntry[] = Object.entries(hooks).map(([event, sound]) => ({
    kind: 'entity_sound',
    entity: bedrockId,
    event,
    sound,
  }));
  return {
    files: [
      {
        pack: 'behaviour',
        path: `${facts.paths.behaviour.entities}/${ns}/${name}.json`,
        contents: {
          json: {
            format_version: facts.formatVersions.entity,
            'minecraft:entity': {
              description: { identifier: bedrockId },
              components: { [facts.entities.components.typeFamily]: { family: families } },
            },
          },
        },
      },
      {
        pack: 'resources',
        path: `${facts.paths.resources.clientEntities}/${ns}/${name}${facts.paths.extensions.clientEntity}`,
        contents: {
          json: {
            format_version: facts.formatVersions.client_entity,
            'minecraft:client_entity': {
              description: {
                identifier: bedrockId,
                textures: { default: `${facts.paths.resources.entityTextures}/${ns}/${name}` },
              },
            },
          },
        },
      },
    ],
    entries,
    leftOut: [],
  };
}

/** A sounds element's lowering, as the resourcepack plugin gives it. */
function soundsLowering(events: Record<string, string[]>): BedrockLowering {
  return {
    files: [],
    entries: Object.entries(events).map(([event, files]) => ({
      kind: 'sound',
      event,
      definition: { sounds: files.map((name) => ({ name })) },
    })),
    leftOut: [],
  };
}

function languageLowering(code: string, lines: Record<string, string>): BedrockLowering {
  return {
    files: [],
    entries: Object.entries(lines).map(([key, words]) => ({
      kind: 'language',
      pack: 'resources',
      code,
      key,
      text: words,
    })),
    leftOut: [],
  };
}

const TARGETS = ['plain', 'ahead'] as const;

describe.each(TARGETS)('pictures (%s target)', (which) => {
  it('lists block and item pictures, copies them and turns an animation into a flipbook', async () => {
    const addon: TargetAddon = await targetAddon(which);
    const facts = addon.facts;
    const block = blockLowering(facts, 'ruby_mod:ruby_block');
    const item: BedrockLowering = {
      ...itemLowering(facts, 'ruby_mod:ruby'),
      entries: [
        {
          kind: 'picture',
          list: 'item',
          name: 'ruby_mod:item_ruby',
          java: 'assets/ruby_mod/textures/item/ruby.png',
        },
      ],
    };
    const input = inputOf(
      addon,
      [
        element('msm:block', 'ruby_mod:ruby_block', block),
        element('msm:item', 'ruby_mod:ruby', item),
      ],
      {
        assets: [
          { path: 'assets/ruby_mod/textures/block/ruby_block.png', bytes: sheet(3) },
          {
            path: 'assets/ruby_mod/textures/block/ruby_block.png.mcmeta',
            bytes: mcmeta({ frametime: 4, frames: [2, 0, 1], interpolate: true }),
          },
          { path: 'assets/ruby_mod/textures/item/ruby.png', bytes: sheet(2) },
          {
            path: 'assets/ruby_mod/textures/item/ruby.png.mcmeta',
            bytes: mcmeta({ frametime: 2 }),
          },
        ],
      },
    );
    const result = build(input);
    const pack = resources(result.files);
    expect(json(pack, facts.paths.resources.terrainTextureList)).toEqual({
      resource_pack_name: 'Ruby Mod',
      texture_data: {
        'ruby_mod:ruby_block': { textures: ['textures/blocks/ruby_mod/ruby_block'] },
      },
      texture_name: facts.textures.atlases.terrain,
    });
    expect(json(pack, facts.paths.resources.itemTextureList)).toEqual({
      resource_pack_name: 'Ruby Mod',
      texture_data: { 'ruby_mod:item_ruby': { textures: ['textures/items/ruby_mod/ruby'] } },
      texture_name: facts.textures.atlases.item,
    });
    expect(json(pack, facts.paths.resources.flipbookList)).toEqual([
      {
        atlas_tile: 'ruby_mod:ruby_block',
        flipbook_texture: 'textures/blocks/ruby_mod/ruby_block',
        ticks_per_frame: 4,
      },
    ]);
    expect(pack['textures/blocks/ruby_mod/ruby_block.png']).toEqual(sheet(3));
    const still = decodePng(pack['textures/items/ruby_mod/ruby.png'] ?? new Uint8Array());
    expect([still.width, still.height]).toEqual([16, 16]);
    const lines = result.plan.leftOut.map((line) => [line.element.id, line.part, line.reason]);
    expect(lines).toEqual([
      [
        'ruby_mod:ruby_block',
        'its blended frames of its picture assets/ruby_mod/textures/block/ruby_block.png',
        'no-component',
      ],
      [
        'ruby_mod:ruby_block',
        'its frame order of its picture assets/ruby_mod/textures/block/ruby_block.png',
        'no-component',
      ],
      ['ruby_mod:ruby', 'its picture assets/ruby_mod/textures/item/ruby.png', 'no-component'],
    ]);
    expect(result.origins).toContainEqual({
      pack: 'resources',
      path: 'textures/blocks/ruby_mod/ruby_block.png',
      from: { asset: 'assets/ruby_mod/textures/block/ruby_block.png' },
    });
  });

  it('keeps an animation in sheet order whole, and leaves non-square frames still', async () => {
    const addon = await targetAddon(which);
    const facts = addon.facts;
    const inOrder = build(
      inputOf(
        addon,
        [element('msm:block', 'ruby_mod:ruby_block', blockLowering(facts, 'ruby_mod:ruby_block'))],
        {
          assets: [
            { path: 'assets/ruby_mod/textures/block/ruby_block.png', bytes: sheet(2) },
            {
              path: 'assets/ruby_mod/textures/block/ruby_block.png.mcmeta',
              bytes: mcmeta({ frames: [0, { index: 1, time: 1 }] }),
            },
          ],
        },
      ),
    );
    expect(inOrder.plan.goes).toHaveLength(1);
    expect(json(resources(inOrder.files), facts.paths.resources.flipbookList)).toEqual([
      {
        atlas_tile: 'ruby_mod:ruby_block',
        flipbook_texture: 'textures/blocks/ruby_mod/ruby_block',
        ticks_per_frame: 1,
      },
    ]);
    const wide = build(
      inputOf(
        addon,
        [element('msm:block', 'ruby_mod:ruby_block', blockLowering(facts, 'ruby_mod:ruby_block'))],
        {
          assets: [
            { path: 'assets/ruby_mod/textures/block/ruby_block.png', bytes: sheet(2) },
            {
              path: 'assets/ruby_mod/textures/block/ruby_block.png.mcmeta',
              bytes: mcmeta({ width: 8 }),
            },
          ],
        },
      ),
    );
    expect(resources(wide.files)[facts.paths.resources.flipbookList]).toBeUndefined();
    expect(wide.plan.leftOut.map((line) => line.part)).toEqual([
      'the animation of its picture assets/ruby_mod/textures/block/ruby_block.png',
    ]);
  });

  it("copies a mob's picture to the path its client entity names, with no entry asking", async () => {
    const addon = await targetAddon(which);
    const facts = addon.facts;
    const result = build(
      inputOf(
        addon,
        [
          element(
            'msm:entity',
            'ruby_mod:golem',
            mobLowering(facts, 'ruby_mod:golem', ['mob'], {}),
          ),
        ],
        {
          assets: [{ path: 'assets/ruby_mod/textures/entity/golem.png', bytes: picture(64, 64) }],
        },
      ),
    );
    expect(result.plan.goes).toEqual([{ id: 'ruby_mod:golem', kind: 'msm:entity' }]);
    expect(resources(result.files)['textures/entity/ruby_mod/golem.png']).toEqual(picture(64, 64));
    expect(result.origins).toContainEqual({
      pack: 'resources',
      path: 'textures/entity/ruby_mod/golem.png',
      from: { asset: 'assets/ruby_mod/textures/entity/golem.png' },
    });
  });

  it('names two pictures that meet on one short name and keeps the first', async () => {
    const addon = await targetAddon(which);
    const facts = addon.facts;
    const one = blockLowering(facts, 'ruby_mod:a_b');
    const two: BedrockLowering = {
      ...blockLowering(facts, 'ruby_mod:a_c'),
      entries: [
        {
          kind: 'picture',
          list: 'terrain',
          name: 'ruby_mod:a_b',
          java: 'assets/ruby_mod/textures/block/a-b.png',
        },
      ],
    };
    const result = build(
      inputOf(
        addon,
        [element('msm:block', 'ruby_mod:a_b', one), element('msm:block', 'ruby_mod:a_c', two)],
        {
          assets: [
            { path: 'assets/ruby_mod/textures/block/a_b.png', bytes: picture() },
            { path: 'assets/ruby_mod/textures/block/a-b.png', bytes: picture() },
          ],
        },
      ),
    );
    const list = json(resources(result.files), facts.paths.resources.terrainTextureList) as {
      texture_data: Record<string, Json>;
    };
    expect(list.texture_data).toEqual({
      'ruby_mod:a_b': { textures: ['textures/blocks/ruby_mod/a-b'] },
    });
    expect(result.plan.leftOut.map((line) => [line.element.id, line.reason])).toContainEqual([
      'ruby_mod:a_b',
      'identifier-clash',
    ]);
  });
});

describe.each(TARGETS)('words (%s target)', (which) => {
  it('writes two languages, the English words where one lacks a line, and the pack lines', async () => {
    const addon = await targetAddon(which);
    const facts = addon.facts;
    const block = blockLowering(facts, 'ruby_mod:ruby_block');
    const result = build(
      inputOf(
        addon,
        [
          element(
            'minecraft:lang',
            'ruby_mod:de_de',
            languageLowering('de_DE', {
              'tile.ruby_mod:ruby_block.name': 'Rubinblock',
              'tile.ruby_mod:gone.name': 'Weg',
            }),
          ),
          element(
            'minecraft:lang',
            'ruby_mod:en_us',
            languageLowering('en_US', {
              'tile.ruby_mod:ruby_block.name': 'Block of Ruby',
              'subtitles.ruby_mod.chime': 'Ruby chimes',
            }),
          ),
          element('msm:block', 'ruby_mod:ruby_block', block),
        ],
        { assets: [{ path: 'assets/ruby_mod/textures/block/ruby_block.png', bytes: picture() }] },
      ),
    );
    const pack = resources(result.files);
    expect(json(pack, facts.paths.languagesList)).toEqual(['de_DE', 'en_US']);
    expect(text(pack, 'texts/de_DE.lang')).toBe(
      [
        'pack.description=Rubies and more.',
        'pack.name=Ruby Mod (resources)',
        'subtitles.ruby_mod.chime=Ruby chimes',
        'tile.ruby_mod:ruby_block.name=Rubinblock',
        '',
      ].join('\n'),
    );
    expect(text(pack, 'texts/en_US.lang')).toBe(
      [
        'pack.description=Rubies and more.',
        'pack.name=Ruby Mod (resources)',
        'subtitles.ruby_mod.chime=Ruby chimes',
        'tile.ruby_mod:ruby_block.name=Block of Ruby',
        '',
      ].join('\n'),
    );
    const bp = behaviour(result.files);
    expect(json(bp, facts.paths.languagesList)).toEqual(['de_DE', 'en_US']);
    expect(text(bp, 'texts/de_DE.lang')).toBe(
      'pack.description=Rubies and more.\npack.name=Ruby Mod (behaviour)\n',
    );
    expect(result.plan.shared.languages).toBe(2);
    expect(result.plan.goes.map((ref) => ref.id)).toEqual([
      'ruby_mod:de_de',
      'ruby_mod:en_us',
      'ruby_mod:ruby_block',
    ]);
  });
});

describe.each(TARGETS)('sounds (%s target)', (which) => {
  it('defines each event under its Bedrock name, copies its tone and hooks the mobs', async () => {
    const addon = await targetAddon(which);
    const facts = addon.facts;
    const sounds = soundsLowering({
      'ruby_mod:golem.hum': ['assets/ruby_mod/sounds/golem/hum.ogg'],
      'ruby_mod:block.ruby/chime': [
        'assets/ruby_mod/sounds/chime.ogg',
        'assets/ruby_mod/sounds/missing.ogg',
      ],
    });
    const golem = mobLowering(facts, 'ruby_mod:golem', ['golem', 'monster'], {
      ambient: 'ruby_mod:golem.hum',
      hurt: 'ruby_mod:golem.ouch',
    });
    const input = inputOf(
      addon,
      [
        element('minecraft:sounds', 'ruby_mod:sounds', sounds),
        element('msm:entity', 'ruby_mod:golem', golem),
      ],
      {
        assets: [
          { path: 'assets/ruby_mod/sounds/golem/hum.ogg', bytes: TONE },
          { path: 'assets/ruby_mod/sounds/chime.ogg', bytes: TONE },
          { path: 'assets/ruby_mod/textures/entity/golem.png', bytes: picture(64, 64) },
        ],
      },
    );
    const result = build(input);
    const pack = resources(result.files);
    expect(json(pack, facts.paths.resources.soundDefinitions)).toEqual({
      format_version: facts.formatVersions.sound_definitions,
      sound_definitions: {
        'ruby_mod.block.ruby.chime': { sounds: [{ name: 'sounds/ruby_mod/chime' }] },
        'ruby_mod.golem.hum': {
          category: 'hostile',
          sounds: [{ name: 'sounds/ruby_mod/golem/hum' }],
        },
      },
    });
    expect(json(pack, facts.paths.resources.soundsList)).toEqual({
      [facts.sounds.sections.entities]: {
        entities: { 'ruby_mod:golem': { events: { ambient: 'ruby_mod.golem.hum' } } },
      },
    });
    expect(pack['sounds/ruby_mod/golem/hum.ogg']).toEqual(TONE);
    expect(pack['sounds/ruby_mod/chime.ogg']).toEqual(TONE);
    expect(result.plan.leftOut.map((line) => [line.element.id, line.part, line.reason])).toEqual([
      [
        'ruby_mod:sounds',
        "the sound ruby_mod:block.ruby/chime's file assets/ruby_mod/sounds/missing.ogg",
        'missing-name',
      ],
      ['ruby_mod:golem', 'its hurt sound', 'missing-name'],
    ]);
    expect(plan(input).shared.sounds).toBe(2);
  });

  it('takes neutral for a mob that is not a monster and leaves two events of one name out', async () => {
    const addon = await targetAddon(which);
    const facts = addon.facts;
    const sounds = soundsLowering({
      'ruby_mod:a/b': ['assets/ruby_mod/sounds/a.ogg'],
      'ruby_mod:a.b': ['assets/ruby_mod/sounds/a.ogg'],
      'ruby_mod:moo': ['assets/ruby_mod/sounds/a.ogg'],
    });
    const cow = mobLowering(facts, 'ruby_mod:cow', ['cow'], { ambient: 'ruby_mod:moo' });
    const result = build(
      inputOf(
        addon,
        [
          element('minecraft:sounds', 'ruby_mod:sounds', sounds),
          element('msm:entity', 'ruby_mod:cow', cow),
        ],
        {
          assets: [
            { path: 'assets/ruby_mod/sounds/a.ogg', bytes: TONE },
            { path: 'assets/ruby_mod/textures/entity/cow.png', bytes: picture(64, 64) },
          ],
        },
      ),
    );
    const definitions = json(resources(result.files), facts.paths.resources.soundDefinitions) as {
      sound_definitions: Record<string, Json>;
    };
    expect(definitions.sound_definitions).toEqual({
      'ruby_mod.moo': { category: 'neutral', sounds: [{ name: 'sounds/ruby_mod/a' }] },
    });
    expect(result.plan.leftOut.filter((line) => line.reason === 'identifier-clash')).toHaveLength(
      2,
    );
  });

  it('names Bedrock event names by one rule', () => {
    expect(bedrockSoundEvent('ruby_mod:block.ruby/chime')).toBe('ruby_mod.block.ruby.chime');
    expect(bedrockSoundEvent('hum')).toBe('minecraft.hum');
  });
});

describe('the same input twice', () => {
  it('gives the same bytes', async () => {
    const addon = await targetAddon('plain');
    const facts = addon.facts;
    const make = () =>
      build(
        inputOf(
          addon,
          [
            element(
              'msm:block',
              'ruby_mod:ruby_block',
              blockLowering(facts, 'ruby_mod:ruby_block'),
            ),
            element(
              'minecraft:sounds',
              'ruby_mod:sounds',
              soundsLowering({ 'ruby_mod:hum': ['assets/ruby_mod/sounds/a.ogg'] }),
            ),
          ],
          {
            assets: [
              { path: 'assets/ruby_mod/textures/block/ruby_block.png', bytes: sheet(2) },
              { path: 'assets/ruby_mod/textures/block/ruby_block.png.mcmeta', bytes: mcmeta({}) },
              { path: 'assets/ruby_mod/sounds/a.ogg', bytes: TONE },
            ],
          },
        ),
      ).files;
    expect(make()).toEqual(make());
  });
});
