/**
 * The converters' leftovers of B1377b's check over the library (B1377c): noise settings with no
 * default block, the environment attribute 26.4 added, an enchantment's block state provider and
 * item components in a command's item stacks. Made-up MSM inputs in the current formats; no
 * Mojang file is read.
 */
import type { Json, OutputFile } from '@msm/plugin-api';
import { describe, expect, it } from 'vitest';
import { convertLowered, FORMAT_PROBLEM_CODES } from '../src/formats/index';

const json = (path: string, contents: Json): OutputFile => ({
  path,
  layer: 'datapack',
  contents,
});

const fn = (lines: readonly string[]): OutputFile => ({
  path: 'data/demo/function/give.mcfunction',
  layer: 'datapack',
  language: 'mcfunction',
  contents: new TextEncoder().encode(`${lines.join('\n')}\n`),
});

const textOf = (file: OutputFile | undefined): string[] =>
  new TextDecoder()
    .decode((file?.contents ?? {}) as Uint8Array)
    .replace(/\n$/, '')
    .split('\n');

const dropped = (what: string): string =>
  `${what} is not on this older version of Minecraft (1.21.11), so it is left out.`;
const refused = (what: string): string =>
  `${what} is not on this older version of Minecraft (1.21.11), so this part cannot come and is left out of the mod.`;

/** Noise settings as 26.4 writes them: no `default_block`. */
const SETTINGS_26_4: Json = {
  sea_level: 63,
  default_fluid: 'minecraft:water',
  disable_mob_generation: false,
  legacy_random_source: false,
  noise: { min_y: -64, height: 384 },
  noise_router: {},
  spawn_target: [],
  material_rule: { type: 'minecraft:sequence', sequence: [] },
};

describe('noise settings with no default block (26.4)', () => {
  it('get stone, as 1.21.11 needs one, with no sentence', () => {
    const { files, problems } = convertLowered([
      json('data/demo/worldgen/noise_settings/hills.json', SETTINGS_26_4),
    ]);
    expect(problems).toEqual([]);
    expect(((files[0]?.contents ?? {}) as Record<string, Json>).default_block).toEqual({
      Name: 'minecraft:stone',
    });
  });

  it('keep their own default block when they have one', () => {
    const { files } = convertLowered([
      json('data/demo/worldgen/noise_settings/hills.json', {
        ...(SETTINGS_26_4 as Record<string, Json>),
        default_block: 'minecraft:deepslate',
      }),
    ]);
    expect(((files[0]?.contents ?? {}) as Record<string, Json>).default_block).toEqual({
      Name: 'minecraft:deepslate',
    });
  });

  it('inline in a dimension get stone too', () => {
    const { files } = convertLowered([
      json('data/demo/dimension/hills.json', {
        type: 'minecraft:overworld',
        generator: {
          type: 'minecraft:noise',
          biome_source: { type: 'minecraft:fixed', biome: 'minecraft:plains' },
          settings: SETTINGS_26_4,
        },
      }),
    ]);
    const generator = ((files[0]?.contents ?? {}) as Record<string, Record<string, Json>>)
      .generator;
    expect(((generator?.settings ?? {}) as Record<string, Json>).default_block).toEqual({
      Name: 'minecraft:stone',
    });
  });
});

describe("a dimension type's sky occluder (26.4)", () => {
  it('is left out with a sentence; the rest comes', () => {
    const { files, problems } = convertLowered([
      json('data/demo/dimension_type/frost.json', {
        ambient_light: 0.1,
        attributes: {
          'minecraft:visual/has_sky_occluder': true,
          'minecraft:visual/sky_color': '#88aaff',
        },
      }),
    ]);
    expect(files[0]?.contents).toEqual({
      ambient_light: 0.1,
      attributes: { 'minecraft:visual/sky_color': '#88aaff' },
    });
    expect(problems.map((problem) => [problem.severity, problem.code, problem.message])).toEqual([
      ['warning', FORMAT_PROBLEM_CODES.dropped, dropped('The setting "visual/has_sky_occluder"')],
    ]);
  });
});

