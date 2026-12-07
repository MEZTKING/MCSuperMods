/**
 * Test helpers of the rules plugin: a small project with a subject for every trigger, the real
 * schema and registry indexes of the built-in targets, patch application and golden files.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import type { Element, ElementPatch, Json, JsonObject, ResourceLocation } from '@msm/plugin-api';
import {
  createRegistryIndex,
  createSchemaIndex,
  MSM_SCHEMA_REFS,
  parseVanillaMcdocSymbols,
  type RegistryIndex,
  type SchemaIndex,
  type SchemaProblem,
  validateJson,
} from '@msm/schemas';
import { readVendoredJson, type TargetBundle } from '@msm/targets';

export const UPDATE = process.env.UPDATE_GOLDENS === '1';

/** An element of `kind` with `id` and `data`. */
export const element = (kind: string, id: string, data: Json): Element => ({
  formatVersion: 1,
  id: id as ResourceLocation,
  kind,
  data,
  meta: { createdAt: '2026-01-01T00:00:00.000Z' },
});

const ANIMATED_MODEL = {
  model: 'demo:entity/guard',
  texture: 'demo:entity/guard',
};

/** The project the tests compile books against: one subject per kind of trigger. */
export const PROJECT: readonly Element[] = Object.freeze([
  element('msm:block', 'demo:ruby_block', {
    format: 1,
    display_name: 'Ruby Block',
    model: 'minecraft:block/stone',
    components: { 'msm:on_interact': { event: 'demo:ruby_block_use' } },
    events: {
      'demo:ruby_block_use': {
        actions: [{ type: 'play_sound', sound: 'minecraft:block.amethyst_block.chime' }],
      },
    },
  }),
  element('msm:block', 'demo:plain_block', { format: 1, display_name: 'Plain Block' }),
  element('msm:block', 'demo:crate', {
    format: 1,
    display_name: 'Crate',
    components: { 'msm:container': { layout: 'chest', rows: 3 } },
  }),
  element('msm:block', 'demo:press', {
    format: 1,
    display_name: 'Press',
    components: { 'msm:machine': {} },
  }),
  element('msm:block', 'demo:gate', {
    format: 1,
    display_name: 'Gate',
    type: 'portal',
    frame: 'minecraft:obsidian',
    destination: 'minecraft:the_nether',
  }),
  element('msm:item', 'demo:wand', { format: 1, display_name: 'Wand' }),
  element('msm:item', 'demo:ruby', { format: 1, display_name: 'Ruby' }),
  element('msm:item', 'demo:dart', {
    format: 1,
    display_name: 'Dart',
    components: { 'msm:throwable': { speed: 2 } },
  }),
  element('msm:item', 'demo:helmet', {
    format: 1,
    display_name: 'Helmet',
    max_stack_size: 1,
    components: { 'msm:armor': { slot: 'helmet', material: 'iron' } },
  }),
  element('msm:entity', 'demo:guard', {
    format: 1,
    display_name: 'Guard',
    category: 'monster',
    size: { width: 0.6, height: 1.95 },
    components: {
      'msm:animated_model': ANIMATED_MODEL,
      'msm:attack': { damage: 3 },
    },
  }),
  // A mob with variants and a block with an animated display model (ADR 0142 D12, B1008).
  element('msm:entity', 'demo:painted', {
    format: 1,
    display_name: 'Painted Guard',
    category: 'creature',
    size: { width: 0.6, height: 1.95 },
    components: {
      'msm:animated_model': ANIMATED_MODEL,
      'msm:variants': {
        variants: [
          { id: 'mossy', texture: 'demo:entity/guard' },
          { id: 'rusty', texture: 'demo:entity/guard', weight: 2 },
        ],
      },
    },
  }),
  element('msm:block', 'demo:grinder', {
    format: 1,
    display_name: 'Grinder',
    components: {
      'msm:display': {
        model: { geometry: 'demo:grinder', texture: 'demo:entity/guard' },
      },
    },
  }),
  element('msm:effect', 'demo:glow', {
    format: 1,
    display_name: 'Glow',
    category: 'beneficial',
    color: 16777215,
  }),
  element('msm:key_bind', 'demo:dash', {
    format: 1,
    display_name: 'Dash',
    default_key: 'key.keyboard.z',
  }),
  element('msm:vehicle', 'demo:tank', {
    format: 1,
    display_name: 'Tank',
    model: { geometry: 'demo:entity/tank', texture: 'demo:entity/tank' },
    movement: { mode: 'ground' },
    weapons: [
      { id: 'cannon', projectile: 'minecraft:fire_charge' },
      { id: 'gun', key: 'second', projectile: 'minecraft:arrow' },
    ],
  }),
  element('msm:hud', 'demo:mana', {
    format: 1,
    type: 'bar',
    value: { source: 'set' },
  }),
  // Commands (ADR 0096 D1, B458): one with nothing to run yet, one that runs a function.
  element('msm:command', 'demo:hello', { name: 'hello', permission: 0 }),
  element('msm:command', 'demo:warp', {
    name: 'warp',
    permission: 2,
    function: 'demo:reward',
  }),
  // A command with arguments Rules reads (ADR 0111 D1, B534) and one it cannot read.
  element('msm:command', 'demo:gift', {
    name: 'gift',
    permission: 2,
    arguments: [
      { name: 'friend', type: 'player' },
      { name: 'amount', type: 'integer', min: 1, max: 64 },
      { name: 'spot', type: 'block_position' },
      { name: 'data', type: 'nbt', optional: true },
      { name: 'note', type: 'text', optional: true },
    ],
  }),
  element('msm:command', 'demo:roll', {
    name: 'roll',
    permission: 0,
    function: 'demo:reward',
    arguments: [{ name: 'sides', type: 'integer', min: 2 }],
  }),
  // Game rules and a statistic of the project (ADR 0111 D5, D6).
  element('msm:game_rule', 'demo:mana_regen', {
    category: 'player',
    default: true,
    format: 1,
    kind: 'boolean',
  }),
  element('msm:game_rule', 'demo:max_mana', {
    category: 'player',
    default: 20,
    format: 1,
    kind: 'integer',
    max: 100,
    min: 0,
  }),
  element('msm:stat', 'demo:spells_cast', { format: 1, formatter: 'default' }),
  // The games kinds Rules reads and fires (ADR 0113, ADR 0115).
  element('msm:area', 'demo:arena', {
    dimension: 'minecraft:overworld',
    from: [10, 60, -4],
    name: 'Arena',
    to: [-6, 80, 12],
  }),
  element('msm:timer', 'demo:round', {
    colour: 'red',
    count: 'down',
    name: 'Round',
    repeat: false,
    seconds: 90,
    show: 'boss_bar',
    starts: 'manual',
  }),
  element('msm:one_block', 'demo:magic_block', {
    announce: true,
    at: [0, 64, 0],
    loop: true,
    phases: [
      {
        blocks: [{ block: 'minecraft:dirt', weight: 1 }],
        breaks: 20,
        chest_chance: 0,
        mob_chance: 0,
        name: 'Plains',
      },
      {
        blocks: [{ block: 'minecraft:stone', weight: 1 }],
        breaks: 40,
        chest_chance: 0.1,
        mob_chance: 0,
        name: 'Caves',
      },
    ],
  }),
  element('msm:team', 'demo:red', {
    collision: 'always',
    colour: 'red',
    friendly_fire: false,
    name: 'Red team',
    name_tags: 'always',
    see_invisible_friends: true,
  }),
  element('msm:objective', 'demo:points', {
    criterion: 'dummy',
    display: 'sidebar',
    name: 'Points',
    render: 'integer',
  }),
  // A game with hearts, one without, and a kit (ADR 0132; Rules 4 for games, B729).
  element('msm:game', 'demo:lifesteal', {
    mechanics: [
      { at_zero: 'spectate', most: 20, per_kill: 1, start: 10, type: 'hearts', withdraw: false },
    ],
    name: 'Lifesteal',
    players: { max: 16, min: 2 },
    round: { after: 'stay', countdown: 0, kind: 'endless', start: 'world_start', win: [] },
    type: 'lifesteal',
  }),
  element('msm:game', 'demo:duel', {
    mechanics: [],
    name: 'Duel',
    players: { max: 2, min: 2 },
    round: {
      after: 'stay',
      countdown: 10,
      kind: 'rounds',
      start: 'command',
      win: [{ by: 'players', type: 'last_standing' }],
    },
    type: 'custom',
  }),
  element('msm:kit', 'demo:starter', {
    clear_first: true,
    items: [{ count: 1, item: 'minecraft:stone_sword' }],
    name: 'Starter',
  }),
]);

