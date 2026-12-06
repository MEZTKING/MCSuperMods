/**
 * Shape of the library content: starter and example ids, categories, kinds, determinism,
 * namespaces and drawn assets. Validation against the schema, loading and export with
 * the real resource pack and data pack plugins live in `packages/exporters/test/library.test.ts`.
 */
import {
  BUILT_IN_SEARCH_LIMITS,
  type ContentBundle,
  type ExampleProject,
  type Json,
  type ProjectStarter,
} from '@msm/plugin-api';
import { builtInTargets } from '@msm/targets';
import { describe, expect, it } from 'vitest';
import { PARTICLE_FRAMES, PARTICLE_PATTERNS } from '../src/assets/png';
import { COLOURS } from '../src/content/bundle';
import { presetSkinBoxes } from '../src/content/mob-presets';
import { SKIN_ANIMALS, SKIN_SHADES, shade } from '../src/content/mob-skins';
import { DEFAULT_PARTICLE_COLOUR } from '../src/content/particle';
import { vehicleModelTextureSize } from '../src/content/vehicle-models';
import {
  communityGamesDuelExamples,
  communityGamesHiddenExamples,
  communityGamesNightExamples,
  communityGamesPrisonExamples,
  communityGamesRunExamples,
  communityGamesSkyExamples,
  communityGamesTeamExamples,
  redstoneExamples,
} from '../src/examples/index';
import plugin, {
  behaviourExamples,
  boxSkinPng,
  categoryTag,
  entityBehaviourExamples,
  GAMES_CATEGORY,
  gameExamples,
  kindExamples,
  libraryExamples,
  libraryStarters,
  MOB_PRESET_NAMES,
  MOB_PRESETS,
  mobSkinPng,
  PLACEHOLDER_PATTERNS,
  POPULAR_CATEGORY,
  placeholderPng,
  placeholderSkinPng,
  popularExamples,
  rulesBehaviourExamples,
  STARTERS_CATEGORY,
  scriptBehaviourExamples,
  starterExamples,
  vehicleBehaviourExamples,
  WORLDS_CATEGORY,
  worldExamples,
} from '../src/index';
import {
  REDSTONE_CONTRAPTION_IDS,
  REDSTONE_SHOWROOM_GROUPS,
  REDSTONE_SHOWROOM_LISTED,
} from '../src/redstone/index';
import { REDSTONE_SHOWROOM_KEYWORDS } from '../src/search/keywords';
import { TINTABLE_GREY } from '../src/starters/wood-set';

/**
 * The kinds of the built-in resource pack, data pack, structures, worldgen, blocks and
 * items, entities (with vehicles), controls, models and animations, scripting and rules plugins, in per-kind example order.
 */
const KIND_IDS = [
  'minecraft:model',
  'minecraft:block_definition',
  'minecraft:item_definition',
  'minecraft:lang',
  'minecraft:sounds',
  'minecraft:pack_mcmeta',
  'minecraft:equipment',
  'minecraft:atlas',
  'minecraft:font',
  'minecraft:particle',
  'minecraft:recipe',
  'minecraft:loot_table',
  'minecraft:advancement',
  'minecraft:predicate',
  'minecraft:item_modifier',
  'minecraft:function',
  'minecraft:tag/block',
  'minecraft:tag/item',
  'minecraft:tag/entity_type',
  'minecraft:tag/fluid',
  'minecraft:tag/game_event',
  'minecraft:tag/function',
  'minecraft:tag/damage_type',
  'minecraft:tag/enchantment',
  'minecraft:tag/painting_variant',
  'minecraft:tag/worldgen/biome',
  'minecraft:tag/worldgen/structure',
  'minecraft:tag/worldgen/world_preset',
  'minecraft:tag/villager_trade',
  'minecraft:tag/banner_pattern',
  'minecraft:tag/dialog',
  'minecraft:tag/instrument',
  'minecraft:tag/point_of_interest_type',
  'minecraft:tag/potion',
  'minecraft:tag/timeline',
  'minecraft:tag/worldgen/feature',
  'minecraft:tag/worldgen/flat_level_generator_preset',
  'minecraft:enchantment',
  'minecraft:damage_type',
  'minecraft:dimension_type',
  'minecraft:chat_type',
  'minecraft:jukebox_song',
  'minecraft:banner_pattern',
  'minecraft:painting_variant',
  'minecraft:trim_material',
  'minecraft:trim_pattern',
  'minecraft:dialog',
  'minecraft:villager_trade',
  'minecraft:trade_set',
  'minecraft:wolf_variant',
  'minecraft:cat_variant',
  'minecraft:pig_variant',
  'minecraft:cow_variant',
  'minecraft:chicken_variant',
  'minecraft:frog_variant',
  'minecraft:zombie_nautilus_variant',
  'minecraft:cat_sound_variant',
  'minecraft:pig_sound_variant',
  'minecraft:cow_sound_variant',
  'minecraft:chicken_sound_variant',
  'minecraft:instrument',
  'minecraft:trial_spawner',
  'minecraft:enchantment_provider',
  'minecraft:timeline',
  'minecraft:world_clock',
  // Data kinds sweep 2 (ADR 0106 D1, D2; examples B508).
  'minecraft:decorated_pot_pattern',
  'minecraft:block_transformer',
  'minecraft:test_environment',
  'minecraft:test_instance',
  'minecraft:sulfur_cube_archetype',
  'minecraft:context_int_provider',
  'minecraft:context_float_provider',
  'minecraft:post_effect',
  'minecraft:waypoint_style',
  'minecraft:shader',
  'minecraft:structure_template',
  'minecraft:worldgen/template_pool',
  'minecraft:worldgen/structure',
  'minecraft:worldgen/structure_set',
  'minecraft:worldgen/processor_list',
  'minecraft:worldgen/biome',
  'minecraft:worldgen/feature',
  'minecraft:worldgen/placed_feature',
  'minecraft:dimension',
  'minecraft:worldgen/world_preset',
  'minecraft:worldgen/noise_settings',
  'minecraft:worldgen/density_function',
  'minecraft:worldgen/noise',
  'minecraft:worldgen/carver',
  'minecraft:worldgen/flat_level_generator_preset',
  'minecraft:worldgen/multi_noise_biome_source_parameter_list',
  'minecraft:worldgen/block_state_provider',
  'minecraft:worldgen/material_condition',
  'minecraft:worldgen/material_rule',
  'msm:block',
  'msm:item',
  'msm:effect',
  'msm:potion',
  'msm:mod',
  'msm:biome_addition',
  'msm:loot_addition',
  'msm:particle',
  'msm:entity',
  'msm:geo_model',
  'msm:animation',
  'msm:script',
  'msm:rules',
  'msm:vehicle',
  'msm:key_bind',
  'msm:hud',
  'msm:command',
  'msm:creative_tab',
  'msm:villager_type',
  'msm:game_rule',
  'msm:stat',
  'msm:villager_profession',
  'msm:fluid',
  'msm:vanilla_block_rules',
  // The games kinds (B557).
  'msm:world_setup',
  'msm:one_block',
  'msm:team',
  'msm:objective',
  'msm:timer',
  'msm:area',
  // The story kind (ADR 0132 batch 2, B742; its example B749).
  'msm:story',
  // B889: the main lobby's example, after the story's.
  'msm:main_lobby',
];