describe("an enchantment's block state provider", () => {
  const disk = (
    blockState: Json,
    requirements: Json = { type: 'minecraft:random_chance', chance: 0.5 },
  ): Json => ({
    description: 'Rime',
    effects: {
      'minecraft:location_changed': [
        {
          effect: {
            type: 'minecraft:replace_disk',
            block_state: blockState,
            height: 1,
            radius: 3,
            predicate: { type: 'minecraft:matching_blocks', blocks: 'minecraft:water' },
          },
          requirements,
        },
      ],
    },
  });

  it('is converted with its block state; the requirements too', () => {
    const { files, problems } = convertLowered([
      json(
        'data/demo/enchantment/rime.json',
        disk({
          type: 'minecraft:simple',
          state: { id: 'minecraft:frosted_ice', properties: { age: '0' } },
        }),
      ),
    ]);
    expect(problems).toEqual([]);
    const effects = (files[0]?.contents ?? {}) as Record<string, Record<string, Json[]>>;
    const first = (effects.effects?.['minecraft:location_changed']?.[0] ?? {}) as Record<
      string,
      Record<string, Json>
    >;
    const effect = first.effect;
    expect(effect?.block_state).toEqual({
      type: 'minecraft:simple_state_provider',
      state: { Name: 'minecraft:frosted_ice', Properties: { age: '0' } },
    });
    // A block predicate keeps its shape.
    expect(effect?.predicate).toEqual({
      type: 'minecraft:matching_blocks',
      blocks: 'minecraft:water',
    });
  });

  it("is left alone once in 1.21.11's shape", () => {
    const older = disk(
      {
        type: 'minecraft:simple_state_provider',
        state: { Name: 'minecraft:frosted_ice', Properties: { age: '0' } },
      },
      { condition: 'minecraft:random_chance', chance: 0.5 },
    );
    const { files, problems } = convertLowered([json('data/demo/enchantment/rime.json', older)]);
    expect(problems).toEqual([]);
    expect(files[0]?.contents).toEqual(older);
  });

  it('is refused by id, with the sentence', () => {
    const { files, problems } = convertLowered([
      json('data/demo/enchantment/rime.json', disk('demo:ice_mix')),
    ]);
    expect(files).toEqual([]);
    expect(problems.map((problem) => problem.message)).toEqual([
      refused('A block chooser given by its id'),
    ]);
  });
});

describe("a command's item stacks with components (B1377c)", () => {
  const LINES: readonly (readonly [string, string, string])[] = [
    [
      'a renamed component',
      'give @s minecraft:wooden_sword[minecraft:attack_animation="stab",minecraft:custom_name="Poker"] 1',
      'give @s minecraft:wooden_sword[minecraft:swing_animation="stab",minecraft:custom_name="Poker"] 1',
    ],
    [
      'a remainder by id alone, without namespaces, to a selector with spaces',
      'give @a[tag=msm.player, limit=1] bucket[use_remainder="minecraft:bowl"]',
      'give @a[tag=msm.player, limit=1] bucket[use_remainder={id:"minecraft:bowl"}]',
    ],
    [
      'an item put in a slot',
      'item replace entity @s weapon.mainhand with minecraft:stick[minecraft:attack_animation="whack",!minecraft:food]',
      'item replace entity @s weapon.mainhand with minecraft:stick[minecraft:swing_animation="whack",!minecraft:food]',
    ],
  ];

  it.each(LINES)('converts %s', (_name, current, older) => {
    const { files, problems } = convertLowered([fn([current])]);
    expect(problems).toEqual([]);
    expect(textOf(files[0])).toEqual([older]);
  });

  it.each(LINES)('leaves %s alone once in 1.21.11 shape', (_name, _current, older) => {
    const file = fn([older]);
    const { files, problems } = convertLowered([file]);
    expect(problems).toEqual([]);
    expect(files[0]).toBe(file);
  });

  it('leaves a give with no components, or none 1.21.11 reads differently, as it is', () => {
    const file = fn([
      'give @s minecraft:diamond 3',
      'give @p minecraft:stick[minecraft:custom_name="Wand",minecraft:max_stack_size=1]',
      '$give @s minecraft:stick[minecraft:custom_name=$(name)]',
    ]);
    const { files, problems } = convertLowered([file]);
    expect(problems).toEqual([]);
    expect(files[0]).toBe(file);
  });

  it('drops a component 1.21.11 lacks with its sentence and gives the rest', () => {
    const { files, problems } = convertLowered([
      fn(['give @s minecraft:apple[minecraft:compostable=0.5,minecraft:max_stack_size=16] 2']),
    ]);
    expect(textOf(files[0])).toEqual(['give @s minecraft:apple[minecraft:max_stack_size=16] 2']);
    expect(problems).toEqual([
      {
        severity: 'warning',
        code: FORMAT_PROBLEM_CODES.dropped,
        file: 'data/demo/function/give.mcfunction',
        message: dropped('The compost chance of an item'),
      },
    ]);
  });

  it('refuses a list it cannot read that names a component 1.21.11 reads differently', () => {
    const { files, problems } = convertLowered([
      fn(['$give @s minecraft:wooden_sword[minecraft:attack_animation=$(swing)]']),
    ]);
    expect(files).toEqual([]);
    expect(problems).toEqual([
      {
        severity: 'error',
        code: FORMAT_PROBLEM_CODES.refused,
        file: 'data/demo/function/give.mcfunction',
        message: refused(
          'The item component "minecraft:attack_animation" written in a way MSM cannot rewrite',
        ),
      },
    ]);
  });

  it('refuses a list it cannot read that names a component 1.21.11 lacks, in its words', () => {
    const { problems } = convertLowered([
      fn(['$give @s minecraft:apple[minecraft:compostable=$(chance)]']),
    ]);
    expect(problems.map((problem) => problem.message)).toEqual([
      refused('The compost chance of an item'),
    ]);
  });
});

