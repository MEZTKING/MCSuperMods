/**
 * Mobs on Bedrock (ADR 0155 D6, A3, A13; B1308): the behaviour and client entity files, the
 * generated animation controller, the spawn rules and the left-out lines, on MSM's own made-up
 * mobs and on every mob of the library's examples, with the real add-on facts of both targets.
 */
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  type BedrockAddonFacts,
  type BedrockFile,
  type BedrockLowerContext,
  type BedrockLowering,
  bedrockRef,
  type Element,
  type Json,
  type JsonObject,
} from '@msm/plugin-api';
import { targetById, targetFacts } from '@msm/targets';
import { beforeAll, describe, expect, it } from 'vitest';
import { lowerMob } from '../src/bedrock/mobs';
import { animationName, bedrockIdOf, geometryName, splitId } from '../src/bedrock/names';
import { targetsWith, targetsWithout } from './targets-with';

/** Every built-in target with Bedrock add-on facts: the same answers on each. */
const TARGETS = targetsWith((target) => target.loadBedrockAddonFacts).map(
  (bundle) => bundle.target.id,
);
/** The built-in targets without them (an older target, ADR 0158 D9). */
const WITHOUT = targetsWithout((target) => target.loadBedrockAddonFacts).map(
  (bundle) => bundle.target.id,
);
/** The first of them, for the made-up mobs. */
const FIRST = TARGETS[0] as string;
const facts: Record<string, BedrockAddonFacts> = {};

beforeAll(async () => {
  for (const id of TARGETS) {
    const loaded = await targetById(id)?.target.loadBedrockAddonFacts?.();
    if (loaded === undefined) throw new Error(`${id} has no add-on facts`);
    facts[id] = loaded;
  }
});

const factsOf = (target: string): BedrockAddonFacts => facts[target] as BedrockAddonFacts;

function element(kind: string, id: string, data: JsonObject): Element {
  return {
    formatVersion: 1,
    id: id as `${string}:${string}`,
    kind,
    data,
    meta: { createdAt: '2026-12-11T00:00:00.000Z' },
  };
}

/** The project picture path of a Java texture id or a path. */
const picturePath = (java: string): string => {
  if (java.startsWith('assets/')) return java;
  const { namespace, path } = splitId(java);
  return `assets/${namespace}/textures/${path}.png`;
};

/** A context as the host builds one: the project's elements and pictures. */
function contextFor(
  mob: Element,
  elements: readonly Element[],
  pictures: readonly string[],
  target = FIRST,
): BedrockLowerContext {
  const addon = factsOf(target);
  return {
    facts: addon,
    target: targetFacts(target) as NonNullable<ReturnType<typeof targetFacts>>,
    bedrockId: bedrockIdOf(mob.id, addon.identifiers),
    pictureOf: (java) => {
      const path = picturePath(java);
      if (!pictures.includes(path)) return undefined;
      const [, namespace, rest] = /^assets\/([^/]+)\/textures\/(.+)\.png$/.exec(path) ?? [];
      return bedrockIdOf(`${namespace}:${rest}`, addon.identifiers);
    },
    projectElement: (kind, id) => elements.find((one) => one.kind === kind && one.id === id),
  };
}

const MODEL = element('msm:geo_model', 'demo:entity/moth', {
  format_version: '1.12.0',
  'minecraft:geometry': [
    {
      description: { identifier: 'geometry.moth', texture_width: 32, texture_height: 32 },
      bones: [
        {
          name: 'body',
          pivot: [0, 0, 0],
          cubes: [{ origin: [-2, 0, -2], size: [4, 4, 4], uv: [0, 0] }],
        },
      ],
    },
  ],
});
const ANIMATIONS = element('msm:animation', 'demo:entity/moth_animations', {
  format_version: '1.8.0',
  animations: {
    attack: { animation_length: 0.5 },
    idle: { loop: true, animation_length: 2 },
    walk: { loop: true, animation_length: 1 },
  },
});
const LOOT = element('minecraft:loot_table', 'demo:entities/moth', { type: 'minecraft:entity' });
const PICTURES = ['assets/demo/textures/entity/moth.png', 'assets/demo/textures/item/moth_egg.png'];