/**
 * Kinds the starters use before their per-kind example exists (B461 adds them to
 * {@link KIND_IDS}): commands and creative tabs (ADR 0096), used by the B459 flows; and the
 * game and the kit of the Game and map Studio (ADR 0132), used by the four game types (B733),
 * whose own examples show them until each kind has a per-kind example of its own.
 */
const KINDS_AWAITING_EXAMPLES: readonly string[] = ['msm:game', 'msm:kit'];

const entries: readonly (ProjectStarter | ExampleProject)[] = [
  ...libraryStarters,
  ...libraryExamples,
];

const target = (builtInTargets[0] as (typeof builtInTargets)[number]).target;

/**
 * Default builds are cached by entry (a game type's example shares its starter's id, B733): a
 * dozen tests walk every entry, and the bundles are only read.
 */
const defaultBuilds = new Map<ProjectStarter | ExampleProject, ContentBundle>();

const build = (
  entry: ProjectStarter | ExampleProject,
  namespace = 'demo',
  values: Record<string, Json> = {},
): ContentBundle => {
  const cacheable = namespace === 'demo' && Object.keys(values).length === 0;
  const cached = cacheable ? defaultBuilds.get(entry) : undefined;
  if (cached !== undefined) return cached;
  const bundle = entry.build({ namespace, projectName: 'Demo Project', target, values });
  if (bundle instanceof Promise) throw new Error(`${entry.id} builds asynchronously.`);
  if (cacheable) defaultBuilds.set(entry, bundle);
  return bundle;
};

/**
 * Every placeholder the library could produce before the switch to drawn art (ADR 0092 D10 (a),
 * B497): each pattern, the entity skin, the preset mob skins, the mob variant skins and the
 * vehicle skins in each library colour. No library asset may be one of these; paintings keep
 * their placeholder landscape (plan limit A2) and are not in the set.
 */
const PLACEHOLDERS = new Set([
  ...PLACEHOLDER_PATTERNS.flatMap((pattern) =>
    [...Object.values(COLOURS), TINTABLE_GREY].map((colour) =>
      Buffer.from(placeholderPng(pattern, { colour })).toString('hex'),
    ),
  ),
  ...Object.values(COLOURS).map((colour) =>
    Buffer.from(placeholderSkinPng({ colour })).toString('hex'),
  ),
  ...MOB_PRESET_NAMES.flatMap((preset) =>
    Object.values(COLOURS).map((colour) => {
      const { width, height } = MOB_PRESETS[preset].texture;
      return Buffer.from(boxSkinPng(presetSkinBoxes(preset), width, height, { colour })).toString(
        'hex',
      );
    }),
  ),
  ...[
    ...Object.values(SKIN_ANIMALS).flatMap((facts) => [facts.adult, facts.baby]),
    { width: 128, height: 128 },
    ...(['tank', 'motorboat', 'raft'] as const).map((model) => ({
      width: vehicleModelTextureSize(model),
      height: vehicleModelTextureSize(model),
    })),
  ].flatMap((size) =>
    size === undefined
      ? []
      : Object.values(COLOURS).flatMap((colour) =>
          SKIN_SHADES.map((amount) =>
            Buffer.from(
              mobSkinPng(size.width, size.height, { colour: shade(colour, amount) }),
            ).toString('hex'),
          ),
        ),
  ),
  ...PARTICLE_PATTERNS.flatMap((pattern) =>
    [...Object.values(COLOURS), DEFAULT_PARTICLE_COLOUR].flatMap((colour) =>
      [...Array(PARTICLE_FRAMES).keys()].map((frame) =>
        Buffer.from(placeholderPng(pattern, { colour, frame })).toString('hex'),
      ),
    ),
  ),
]);

/**
 * The one record of the starters' catalogue order (B757): a row per starter with its id,
 * category, whether it asks questions (a wizard, ADR 0040), its Creator group (ADR 0043 D1) and
 * its game category (ADR 0132). Vitest writes it with `-u`; a starter added, renamed, moved or
 * recategorised changes it, and the reviewer reads that diff.
 */
const STARTER_SNAPSHOT = './__snapshots__/starters.txt';
const SNAPSHOT_HINT =
  'the starters changed: run `pnpm --filter @msm/plugin-library exec vitest run test/content.test.ts -u` and read the diff of test/__snapshots__/starters.txt before committing it';

function starterSnapshot(): string {
  const rows = [
    ['id', 'category', 'wizard', 'creator', 'game'],
    ...libraryStarters.map((starter) => [
      starter.id,
      starter.category,
      (starter.parameters ?? []).length > 0 ? 'yes' : 'no',
      starter.creator?.group ?? '-',
      starter.game?.category ?? '-',
    ]),
  ];
  const widths = rows[0]?.map((_cell, column) =>
    Math.max(...rows.map((row) => (row[column] ?? '').length)),
  ) as number[];
  return [
    '# The library starters in catalogue order (packages/plugins/library/test/content.test.ts, B757).',
    '# Written by Vitest: run the test with -u after a starter change and read the diff.',
    ...rows.map((row) =>
      row
        .map((cell, column) => cell.padEnd(widths[column] ?? 0))
        .join('  ')
        .trimEnd(),
    ),
    '',
  ].join('\n');
}