describe("a trader's and a village job's trade sets (B1377c, B1383c)", () => {
  const trader = (sets: readonly string[]): OutputFile => ({
    path: 'msm/demo/entities/merchant.json',
    layer: 'msm',
    contents: {
      components: {
        'minecraft:max_stack_size': 1,
        'msm:trader': {
          trade_sets: sets.map((set, index) => ({ level: index + 1, trade_set: set })),
        },
      },
    },
  });

  it("takes the trader away, the mod's own sets with Minecraft's: 1.21.11 has no trade sets", () => {
    for (const sets of [
      ['minecraft:wandering_trader/buying', 'demo:fish', 'farmer'],
      ['minecraft:wandering_trader/common'],
      ['demo:fish'],
    ]) {
      const { files, problems } = convertLowered([trader(sets)]);
      // The data pack plugin's validator says it once for the mob (`datapack.not-in-this-version`).
      expect(problems).toEqual([]);
      expect(files[0]?.contents).toEqual({ components: { 'minecraft:max_stack_size': 1 } });
    }
  });

  it("takes a job's trade sets off its definition, and keeps the job", () => {
    const job = (data: Json): OutputFile => ({
      path: 'msm/demo/villager_profession/potter.json',
      layer: 'msm',
      contents: data,
    });
    const named = {
      format: 1,
      job_site: 'demo:wheel',
      trade_sets: [1, 2, 3, 4, 5].map((level) => `demo:potter/level_${level}`),
    };
    const { files, problems } = convertLowered([job(named)]);
    expect(problems).toEqual([]);
    expect(files[0]?.contents).toEqual({ format: 1, job_site: 'demo:wheel' });
    // A job with the runtime's default sets has none written, and comes as it is.
    const plain = job({ format: 1, job_site: 'demo:wheel' });
    expect(convertLowered([plain]).files[0]).toBe(plain);
  });
});

describe("an advancement's damage test with entity predicates (B1398's follow-up)", () => {
  const hurt = (damage: Json): OutputFile =>
    json('data/demo/advancement/hurt.json', {
      criteria: {
        hurt: { trigger: 'minecraft:entity_hurt_player', conditions: { damage } },
      },
    });
  const damageOf = (file: OutputFile | undefined): unknown =>
    (
      (file?.contents ?? {}) as {
        criteria: Record<string, { conditions: { damage: unknown } }>;
      }
    ).criteria.hurt?.conditions.damage;

  it("converts the attacker's test to 1.21.11's fields, the team kept, with the kind test", () => {
    const { files, problems } = convertLowered([
      hurt({
        source_entity: {
          'minecraft:entity_type': 'minecraft:player',
          'minecraft:team': 'seekers',
        },
        direct_entity: { 'minecraft:entity_tags': { any_of: ['minecraft:arrows'] } },
        type: { source_entity: { 'minecraft:team': 'seekers' } },
        dealt: { min: 1 },
      }),
    ]);
    expect(problems).toEqual([]);
    expect(damageOf(files[0])).toEqual({
      source_entity: { type: 'minecraft:player', team: 'seekers' },
      direct_entity: { type: '#minecraft:arrows' },
      type: { source_entity: { team: 'seekers' } },
      dealt: { min: 1 },
    });
  });

  it("leaves a test already in 1.21.11's form as it is", () => {
    const damage: Json = { source_entity: { type: 'minecraft:player', team: 'seekers' } };
    const { files, problems } = convertLowered([hurt(damage)]);
    expect(problems).toEqual([]);
    expect(damageOf(files[0])).toEqual(damage);
  });
});

describe("a project's texture sidecar, read as bytes (B1377c)", () => {
  const utf8 = new TextEncoder();
  const sidecar = (text: string, schema?: string): OutputFile => ({
    path: 'assets/ruby/textures/block/glow.png.mcmeta',
    layer: 'resourcepack',
    ...(schema === undefined ? {} : { schema }),
    contents: utf8.encode(text),
  });
  const SCHEMA = 'resource:texture_meta';

  it('is read as JSON and converted, its palette left out with the sentence', () => {
    const { files, problems } = convertLowered([
      sidecar('{"animation":{"frametime":2},"palette":{"colors":[]}}', SCHEMA),
    ]);
    expect(files[0]?.contents).toEqual({ animation: { frametime: 2 } });
    expect(problems.map((problem) => problem.code)).toEqual([FORMAT_PROBLEM_CODES.dropped]);
  });

  it('keeps its bytes when nothing changes, when it is not JSON, and as a kept file', () => {
    for (const file of [
      sidecar('{"animation":{}}', SCHEMA),
      sidecar('{ not json', SCHEMA),
      sidecar('{"animation":{},"palette":{"colors":[]}}'),
    ]) {
      expect(convertLowered([file])).toEqual({ files: [file], problems: [] });
    }
  });
});
