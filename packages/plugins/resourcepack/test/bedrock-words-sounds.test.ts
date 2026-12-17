/**
 * Words and sounds on Bedrock (ADR 0155 D6, A3, EL10, EL16; B1304): `minecraft:lang` to language
 * lines in the facts' key forms and codes, `minecraft:sounds` to sound entries naming the
 * project's files, with the real add-on facts of every built-in target, on MSM's own made-up
 * elements.
 */
import type { BedrockAddonFacts, BedrockLowerContext, Element, JsonObject } from '@msm/plugin-api';
import { targetById } from '@msm/targets';
import { beforeAll, describe, expect, it } from 'vitest';
import { lower } from '../src/bedrock/index';
import { bedrockKey } from '../src/bedrock/words';
import { targetsWith, targetsWithout } from './targets-with';

/** Every built-in target with Bedrock add-on facts: the same answers on each. */
const TARGETS = targetsWith((target) => target.loadBedrockAddonFacts).map(
  (bundle) => bundle.target.id,
);
/** The built-in targets without them (an older target, ADR 0158 D9). */
const WITHOUT = targetsWithout((target) => target.loadBedrockAddonFacts).map(
  (bundle) => bundle.target.id,
);
const facts: Record<string, BedrockAddonFacts> = {};

beforeAll(async () => {
  for (const id of TARGETS) {
    const loaded = await targetById(id)?.target.loadBedrockAddonFacts?.();
    if (loaded === undefined) throw new Error(`${id} has no add-on facts`);
    facts[id] = loaded;
  }
});

function element(kind: string, id: string, data: JsonObject): Element {
  return {
    formatVersion: 1,
    id: id as `${string}:${string}`,
    kind,
    data,
    meta: { createdAt: '2026-12-11T00:00:00.000Z' },
  };
}

function contextFor(target: string, entities: readonly string[] = []): BedrockLowerContext {
  return {
    facts: facts[target] as BedrockAddonFacts,
    target: {} as BedrockLowerContext['target'],
    bedrockId: 'ruby_mod:thing',
    pictureOf: () => undefined,
    projectElement: (kind, id) =>
      kind === 'msm:entity' && entities.includes(id) ? element(kind, id, {}) : undefined,
  };
}

describe.each(TARGETS)('words on %s', (target) => {
  it('writes each key in the facts form and the locale as a Bedrock code', async () => {
    const lang = element('minecraft:lang', 'ruby_mod:de_de', {
      'block.ruby_mod.ruby_block': 'Rubinblock',
      'block.ruby_mod.gems.ruby-ore': 'Rubinerz',
      'item.ruby_mod.ruby': 'Rubin',
      'entity.ruby_mod.golem': 'Golem',
      'item.ruby_mod.golem_spawn_egg': 'Golem-Spawn-Ei',
      'item.ruby_mod.lone_spawn_egg': 'Kein Mob',
      'subtitles.ruby_mod.chime': 'Rubin klingt',
    });
    const lowering = await lower(lang, contextFor(target, ['ruby_mod:golem']));
    expect(lowering.leftOut).toEqual([]);
    expect(
      lowering.entries.map(
        (entry) => entry.kind === 'language' && [entry.code, entry.key, entry.text],
      ),
    ).toEqual([
      ['de_DE', 'tile.ruby_mod:gems_ruby_ore.name', 'Rubinerz'],
      ['de_DE', 'tile.ruby_mod:ruby_block.name', 'Rubinblock'],
      ['de_DE', 'entity.ruby_mod:golem.name', 'Golem'],
      ['de_DE', 'item.spawn_egg.entity.ruby_mod:golem.name', 'Golem-Spawn-Ei'],
      ['de_DE', 'item.ruby_mod:lone_spawn_egg.name', 'Kein Mob'],
      ['de_DE', 'item.ruby_mod:ruby.name', 'Rubin'],
      ['de_DE', 'subtitles.ruby_mod.chime', 'Rubin klingt'],
    ]);
    for (const entry of lowering.entries) expect(entry).toMatchObject({ pack: 'resources' });
  });

  it('maps Norwegian by hand and leaves a locale Bedrock lacks out', async () => {
    const norsk = await lower(
      element('minecraft:lang', 'ruby_mod:no_no', { 'item.ruby_mod.ruby': 'Rubin' }),
      contextFor(target),
    );
    expect(norsk.entries[0]).toMatchObject({ code: 'nb_NO' });
    const pirate = await lower(
      element('minecraft:lang', 'ruby_mod:en_pt', { 'item.ruby_mod.ruby': 'Shiny' }),
      contextFor(target),
    );
    expect(pirate).toEqual({
      files: [],
      entries: [],
      leftOut: [
        {
          element: { id: 'ruby_mod:en_pt', kind: 'minecraft:lang' },
          reason: 'language',
          words: 'Bedrock has no language for the Java locale en_pt.',
        },
      ],
    });
  });

  it("names Minecraft's own words and line breaks", async () => {
    const lowering = await lower(
      element('minecraft:lang', 'ruby_mod:en_us', {
        'block.minecraft.stone': 'Rock',
        'item.ruby_mod.ruby': 'A ruby\nshining',
      }),
      contextFor(target),
    );
    expect(lowering.entries).toHaveLength(1);
    expect(lowering.leftOut.map((line) => [line.part, line.reason, line.at])).toEqual([
      ['the line block.minecraft.stone', 'minecraft-content', '/block.minecraft.stone'],
      ['the line item.ruby_mod.ruby', 'formatting', '/item.ruby_mod.ruby'],
    ]);
    const only = await lower(
      element('minecraft:lang', 'ruby_mod:en_us', { 'block.minecraft.stone': 'Rock' }),
      contextFor(target),
    );
    expect(only.leftOut).toHaveLength(1);
    expect(only.leftOut[0]?.part).toBeUndefined();
  });

  it('keeps a key that is not a thing as it is', () => {
    const answer = bedrockKey(
      'death.attack.ruby_mod.shard',
      facts[target] as BedrockAddonFacts,
      () => false,
    );
    expect(answer).toEqual({ key: 'death.attack.ruby_mod.shard' });
  });
});

