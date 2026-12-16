import { readFile } from 'node:fs/promises';
import type { CommandFormName, Json, TargetFacts } from '@msm/plugin-api';
import {
  createRegistryIndex,
  createSchemaIndex,
  parseVanillaMcdocSymbols,
  validateJson,
} from '@msm/schemas';
import { createMcfunctionService, defaultFunctionUri } from '@msm/schemas/mcfunction';
import { describe, expect, it } from 'vitest';
import { builtInTargets, readVendoredJson, type TargetBundle, targetFacts } from '../src/index';

/**
 * The game kits' facts (ADR 0113 D8; plugin API 1.22.0): `worlds`, `scoreboard` and
 * `commands.forms`, measured by B547 (`docs/reference/spikes/b547/README.md`) and tied here to
 * each target's vendored registries, command tree and mcdoc, and to the offline function checker.
 * Since plugin API 1.27.0 also the community game types' facts (ADR 0132), measured by B720
 * (`docs/reference/spikes/b720/README.md`): more criteria, the game rules they set, their
 * command forms and fragments, and `dataForms`.
 */

const nodeReadFile = async (url: URL): Promise<Uint8Array> => readFile(url);

interface CommandNode {
  type: string;
  parser?: string;
  children?: Record<string, CommandNode>;
  redirect?: string[];
}

/** Sample text for each placeholder, as the lowering would write it. */
const SAMPLES: Readonly<Record<string, string>> = {
  team: 'msm_red',
  display_name: '{text:"Red",color:"red"}',
  colour: 'red',
  boolean: 'false',
  name_tags: 'hideForOtherTeams',
  collision: 'pushOwnTeam',
  death_messages: 'never',
  text: '{text:"Ten seconds"}',
  members: '@a',
  objective: 'msm.score',
  criterion: 'dummy',
  slot: 'sidebar.team.red',
  render_type: 'hearts',
  number_format: 'styled {color:"yellow",bold:true}',
  holders: '@a',
  holder: '@s',
  score: '5',
  bossbar: 'msm:timer',
  max: '60',
  value: '42',
  bossbar_colour: 'red',
  bossbar_style: 'notched_10',
  players: '@a',
  command: 'scoreboard players get @s msm.score',
  width: '2000',
  seconds: '5',
  x: '0',
  y: '64',
  z: '0',
  x1: '0',
  z1: '0',
  x2: '31',
  z2: '31',
  distance: '5',
  template: 'msm:island',
  structure: 'minecraft:village_plains',
  rotation: 'clockwise_90',
  mirror: 'front_back',
  integrity: '1.0',
  seed: '7',
  loot_table: 'minecraft:chests/simple_dungeon',
  min: '1',
  max_roll: '6',
  sequence: 'msm:one_block',
  // The Rules forms and the game kits' other lines (plugin API 1.26.0).
  entities: '@s[tag=msm.area.arena]',
  range: '0..',
  ticks: '100',
  function: 'msm:msm_games/start',
  tag: 'msm.area.arena',
  dimension: 'minecraft:overworld',
  anchor: '@s',
  predicate: 'msm:msm_games/area/arena',
  storage: 'msm:msm_games',
  nbt_path: 'world_setup',
  nbt: '1b',
  holder_2: '#arena.ticks',
  objective_2: 'msm.score',
  range_2: '20..',
  block: 'minecraft:chest{LootTable:"minecraft:chests/simple_dungeon"}',
  entity_type: 'minecraft:zombie',
  game_mode: 'survival',
  difficulty: 'normal',
  rule: 'keep_inventory',
  rule_value: 'true',
  item: 'minecraft:stone',
  count: '1',
  item_slot: 'hotbar.0',
  effect: 'minecraft:speed',
  amplifier: '0',
  hide_particles: 'false',
  dialog: 'minecraft:server_links',
  // The community game types' lines (plugin API 1.27.0), as the B720 spike wrote them.
  entity: '@s',
  attribute: 'minecraft:max_health',
  modifier: 'msm:hold',
  amount: '-1',
  operation: 'add_multiplied_total',
  scale: '2',
  source_path: 'Pos',
  block_path: 'Items[0].components."minecraft:profile".name',
  block_slot: 'container.0',
  item_slots: 'weapon.mainhand',
  item_predicate: 'minecraft:compass[minecraft:custom_data~{msm_tracker:1b}]',
  block_predicate: '#minecraft:beds[part=foot]',
  block_predicate_2: '#minecraft:beds[part=head]',
  x_2: '0',
  y_2: '64',
  z_2: '-1',
  comparison: '<=',
  score_operation: '+=',
  y1: '40',
  y2: '40',
  max_count: '0',
  advancement: 'msm:msm_games/kill',
  item_modifier: '{type:"minecraft:set_components",components:{"minecraft:max_stack_size":16}}',
  profession: 'minecraft:armorer',
  villager_type: 'minecraft:plains',
  offers:
    '{buy:{id:"minecraft:iron_ingot",count:4},sell:{id:"minecraft:iron_sword",count:1},maxUses:2147483647,rewardExp:0b,xp:0}',
  buy: '{id:"minecraft:iron_ingot",count:4}',
  buy_b: '{id:"minecraft:gold_ingot",count:1}',
  sell: '{id:"minecraft:iron_sword",count:1,components:{"minecraft:custom_name":{text:"Team sword",italic:false},"minecraft:unbreakable":{}}}',
  // Batch 2's lines (plugin API 1.33.0), as the B740 spike wrote them (K22 to K32).
  entities_2: '@s[x=0,y=-61,z=0,dx=15,dy=21,dz=15]',
  damage: '1',
  block_data: '{Items:[],LootTable:"minecraft:chests/simple_dungeon"}',
  entity_data: '{Tags:["msm.disg"],teleport_duration:1}',
  command_string: '"say hi"',
  auto: '1b',
  block_entity: '{id:"minecraft:command_block",Command:"say hi",auto:1b}',
  // The Rules' function route (plugin API 1.43.0, B1098).
  weather: 'rain',
  sound: 'minecraft:entity.experience_orb.pickup',
  source: 'master',
  volume: '1',
  pitch: '1',
  particle: 'minecraft:happy_villager',
  dx: '0.5',
  dy: '0.5',
  dz: '0.5',
  speed: '0',
  vehicle: '@n[type=minecraft:pig]',
};