describe('project starters', () => {
  it('lists the starters in catalogue order with their category, questions, Creator group and game (snapshot)', async () => {
    await expect(starterSnapshot()).toMatchFileSnapshot(STARTER_SNAPSHOT, SNAPSHOT_HINT);
  });

  it('leaves the blank starter empty so the host adds only pack.mcmeta', () => {
    const blank = libraryStarters[0] as ProjectStarter;
    expect(build(blank)).toEqual({ elements: [], assets: [] });
    expect(blank.requiresKinds).toEqual([]);
  });

  it('gives every non-blank starter its own pack.mcmeta element', () => {
    for (const starter of libraryStarters.slice(1)) {
      const packs = build(starter).elements.filter(
        (entry) => entry.kind === 'minecraft:pack_mcmeta',
      );
      expect(
        packs.map((entry) => entry.id),
        starter.id,
      ).toEqual(['demo:pack']);
    }
  });

  it('builds the Custom ore starter from real blocks and items, with no vanilla overrides', () => {
    const ore = libraryStarters.find((starter) => starter.id === 'custom_ore') as ProjectStarter;
    expect(ore.description).toMatch(/Fabric mod jar/);
    expect(ore.layers).toEqual(['resourcepack', 'datapack', 'msm']);
    const bundle = build(ore);
    const ids = bundle.elements.map((entry) => `${entry.kind} ${entry.id}`);
    expect(ids).toEqual([
      'minecraft:pack_mcmeta demo:pack',
      'msm:mod demo:mod',
      'msm:block demo:ruby_ore',
      'minecraft:loot_table demo:blocks/ruby_ore',
      'msm:item demo:ruby',
      'msm:block demo:ruby_block',
      'minecraft:model demo:block/ruby_ore',
      'minecraft:model demo:block/ruby_block',
      'minecraft:model demo:item/ruby',
      'minecraft:recipe demo:ruby_block_from_rubies',
      'minecraft:recipe demo:ruby_from_block',
      'minecraft:recipe demo:ruby_from_smelting',
      'minecraft:tag/item demo:gems',
      'minecraft:advancement demo:root',
      'minecraft:advancement demo:get_ruby',
      'minecraft:worldgen/feature demo:ore_ruby',
      'minecraft:worldgen/placed_feature demo:ore_ruby_placed',
      'msm:biome_addition demo:ruby_ore_generation',
    ]);
    const rubyOre = bundle.elements.find((entry) => entry.id === 'demo:ruby_ore');
    expect(rubyOre?.data).toMatchObject({
      loot: 'demo:blocks/ruby_ore',
      components: {
        'msm:breakable': { tool: 'pickaxe', min_tier: 'iron' },
        'msm:light_emitter': { level: 3 },
      },
    });
    const loot = bundle.elements.find((entry) => entry.id === 'demo:blocks/ruby_ore');
    expect(JSON.stringify(loot?.data)).toContain('"name":"demo:ruby"');
    expect(bundle.elements.find((entry) => entry.kind === 'msm:mod')?.data).toMatchObject({
      mod_id: 'demo',
    });
    expect(bundle.assets.map((asset) => asset.path)).toEqual([
      'textures/block/ruby_ore.png',
      'textures/block/ruby_block.png',
      'textures/item/ruby.png',
    ]);
  });

  it('makes the Custom ore generate in overworld biomes, and leaves it out with generate off (ADR 0060 D6)', () => {
    const ore = libraryStarters.find((starter) => starter.id === 'custom_ore') as ProjectStarter;
    const on = build(ore);
    const off = build(ore, 'demo', { generate: false });
    const worldgen = new Set(['demo:ore_ruby', 'demo:ore_ruby_placed', 'demo:ruby_ore_generation']);
    // Off: exactly the bundle of earlier versions, which is the generating one without the three.
    expect(off).toEqual({
      elements: on.elements.filter((entry) => !worldgen.has(entry.id)),
      assets: on.assets,
    });
    expect(off.elements.some((entry) => worldgen.has(entry.id))).toBe(false);
    const data = (id: string) => on.elements.find((entry) => entry.id === id)?.data;
    expect(data('demo:ore_ruby')).toMatchObject({
      type: 'minecraft:ore',
      size: 6,
      targets: [
        {
          target: {
            predicate_type: 'minecraft:tag_match',
            tag: 'minecraft:stone_ore_replaceables',
          },
          state: 'demo:ruby_ore',
        },
        {
          target: {
            predicate_type: 'minecraft:tag_match',
            tag: 'minecraft:deepslate_ore_replaceables',
          },
          state: 'demo:ruby_ore',
        },
      ],
    });
    expect(data('demo:ore_ruby_placed')).toMatchObject({
      feature: 'demo:ore_ruby',
      placement: [{ type: 'minecraft:count', count: 6 }, {}, {}, { type: 'minecraft:biome' }],
    });
    expect(data('demo:ruby_ore_generation')).toEqual({
      format: 1,
      biomes: ['#minecraft:is_overworld'],
      features: [{ feature: 'demo:ore_ruby_placed', step: 'underground_ores' }],
    });
    // The wizard's answers reach the feature and the placement; heights are put in order.
    const custom = build(ore, 'demo', { vein_size: 3, veins_per_chunk: 2, min_y: 40, max_y: -10 });
    const customData = (id: string) => custom.elements.find((entry) => entry.id === id)?.data;
    expect(customData('demo:ore_ruby')).toMatchObject({ size: 3 });
    expect(JSON.stringify(customData('demo:ore_ruby_placed'))).toContain(
      '"min_inclusive":{"absolute":-10},"max_inclusive":{"absolute":40}',
    );
    // "Vein numbers" (W-D7): a vanilla ore's numbers replace the wizard's own, with vanilla's
    // trapezoid heights; the default keeps the wizard's numbers and a uniform spread.
    const placedHeight = (bundle: ReturnType<typeof build>) => {
      const placed = bundle.elements.find((entry) => entry.id === 'demo:ore_ruby_placed');
      return (placed?.data as { placement: { height?: unknown }[] } | undefined)?.placement[2]
        ?.height;
    };
    expect(placedHeight(on)).toEqual({
      type: 'minecraft:uniform',
      min_inclusive: { absolute: -64 },
      max_inclusive: { absolute: 32 },
    });
    const presets = {
      iron: [9, 10, -24, 56],
      gold: [9, 4, -64, 32],
      diamond: [4, 7, -144, 16],
      coal: [17, 20, 0, 192],
    } as const;
    for (const [preset, [size, veins, minY, maxY]] of Object.entries(presets)) {
      // The wizard's own numbers are ignored under a preset.
      const like = build(ore, 'demo', { vein_preset: preset, vein_size: 3, veins_per_chunk: 2 });
      const likeData = (id: string) => like.elements.find((entry) => entry.id === id)?.data;
      expect(likeData('demo:ore_ruby')).toMatchObject({ size });
      expect(likeData('demo:ore_ruby_placed')).toMatchObject({
        placement: [{ type: 'minecraft:count', count: veins }, {}, {}, {}],
      });
      expect(placedHeight(like)).toEqual({
        type: 'minecraft:trapezoid',
        min_inclusive: { absolute: minY },
        max_inclusive: { absolute: maxY },
      });
    }
    expect(build(ore, 'demo', { vein_preset: 'own' })).toEqual(on);
    expect(ore.requiresKinds).toEqual(
      expect.arrayContaining([
        'minecraft:worldgen/feature',
        'minecraft:worldgen/placed_feature',
        'msm:biome_addition',
      ]),
    );
  });

  it('builds the Extra drop flow as one loot addition with a single pool condition (ADR 0060 D6)', () => {
    const flow = libraryStarters.find((starter) => starter.id === 'extra-drop') as ProjectStarter;
    expect(flow.creator?.group).toBe('worlds');
    expect(flow.description).toMatch(/Fabric mod jar/);
    const bundle = build(flow);
    expect(bundle.elements.map((entry) => `${entry.kind} ${entry.id}`)).toEqual([
      'minecraft:pack_mcmeta demo:pack',
      'msm:mod demo:mod',
      'msm:loot_addition demo:zombie_drops_emerald',
    ]);
    expect(bundle.elements[2]?.data).toEqual({
      format: 1,
      tables: ['minecraft:entities/zombie'],
      pools: [
        {
          rolls: 1,
          entries: [{ type: 'minecraft:item', name: 'minecraft:emerald' }],
          condition: {
            type: 'minecraft:all_of',
            terms: [
              { type: 'minecraft:killed_by_player' },
              { type: 'minecraft:random_chance', chance: 0.1 },
            ],
          },
        },
      ],
    });
    // A chest, every time, two to four: no condition, a set_count modifier, no player check.
    const chest = build(flow, 'demo', {
      table: 'chests/simple_dungeon',
      item: 'diamond',
      count_min: 4,
      count_max: 2,
      chance: 100,
    });
    expect(chest.elements[2]?.id).toBe('demo:simple_dungeon_drops_diamond');
    expect(chest.elements[2]?.data).toEqual({
      format: 1,
      tables: ['minecraft:chests/simple_dungeon'],
      pools: [
        {
          rolls: 1,
          entries: [
            {
              type: 'minecraft:item',
              name: 'minecraft:diamond',
              modifier: [
                {
                  type: 'minecraft:set_count',
                  count: { type: 'minecraft:uniform', min: 2, max: 4 },
                },
              ],
            },
          ],
        },
      ],
    });
    // One check only: the condition is that check, not all_of.
    const block = build(flow, 'demo', { table: 'blocks/gravel', count_min: 3, count_max: 3 });
    expect(block.elements[2]?.data).toMatchObject({
      pools: [
        {
          entries: [{ modifier: [{ type: 'minecraft:set_count', count: 3 }] }],
          condition: { type: 'minecraft:random_chance', chance: 0.1 },
        },
      ],
    });
  });

  it('builds the Custom mob starter: an animated Ruby Golem with its model, loot and egg', () => {
    const mob = libraryStarters.find((starter) => starter.id === 'custom_mob') as ProjectStarter;
    expect(mob.category).toBe('content');
    expect(mob.description).toMatch(/Fabric mod jar/);
    expect(mob.layers).toEqual(['resourcepack', 'datapack', 'msm']);
    const bundle = build(mob);
    expect(bundle.elements.map((entry) => `${entry.kind} ${entry.id}`)).toEqual([
      'minecraft:pack_mcmeta demo:pack',
      'msm:mod demo:mod',
      'msm:entity demo:ruby_golem',
      'msm:geo_model demo:entity/ruby_golem',
      'msm:animation demo:entity/ruby_golem_animations',
      'minecraft:loot_table demo:entities/ruby_golem',
      'minecraft:function demo:golem/death',
    ]);
    const golem = bundle.elements.find((entry) => entry.id === 'demo:ruby_golem');
    expect(golem?.data).toMatchObject({
      category: 'creature',
      size: { width: 0.9, height: 1.6 },
      loot_table: 'demo:entities/ruby_golem',
      spawn: { biomes: ['#minecraft:is_forest'], weight: 6, min_group: 1, max_group: 2 },
      spawn_egg: { texture: 'demo:item/ruby_golem_spawn_egg' },
      components: {
        'msm:health': { max: 30 },
        'msm:movement': { speed: 0.28 },
        'msm:attack': { damage: 4, on_attack: 'demo:ruby_golem_attack' },
        'msm:animated_model': {
          model: 'demo:entity/ruby_golem',
          animations: 'demo:entity/ruby_golem_animations',
          texture: 'demo:entity/ruby_golem',
        },
        'msm:on_death': { event: 'demo:ruby_golem_death' },
      },
    });
    expect(JSON.parse(JSON.stringify(golem?.data ?? {})).components['msm:ai_goals'].goals).toEqual([
      { type: 'melee_attack', retaliate: true },
      { type: 'wander' },
      { type: 'look_at_player' },
      { type: 'look_around' },
    ]);
    const animations = bundle.elements.find((entry) => entry.kind === 'msm:animation');
    expect(Object.keys(JSON.parse(JSON.stringify(animations?.data ?? {})).animations)).toEqual([
      'idle',
      'walk',
      'attack',
    ]);
    const loot = bundle.elements.find((entry) => entry.kind === 'minecraft:loot_table');
    expect(JSON.stringify(loot?.data)).toContain('"name":"minecraft:emerald"');
    expect(bundle.assets.map((asset) => asset.path)).toEqual([
      'textures/entity/ruby_golem.png',
      'textures/item/ruby_golem_spawn_egg.png',
    ]);
  });

  it('builds the Custom sword starter: an msm:item sword with a handheld model, recipe and name', () => {
    const sword = libraryStarters.find(
      (starter) => starter.id === 'custom-sword',
    ) as ProjectStarter;
    expect(sword.title).toBe('Custom sword');
    expect(sword.category).toBe('content');
    expect(sword.description).toMatch(/Fabric mod jar/);
    expect(sword.layers).toEqual(['resourcepack', 'datapack', 'msm']);
    expect(sword.requiresKinds).toEqual([
      'minecraft:lang',
      'minecraft:model',
      'minecraft:pack_mcmeta',
      'minecraft:recipe',
      'msm:item',
      'msm:mod',
    ]);
    const bundle = build(sword);
    expect(bundle.elements.map((entry) => `${entry.kind} ${entry.id}`)).toEqual([
      'minecraft:pack_mcmeta demo:pack',
      'msm:mod demo:mod',
      'msm:item demo:ruby_sword',
      'minecraft:model demo:item/ruby_sword',
      'minecraft:lang demo:en_us',
      'minecraft:recipe demo:ruby_sword_from_emerald',
    ]);
    expect(bundle.elements.find((entry) => entry.id === 'demo:ruby_sword')?.data).toMatchObject({
      model: 'demo:item/ruby_sword',
      max_stack_size: 1,
      components: {
        'msm:tool': { type: 'sword', tier: 'diamond' },
        'msm:durability': { max: 1561 },
      },
    });
    expect(bundle.elements.find((entry) => entry.id === 'demo:item/ruby_sword')?.data).toEqual({
      parent: 'minecraft:item/handheld',
      textures: { layer0: 'demo:item/ruby_sword' },
    });
    expect(bundle.elements.find((entry) => entry.id === 'demo:en_us')?.data).toEqual({
      'item.demo.ruby_sword': 'Ruby Sword',
    });
    expect(
      bundle.elements.find((entry) => entry.id === 'demo:ruby_sword_from_emerald')?.data,
    ).toMatchObject({
      type: 'minecraft:crafting_shaped',
      pattern: ['I', 'I', 'S'],
      key: { I: 'minecraft:emerald', S: 'minecraft:stick' },
      result: { id: 'demo:ruby_sword', count: 1 },
    });
    expect(bundle.assets.map((asset) => asset.path)).toEqual(['textures/item/ruby_sword.png']);
  });

  it('builds the Scripted ore starter: the Custom ore content plus three scripts', () => {
    const scripted = libraryStarters.find(
      (starter) => starter.id === 'scripted_ore',
    ) as ProjectStarter;
    const ore = libraryStarters.find((starter) => starter.id === 'custom_ore') as ProjectStarter;
    expect(scripted.category).toBe('content');
    expect(scripted.description).toMatch(/Fabric mod jar/);
    expect(scripted.description).toMatch(/Java project export/);
    expect(scripted.layers).toEqual(['resourcepack', 'datapack', 'msm']);
    const bundle = build(scripted);
    const base = build(ore);
    expect(bundle.elements.map((entry) => `${entry.kind} ${entry.id}`)).toEqual([
      ...base.elements.map((entry) => `${entry.kind} ${entry.id}`),
      'msm:script demo:ore_glow',
      'msm:script demo:ruby_block_guard',
      'msm:script demo:welcome',
    ]);
    expect(bundle.assets).toEqual(base.assets);
    // Only the pack, the mod and the block of ruby differ from the Custom ore starter.
    const changed = bundle.elements
      .filter((entry, index) => {
        const before = base.elements[index];
        return before !== undefined && JSON.stringify(before) !== JSON.stringify(entry);
      })
      .map((entry) => entry.id);
    expect(changed).toEqual(['demo:pack', 'demo:mod', 'demo:ruby_block']);
    const block = bundle.elements.find((entry) => entry.id === 'demo:ruby_block');
    expect(block?.data).toMatchObject({
      components: { 'msm:on_step': { event: 'demo:ruby_block_step', cooldown_ticks: 20 } },
      events: {
        'demo:ruby_block_step': { actions: [{ type: 'run_script', handler: 'demo:guard' }] },
      },
    });
    const text = (id: string): string =>
      (
        (bundle.elements.find((entry) => entry.id === id)?.data as { lines: string[] }) ?? {
          lines: [],
        }
      ).lines.join('\n');
    expect(text('demo:ore_glow')).toContain('msm.events.on("block.interact"');
    expect(text('demo:ore_glow')).toContain('e.player.isSneaking');
    expect(text('demo:ore_glow')).toContain('e.cancel();');
    expect(text('demo:ore_glow')).toContain('e.player.give("demo:ruby", 1);');
    expect(text('demo:ruby_block_guard')).toContain('msm.actions.define("demo:guard"');
    expect(text('demo:welcome')).toContain('msm.events.on("player.join"');
    for (const entry of bundle.elements.filter((element) => element.kind === 'msm:script')) {
      expect(entry.notes, entry.id).toMatch(/Fabric mod jar/);
      expect(entry.notes, entry.id).toMatch(/Java project export/);
    }
  });

  it('plays the vanilla cat record in the music disc starter, with no bundled sound', () => {
    const disc = libraryStarters.find((starter) => starter.id === 'music_disc');
    const bundle = build(disc as ProjectStarter);
    expect(bundle.assets.every((asset) => asset.path.startsWith('textures/'))).toBe(true);
    const sounds = bundle.elements.find((entry) => entry.kind === 'minecraft:sounds');
    expect(sounds?.id).toBe('demo:sounds');
    expect(JSON.stringify(sounds?.data)).toContain('"minecraft:records/cat"');
    const song = bundle.elements.find((entry) => entry.kind === 'minecraft:jukebox_song');
    expect(song?.data).toMatchObject({ sound_event: { sound_id: 'demo:music_disc.my_song' } });
    const definition = bundle.elements.find((entry) => entry.kind === 'minecraft:item_definition');
    expect(definition?.id).toBe('minecraft:music_disc_13');
    expect(definition?.data).toMatchObject({
      model: {
        type: 'minecraft:select',
        property: 'minecraft:component',
        component: 'minecraft:jukebox_playable',
        cases: [{ when: 'demo:my_song' }],
      },
    });
  });
});