/** A geo-model mob with goals, breeding, drops, sounds, an event and a spawn rule. */
function moth(extra: JsonObject = {}): Element {
  return element('msm:entity', 'demo:moth', {
    category: 'creature',
    base: 'animal',
    size: { width: 0.5, height: 0.6 },
    display_name: 'Moth',
    loot_table: 'demo:entities/moth',
    spawn_egg: { texture: 'demo:item/moth_egg' },
    sounds: { hurt: 'demo:moth.hurt', death: 'minecraft:entity.bat.death' },
    events: { 'demo:flutter': { actions: [] } },
    components: {
      'msm:animated_model': {
        model: 'demo:entity/moth',
        animations: 'demo:entity/moth_animations',
        texture: 'demo:entity/moth',
        scale: 0.5,
        idle: 'idle',
        walk: 'walk',
        attack: 'attack',
      },
      'msm:health': { max: 8 },
      'msm:movement': { speed: 0.3, follow_range: 20 },
      'msm:attack': { damage: 2 },
      'msm:on_hurt': { event: 'demo:flutter' },
      'msm:breedable': { items: ['minecraft:sugar'] },
      'msm:ai_goals': {
        goals: [
          { type: 'wander', speed: 0.8, avoid_water: false },
          { type: 'tempt', items: ['minecraft:sugar', '#minecraft:flowers'], speed: 1.2 },
          { type: 'roost' },
          { type: 'look_at_player', distance: 6 },
          {
            type: 'melee_attack',
            targets: ['minecraft:player', 'minecraft:zombie'],
            retaliate: true,
          },
        ],
      },
      ...extra,
    },
  });
}

const fileAt = (lowering: BedrockLowering, path: string): JsonObject => {
  const file = lowering.files.find((one) => one.path === path) as BedrockFile | undefined;
  if (file === undefined || !('json' in file.contents)) throw new Error(`no ${path}`);
  return file.contents.json as JsonObject;
};
/** The value an RFC 6901 pointer names in a JSON value (no `~` escapes in these tests). */
const valueAt = (data: unknown, pointer: string): unknown =>
  pointer
    .split('/')
    .slice(1)
    .reduce<unknown>(
      (node, token) =>
        node !== null && typeof node === 'object'
          ? (node as Record<string, unknown>)[token]
          : undefined,
      data,
    );
const partsOf = (lowering: BedrockLowering): Record<string, string> =>
  Object.fromEntries(lowering.leftOut.map((line) => [line.part ?? '(whole)', line.reason]));