/** The command forms of batch 2 (plugin API 1.33.0, the B740 spike). */
const BATCH_2_FORMS: readonly CommandFormName[] = [
  'data_merge_block',
  'if_loaded_run',
  'schedule_function',
  'advancement_grant_only',
  'advancement_revoke_from',
  'worldborder_damage_amount',
  'worldborder_damage_buffer',
  'worldborder_warning_time',
  'on_target_run',
  'fill_outline',
  'title_title',
  'title_subtitle',
  'summon_with_data',
  'as_unless_entity_run',
  'as_at_positioned_if_block_align_run',
];

/**
 * Batch 2's forms filled as the spike's own lines (`docs/reference/spikes/b740/spike-src/
 * make_pack.py`), each value ready text for one placeholder, and the line each must make.
 */
const BATCH_2_LINES: readonly (readonly [
  CommandFormName,
  Readonly<Record<string, string>>,
  string,
])[] = [
  [
    'data_merge_block',
    { x: '10', y: '-60', z: '20', block_data: '{Items:[],LootTable:"msm:chest"}' },
    'data merge block 10 -60 20 {Items:[],LootTable:"msm:chest"}',
  ],
  [
    'if_loaded_run',
    { x: '2000', y: '-60', z: '2000', command: 'function msm:msm_games/start' },
    'execute if loaded 2000 -60 2000 run function msm:msm_games/start',
  ],
  [
    'schedule_function',
    { function: 'msm:msm_games/start', ticks: '40' },
    'schedule function msm:msm_games/start 40t',
  ],
  [
    'advancement_grant_only',
    { players: '@s', advancement: 'msm:msm_games/kill', criterion: 'start' },
    'advancement grant @s only msm:msm_games/kill start',
  ],
  [
    'advancement_revoke_from',
    { players: '@s', advancement: 'msm:msm_games/kill' },
    'advancement revoke @s from msm:msm_games/kill',
  ],
  ['worldborder_damage_amount', { damage: '1' }, 'worldborder damage amount 1'],
  ['worldborder_damage_buffer', { distance: '0' }, 'worldborder damage buffer 0'],
  ['worldborder_warning_time', { seconds: '10' }, 'worldborder warning time 10s'],
  [
    'on_target_run',
    { command: 'tag @s add msm.found' },
    'execute on target run tag @s add msm.found',
  ],
  [
    'fill_outline',
    { x1: '-1', y1: '-61', z1: '-1', x2: '16', y2: '-40', z2: '16', block: 'minecraft:barrier' },
    'fill -1 -61 -1 16 -40 16 minecraft:barrier outline',
  ],
  [
    'title_title',
    { players: '@a[tag=msm.murderer]', text: '{"text":"Murderer","color":"red"}' },
    'title @a[tag=msm.murderer] title {"text":"Murderer","color":"red"}',
  ],
  [
    'title_subtitle',
    { players: '@a[tag=msm.murderer]', text: '{"text":"Take everyone out unseen"}' },
    'title @a[tag=msm.murderer] subtitle {"text":"Take everyone out unseen"}',
  ],
  [
    'summon_with_data',
    {
      entity_type: 'minecraft:block_display',
      x: '~-0.5',
      y: '~',
      z: '~-0.5',
      entity_data:
        '{Tags:["msm.disg"],block_state:{id:"minecraft:oak_leaves",properties:{persistent:"true"}},teleport_duration:1}',
    },
    'summon minecraft:block_display ~-0.5 ~ ~-0.5 {Tags:["msm.disg"],block_state:{id:"minecraft:oak_leaves",properties:{persistent:"true"}},teleport_duration:1}',
  ],
  [
    'as_unless_entity_run',
    {
      entities: '@a[tag=msm.bb,scores={msm.score=1}]',
      entities_2: '@s[x=0,y=-61,z=0,dx=15,dy=21,dz=15]',
      command: 'tp @s 8 -60 8',
    },
    'execute as @a[tag=msm.bb,scores={msm.score=1}] unless entity @s[x=0,y=-61,z=0,dx=15,dy=21,dz=15] run tp @s 8 -60 8',
  ],
  [
    'as_at_positioned_if_block_align_run',
    {
      entities: '@a[tag=msm.run]',
      anchor: '@s',
      x: '~-0.3',
      y: '~-0.01',
      z: '~-0.3',
      block_predicate: 'minecraft:white_wool',
      command: 'function msm:msm_games/start',
    },
    'execute as @a[tag=msm.run] at @s positioned ~-0.3 ~-0.01 ~-0.3 if block ~ ~ ~ minecraft:white_wool align xyz positioned ~0.5 ~0.5 ~0.5 run function msm:msm_games/start',
  ],
];

/** The command forms of batch 3 (plugin API 1.34.0, the B880 spike). */
const BATCH_3_FORMS: readonly CommandFormName[] = [
  'fill_replace',
  'clear_all',
  'effect_give_infinite',
  'return_run',
  'return_value',
  'forceload_add_chunk',
  'forceload_remove_chunk',
  'as_unless_items_run',
  'storage_remove',
];

/**
 * Batch 3's forms filled as the spike's own lines (`docs/reference/spikes/b880/spike-src/
 * make_pack.py`, with the spike's `b880` namespace written `msm`), and the line each must make.
 */
const BATCH_3_LINES: readonly (readonly [
  CommandFormName,
  Readonly<Record<string, string>>,
  string,
])[] = [
  [
    'fill_replace',
    {
      x1: '0',
      y1: '-60',
      z1: '0',
      x2: '15',
      y2: '-45',
      z2: '15',
      block: 'minecraft:cave_air',
      block_predicate: 'minecraft:air',
    },
    'fill 0 -60 0 15 -45 15 minecraft:cave_air replace minecraft:air',
  ],
  [
    'clear_all',
    { players: '@s', item_predicate: 'minecraft:cobblestone' },
    'clear @s minecraft:cobblestone',
  ],
  [
    'effect_give_infinite',
    { entities: '@s', effect: 'minecraft:glowing', amplifier: '0', hide_particles: 'true' },
    'effect give @s minecraft:glowing infinite 0 true',
  ],
  [
    'return_run',
    { command: 'function msm:msm_games/start' },
    'return run function msm:msm_games/start',
  ],
  ['return_value', { value: '0' }, 'return 0'],
  ['forceload_add_chunk', { x: '1000', z: '1000' }, 'forceload add 1000 1000'],
  ['forceload_remove_chunk', { x: '1000', z: '1000' }, 'forceload remove 1000 1000'],
  [
    'as_unless_items_run',
    {
      entities: '@a',
      item_slot: 'hotbar.8',
      item_predicate: 'minecraft:carrot_on_a_stick[minecraft:custom_data~{msm_menu:1b}]',
      command: 'function msm:msm_games/start',
    },
    'execute as @a unless items entity @s hotbar.8 minecraft:carrot_on_a_stick[minecraft:custom_data~{msm_menu:1b}] run function msm:msm_games/start',
  ],
  [
    'storage_remove',
    { storage: 'msm:tmp', nbt_path: 'list[0]' },
    'data remove storage msm:tmp list[0]',
  ],
];