describe.each(TARGETS)('sounds on %s', (target) => {
  it("gives each event its project files with Java's values", async () => {
    const sounds = element('minecraft:sounds', 'ruby_mod:sounds', {
      'block.ruby.chime': {
        sounds: [
          'ruby_mod:block/ruby/chime1',
          { name: 'ruby_mod:block/ruby/chime2', volume: 0.8, pitch: 1.5, weight: 2, stream: true },
        ],
      },
      'golem.hum': { sounds: [{ name: 'ruby_mod:golem/hum', attenuation_distance: 24 }] },
    });
    const lowering = await lower(sounds, contextFor(target));
    expect(lowering.leftOut).toEqual([]);
    expect(lowering.entries).toEqual([
      {
        kind: 'sound',
        event: 'ruby_mod:block.ruby.chime',
        definition: {
          sounds: [
            { name: 'assets/ruby_mod/sounds/block/ruby/chime1.ogg' },
            {
              name: 'assets/ruby_mod/sounds/block/ruby/chime2.ogg',
              pitch: 1.5,
              stream: true,
              volume: 0.8,
              weight: 2,
            },
          ],
        },
      },
      {
        kind: 'sound',
        event: 'ruby_mod:golem.hum',
        definition: {
          max_distance: 24,
          sounds: [{ name: 'assets/ruby_mod/sounds/golem/hum.ogg' }],
        },
      },
    ]);
  });

  it("leaves Minecraft's files, other events, subtitles and preloading out by name", async () => {
    const sounds = element('minecraft:sounds', 'ruby_mod:sounds', {
      mixed: {
        sounds: [
          'minecraft:block/amethyst/resonate1',
          { name: 'ruby_mod:mixed', preload: true },
          { name: 'ruby_mod:other', type: 'event' },
        ],
        subtitle: 'subtitles.ruby_mod.mixed',
      },
      vanilla: { sounds: ['minecraft:mob/irongolem/hit1'] },
    });
    const lowering = await lower(sounds, contextFor(target));
    expect(lowering.entries.map((entry) => entry.kind === 'sound' && entry.event)).toEqual([
      'ruby_mod:mixed',
    ]);
    expect(lowering.leftOut.map((line) => [line.part, line.reason, line.at])).toEqual([
      ["the sound ruby_mod:mixed's entry ruby_mod:other", 'no-component', '/mixed/sounds/2'],
      [
        "the sound ruby_mod:mixed's file minecraft:block/amethyst/resonate1",
        'not-checked',
        '/mixed/sounds/0',
      ],
      ["the sound ruby_mod:mixed's subtitle", 'no-component', '/mixed/subtitle'],
      ["the sound ruby_mod:mixed's preloading", 'no-component', '/mixed/sounds/1'],
      [
        "the sound ruby_mod:vanilla's file minecraft:mob/irongolem/hit1",
        'not-checked',
        '/vanilla/sounds/0',
      ],
      ['the sound ruby_mod:vanilla', 'missing-name', '/vanilla'],
    ]);
  });

  it("leaves a sounds file of only Minecraft's files, or of Minecraft, out whole", async () => {
    const only = await lower(
      element('minecraft:sounds', 'ruby_mod:sounds', {
        hit: { sounds: ['minecraft:mob/irongolem/hit1'] },
      }),
      contextFor(target),
    );
    expect(only.entries).toEqual([]);
    expect(only.leftOut.map((line) => [line.part, line.reason])).toEqual([
      [undefined, 'not-checked'],
    ]);
    const minecraft = await lower(
      element('minecraft:sounds', 'minecraft:sounds', { hit: { sounds: ['ruby_mod:hit'] } }),
      contextFor(target),
    );
    expect(minecraft.leftOut.map((line) => [line.part, line.reason])).toEqual([
      [undefined, 'minecraft-content'],
    ]);
  });
});

describe('a target without Bedrock add-on facts', () => {
  it.runIf(WITHOUT.length > 0).each(WITHOUT)(
    'has neither add-on nor conversion facts on %s, so no words or sounds are lowered for Bedrock there',
    (id) => {
      const target = targetById(id)?.target;
      expect(target).toBeDefined();
      expect(target?.loadBedrockAddonFacts).toBeUndefined();
      expect(target?.loadConversionFacts).toBeUndefined();
    },
  );
});