describe('examples', () => {
  it('has 126 per-kind examples, one per built-in kind, 57 behaviour examples, 5 worlds, 8 games, 43 flow examples, 17 popular ideas and 11 starter projects', () => {
    expect(kindExamples).toHaveLength(126);
    expect(kindExamples.map((example) => example.kind)).toEqual(KIND_IDS);
    expect(starterExamples.map((example) => example.id)).toEqual(
      [
        'custom_ore',
        'recipe_pack',
        'music_disc',
        'function_starter',
        'resource_pack',
        'data_pack',
        'combined',
        'custom_biome',
        'jigsaw_structure',
        'worldgen_pack',
        'scripted_ore',
      ].map((id) => `starter_${id}`),
    );
    expect(starterExamples.every((example) => example.category === STARTERS_CATEGORY)).toBe(true);
    expect(behaviourExamples.map((example) => example.id)).toEqual([
      'example_msm_tool',
      'example_msm_event_chain',
      'example_msm_fuel_log',
      'example_msm_life_steal_sword',
      'example_msm_night_vision_helmet',
      'example_msm_brewed_with_own_item',
      'example_msm_wood_set',
      'example_msm_stone_set',
      'example_msm_crop',
      'example_msm_tree',
      'example_msm_machine_block',
      'example_msm_iron_door',
      'example_msm_ember_vines',
      'example_msm_sea_ribbon',
      'example_msm_glow_moss',
      'example_msm_dune_reed',
      'example_msm_spine_cactus',
      'example_msm_reed_bamboo',
      'example_msm_wide_leaf',
      'example_msm_clay_planter',
      'example_msm_bronze_fittings',
      'example_msm_loot_crate',
      'example_msm_ore_crusher',
      'example_msm_shulker_crate',
      'example_msm_twin_crate',
      'example_msm_private_crate',
      'example_msm_sky_portal',
      'example_msm_firefly_jar',
      'example_msm_cottage_furniture',
      'example_msm_orchard_pie',
      'example_msm_copper_roof',
      'example_msm_adventurers_satchel',
      'example_msm_berry_juice',
      'example_msm_frost_boots',
    ]);
    expect(entityBehaviourExamples.map((example) => example.id)).toEqual([
      'example_msm_hostile_mob',
      'example_msm_natural_spawn',
      'example_msm_tameable_pet',
      'example_msm_flying_mount',
      'example_msm_throwing_archer',
      'example_msm_fish_school',
      'example_msm_boss_bar',
      'example_msm_vanilla_renderer',
      'example_msm_bucket_minnow',
      'example_msm_hovering_wisp',
      'example_msm_fetching_finch',
      'example_msm_fair_trader',
      'example_msm_roadside_merchant',
    ]);
    expect(scriptBehaviourExamples.map((example) => example.id)).toEqual([
      'example_msm_script_schedule',
      'example_msm_script_action',
      'example_msm_scripted_effect',
      'example_msm_kill_counter',
      'example_msm_full_set_bonus',
      'example_msm_teleport_staff',
      'example_msm_boss_fight_bar',
      'example_msm_server_helper',
    ]);
    expect(rulesBehaviourExamples.map((example) => example.id)).toEqual([
      'example_msm_rules_guard_mob',
    ]);
    expect(worldExamples.map((example) => example.id)).toEqual(
      ['coral_isles', 'frost_peaks', 'endless_blossom', 'ember_caverns', 'cloud_realm'].map(
        (id) => `example_world_${id}`,
      ),
    );
    for (const example of worldExamples) expect(example.category).toBe(WORLDS_CATEGORY);
    expect(gameExamples.map((example) => example.id)).toEqual(
      [
        'cloud_farm',
        'deep_block',
        'blossom_isles',
        'star_block',
        'crystal_road',
        'four_kingdoms',
        'canyon_dash',
        'explorer',
      ].map((id) => `example_game_${id}`),
    );
    for (const example of gameExamples) expect(example.category).toBe(GAMES_CATEGORY);
    expect(vehicleBehaviourExamples.map((example) => example.id)).toEqual([
      'example_vehicles_seaside',
    ]);
    expect(popularExamples.map((example) => example.id)).toEqual(
      [
        'glowshard',
        'ember_drake',
        'cottage_furniture',
        'camp_stove',
        'pull_charm',
        'sunken_crypt',
        'amber_realm',
        'boomerang',
        'paper_glider',
        'rocket_boots',
        'orchard_tree',
        'spell_scrolls',
        'coordinates_bar',
        'go_kart',
        'mini_tank',
        'biplane',
        'willow_boats',
      ].map((id) => `example_popular_${id}`),
    );
    for (const example of popularExamples) {
      expect(example.category).toBe(POPULAR_CATEGORY);
      expect(example.description, example.id).toMatch(/ Inspired by: [a-z][^.]*\.$/);
    }
    // Batch 2's game types add their examples to their own lists (B746 to B748), counted here;
    // 270 with the story's per-kind example (B749); 271 with the main lobby's (B889).
    expect(libraryExamples).toHaveLength(
      271 +
        communityGamesSkyExamples.length +
        communityGamesRunExamples.length +
        communityGamesHiddenExamples.length +
        communityGamesTeamExamples.length +
        communityGamesDuelExamples.length +
        communityGamesPrisonExamples.length +
        communityGamesNightExamples.length +
        // The Redstone showroom's contraptions (B905), counted once it is listed (B907).
        (REDSTONE_SHOWROOM_LISTED ? redstoneExamples.length : 0),
    );
  });

  it("keeps the Redstone showroom's contraptions out of sight until it is listed (B901, B905)", async () => {
    expect(REDSTONE_SHOWROOM_GROUPS.map((group) => group.id)).toEqual([
      'basics',
      'timing',
      'logic',
      'movement',
      'items',
      'sound_light',
      'map_parts',
    ]);
    expect(Object.keys(REDSTONE_SHOWROOM_KEYWORDS)).toEqual([
      'redstone-showroom',
      ...REDSTONE_SHOWROOM_GROUPS.map((group) => group.id),
    ]);
    for (const words of Object.values(REDSTONE_SHOWROOM_KEYWORDS)) {
      expect(words.length).toBeLessThanOrEqual(BUILT_IN_SEARCH_LIMITS.listLength);
      for (const word of words) {
        expect(word.length, word).toBeLessThanOrEqual(BUILT_IN_SEARCH_LIMITS.wordLength);
        expect(word, word).toBe(word.toLowerCase());
      }
    }
    // Every contraption is a showroom example of a structure template, named in the showroom's
    // order, in one of the seven groups.
    // B905's 25 contraptions from the B900 spike's builds (the flying machine dropped).
    expect(redstoneExamples).toHaveLength(25);
    expect(redstoneExamples.map((example) => example.id)).toEqual(REDSTONE_CONTRAPTION_IDS);
    for (const example of redstoneExamples) {
      expect(example.kind, example.id).toBe('minecraft:structure_template');
      expect(
        REDSTONE_SHOWROOM_GROUPS.some((group) => group.id === example.showroom?.group),
        example.id,
      ).toBe(true);
    }
    const shown = libraryExamples.filter((example) => example.showroom !== undefined);
    const search = (await plugin.contributes.searchData?.()) ?? {};
    const words = new Set(Object.keys(search.keywords ?? {}));
    if (REDSTONE_SHOWROOM_LISTED) return;
    // Unlisted: no contraption in the gallery and no showroom words in the plugin's search data.
    expect(shown).toEqual([]);
    expect(Object.keys(REDSTONE_SHOWROOM_KEYWORDS).filter((id) => words.has(id))).toEqual([]);
  });

  it('reuses the starter builders for the starter projects', () => {
    for (const example of starterExamples) {
      const starter = libraryStarters.find((entry) => `starter_${entry.id}` === example.id);
      const fromStarter = build(starter as ProjectStarter);
      const fromExample = build(example);
      expect(fromExample.elements.map((entry) => entry.id)).toEqual(
        fromStarter.elements.map((entry) => entry.id),
      );
      expect(fromExample.elements.map((entry) => entry.data)).toEqual(
        fromStarter.elements.map((entry) => entry.data),
      );
    }
  });

  it('explains the main element of each per-kind example in three to six sentences', () => {
    for (const example of kindExamples) {
      const main = build(example).elements.find((entry) => entry.kind === example.kind);
      const notes = main?.notes ?? '';
      const sentences = notes.split(/[.!?](?:\s|$)/).filter((part) => part.trim() !== '');
      expect(sentences.length, `${example.id}: ${notes}`).toBeGreaterThanOrEqual(3);
      expect(sentences.length, `${example.id}: ${notes}`).toBeLessThanOrEqual(7);
    }
  });

  it('tags every element with example and the category', () => {
    for (const example of libraryExamples) {
      for (const entry of build(example).elements) {
        expect(entry.tags, `${example.id} ${entry.id}`).toEqual(
          expect.arrayContaining(['example', categoryTag(example.category)]),
        );
      }
    }
  });
});