/** The command forms of the Rules' function route (plugin API 1.43.0, ADR 0144 D12, B1098). */
const FUNCTION_ROUTE_FORMS: readonly CommandFormName[] = [
  'damage',
  'xp_add_points',
  'xp_add_levels',
  'weather',
  'weather_for',
  'playsound',
  'particle',
  'ride_mount',
  'ride_dismount',
  'setblock_destroy',
  'if_block_run',
  'if_predicate_run',
  'unless_predicate_run',
];

/**
 * The function route's forms filled as a rule's steps and conditions would be (ADR 0144 D2), and
 * the line each must make. The predicates are inline, as the route writes a condition with no
 * project file: a chance, the weather, the time of day.
 */
const FUNCTION_ROUTE_LINES: readonly (readonly [
  CommandFormName,
  Readonly<Record<string, string>>,
  string,
])[] = [
  ['damage', { entity: '@s', damage: '4' }, 'damage @s 4'],
  ['xp_add_points', { players: '@s', amount: '10' }, 'xp add @s 10 points'],
  ['xp_add_levels', { players: '@a', amount: '-2' }, 'xp add @a -2 levels'],
  ['weather', { weather: 'clear' }, 'weather clear'],
  ['weather_for', { weather: 'thunder', seconds: '30' }, 'weather thunder 30s'],
  [
    'playsound',
    {
      sound: 'minecraft:entity.experience_orb.pickup',
      source: 'master',
      players: '@a[distance=..16]',
      x: '~',
      y: '~1',
      z: '~',
      volume: '1',
      pitch: '1.5',
    },
    'playsound minecraft:entity.experience_orb.pickup master @a[distance=..16] ~ ~1 ~ 1 1.5',
  ],
  [
    'particle',
    {
      particle: 'minecraft:happy_villager',
      x: '~',
      y: '~1',
      z: '~',
      dx: '0.5',
      dy: '0.5',
      dz: '0.5',
      speed: '0',
      count: '20',
    },
    'particle minecraft:happy_villager ~ ~1 ~ 0.5 0.5 0.5 0 20',
  ],
  [
    'ride_mount',
    { entity: '@s', vehicle: '@n[type=minecraft:pig,distance=..8]' },
    'ride @s mount @n[type=minecraft:pig,distance=..8]',
  ],
  ['ride_dismount', { entity: '@s' }, 'ride @s dismount'],
  [
    'setblock_destroy',
    { x: '~', y: '~-1', z: '~', block: 'minecraft:air' },
    'setblock ~ ~-1 ~ minecraft:air destroy',
  ],
  [
    'if_block_run',
    {
      x: '~',
      y: '~-1',
      z: '~',
      block_predicate: 'minecraft:gold_block',
      command: 'tellraw @s {"text":"Gold"}',
    },
    'execute if block ~ ~-1 ~ minecraft:gold_block run tellraw @s {"text":"Gold"}',
  ],
  [
    'if_predicate_run',
    {
      predicate: '{type:"minecraft:random_chance",chance:0.25}',
      command: 'give @s minecraft:diamond 1',
    },
    'execute if predicate {type:"minecraft:random_chance",chance:0.25} run give @s minecraft:diamond 1',
  ],
  [
    'unless_predicate_run',
    {
      predicate: '{type:"minecraft:weather_check",raining:true}',
      command: 'weather rain',
    },
    'execute unless predicate {type:"minecraft:weather_check",raining:true} run weather rain',
  ],
];

/** Fills `form` with `values`; every placeholder, optional ones included, must have one. */
function fillWith(form: string, values: Readonly<Record<string, string>>): string {
  return form.replace(/[<[]([a-z0-9_]+)[>\]]/g, (_, name: string) => {
    const value = values[name];
    if (value === undefined) throw new Error(`no value for ${name}`);
    return value;
  });
}

/** The command forms of the community game types (plugin API 1.27.0, the B720 spike). */
const GAME_TYPE_FORMS: readonly CommandFormName[] = [
  'attribute_base_set',
  'attribute_modifier_add',
  'attribute_modifier_remove',
  'attribute_get',
  'trigger',
  'trigger_add',
  'trigger_set',
  'time_query_gametime',
  'store_result_storage_run',
  'function_with_storage',
  'storage_set_from_entity',
  'storage_set_from_block',
  'data_get_entity',
  'data_get_storage',
  'loot_replace_block',
  'on_attacker_run',
  'at_run',
  'as_at_run',
  'if_entity_run',
  'if_items_run',
  'if_block_if_block_run',
  'unless_block_run',
  'if_score_compare_run',
  'unless_score_compare_run',
  'as_if_score_compare_run',
  'as_unless_score_compare_run',
  'store_result_score_if_entity',
  'score_operation',
  'score_reset',
  'item_modify_entity',
  'clear',
  'effect_clear',
  'fill',
  'team_empty',
  'advancement_revoke_only',
  'summon_item',
  'summon_trader',
];

/**
 * Fills a data form: each JSON string whose whole text is `<name>` becomes `values[name]`.
 * Throws on a placeholder without a value.
 */
function fillJson(form: Json, values: Readonly<Record<string, Json>>): Json {
  if (typeof form === 'string') {
    const name = /^<([a-z0-9_]+)>$/.exec(form)?.[1];
    if (name === undefined) return form;
    const value = values[name];
    if (value === undefined) throw new Error(`no value for ${name}`);
    return value;
  }
  if (Array.isArray(form)) return form.map((item) => fillJson(item, values));
  if (form !== null && typeof form === 'object') {
    return Object.fromEntries(
      Object.entries(form).map(([key, item]) => [key, fillJson(item, values)]),
    );
  }
  return form;
}

/**
 * The same lines in an older target's shapes (ADR 0158 A5), read from 1.21.11's gated
 * vanilla-mcdoc on 2026-12-16: an inline item modifier keyed by `function` and a predicate by
 * `condition` (26.x keys both by `type`), a time check with no world clock (26.x's
 * `world_clock` folder is not on 1.21.11), a block state by `Name` and `Properties`. The lines
 * the spikes ran on 26.x are checked on an older target in these shapes; not run on its server.
 */