/** Ids the registry index treats as project ids. */
export const PROJECT_IDS: Readonly<Record<string, readonly string[]>> = {
  block: [
    'demo:ruby_block',
    'demo:plain_block',
    'demo:crate',
    'demo:press',
    'demo:gate',
    'demo:grinder',
  ],
  item: [
    'demo:ruby_block',
    'demo:plain_block',
    'demo:crate',
    'demo:press',
    'demo:gate',
    'demo:grinder',
    'demo:wand',
    'demo:ruby',
    'demo:dart',
    'demo:helmet',
  ],
  entity_type: ['demo:guard', 'demo:tank', 'demo:painted'],
  mob_effect: ['demo:glow'],
  function: ['demo:reward'],
  model: ['demo:entity/guard'],
  texture: ['demo:entity/guard', 'demo:entity/tank'],
  particle_type: ['demo:spark'],
  loot_table: ['demo:lucky'],
  structure: ['demo:island'],
};

/** A rule book element. */
export const book = (rules: Json[], counters: Json[] = [], id = 'demo:rules'): Element =>
  element('msm:rules', id, { counters, format: 1, rules });

/** Applies patches to copies of the elements, as `@msm/core` will (B367). */
export function applyPatches(
  elements: readonly Element[],
  patches: readonly ElementPatch[],
): Element[] {
  return elements.map((original) => {
    const mine = patches.filter((patch) => patch.elementId === original.id);
    if (mine.length === 0) return original;
    const data = structuredClone(original.data) as JsonObject;
    for (const patch of mine) {
      let node: JsonObject = data;
      patch.path.slice(0, -1).forEach((key) => {
        node = node[String(key)] as JsonObject;
      });
      node[String(patch.path[patch.path.length - 1])] = structuredClone(patch.value);
    }
    return { ...original, data };
  });
}