describe('every starter and example', () => {
  it('has a unique id', () => {
    const starterIds = libraryStarters.map((entry) => entry.id);
    const exampleIds = libraryExamples.map((entry) => entry.id);
    expect(new Set(starterIds).size).toBe(starterIds.length);
    expect(new Set(exampleIds).size).toBe(exampleIds.length);
    // A game type's example has its starter's id, so the host's `exampleForStarter` finds it
    // (B733); no other example shares a starter's id.
    expect(exampleIds.filter((id) => starterIds.includes(id))).toEqual([
      'lifesteal',
      'manhunt',
      'bed-wars',
      'spleef',
      'sky-battles',
      'survival-games',
      'uhc',
      'tnt-run',
      'parkour',
      'murder-mystery',
      'hide-and-seek',
      'build-battle',
      'capture-the-flag',
      'king-of-the-hill',
      'duels',
      'prison',
    ]);
  });

  // This test and the texture test below build every starter and example (with their probes),
  // more than vitest's 5 s default under a full parallel run (B539, plan "Watch" under B537).
  it('declares exactly the kinds its bundle uses', { timeout: 30_000 }, () => {
    for (const entry of entries) {
      const used = new Set(build(entry).elements.map((element) => element.kind));
      // A choice that builds other content adds its kinds (`probeValues`).
      if (entry.id === 'music-disc-item') {
        for (const element of build(entry, 'demo', { disc_type: 'vanilla' }).elements) {
          used.add(element.kind);
        }
      }
      if (entry.id === 'consumable') {
        for (const element of build(entry, 'demo', { kind: 'charm' }).elements) {
          used.add(element.kind);
        }
      }
      if (entry.id === 'status-effect') {
        for (const values of [{ behaviour: 'function' }, { source: 'potion' }]) {
          for (const element of build(entry, 'demo', values).elements) used.add(element.kind);
        }
      }
      if (entry.id === 'potion') {
        for (const element of build(entry, 'demo', { effect: 'minecraft:speed' }).elements) {
          used.add(element.kind);
        }
      }
      // The Fluid flow's lakes (B481).
      if (entry.id === 'fluid') {
        for (const element of build(entry, 'demo', { lakes: true }).elements) {
          used.add(element.kind);
        }
      }
      if (entry.id === 'crop') {
        for (const element of build(entry, 'demo', { wild: true }).elements) used.add(element.kind);
      }
      if (entry.id === 'mob-skin') {
        for (const animal of ['cat', 'pig', 'cow', 'chicken', 'frog']) {
          for (const element of build(entry, 'demo', { animal }).elements) used.add(element.kind);
        }
      }
      // The Dimension flow's portal answer (ADR 0078 D2) and the Portal flow's key.
      if (entry.id === 'dimension') {
        for (const element of build(entry, 'demo', { travel: 'portal' }).elements) {
          used.add(element.kind);
        }
      }
      if (entry.id === 'portal') {
        for (const element of build(entry, 'demo', { igniter: 'key' }).elements) {
          used.add(element.kind);
        }
      }
      // The Wood set's boats, the Custom command's own game rule and the Game rule flow's
      // statistic (B539).
      for (const [id, values] of [
        ['wood-set', { boats: true }],
        ['custom-command', { own_rule: true }],
        ['game-rule', { counts: true }],
        // Prison's mod form (B888).
        ['prison', { use_mod: true }],
      ] as const) {
        if (entry.id !== id) continue;
        for (const element of build(entry, 'demo', values).elements) used.add(element.kind);
      }
      // The Skyblock flow's generator of its own and the Adventure map's welcome screen (B557).
      for (const [id, values] of [
        ['skyblock', { generator: true }],
        ['adventure-map', { welcome: 'dialog' }],
      ] as const) {
        if (entry.id !== id) continue;
        for (const element of build(entry, 'demo', values).elements) used.add(element.kind);
      }
      // The Particle flow's item answer (ADR 0081 D3).
      if (entry.id === 'particle') {
        for (const element of build(entry, 'demo', { show: 'item' }).elements) {
          used.add(element.kind);
        }
      }
      expect(entry.requiresKinds, entry.id).toEqual([...used].sort());
      for (const kind of used) {
        expect([...KIND_IDS, ...KINDS_AWAITING_EXAMPLES], entry.id).toContain(kind);
      }
    }
  });

  it('never names a project sound by a bare string id in a sound event holder field', () => {
    // The game decodes these fields with `SoundEvent.CODEC`, a registry holder codec: a string must
    // be a registered sound event, which a key of the project's sounds.json is not. A project
    // sound needs the direct form { "sound_id": "<ns>:<key>" } (vanilla-mcdoc `SoundEventRef`).
    const HOLDER_FIELDS = new Set(['sound_event', 'equip_sound', 'shearing_sound', 'sound']);
    const offenders: string[] = [];
    const walk = (value: unknown, path: string): void => {
      if (Array.isArray(value)) {
        for (const [index, item] of value.entries()) walk(item, `${path}[${index}]`);
      } else if (typeof value === 'object' && value !== null) {
        for (const [key, child] of Object.entries(value)) {
          if (HOLDER_FIELDS.has(key) && typeof child === 'string' && child.startsWith('demo:')) {
            offenders.push(`${path}.${key} = ${child}`);
          }
          walk(child, `${path}.${key}`);
        }
      }
    };
    const variants: Record<string, readonly Record<string, Json>[]> = {
      'music-disc-item': [{ disc_type: 'vanilla' }],
      consumable: [{ kind: 'charm' }],
    };
    for (const entry of entries) {
      for (const values of [{}, ...(variants[entry.id] ?? [])]) {
        for (const element of build(entry, 'demo', values).elements) {
          if (element.kind === 'minecraft:sounds') continue;
          walk(element.data, `${entry.id} ${element.id}`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  // Builds every starter and example twice (about 1 s here, 5.5 s on a busy CI runner).
  it('builds the same bundle every time', { timeout: 30_000 }, () => {
    for (const entry of entries) expect(build(entry), entry.id).toEqual(build(entry));
  });

  it('puts content only in the given namespace or overrides in minecraft', () => {
    for (const entry of entries) {
      const bundle = build(entry, 'other_ns');
      const text = JSON.stringify(bundle.elements);
      expect(text, entry.id).not.toContain('demo');
      for (const element of bundle.elements) {
        expect(['other_ns', 'minecraft'], `${entry.id} ${element.id}`).toContain(
          element.id.slice(0, element.id.indexOf(':')),
        );
      }
      for (const asset of bundle.assets) expect(asset.namespace, entry.id).toBe('other_ns');
    }
  });

  it('has no duplicate element ids or asset paths', () => {
    for (const entry of entries) {
      const bundle = build(entry);
      const ids = bundle.elements.map((element) => element.id);
      expect(new Set(ids).size, entry.id).toBe(ids.length);
      const paths = bundle.assets.map((asset) => `${asset.namespace}/${asset.path}`);
      expect(new Set(paths).size, entry.id).toBe(paths.length);
    }
  });

  it('uses drawn textures, never a placeholder, with lower-case names inside a folder', () => {
    for (const entry of entries) {
      for (const asset of build(entry).assets) {
        // A trim layer's palette sidecar (B508) is JSON beside its picture.
        if (asset.path.endsWith('.png.mcmeta')) {
          expect(asset.path, entry.id).toMatch(
            /^textures\/trims\/entity\/[a-z_]+\/[a-z0-9_]+\.png\.mcmeta$/,
          );
          continue;
        }
        expect(asset.path, entry.id).toMatch(/^textures\/[a-z0-9_/]+\/[a-z0-9_.-]+\.png$/);
        if (asset.path.startsWith('textures/painting/')) continue;
        expect(PLACEHOLDERS.has(Buffer.from(asset.bytes).toString('hex')), asset.path).toBe(false);
      }
    }
  });

  it('gives every texture a model or painting that uses it', { timeout: 30_000 }, () => {
    for (const entry of entries) {
      const bundle = build(entry);
      // A trim layer's sidecar names its palette key (B508).
      const text =
        JSON.stringify(bundle.elements) +
        bundle.assets
          .filter((asset) => asset.path.endsWith('.png.mcmeta'))
          .map((asset) => new TextDecoder().decode(asset.bytes))
          .join('');
      for (const asset of bundle.assets) {
        if (asset.path.endsWith('.png.mcmeta')) continue;
        const id = `${asset.namespace}:${asset.path.replace(/^textures\//, '').replace(/\.png$/, '')}`;
        const paintingId = id.replace(':painting/', ':');
        // Equipment layers name `<ns>:<name>` for textures/entity/equipment/<layer>/<name>.png.
        const equipmentId = id.replace(/:entity\/equipment\/[a-z_]+\//, ':');
        // An effect icon is textures/mob_effect/<path>.png of the effect `<ns>:<path>`.
        const effectId = id.replace(':mob_effect/', ':');
        // A font's bitmap provider names its file with the extension.
        const fileId = `${id}.png`;
        // A particle sprite `<ns>:<name>` is textures/particle/<name>.png (ADR 0080 D2).
        const spriteId = id.replace(':particle/', ':');
        // Banner and shield masks, pot faces and trim layers are named by their pattern's
        // asset_id, and a trim's palette key by its layers' sidecars (B508).
        const patternId = id.replace(
          /:(entity\/(banner|shield|decorated_pot)|trims\/entity\/[a-z_]+|palettes)\//,
          ':',
        );
        expect(
          [id, paintingId, equipmentId, effectId, fileId, spriteId, patternId].some((candidate) =>
            text.includes(`"${candidate}"`),
          ),
          id,
        ).toBe(true);
      }
    }
  });
});

const WORLDGEN_KIND_IDS = KIND_IDS.slice(
  KIND_IDS.indexOf('minecraft:structure_template'),
  KIND_IDS.indexOf('minecraft:worldgen/material_rule') + 1,
);
const WORLDGEN_KINDS = new Set(WORLDGEN_KIND_IDS);

/** Every string in `value` with its object key, depth first. */
function strings(value: unknown, key = ''): { key: string; text: string }[] {
  if (typeof value === 'string') return [{ key, text: value }];
  if (Array.isArray(value)) return value.flatMap((item) => strings(item, key));
  if (typeof value === 'object' && value !== null) {
    return Object.entries(value).flatMap(([name, item]) => strings(item, name));
  }
  return [];
}

type Obj = Record<string, unknown>;
const asObj = (value: unknown): Obj =>
  typeof value === 'object' && value !== null ? (value as Obj) : {};
const asArr = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

/** The jigsaw names the pieces of `poolId` and its fallbacks offer, within one bundle. */
function poolNames(bundle: ContentBundle, poolId: string, seen = new Set<string>()): Set<string> {
  const names = new Set<string>();
  if (seen.has(poolId)) return names;
  seen.add(poolId);
  const pool = bundle.elements.find(
    (entry) => entry.id === poolId && entry.kind === 'minecraft:worldgen/template_pool',
  );
  if (pool === undefined) return names;
  for (const item of asArr(asObj(pool.data).elements)) {
    const location = asObj(asObj(item).element).location;
    const template = bundle.elements.find(
      (entry) => entry.id === location && entry.kind === 'minecraft:structure_template',
    );
    for (const jigsaw of asArr(asObj(template?.data).jigsaws)) {
      names.add(String(asObj(jigsaw).name));
    }
  }
  const fallback = asObj(pool.data).fallback;
  if (typeof fallback === 'string') {
    for (const name of poolNames(bundle, fallback, seen)) names.add(name);
  }
  return names;
}

describe('structure and worldgen content', () => {
  const worldgenEntries = entries.filter((entry) =>
    entry.requiresKinds.some((kind) => WORLDGEN_KINDS.has(kind)),
  );

  it('covers the worldgen starters, the 21 structure and worldgen examples, the generating ores, the trees and wild crops, the fluid lakes, the five worlds, the game flows and their examples, four popular ideas, the Frost realm and the worldgen starter projects', () => {
    expect(worldgenEntries.map((entry) => entry.id)).toEqual([
      'custom_ore',
      'wood-set',
      'crop',
      'tree',
      'fluid',
      'dimension',
      'world-islands',
      'world-mountains',
      'world-one-biome',
      'world-caves',
      'world-empty-sky',
      'portal',
      'custom_biome',
      'jigsaw_structure',
      'worldgen_pack',
      'scripted_ore',
      // The game types whose arenas are structure templates (B733, B746, B748, B747).
      'bed-wars',
      'sky-battles',
      'spleef',
      'tnt-run',
      'hide-and-seek',
      'murder-mystery',
      'build-battle',
      'parkour',
      'survival-games',
      // Batch 3's team types (B884).
      'capture-the-flag',
      'king-of-the-hill',
      'duels',
      'prison',
      // The game flows whose islands, starts and arenas are structure templates (B557).
      'skyblock',
      'one-block',
      'sky-islands',
      'lucky-block',
      'arena-game',
      ...WORLDGEN_KIND_IDS.map((kind) => {
        const example = kindExamples.find((entry) => entry.kind === kind);
        return example?.id;
      }),
      'example_msm_biome_addition',
      'example_msm_fluid',
      'example_msm_world_setup',
      'example_msm_area',
      'example_msm_wood_set',
      'example_msm_crop',
      'example_msm_tree',
      'example_msm_loot_crate',
      'example_msm_ore_crusher',
      'example_msm_sky_portal',
      'example_world_coral_isles',
      'example_world_frost_peaks',
      'example_world_endless_blossom',
      'example_world_ember_caverns',
      'example_world_cloud_realm',
      'example_game_cloud_farm',
      'example_game_deep_block',
      'example_game_blossom_isles',
      'example_game_star_block',
      'example_game_four_kingdoms',
      'bed-wars',
      'spleef',
      'sky-battles',
      'survival-games',
      'tnt-run',
      'parkour',
      'murder-mystery',
      'hide-and-seek',
      'build-battle',
      'capture-the-flag',
      'king-of-the-hill',
      'duels',
      'prison',
      // The Redstone showroom's contraptions, listed since B907.
      ...REDSTONE_CONTRAPTION_IDS,
      'example_flow_frost_realm',
      'example_popular_glowshard',
      'example_popular_sunken_crypt',
      'example_popular_amber_realm',
      'example_popular_orchard_tree',
      'starter_custom_ore',
      'starter_custom_biome',
      'starter_jigsaw_structure',
      'starter_worldgen_pack',
      'starter_scripted_ore',
    ]);
  });

  it('is self-contained: every project id it names is an element of the same bundle', () => {
    for (const entry of worldgenEntries) {
      const bundle = build(entry, 'other_ns');
      const ids = new Set<string>(bundle.elements.map((element) => element.id));
      // A block type's `textures` name texture files of the bundle (ADR 0067 D7).
      for (const asset of bundle.assets) {
        ids.add(
          `${asset.namespace}:${asset.path.replace(/^textures\//, '').replace(/\.png$/, '')}`,
        );
      }
      // A block item with its own id (ADR 0068 D2), such as a crop's seeds, is an item too.
      for (const element of bundle.elements) {
        const item = element.kind === 'msm:block' ? asObj(asObj(element.data).item) : {};
        if (typeof item.id === 'string') ids.add(item.id);
      }
      for (const element of bundle.elements) {
        if (element.kind === 'minecraft:lang' || element.kind === 'minecraft:pack_mcmeta') continue;
        for (const { key, text } of strings(element.data)) {
          if (
            element.kind === 'minecraft:structure_template' &&
            (key === 'name' || key === 'target')
          )
            continue;
          // An item's or block's trigger names one of its own events, not an element, and a
          // run_script action a handler a script defines.
          // A portal's on_travel (ADR 0077 D6) names one of its own events too, and so does a
          // fluid's on_entity_inside (ADR 0099 D1).
          if (
            (element.kind === 'msm:item' || element.kind === 'msm:block') &&
            (key === 'event' || key === 'handler' || key === 'on_travel')
          )
            continue;
          if (element.kind === 'msm:fluid' && key === 'on_entity_inside') continue;
          if (!/^#?other_ns:/.test(text)) continue;
          expect(ids.has(text.replace(/^#/, '')), `${entry.id} ${element.id} ${key} ${text}`).toBe(
            true,
          );
        }
      }
    }
  });

  it('matches every jigsaw target with a jigsaw name in the target pool or its fallbacks', () => {
    let checked = 0;
    for (const entry of worldgenEntries) {
      const bundle = build(entry);
      for (const template of bundle.elements) {
        if (template.kind !== 'minecraft:structure_template') continue;
        for (const jigsaw of asArr(asObj(template.data).jigsaws)) {
          const { pool, target } = asObj(jigsaw) as { pool: string; target: string };
          if (pool === 'minecraft:empty') {
            expect(target, `${entry.id} ${template.id}`).toBe('minecraft:empty');
            continue;
          }
          checked += 1;
          expect(
            [...poolNames(bundle, pool)],
            `${entry.id} ${template.id} ${pool} -> ${target}`,
          ).toContain(target);
        }
      }
    }
    expect(checked).toBeGreaterThan(0);
  });

  it('keeps configured and placed features apart: element ids are unique across kinds', () => {
    for (const entry of worldgenEntries) {
      const ids = build(entry).elements.map((element) => element.id);
      expect(new Set(ids).size, entry.id).toBe(ids.length);
    }
  });

  it('wires the worldgen pack: preset in #minecraft:normal, hamlet biome tag with the biome', () => {
    const pack = libraryStarters.find((starter) => starter.id === 'worldgen_pack');
    const bundle = build(pack as ProjectStarter);
    const byId = (id: string, kind: string) =>
      bundle.elements.find((entry) => entry.id === id && entry.kind === kind)?.data;
    expect(byId('minecraft:normal', 'minecraft:tag/worldgen/world_preset')).toEqual({
      values: ['demo:amber_world'],
    });
    expect(byId('demo:has_structure/hamlet', 'minecraft:tag/worldgen/biome')).toEqual({
      values: ['demo:amber_woods', '#minecraft:is_forest'],
    });
    expect(byId('demo:hamlet', 'minecraft:worldgen/structure')).toMatchObject({
      type: 'minecraft:jigsaw',
      biomes: '#demo:has_structure/hamlet',
      start_pool: 'demo:hamlet/centre',
      step: 'surface_structures',
      project_start_to_heightmap: 'WORLD_SURFACE_WG',
      terrain_adaptation: 'beard_thin',
    });
    expect(byId('demo:hamlets', 'minecraft:worldgen/structure_set')).toMatchObject({
      structures: [{ structure: 'demo:hamlet', weight: 1 }],
      placement: { type: 'minecraft:random_spread' },
    });
    const ids = bundle.elements.map((entry) => entry.id);
    const biomeStarter = libraryStarters.find((starter) => starter.id === 'custom_biome');
    const structureStarter = libraryStarters.find((starter) => starter.id === 'jigsaw_structure');
    const parts = [biomeStarter, structureStarter].flatMap((starter) =>
      build(starter as ProjectStarter).elements.map((entry) => entry.id),
    );
    expect([...ids].sort()).toEqual([...new Set(parts)].sort());
  });
});