describe('a mob to Bedrock (ADR 0155 D6, B1308)', () => {
  it('writes the behaviour file with the goals that have a twin and names the one without', () => {
    const mob = moth();
    const lowering = lowerMob(mob, contextFor(mob, [MODEL, ANIMATIONS, LOOT], PICTURES));
    const behaviour = fileAt(lowering, 'entities/demo/moth.json');
    expect(behaviour.format_version).toBe('1.12.0');
    const entity = behaviour['minecraft:entity'] as JsonObject;
    expect(entity.description).toEqual({
      identifier: 'demo:moth',
      is_experimental: false,
      is_spawnable: true,
      is_summonable: true,
    });
    const components = entity.components as JsonObject;
    expect(components['minecraft:health']).toEqual({ max: 8, value: 8 });
    expect(components['minecraft:movement']).toEqual({ value: 0.3 });
    expect(components['minecraft:collision_box']).toEqual({ height: 0.6, width: 0.5 });
    expect(components['minecraft:attack']).toEqual({ damage: 2 });
    expect(components['minecraft:loot']).toEqual({ table: 'loot_tables/demo/entities/moth.json' });
    expect(components['minecraft:type_family']).toEqual({ family: ['moth', 'mob'] });
    expect(components['minecraft:behavior.random_stroll']).toEqual({
      priority: 0,
      speed_multiplier: 0.8,
    });
    expect(components['minecraft:behavior.tempt']).toEqual({
      items: [
        bedrockRef(
          'item',
          'minecraft:sugar',
          undefined,
          '/components/msm:ai_goals/goals/1/items/0',
        ),
      ],
      priority: 1,
      speed_multiplier: 1.2,
    });
    expect(components['minecraft:behavior.look_at_player']).toEqual({
      look_distance: 6,
      priority: 3,
    });
    expect(components['minecraft:behavior.melee_attack']).toEqual({ priority: 4 });
    expect(components['minecraft:behavior.nearest_attackable_target']).toEqual({
      entity_types: [
        { filters: { subject: 'other', test: 'is_family', value: 'player' }, max_dist: 20 },
      ],
      must_see: true,
      priority: 4,
    });
    expect(components['minecraft:breedable']).toEqual({
      breed_items: [
        bedrockRef('item', 'minecraft:sugar', undefined, '/components/msm:breedable/items/0'),
      ],
      breeds_with: { baby_type: 'demo:moth', mate_type: 'demo:moth' },
      require_tame: false,
    });
    expect(Object.keys(components).some((name) => name.includes('roost'))).toBe(false);
    expect(partsOf(lowering)).toEqual({
      'the goal "roost"': 'no-twin',
      'the goal "wander"\'s avoid water': 'no-component',
      'the goal "tempt" with #minecraft:flowers': 'no-component',
      'the goal "melee attack" on minecraft:zombie': 'not-checked',
      'the goal "melee attack"\'s fighting back': 'not-yet',
      'its babies growing up': 'no-component',
      'its events': 'no-runtime',
      'its attack animation': 'not-yet',
      'its death sound minecraft:entity.bat.death': 'not-checked',
    });
    const roost = lowering.leftOut.find((line) => line.part === 'the goal "roost"');
    expect(roost?.words).toBe('Bedrock has no behaviour like it.');
    for (const line of lowering.leftOut) {
      expect(line.element).toEqual({ id: 'demo:moth', kind: 'msm:entity' });
      // Each part at its field (ADR 0160 D6, B1431): a pointer that resolves in the mob's data.
      expect(line.at, line.part).toBeDefined();
      expect(valueAt(mob.data, line.at ?? ''), line.at).toBeDefined();
      // The report writes the part before the words, so the words do not repeat it.
      expect(line.words).toMatch(/^[A-Z"].*\.$/);
      expect(line.words).not.toContain('Left out');
      expect(line.words).not.toContain(line.part as string);
    }
  });

  it('writes the client entity, its controller, its egg and its names', () => {
    const mob = moth();
    const lowering = lowerMob(mob, contextFor(mob, [MODEL, ANIMATIONS, LOOT], PICTURES));
    const client = fileAt(lowering, 'entity/demo/moth.entity.json');
    expect(client.format_version).toBe('1.10.0');
    const description = (client['minecraft:client_entity'] as JsonObject).description;
    expect(description).toEqual({
      identifier: 'demo:moth',
      materials: { default: 'entity_alphatest' },
      textures: { default: 'textures/entity/demo/moth' },
      geometry: { default: 'geometry.demo.entity_moth' },
      render_controllers: ['controller.render.default'],
      animations: {
        idle: 'animation.demo.entity_moth_animations.idle',
        move: 'controller.animation.demo.moth.move',
        walk: 'animation.demo.entity_moth_animations.walk',
      },
      scripts: { animate: ['move'], scale: '0.5' },
      spawn_egg: { texture: 'demo:item_moth_egg' },
    });
    const controller = fileAt(
      lowering,
      'animation_controllers/demo/moth.animation_controllers.json',
    );
    expect(controller).toEqual({
      format_version: '1.10.0',
      animation_controllers: {
        'controller.animation.demo.moth.move': {
          initial_state: 'default',
          states: {
            default: {
              animations: ['idle'],
              transitions: [{ walking: 'query.modified_move_speed > 0.1' }],
            },
            walking: {
              animations: ['walk'],
              transitions: [{ default: 'query.modified_move_speed <= 0.1' }],
            },
          },
        },
      },
    });
    expect(lowering.entries).toEqual([
      {
        kind: 'picture',
        list: 'item',
        name: 'demo:item_moth_egg',
        java: 'assets/demo/textures/item/moth_egg.png',
      },
      {
        kind: 'language',
        pack: 'resources',
        code: 'en_US',
        key: 'entity.demo:moth.name',
        text: 'Moth',
      },
      {
        kind: 'language',
        pack: 'resources',
        code: 'en_US',
        key: 'item.spawn_egg.entity.demo:moth.name',
        text: 'Moth Spawn Egg',
      },
      { kind: 'entity_sound', entity: 'demo:moth', event: 'hurt', sound: 'demo:moth.hurt' },
    ]);
  });

  it('gives the same geometry and animation names as the models plugin', () => {
    // Pinned the same in `@msm/plugin-models-anim`'s `bedrock-models.test.ts`.
    expect(geometryName('demo:entity_moth')).toBe('geometry.demo.entity_moth');
    expect(geometryName('demo:entity_moth', 1)).toBe('geometry.demo.entity_moth.1');
    expect(animationName('demo:entity_moth_animations', 'walk')).toBe(
      'animation.demo.entity_moth_animations.walk',
    );
    expect(bedrockIdOf('demo:entity/moth-big.v2', factsOf(FIRST).identifiers)).toBe(
      'demo:entity_moth_big_v2',
    );
  });

  it('colours an egg without a picture the same way every time, and writes no egg when it has none', () => {
    const mob = element('msm:entity', 'demo:moth', {
      ...(moth().data as JsonObject),
      spawn_egg: {},
    });
    const context = contextFor(mob, [MODEL, ANIMATIONS, LOOT], PICTURES);
    const first = fileAt(lowerMob(mob, context), 'entity/demo/moth.entity.json');
    const again = fileAt(lowerMob(mob, context), 'entity/demo/moth.entity.json');
    const egg = ((first['minecraft:client_entity'] as JsonObject).description as JsonObject)
      .spawn_egg as JsonObject;
    expect(egg.base_color).toMatch(/^#[0-9a-f]{6}$/);
    expect(egg.overlay_color).toMatch(/^#[0-9a-f]{6}$/);
    expect(again).toEqual(first);

    const eggless = element('msm:entity', 'demo:moth', {
      ...(moth().data as JsonObject),
      spawn_egg: false,
    });
    const lowering = lowerMob(eggless, contextFor(eggless, [MODEL, ANIMATIONS, LOOT], PICTURES));
    const description = (
      fileAt(lowering, 'entity/demo/moth.entity.json')['minecraft:client_entity'] as JsonObject
    ).description as JsonObject;
    expect(description.spawn_egg).toBeUndefined();
    const behaviour = fileAt(lowering, 'entities/demo/moth.json')['minecraft:entity'] as JsonObject;
    expect((behaviour.description as JsonObject).is_spawnable).toBe(false);
  });

  it("leaves a mob drawn with Minecraft's own body out whole (vetoable default 7)", () => {
    for (const model of ['', 'minecraft:cow']) {
      const mob = element('msm:entity', 'demo:cowish', {
        category: 'creature',
        size: { width: 0.9, height: 1.4 },
        components: { 'msm:animated_model': { model, texture: 'demo:entity/moth' } },
      });
      const lowering = lowerMob(mob, contextFor(mob, [MODEL], PICTURES));
      expect(lowering.files).toEqual([]);
      expect(lowering.entries).toEqual([]);
      expect(lowering.leftOut).toEqual([
        {
          element: { id: 'demo:cowish', kind: 'msm:entity' },
          reason: 'minecraft-body',
          words:
            "It is drawn with Minecraft's own body, whose Bedrock name MSM has not checked yet; give it a model of its own to export it.",
        },
      ]);
    }
  });

  it("leaves out whole a mob whose model or picture is missing, or whose picture is Minecraft's", () => {
    const reasonOf = (look: JsonObject): string | undefined => {
      const mob = element('msm:entity', 'demo:moth', {
        category: 'creature',
        size: { width: 0.5, height: 0.6 },
        components: { 'msm:animated_model': look },
      });
      const lowering = lowerMob(mob, contextFor(mob, [MODEL], PICTURES));
      expect(lowering.files).toEqual([]);
      return lowering.leftOut[0]?.reason;
    };
    expect(reasonOf({ model: 'demo:entity/none', texture: 'demo:entity/moth' })).toBe(
      'missing-name',
    );
    expect(reasonOf({ model: 'demo:entity/moth', texture: 'demo:entity/none' })).toBe(
      'missing-name',
    );
    expect(reasonOf({ model: 'demo:entity/moth', texture: 'minecraft:entity/cow/cow' })).toBe(
      'not-checked',
    );
  });

  it('names what Bedrock is not given of the components MSM runs', () => {
    const mob = moth({
      'msm:movement': { speed: 0.3, mode: 'fly', fire_immune: true, flying_speed: 0.6 },
      'msm:trader': { trades: [] },
      'msm:boss_bar': {},
      'msm:tameable': { items: ['minecraft:sugar'] },
      'msm:rideable': {},
    });
    const lowering = lowerMob(mob, contextFor(mob, [MODEL, ANIMATIONS, LOOT], PICTURES));
    const components = (
      fileAt(lowering, 'entities/demo/moth.json')['minecraft:entity'] as JsonObject
    ).components as JsonObject;
    expect(components['minecraft:tameable']).toEqual({
      probability: 0.33,
      tame_items: [
        bedrockRef('item', 'minecraft:sugar', undefined, '/components/msm:tameable/items/0'),
      ],
    });
    expect(components['minecraft:rideable']).toEqual({
      family_types: ['player'],
      seat_count: 1,
      seats: [{ position: [0, 0.6, 0] }],
    });
    expect(partsOf(lowering)).toMatchObject({
      'moving by "fly" (it walks instead)': 'not-yet',
      'its setting flying speed': 'no-component',
      'its setting fire immune': 'no-component',
      'its trader': 'java-only',
      'its boss bar': 'no-runtime',
      'sitting, following and defending once tamed': 'no-component',
      'steering it with a saddle': 'no-component',
    });
    // One part a setting, each at its field (ADR 0160 D6, B1431).
    const settings = lowering.leftOut.filter((line) => line.part?.startsWith('its setting '));
    expect(settings.map((line) => [line.words, line.at])).toEqual([
      ['Bedrock is not given it.', '/components/msm:movement/flying_speed'],
      ['Bedrock is not given it.', '/components/msm:movement/fire_immune'],
    ]);
    expect(lowering.leftOut.find((line) => line.part === 'its trader')?.at).toBe(
      '/components/msm:trader',
    );
  });
});

describe('spawn rules (ADR 0155 A3, A13, B1308)', () => {
  const spawning = (spawn: Json, category = 'creature'): Element =>
    element('msm:entity', 'demo:moth', { ...(moth().data as JsonObject), category, spawn });

  it('writes a rule in two biomes and names the biomes that do not go', () => {
    const mob = spawning({
      biomes: [
        'minecraft:plains',
        'minecraft:desert',
        '#minecraft:is_forest',
        'demo:glade',
        'minecraft:nether_wastes',
      ],
      weight: 6,
      min_group: 2,
      max_group: 4,
      rule: 'animal',
    });
    const lowering = lowerMob(mob, contextFor(mob, [MODEL, ANIMATIONS, LOOT], PICTURES));
    expect(fileAt(lowering, 'spawn_rules/demo/moth.json')).toEqual({
      format_version: '1.8.0',
      'minecraft:spawn_rules': {
        description: { identifier: 'demo:moth', population_control: 'animal' },
        conditions: [
          {
            'minecraft:spawns_on_surface': {},
            'minecraft:brightness_filter': { adjust_for_weather: false, max: 15, min: 7 },
            'minecraft:weight': { default: 6 },
            'minecraft:herd': { max_size: 4, min_size: 2 },
            'minecraft:biome_filter': {
              any_of: [
                { test: 'has_biome_tag', value: 'plains' },
                { test: 'has_biome_tag', value: 'desert' },
              ],
            },
          },
        ],
      },
    });
    expect(partsOf(lowering)).toMatchObject({
      'spawning in #minecraft:is_forest': 'not-checked',
      'spawning in demo:glade': 'java-only',
      'spawning in minecraft:nether_wastes': 'missing-name',
      'spawning only on grass': 'no-component',
    });
    expect(partsOf(lowering)['its spawn rule']).toBeUndefined();
  });

  it('writes a monster rule in one biome as a single test, dark', () => {
    const mob = spawning(
      { biomes: ['minecraft:plains'], weight: 1, min_group: 1, max_group: 1, rule: 'monster' },
      'monster',
    );
    const lowering = lowerMob(mob, contextFor(mob, [MODEL, ANIMATIONS, LOOT], PICTURES));
    const rule = fileAt(lowering, 'spawn_rules/demo/moth.json')[
      'minecraft:spawn_rules'
    ] as JsonObject;
    expect(rule.description).toEqual({ identifier: 'demo:moth', population_control: 'monster' });
    const [condition] = rule.conditions as JsonObject[];
    expect(condition?.['minecraft:biome_filter']).toEqual({
      test: 'has_biome_tag',
      value: 'plains',
    });
    expect(condition?.['minecraft:brightness_filter']).toEqual({
      adjust_for_weather: true,
      max: 7,
      min: 0,
    });
  });

  it('leaves the rule out whole when no biome is left, or its group or place has none', () => {
    const cases: [Element, string][] = [
      [
        spawning({ biomes: ['#minecraft:is_forest'], weight: 1, min_group: 1, max_group: 1 }),
        'not-checked',
      ],
      [
        spawning(
          { biomes: ['minecraft:plains'], weight: 1, min_group: 1, max_group: 1 },
          'ambient',
        ),
        'no-component',
      ],
      [
        spawning({
          biomes: ['minecraft:ocean'],
          weight: 1,
          min_group: 1,
          max_group: 1,
          placement: 'in_water',
        }),
        'not-yet',
      ],
    ];
    for (const [mob, reason] of cases) {
      const lowering = lowerMob(mob, contextFor(mob, [MODEL, ANIMATIONS, LOOT], PICTURES));
      expect(lowering.files.some((file) => file.path.startsWith('spawn_rules/'))).toBe(false);
      expect(lowering.files.some((file) => file.path.startsWith('entities/'))).toBe(true);
      expect(partsOf(lowering)['its spawn rule']).toBe(reason);
    }
  });
});

/** Every element of one library example folder (`examples/<...>/content`). */
async function exampleElements(root: string): Promise<Element[]> {
  const out: Element[] = [];
  const walk = async (dir: string): Promise<void> => {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) await walk(path);
      else if (entry.name.endsWith('.json')) {
        const parsed = JSON.parse(await readFile(path, 'utf8')) as Element;
        if (typeof parsed.kind === 'string' && typeof parsed.id === 'string') out.push(parsed);
      }
    }
  };
  await walk(join(root, 'content'));
  return out;
}

/** Every picture of one example folder, by project path. */
async function examplePictures(root: string): Promise<string[]> {
  const out: string[] = [];
  const walk = async (dir: string, rel: string): Promise<void> => {
    let entries: import('node:fs').Dirent[];
    try {
      entries = await readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (entry.isDirectory()) await walk(join(dir, entry.name), `${rel}/${entry.name}`);
      else if (entry.name.endsWith('.png')) out.push(`${rel}/${entry.name}`);
    }
  };
  await walk(join(root, 'assets'), 'assets');
  return out;
}

/** The library's example folders (each with `msm.project.json`). */
async function exampleRoots(): Promise<string[]> {
  const top = fileURLToPath(new URL('../../../../examples', import.meta.url));
  const roots: string[] = [];
  const walk = async (dir: string): Promise<void> => {
    const entries = await readdir(dir, { withFileTypes: true });
    if (entries.some((entry) => entry.name === 'msm.project.json')) {
      roots.push(dir);
      return;
    }
    for (const entry of entries) if (entry.isDirectory()) await walk(join(dir, entry.name));
  };
  await walk(top);
  return roots.sort();
}

describe("the library's mobs on Bedrock (B1308)", () => {
  it.each(TARGETS)('classifies every mob of the examples on %s', async (target) => {
    const counts = { goes: 0, changes: 0, leftOut: 0 };
    const reasons: Record<string, number> = {};
    for (const root of await exampleRoots()) {
      const elements = await exampleElements(root);
      const pictures = await examplePictures(root);
      for (const mob of elements.filter((one) => one.kind === 'msm:entity')) {
        const lowering = lowerMob(mob, contextFor(mob, elements, pictures, target));
        const whole = lowering.leftOut.find((line) => line.part === undefined);
        if (whole !== undefined) counts.leftOut += 1;
        else if (lowering.leftOut.length > 0) counts.changes += 1;
        else counts.goes += 1;
        for (const line of lowering.leftOut) {
          const key = `${line.part === undefined ? 'whole' : 'part'} ${line.reason}`;
          reasons[key] = (reasons[key] ?? 0) + 1;
        }
        for (const file of lowering.files) {
          expect(JSON.stringify(file.contents)).not.toContain('undefined');
        }
      }
    }
    // 40 mobs, every one with its own model and picture: 4 go as they are (B1440's Bedrock creature the fourth), 36 go with changes
    // (mostly an attack, sit or shoot animation, a Java biome tag in the spawn rule, or a movement
    // setting), none is left out. The same on both targets. A change here is a finding for the report.
    // B1431 names each movement setting as a part of its own (ADR 0160 D6), so the 45 parts
    // "no-component" of B1308 are 69.
    expect(counts).toEqual({ goes: 4, changes: 36, leftOut: 0 });
    expect(reasons).toEqual({
      'part java-only': 6,
      'part missing-name': 1,
      'part no-component': 69,
      'part no-runtime': 13,
      'part no-twin': 2,
      'part not-checked': 39,
      'part not-yet': 131,
    });
  });
});

describe('a target without Bedrock add-on facts', () => {
  it.runIf(WITHOUT.length > 0).each(WITHOUT)(
    'has neither add-on nor conversion facts on %s, so no mob is lowered for Bedrock there',
    (id) => {
      const target = targetById(id)?.target;
      expect(target).toBeDefined();
      expect(target?.loadBedrockAddonFacts).toBeUndefined();
      expect(target?.loadConversionFacts).toBeUndefined();
    },
  );
});