export interface TargetIndexes {
  schemaIndex: SchemaIndex;
  registries: RegistryIndex;
}

const cache = new Map<string, Promise<TargetIndexes>>();
const nodeReadFile = async (url: URL): Promise<Uint8Array> => readFile(url);

async function build(bundle: TargetBundle): Promise<TargetIndexes> {
  const symbols = parseVanillaMcdocSymbols(
    await readVendoredJson(bundle, 'vanillaMcdocSymbols', nodeReadFile),
  );
  const vanilla = (await readVendoredJson(bundle, 'mcmetaRegistries', nodeReadFile)) as Record<
    string,
    string[]
  >;
  return {
    schemaIndex: createSchemaIndex(symbols, { mcVersion: bundle.target.mcVersion }),
    registries: createRegistryIndex({ vanilla, project: PROJECT_IDS }),
  };
}

/** The indexes of `bundle`, built once per test file. */
export function indexesFor(bundle: TargetBundle): Promise<TargetIndexes> {
  let entry = cache.get(bundle.target.id);
  if (entry === undefined) {
    entry = build(bundle);
    cache.set(bundle.target.id, entry);
  }
  return entry;
}

const SCHEMA_OF_KIND: Record<string, string> = {
  'msm:block': MSM_SCHEMA_REFS.block,
  'msm:item': MSM_SCHEMA_REFS.item,
  'msm:entity': MSM_SCHEMA_REFS.entity,
  'msm:effect': MSM_SCHEMA_REFS.effect,
  'msm:key_bind': MSM_SCHEMA_REFS.keyBind,
  'msm:vehicle': MSM_SCHEMA_REFS.vehicle,
  'msm:hud': MSM_SCHEMA_REFS.hud,
  'msm:command': MSM_SCHEMA_REFS.command,
  'msm:game_rule': MSM_SCHEMA_REFS.gameRule,
  'msm:stat': MSM_SCHEMA_REFS.stat,
  'msm:rules': MSM_SCHEMA_REFS.rules,
  'msm:area': MSM_SCHEMA_REFS.area,
  'msm:timer': MSM_SCHEMA_REFS.timer,
  'msm:one_block': MSM_SCHEMA_REFS.oneBlock,
  'msm:team': MSM_SCHEMA_REFS.team,
  'msm:objective': MSM_SCHEMA_REFS.objective,
  'msm:game': MSM_SCHEMA_REFS.game,
  'msm:kit': MSM_SCHEMA_REFS.kit,
};

/** Errors and unknown-id warnings of `value` against the schema of `kind`. */
export function blockingProblems(
  indexes: TargetIndexes,
  kind: string,
  value: Json,
): SchemaProblem[] {
  const ref = SCHEMA_OF_KIND[kind];
  if (ref === undefined) throw new Error(`no schema for ${kind}`);
  const node = indexes.schemaIndex.resolveSchemaRef(ref);
  return validateJson(value, node, { registries: indexes.registries }).filter(
    (problem) => problem.severity === 'error' || problem.code === 'schema.unknown-id',
  );
}

/** JSON text with sorted keys, 2-space indent and a trailing newline. */
export function sortedJson(value: unknown): string {
  const sort = (input: unknown): unknown => {
    if (Array.isArray(input)) return input.map(sort);
    if (typeof input === 'object' && input !== null) {
      const record = input as Record<string, unknown>;
      return Object.fromEntries(
        Object.keys(record)
          .sort()
          .map((key) => [key, sort(record[key])]),
      );
    }
    return input;
  };
  return `${JSON.stringify(sort(value), null, 2)}\n`;
}

/** Compares `text` with the golden file at `url`, or rewrites it with `UPDATE_GOLDENS=1`. */
export async function golden(url: URL, text: string): Promise<string | null> {
  if (UPDATE) {
    await mkdir(dirname(url.pathname), { recursive: true });
    await writeFile(url, text);
    return null;
  }
  return readFile(url, 'utf8');
}