const OLDER_SHAPES: readonly (readonly [RegExp, string])[] = [
  [/\{type:"minecraft:set_components"/g, '{function:"minecraft:set_components"'],
  [
    /\{type:"minecraft:(random_chance|weather_check|time_check|entity_properties)"/g,
    '{condition:"minecraft:$1"',
  ],
  [/clock:"minecraft:overworld",/g, ''],
  [/block_state:\{id:("[^"]*"),properties:/g, 'block_state:{Name:$1,Properties:'],
];

/** `line` as `target` writes it: unchanged on a current target, in its own shapes on an older one. */
function ownShape(target: TargetFacts, line: string): string {
  if (target.support !== 'older') return line;
  return OLDER_SHAPES.reduce((text, [from, to]) => text.replace(from, to), line);
}

/** Fills every placeholder of `form` with its sample, optional ones included. */
function fill(form: string): string {
  return form
    .replace(/<min>\.\.<max>/g, `${SAMPLES.min}..${SAMPLES.max_roll}`)
    .replace(/[<[]([a-z0-9_]+)[>\]]/g, (_, name: string) => {
      const sample = SAMPLES[name];
      if (sample === undefined) throw new Error(`no sample for ${name}`);
      return sample;
    });
}

describe.each(builtInTargets.map((bundle) => [bundle.target.id, bundle] as const))(
  'game kit facts of %s (ADR 0113 D8)',
  (_id, bundle: TargetBundle) => {
    const { target } = bundle;

    it('names world facts the vendored registries know', async () => {
      const registries = (await readVendoredJson(
        bundle,
        'mcmetaRegistries',
        nodeReadFile,
      )) as Record<string, string[]>;
      const worlds = target.worlds;
      expect(worlds?.structurePlacements).toEqual(
        [...(registries['worldgen/structure_placement'] ?? [])]
          .sort()
          .map((id) => `minecraft:${id}`),
      );
      // 26.x's start placement; 1.21.11 has none, so a start island is refused there by
      // `games.world-setup.no-origin-placement`.
      if (target.support === 'older') {
        expect(worlds?.structurePlacements).not.toContain('minecraft:dimension_origin');
      } else {
        expect(worlds?.structurePlacements).toContain('minecraft:dimension_origin');
      }
      const bare = (id: string | undefined): string => (id ?? '').replace(/^minecraft:/, '');
      expect(registries['worldgen/biome']).toContain(bare(worlds?.voidBiome));
      expect(registries['worldgen/noise_settings']).toContain(
        bare(worlds?.floatingIslandsSettings),
      );
      // Not measured by B547: left out until it is.
      expect(worlds?.endLikeSettings).toBeUndefined();
      expect(registries['worldgen/placement_modifier_type']).toContain(
        bare(worlds?.fixedPlacementShape.type),
      );
      expect(registries.trigger_type).toContain(bare(worlds?.firstJoinCriterion));
      expect(targetFacts(target.id)?.worlds).toEqual(worlds);
    });

    it('lists scoreboard facts the vendored command tree, registries and mcdoc know', async () => {
      const commands = (await readVendoredJson(bundle, 'mcmetaCommands', nodeReadFile)) as {
        children: Record<string, CommandNode>;
      };
      const registries = (await readVendoredJson(
        bundle,
        'mcmetaRegistries',
        nodeReadFile,
      )) as Record<string, string[]>;
      const symbols = (await readVendoredJson(bundle, 'vanillaMcdocSymbols', nodeReadFile)) as {
        mcdoc: Record<string, { values?: { value: string }[] }>;
      };
      const scoreboard = target.scoreboard;
      const literals = (node: CommandNode | undefined): string[] =>
        Object.entries(node?.children ?? {})
          .filter(([, child]) => child.type === 'literal')
          .map(([name]) => name)
          .sort();
      const only = (node: CommandNode | undefined): CommandNode | undefined =>
        Object.values(node?.children ?? {})[0];
      const objectives = commands.children.scoreboard?.children?.objectives?.children;
      const modify = only(objectives?.modify)?.children;
      expect(scoreboard?.renderTypes.slice().sort()).toEqual(literals(modify?.rendertype));
      expect(scoreboard?.numberFormats).toEqual(literals(modify?.numberformat));
      const team = only(commands.children.team?.children?.modify)?.children;
      expect(scoreboard?.nameTagVisibility).toEqual(literals(team?.nametagVisibility));
      expect(scoreboard?.collisionRules).toEqual(literals(team?.collisionRule));
      expect(scoreboard?.deathMessageVisibility).toEqual(literals(team?.deathMessageVisibility));
      // `minecraft:team_color` on 26.x, `minecraft:color` on 1.21.11: the target's own argument type.
      expect(team?.color?.children?.value?.parser).toBe(
        target.commands?.argumentTypes?.team_colour?.parser,
      );
      expect(scoreboard?.teamColours).toEqual(
        symbols.mcdoc['::java::util::text::TextColor']?.values?.map(({ value }) => value),
      );
      expect(scoreboard?.teamColours).toHaveLength(16);
      expect(only(objectives?.setdisplay)?.parser).toBe('minecraft:scoreboard_slot');
      expect(scoreboard?.displaySlots).toEqual([
        'list',
        'sidebar',
        'below_name',
        ...(scoreboard?.teamColours ?? []).map((colour) => `sidebar.team.${colour}`),
      ]);
      expect(scoreboard?.statTypes).toEqual([...(registries.stat_type ?? [])].sort());
      // B547 Y10's three, then B720 K1's `deathCount`, `totalKillCount` and `trigger` (1.27.0).
      expect(scoreboard?.criteria).toEqual([
        'deathCount',
        'dummy',
        'health',
        'playerKillCount',
        'totalKillCount',
        'trigger',
      ]);
      expect(scoreboard?.criteria).toEqual([...(scoreboard?.criteria ?? [])].sort());
      expect(targetFacts(target.id)?.scoreboard).toEqual(scoreboard);
    });

    it('writes command forms whose words the vendored command tree has', async () => {
      const commands = (await readVendoredJson(
        bundle,
        'mcmetaCommands',
        nodeReadFile,
      )) as CommandNode;
      const forms = target.commands?.forms;
      expect(forms).toBeDefined();
      for (const [name, form] of Object.entries(forms ?? {})) {
        // Walk the leading literal words down the tree (through a redirect such as `tp`'s);
        // the first placeholder must be an argument there, or, where the game lists only
        // literals (`difficulty`, `gamerule`), its sample must be one of them.
        let node: CommandNode | undefined = commands;
        for (const word of form.split(' ')) {
          const redirect: readonly string[] | undefined = node?.redirect;
          if (redirect !== undefined && node?.children === undefined) {
            node = redirect.reduce<CommandNode | undefined>(
              (at, step) => at?.children?.[step],
              commands,
            );
          }
          if (word === '<command>') {
            // `run` has no children: it goes back to the root of the tree.
            expect(node?.children, `${name}: ${word}`).toBeUndefined();
            break;
          }
          if (/[<[]/.test(word)) {
            const children = Object.entries(node?.children ?? {});
            const kinds = children.map(([, child]) => child.type);
            if (kinds.includes('argument')) break;
            const placeholder = /[<[]([a-z0-9_]+)[>\]]/.exec(word)?.[1] ?? '';
            expect(
              children.map(([literal]) => literal),
              `${name}: ${word}`,
            ).toContain(SAMPLES[placeholder]);
            break;
          }
          const next: CommandNode | undefined = node?.children?.[word];
          if (next === undefined) {
            // Ready text for an argument, such as `summon`'s `minecraft:item`.
            const kinds = Object.values(node?.children ?? {}).map((child) => child.type);
            expect(kinds, `${name}: ${word}`).toContain('argument');
            break;
          }
          node = next;
          expect(node?.type, `${name}: ${word}`).toBe('literal');
        }
      }
      expect(targetFacts(target.id)?.commands?.forms).toEqual(forms);
    });

    it('writes command forms the offline function checker accepts', async () => {
      const [commands, blocks, registries, mcdocSymbols] = await Promise.all([
        readVendoredJson(bundle, 'mcmetaCommands', nodeReadFile),
        readVendoredJson(bundle, 'mcmetaBlocks', nodeReadFile),
        readVendoredJson(bundle, 'mcmetaRegistries', nodeReadFile),
        readVendoredJson(bundle, 'vanillaMcdocSymbols', nodeReadFile),
      ]);
      const service = await createMcfunctionService(
        { commands, blocks, registries: registries as Record<string, string[]> },
        { mcVersion: target.mcVersion, mcdocSymbols },
      );
      const uri = defaultFunctionUri('msm', 'games', target.folders.data.function);
      const projectIds = {
        objective: ['msm.score'],
        team: ['msm_red'],
        structure: ['msm:island'],
        function: ['msm:msm_games/start'],
        predicate: ['msm:msm_games/area/arena'],
        advancement: ['msm:msm_games/kill'],
      };
      const forms = (target.commands?.forms ?? {}) as Readonly<Record<CommandFormName, string>>;
      for (const [name, form] of Object.entries(forms)) {
        const line = ownShape(target, fill(form));
        const problems = await service.check(line, { uri, projectIds });
        expect(
          problems.filter((problem) => problem.severity === 'error'),
          `${name}: ${line}`,
        ).toEqual([]);
      }
      // The seconds form keeps its unit: a bare number would be ticks (B547 Y10).
      expect(fill(forms.worldborder_set_over_seconds)).toBe('worldborder set 2000 5s');
      // The redirect is walked: `tp` stays the word the game kits always wrote.
      expect(fill(forms.teleport)).toBe('tp @s[tag=msm.area.arena] 0 64 0');
      // The game types' lines (1.27.0) pass with no warning either (ADR 0132's rule), and each
      // fragment, filled, makes a line the checker accepts in the placeholder it fills.
      const fragments = target.commands?.fragments;
      expect(fragments).toBeDefined();
      if (fragments === undefined) return;
      const gameTypeLines = [
        ...GAME_TYPE_FORMS.map((name) => fill(forms[name])),
        fill(forms.summon_trader).replace(
          SAMPLES.offers as string,
          `${fill(fragments.trade_offer)},${fill(fragments.trade_offer_two)}`,
        ),
        fill(forms.item_modify_entity).replace(
          SAMPLES.item_modifier as string,
          fill(fragments.lodestone_tracker_modifier),
        ),
      ].map((line) => ownShape(target, line));
      for (const line of gameTypeLines) {
        // No excuse on 26.4 any more: its "Unknown key" warnings on the inline item modifier of
        // `item modify` were the checker's snapshot gating, fixed by B831.
        expect(await service.check(line, { uri, projectIds }), line).toEqual([]);
      }
    }, 120_000);

    it("writes batch 2's forms as the B740 spike ran them (1.33.0)", async () => {
      const [commands, blocks, registries, mcdocSymbols] = await Promise.all([
        readVendoredJson(bundle, 'mcmetaCommands', nodeReadFile),
        readVendoredJson(bundle, 'mcmetaBlocks', nodeReadFile),
        readVendoredJson(bundle, 'mcmetaRegistries', nodeReadFile),
        readVendoredJson(bundle, 'vanillaMcdocSymbols', nodeReadFile),
      ]);
      const service = await createMcfunctionService(
        { commands, blocks, registries: registries as Record<string, string[]> },
        { mcVersion: target.mcVersion, mcdocSymbols },
      );
      const uri = defaultFunctionUri('msm', 'games', target.folders.data.function);
      const projectIds = {
        objective: ['msm.score'],
        function: ['msm:msm_games/start'],
        advancement: ['msm:msm_games/kill'],
        loot_table: ['msm:chest'],
      };
      const forms = (target.commands?.forms ?? {}) as Readonly<Record<CommandFormName, string>>;
      expect(BATCH_2_LINES.map(([name]) => name)).toEqual(BATCH_2_FORMS);
      for (const [name, values, line] of BATCH_2_LINES) {
        expect(fillWith(forms[name], values), name).toBe(line);
        const problems = await service.check(ownShape(target, line), { uri, projectIds });
        if (name === 'advancement_grant_only') {
          // K34: the checker reads the criterion as an advancement id and warns; the game ran
          // the line. Excused here by its message only (B742 fixes or excuses it in the stories).
          expect(
            problems.filter((problem) => problem.severity === 'error'),
            line,
          ).toEqual([]);
          for (const problem of problems) {
            expect(problem.message, line).toMatch(/advancement/i);
          }
          continue;
        }
        expect(problems, line).toEqual([]);
      }
      // The criterion is optional: without it the whole advancement is granted.
      expect(
        fillWith(forms.advancement_grant_only.replace(' [criterion]', ''), {
          players: '@s',
          advancement: 'msm:msm_games/kill',
        }),
      ).toBe('advancement grant @s only msm:msm_games/kill');
      // `dialog show` takes an inline dialog in its `<dialog>`: K28's notice written in by a
      // macro (here with the number already in).
      const notice = fillWith(forms.dialog_show, {
        players: '@s',
        dialog:
          '{type:"minecraft:notice",title:{text:"Shop"},body:{type:"minecraft:plain_message",contents:"You have 3 coins."}}',
      });
      expect(await service.check(notice, { uri, projectIds }), notice).toEqual([]);
      // The fixed number format of a board's line (K26), through `score_number_format`.
      const fixed = fillWith(forms.score_number_format, {
        holders: '@s',
        objective: 'msm.score',
        number_format: 'fixed {"text":"0:09.25"}',
      });
      expect(await service.check(fixed, { uri, projectIds }), fixed).toEqual([]);
      // The command block's fragments make K29's exact `/give` lines and a `setblock` the
      // checker accepts.
      const fragments = target.commands?.fragments;
      if (fragments === undefined) throw new Error('no fragments');
      const entity = fillWith(fragments.command_block_entity, {
        command_string: '"say hi"',
        auto: '1b',
      });
      expect(entity).toBe('{id:"minecraft:command_block",Command:"say hi",auto:1b}');
      const give = (item: string): string =>
        fillWith(forms.give.replace(' <count>', ''), { players: '@p', item });
      const plain = give(
        fillWith(fragments.command_block_item, {
          block: 'minecraft:command_block',
          block_entity: entity,
        }),
      );
      const conditional = give(
        fillWith(fragments.command_block_item_conditional, {
          block: 'minecraft:chain_command_block',
          block_entity: entity,
        }),
      );
      expect(plain).toBe(
        'give @p minecraft:command_block[minecraft:block_entity_data={id:"minecraft:command_block",Command:"say hi",auto:1b}]',
      );
      expect(conditional).toBe(
        'give @p minecraft:chain_command_block[minecraft:block_entity_data={id:"minecraft:command_block",Command:"say hi",auto:1b},minecraft:block_state={conditional:"true"}]',
      );
      const placed = fillWith(forms.setblock, {
        x: '0',
        y: '64',
        z: '0',
        block: `minecraft:chain_command_block[facing=east,conditional=true]${entity}`,
      });
      for (const line of [plain, conditional, placed]) {
        expect(await service.check(line, { uri, projectIds }), line).toEqual([]);
      }
    }, 120_000);

    it("lists batch 2's game rules (1.33.0, B740)", () => {
      for (const rule of [
        'command_blocks_work',
        'max_command_sequence_length',
        'max_entity_cramming',
        'show_advancement_messages',
      ]) {
        expect(target.gameRules?.forGames, rule).toContain(rule);
      }
    });

    it("writes batch 3's forms as the B880 spike ran them (1.34.0)", async () => {
      const [commands, blocks, registries, mcdocSymbols] = await Promise.all([
        readVendoredJson(bundle, 'mcmetaCommands', nodeReadFile),
        readVendoredJson(bundle, 'mcmetaBlocks', nodeReadFile),
        readVendoredJson(bundle, 'mcmetaRegistries', nodeReadFile),
        readVendoredJson(bundle, 'vanillaMcdocSymbols', nodeReadFile),
      ]);
      const service = await createMcfunctionService(
        { commands, blocks, registries: registries as Record<string, string[]> },
        { mcVersion: target.mcVersion, mcdocSymbols },
      );
      const uri = defaultFunctionUri('msm', 'games', target.folders.data.function);
      const projectIds = {
        objective: ['msm.score', 'msm.t', 'msm.rank', 'msm.menu'],
        function: ['msm:msm_games/start'],
        structure: ['msm:island', 'msm:coal'],
      };
      const forms = (target.commands?.forms ?? {}) as Readonly<Record<CommandFormName, string>>;
      expect(BATCH_3_LINES.map(([name]) => name)).toEqual(BATCH_3_FORMS);
      const lines: string[] = [];
      for (const [name, values, line] of BATCH_3_LINES) {
        expect(fillWith(forms[name], values), name).toBe(line);
        lines.push(line);
      }
      // Counts stored from the new forms (K39's mined share, K40's items taken).
      const store = (command: string): string =>
        fillWith(forms.store_result_score_run, { holder: '#n', objective: 'msm.t', command });
      lines.push(store(lines[0] as string), store(lines[1] as string));
      // The earlier forms the spike also ran: `place template` without and with its options
      // (an island; a mine's ore with its own seed, K39 and K43), the island grid in storage and
      // a rank under the name by a fixed format (K41).
      const place = forms.place_template;
      lines.push(
        fillWith(place.replace(' [rotation] [mirror] [integrity] [seed]', ''), {
          template: 'msm:island',
          x: '1000',
          y: '100',
          z: '1000',
        }),
        fillWith(place, {
          template: 'msm:coal',
          x: '0',
          y: '-60',
          z: '0',
          rotation: 'none',
          mirror: 'none',
          integrity: '0.105',
          seed: '12345',
        }),
        fillWith(forms.store_result_storage_run, {
          storage: 'msm:isl',
          nbt_path: 'x',
          scale: '1',
          command: 'scoreboard players add #c msm.t 1000',
        }),
        fillWith(forms.score_number_format, {
          holders: '@s',
          objective: 'msm.rank',
          number_format: 'fixed {"text":"Rank B","color":"aqua"}',
        }),
        // The menu's statistic (K45, GL36) as an objective's criterion.
        fillWith(forms.objective_add.replace(' [display_name]', ''), {
          objective: 'msm.menu',
          criterion: 'minecraft.used:minecraft.carrot_on_a_stick',
        }),
      );
      expect(target.scoreboard?.statTypes).toContain('used');
      // The fragments, filled, make the spike's lines (K35's flag, K45's menu item).
      const fragments = target.commands?.fragments;
      if (fragments === undefined) throw new Error('no fragments');
      const banner = fillWith(fragments.flag_banner, { colour: 'red' });
      expect(banner).toBe(
        'minecraft:red_banner[minecraft:enchantments={"minecraft:vanishing_curse":1}]',
      );
      const menu = fillWith(fragments.menu_item, {
        text: '{"text":"Choose a game"}',
        key: 'msm_menu',
      });
      expect(menu).toBe(
        'minecraft:carrot_on_a_stick[minecraft:item_model="minecraft:compass",minecraft:item_name={"text":"Choose a game"},minecraft:custom_data={msm_menu:1b}]',
      );
      const found = fillWith(fragments.menu_item_predicate, { key: 'msm_menu' });
      expect(found).toBe('minecraft:carrot_on_a_stick[minecraft:custom_data~{msm_menu:1b}]');
      lines.push(
        fillWith(forms.item_replace_entity.replace(' <count>', ''), {
          entities: '@s',
          item_slot: 'armor.head',
          item: banner,
        }),
        fillWith(forms.as_unless_items_run, {
          entities: '@a',
          item_slot: 'hotbar.8',
          item_predicate: found,
          command: fillWith(forms.item_replace_entity.replace(' <count>', ''), {
            entities: '@s',
            item_slot: 'hotbar.8',
            item: menu,
          }),
        }),
      );
      for (const line of lines.map((one) => ownShape(target, one))) {
        expect(await service.check(line, { uri, projectIds }), line).toEqual([]);
      }
      expect(target.gameRules?.forGames).toContain('max_block_modifications');
    }, 120_000);

    it("writes the Rules function route's forms the checker accepts (1.43.0, B1098)", async () => {
      const [commands, blocks, registries, mcdocSymbols] = await Promise.all([
        readVendoredJson(bundle, 'mcmetaCommands', nodeReadFile),
        readVendoredJson(bundle, 'mcmetaBlocks', nodeReadFile),
        readVendoredJson(bundle, 'mcmetaRegistries', nodeReadFile),
        readVendoredJson(bundle, 'vanillaMcdocSymbols', nodeReadFile),
      ]);
      const service = await createMcfunctionService(
        { commands, blocks, registries: registries as Record<string, string[]> },
        { mcVersion: target.mcVersion, mcdocSymbols },
      );
      const uri = defaultFunctionUri('msm', 'rules', target.folders.data.function);
      const projectIds = { objective: ['msm.msm_rules'] };
      const forms = (target.commands?.forms ?? {}) as Readonly<Record<CommandFormName, string>>;
      expect(FUNCTION_ROUTE_LINES.map(([name]) => name)).toEqual(FUNCTION_ROUTE_FORMS);
      const lines: string[] = [];
      for (const [name, values, line] of FUNCTION_ROUTE_LINES) {
        expect(fillWith(forms[name], values), name).toBe(line);
        lines.push(line);
      }
      // Volume and pitch are optional: without them the sound plays at full volume and pitch.
      lines.push(
        fillWith(forms.playsound.replace(' [volume] [pitch]', ''), {
          sound: 'minecraft:block.note_block.bell',
          source: 'block',
          players: '@a',
          x: '0',
          y: '64',
          z: '0',
        }),
      );
      // Several entities hurt or set riding through `as_run` with `@s` (each form takes one),
      // and a condition's other inline predicates: the time of day and an entity's flags, which
      // `as_at_if_predicate_run` carries when a player runs the function. A time check names
      // its world clock on both targets (`minecraft:overworld`; without it the checker refuses
      // the line), and every inline predicate is keyed by `type`, not `condition`.
      lines.push(
        fillWith(forms.as_run, {
          entities: '@a[distance=..8]',
          command: fillWith(forms.damage, { entity: '@s', damage: '2' }),
        }),
        fillWith(forms.if_predicate_run, {
          predicate:
            '{type:"minecraft:time_check",clock:"minecraft:overworld",value:{min:0,max:12000},period:24000}',
          command: fillWith(forms.weather_for, { weather: 'clear', seconds: '600' }),
        }),
        fillWith(forms.as_at_if_predicate_run, {
          entities: '@s',
          anchor: '@s',
          predicate:
            '{type:"minecraft:entity_properties",entity:"this",predicate:{flags:{is_sneaking:true}}}',
          command: fillWith(forms.xp_add_levels, { players: '@s', amount: '1' }),
        }),
      );
      for (const line of lines.map((one) => ownShape(target, one))) {
        expect(await service.check(line, { uri, projectIds }), line).toEqual([]);
      }
    }, 120_000);

    it('lists the criteria, statistics and game rules B720 measured', async () => {
      const registries = (await readVendoredJson(
        bundle,
        'mcmetaRegistries',
        nodeReadFile,
      )) as Record<string, string[]>;
      const scoreboard = target.scoreboard;
      expect(scoreboard?.teamCriteria).toEqual(['killedByTeam', 'teamkill']);
      expect(scoreboard?.customStatCriteria).toEqual([
        'minecraft.custom:minecraft.deaths',
        'minecraft.custom:minecraft.leave_game',
        'minecraft.custom:minecraft.player_kills',
        'minecraft.custom:minecraft.time_since_death',
      ]);
      const prefix = target.stats?.criterionPrefix ?? '';
      for (const criterion of scoreboard?.customStatCriteria ?? []) {
        expect(criterion.startsWith(prefix), criterion).toBe(true);
        const id = criterion.slice(prefix.length).replace(/^minecraft\./, '');
        expect(registries.custom_stat, criterion).toContain(id);
        expect(target.stats?.vanillaCustomStats).toContain(id);
      }
      const rules = target.gameRules;
      expect(rules?.forGames).toEqual([...(rules?.forGames ?? [])].sort());
      for (const rule of rules?.forGames ?? []) {
        expect(rules?.vanillaNames, rule).toContain(rule);
        expect(registries.game_rule, rule).toContain(rule);
      }
      expect(targetFacts(target.id)?.gameRules).toEqual(rules);
    });

    it('writes data forms the vendored mcdoc accepts', async () => {
      const symbols = parseVanillaMcdocSymbols(
        await readVendoredJson(bundle, 'vanillaMcdocSymbols', nodeReadFile),
      );
      const index = createSchemaIndex(symbols, { mcVersion: target.mcVersion });
      const registries = createRegistryIndex({
        vanilla: (await readVendoredJson(bundle, 'mcmetaRegistries', nodeReadFile)) as Record<
          string,
          string[]
        >,
        // The project's own advancements a story names (batch 2, 1.33.0).
        project: { advancement: ['msm:story/root', 'msm:story/talk'] },
      });
      const forms = target.dataForms;
      // An older target's forms are in its own shapes (B1398 on 1.21.11: conditions keyed by
      // `condition`, a criterion's entity test a list), so the 26.x-only checks below are not
      // run there.
      const older = target.support === 'older';
      expect(forms).toBeDefined();
      if (forms === undefined) return;
      const condition = fillJson(forms.entity_is_type, { entity_type: 'minecraft:player' });
      const criteria: Record<string, Json> = {
        killed_player: fillJson(forms.player_killed_entity, { entity_condition: condition }),
        killed_dragon: fillJson(forms.player_killed_entity, {
          entity_condition: fillJson(forms.entity_is_type, {
            entity_type: 'minecraft:ender_dragon',
          }),
        }),
        ate_heart: fillJson(forms.consume_item_with_data, {
          item: 'minecraft:red_dye',
          custom_data: '{msm_heart:1b}',
        }),
      };
      const problemsOf = (resource: string, value: Json): string[] => {
        const node = index.dispatch('minecraft:resource', resource);
        if (node === undefined) throw new Error(`no ${resource} schema`);
        return validateJson(value, node, { registries }).map(
          (problem) => `${problem.severity} ${problem.path} ${problem.code}`,
        );
      };
      for (const [id, criterion] of Object.entries(criteria)) {
        const advancement: Json = {
          criteria: { c: criterion },
          rewards: { function: 'msm:msm_games/kill' },
        };
        expect(problemsOf('advancement', advancement), id).toEqual([]);
      }
      // The one-condition form: a list where the game wants one condition is refused (26.x).
      if (!older) {
        expect(
          problemsOf('advancement', {
            criteria: {
              c: fillJson(forms.player_killed_entity, { entity_condition: [condition] }),
            },
          }),
        ).not.toEqual([]);
      }
      // A loot table run by a command: the context set `command` until Mojang split it into
      // `command_modifier` and `command_predicate` (the 26.4 release, B826 section 6); the form
      // is an item modifier's, so the modifier's set where the split has happened (1.21.11 lists
      // no context key sets and has `command`, as B1398's server ran it).
      const contextSets =
        (
          (await readVendoredJson(bundle, 'mcmetaRegistries', nodeReadFile)) as Record<
            string,
            string[]
          >
        ).context_key_set ?? [];
      const lootTable: Json = {
        type: contextSets.includes('command_modifier')
          ? 'minecraft:command_modifier'
          : 'minecraft:command',
        pools: [{ rolls: 1, entries: [forms.player_head_of_this] }],
      };
      expect(problemsOf('loot_table', lootTable)).toEqual([]);
      // Left out until measured: B720 wrote the victim's `entity_killed_player` condition under
      // `killing_entity`, which the vendored mcdoc does not know (its field is `entity`).
      expect(Object.keys(forms)).not.toContain('entity_killed_player');
      expect(targetFacts(target.id)?.dataForms).toEqual(forms);

      // Batch 2's forms (1.33.0, the B740 spike): a story of three steps, each guarded by the one
      // before (K30), a hider hit by a seeker (K22), and a bow kill told from a knife kill (K24).
      const guard = fillJson(forms.player_has_advancement, {
        advancements: { 'msm:story/root': true },
      });
      const box = { min: -20, max: -17 };
      const batch2: Record<string, Json> = {
        talk: fillJson(forms.player_interacted_with_tagged, {
          player_condition: guard,
          entity_nbt: '{Tags:["msm.anna"]}',
        }),
        tower: fillJson(forms.player_in_box, {
          advancements: { 'msm:story/talk': true },
          x: box,
          y: { min: -61, max: -55 },
          z: { min: 50, max: 53 },
        }),
        found: fillJson(forms.player_hurt_by_team, { team: 'msm.seek' }),
        shot: fillJson(forms.player_killed_by_projectile, {
          entity_condition: condition,
          expected: true,
        }),
        knifed: fillJson(forms.player_killed_by_projectile, {
          entity_condition: condition,
          expected: false,
        }),
      };
      for (const [id, criterion] of Object.entries(batch2)) {
        const advancement: Json = {
          parent: 'msm:story/root',
          criteria: { c: criterion },
          rewards: { function: 'msm:msm_games/kill' },
        };
        expect(problemsOf('advancement', advancement), id).toEqual([]);
      }
      // The guard alone is a loot condition (a predicate file), as a step's own check.
      expect(problemsOf('predicate', guard)).toEqual([]);
      // The projectile tag keeps its `#` (without it a 26.x pack does not load, K24; on 1.21.11
      // the target's `convertLowered` writes it without, as B1398's server read it).
      expect(JSON.stringify(forms.player_killed_by_projectile)).toContain(
        '#minecraft:is_projectile',
      );
      if (!older) {
        // K32: the 26.x key is `type_specific/player`; the old `minecraft:player` is refused.
        expect(
          problemsOf('predicate', {
            type: 'minecraft:entity_properties',
            entity: 'this',
            predicate: { 'minecraft:player': { advancements: { 'msm:story/root': true } } },
          }),
        ).not.toEqual([]);
      }

      // Batch 3's dialog parts (1.34.0, the B880 spike): K38's kits and K45's games menu, a
      // button a choice running `/trigger`, and K45's vote, one option list and a template.
      const trigger = (value: string): string =>
        fillWith(target.commands?.forms?.trigger_set ?? '', { objective: 'msm.pick', value });
      const menu: Json = {
        type: 'minecraft:multi_action',
        title: { text: 'Choose a game' },
        actions: ['Spleef', 'Parkour'].map((name, index) =>
          fillJson(forms.dialog_command_button, {
            label: { text: name },
            command: trigger(String(index + 1)),
          }),
        ),
      };
      const vote: Json = {
        type: 'minecraft:multi_action',
        title: { text: 'Vote for the next game' },
        inputs: [
          fillJson(forms.dialog_choice_input, {
            key: 'choice',
            label: { text: 'Game' },
            options: ['Spleef', 'Parkour'].map((name, index) =>
              fillJson(forms.dialog_choice_option, {
                id: String(index + 1),
                display: { text: name },
              }),
            ),
          }),
        ],
        actions: [
          fillJson(forms.dialog_template_button, {
            label: { text: 'Vote' },
            template: trigger('$(choice)'),
          }),
        ],
      };
      expect(problemsOf('dialog', menu)).toEqual([]);
      expect(problemsOf('dialog', vote)).toEqual([]);
      expect(JSON.stringify(vote)).toContain('trigger msm.pick set $(choice)');
      // A choice input without its options is refused.
      expect(
        problemsOf('dialog', {
          type: 'minecraft:multi_action',
          title: { text: 'Vote' },
          inputs: [{ type: 'minecraft:single_option', key: 'choice', label: { text: 'Game' } }],
          actions: [fillJson(forms.dialog_template_button, { label: 'Vote', template: 'say' })],
        }),
      ).not.toEqual([]);
    });
  },
);
