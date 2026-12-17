import type { BedrockAddonFacts, Element, Json, JsonObject } from '@msm/plugin-api';
import { beforeAll, describe, expect, it } from 'vitest';
import { componentValue, lowerBlock, WEATHERING_GOES_PLAIN } from '../src/bedrock/blocks';
import plugin from '../src/index';
import {
  addonFacts,
  blockOf,
  contextFor,
  element,
  geometryOf,
  model,
  shortName,
} from './bedrock-support';

let facts: BedrockAddonFacts;
beforeAll(async () => {
  facts = await addonFacts();
});

const RUBY = 'demo:block/ruby';

/** Lowers a block of `data` with the project `others`. */
function lower(id: string, data: JsonObject, others: readonly Element[] = []) {
  const block = element('msm:block', id, data);
  return lowerBlock(block, contextFor(facts, [block, ...others], id));
}

const cubeModel = model('demo:block/ruby_block', {
  parent: 'minecraft:block/cube_all',
  textures: { all: RUBY },
});

describe('blocks on Bedrock (ADR 0155 D6, D11, B1305)', () => {
  it('writes a cube as the full block with one picture', () => {
    const lowering = lower(
      'demo:ruby_block',
      { format: 1, model: 'demo:block/ruby_block', loot: 'self', display_name: 'Block of Ruby' },
      [cubeModel],
    );
    expect(lowering.leftOut).toEqual([]);
    expect(lowering.files.map((file) => file.path)).toEqual(['blocks/demo/ruby_block.json']);
    const file = lowering.files[0]?.contents as { json: JsonObject };
    expect(file.json.format_version).toBe(facts.formatVersions.block);
    expect(blockOf(lowering)).toEqual({
      description: { identifier: 'demo:ruby_block', menu_category: { category: 'none' } },
      components: {
        'minecraft:destructible_by_mining': { seconds_to_destroy: 1.5 },
        'minecraft:destructible_by_explosion': { explosion_resistance: 6 },
        'minecraft:geometry': 'minecraft:geometry.full_block',
        'minecraft:material_instances': {
          '*': { texture: shortName(RUBY), render_method: 'opaque' },
        },
      },
    });
    expect(lowering.entries).toEqual([
      {
        kind: 'picture',
        list: 'terrain',
        name: shortName(RUBY),
        java: 'assets/demo/textures/block/ruby.png',
      },
      {
        kind: 'language',
        pack: 'resources',
        code: 'en_US',
        key: 'tile.demo:ruby_block.name',
        text: 'Block of Ruby',
      },
    ]);
  });

  it('turns a column by the clicked face, one permutation an axis', () => {
    const lowering = lower('demo:ruby_log', {
      format: 1,
      type: 'pillar',
      loot: 'self',
      textures: { end: 'demo:block/log_top', side: 'demo:block/log' },
      item: { creative_tab: 'minecraft:natural_blocks' },
    });
    expect(lowering.leftOut).toEqual([]);
    const block = blockOf(lowering);
    expect(block.description).toEqual({
      identifier: 'demo:ruby_log',
      menu_category: { category: 'nature' },
      traits: { 'minecraft:placement_position': { enabled_states: ['minecraft:block_face'] } },
    });
    const end = { texture: 'demo_block_log_top', render_method: 'opaque' };
    const side = { texture: 'demo_block_log', render_method: 'opaque' };
    expect((block.components as JsonObject)['minecraft:material_instances']).toEqual({
      '*': side,
      down: end,
      up: end,
    });
    expect(block.permutations).toEqual([
      {
        condition:
          "query.block_state('minecraft:block_face') == 'north' || query.block_state('minecraft:block_face') == 'south'",
        components: {
          'minecraft:geometry': 'minecraft:geometry.full_block',
          'minecraft:material_instances': { '*': side, north: end, south: end },
        },
      },
      {
        condition:
          "query.block_state('minecraft:block_face') == 'east' || query.block_state('minecraft:block_face') == 'west'",
        components: {
          'minecraft:geometry': 'minecraft:geometry.full_block',
          'minecraft:material_instances': { '*': side, east: end, west: end },
        },
      },
    ]);
  });

  it('faces a facing block towards the placer, one permutation a direction', () => {
    const lowering = lower('demo:kiln', {
      format: 1,
      type: 'horizontal',
      loot: 'self',
      textures: {
        front: 'demo:block/kiln_front',
        side: 'demo:block/kiln_side',
        top: 'demo:block/kiln_top',
      },
    });
    expect(lowering.leftOut).toEqual([]);
    const block = blockOf(lowering);
    expect(block.description).toMatchObject({
      traits: {
        'minecraft:placement_direction': { enabled_states: ['minecraft:cardinal_direction'] },
      },
    });
    const front = (instances: Json): string | undefined => {
      const record = instances as Record<string, { texture: string }>;
      return Object.keys(record).find((face) => record[face]?.texture === 'demo_block_kiln_front');
    };
    // The placer looking north sees the front on the block's south face.
    expect(front((block.components as JsonObject)['minecraft:material_instances'] as Json)).toBe(
      'south',
    );
    const permutations = block.permutations as { condition: string; components: JsonObject }[];
    expect(
      permutations.map((one) => [
        one.condition,
        front(one.components['minecraft:material_instances'] as Json),
      ]),
    ).toEqual([
      ["query.block_state('minecraft:cardinal_direction') == 'south'", 'north'],
      ["query.block_state('minecraft:cardinal_direction') == 'east'", 'west'],
      ["query.block_state('minecraft:cardinal_direction') == 'west'", 'east'],
    ]);
  });

  it('writes a slab as two halves with their outlines, the double slab named', () => {
    const lowering = lower('demo:ruby_slab', {
      format: 1,
      type: 'slab',
      loot: 'self',
      textures: { all: RUBY },
    });
    expect(lowering.leftOut).toEqual([
      {
        element: { id: 'demo:ruby_slab', kind: 'msm:block' },
        part: 'its double slab',
        reason: 'block-state',
        words: 'Two halves do not join into a double slab on Bedrock.',
        at: '/type',
      },
    ]);
    const block = blockOf(lowering);
    const components = block.components as JsonObject;
    expect(components['minecraft:geometry']).toBe('geometry.demo.ruby_slab');
    expect(components['minecraft:collision_box']).toEqual({
      origin: [-8, 0, -8],
      size: [16, 8, 16],
    });
    expect(block.permutations).toEqual([
      {
        condition: "query.block_state('minecraft:vertical_half') == 'top'",
        components: {
          'minecraft:geometry': 'geometry.demo.ruby_slab_top',
          'minecraft:material_instances': {
            '*': { texture: shortName(RUBY), render_method: 'alpha_test' },
            bottom: { texture: shortName(RUBY), render_method: 'alpha_test' },
            side: { texture: shortName(RUBY), render_method: 'alpha_test' },
            top: { texture: shortName(RUBY), render_method: 'alpha_test' },
          },
          'minecraft:collision_box': { origin: [-8, 8, -8], size: [16, 8, 16] },
          'minecraft:selection_box': { origin: [-8, 8, -8], size: [16, 8, 16] },
        },
      },
    ]);
    const geometry = geometryOf(lowering);
    expect(geometry?.format_version).toBe(facts.formatVersions.geometry);
    const ids = ((geometry?.['minecraft:geometry'] as JsonObject[] | undefined) ?? []).map(
      (one) => (one.description as JsonObject).identifier,
    );
    expect(ids).toEqual(['geometry.demo.ruby_slab', 'geometry.demo.ruby_slab_top']);
  });

  it('writes a model of boxes as a geometry file, a turned box on a bone of its own', () => {
    const table = model('demo:block/table', {
      textures: { wood: 'demo:block/oak', particle: 'demo:block/oak' },
      elements: [
        {
          from: [0, 13, 0],
          to: [16, 16, 16],
          faces: { up: { texture: '#wood' }, down: { texture: '#wood' } },
        },
        {
          from: [1, 0, 1],
          to: [3, 13, 3],
          faces: { north: { texture: '#wood', uv: [0, 0, 2, 13] } },
        },
        {
          from: [7, 0, 7],
          to: [9, 13, 9],
          rotation: { origin: [8, 8, 8], axis: 'y', angle: 22.5 },
          faces: { east: { texture: '#wood' } },
        },
      ],
    });
    const lowering = lower(
      'demo:table',
      {
        format: 1,
        model: 'demo:block/table',
        loot: 'self',
        components: {
          'msm:shape': {
            boxes: [
              [0, 13, 0, 16, 16, 16],
              [1, 0, 1, 3, 13, 3],
            ],
          },
        },
      },
      [table],
    );
    const geometry = geometryOf(lowering)?.['minecraft:geometry'] as JsonObject[];
    expect(geometry).toHaveLength(1);
    expect(geometry[0]?.bones).toEqual([
      {
        name: 'root',
        pivot: [0, 0, 0],
        cubes: [
          {
            origin: [-8, 13, -8],
            size: [16, 3, 16],
            uv: {
              down: { uv: [16, 16], uv_size: [-16, -16], material_instance: 'wood' },
              up: { uv: [16, 16], uv_size: [-16, -16], material_instance: 'wood' },
            },
          },
          {
            origin: [5, 0, -7],
            size: [2, 13, 2],
            uv: { north: { uv: [0, 0], uv_size: [2, 13], material_instance: 'wood' } },
          },
        ],
      },
      {
        name: 'box_2',
        parent: 'root',
        pivot: [0, 8, 0],
        rotation: [0, -22.5, 0],
        cubes: [
          {
            origin: [-1, 0, -1],
            size: [2, 13, 2],
            uv: { east: { uv: [7, 3], uv_size: [2, 13], material_instance: 'wood' } },
          },
        ],
      },
    ]);
    const components = blockOf(lowering).components as JsonObject;
    expect(components['minecraft:geometry']).toBe('geometry.demo.table');
    expect(components['minecraft:material_instances']).toEqual({
      '*': { texture: 'demo_block_oak', render_method: 'alpha_test' },
      wood: { texture: 'demo_block_oak', render_method: 'alpha_test' },
    });
    expect(components['minecraft:collision_box']).toEqual({
      origin: [-8, 0, -8],
      size: [16, 16, 16],
    });
    expect(components['minecraft:light_dampening']).toBe(0);
    expect(lowering.leftOut.map((one) => one.part)).toEqual(['its outline']);
  });

  it('leaves out a model one pixel past the 30-pixel limit, and takes one at it', () => {
    const wide = (to: number) =>
      model('demo:block/wide', {
        textures: { all: RUBY },
        elements: [{ from: [-7, 0, 0], to: [to, 16, 16], faces: { up: { texture: '#all' } } }],
      });
    const data = { format: 1, model: 'demo:block/wide', loot: 'self' };
    expect(lower('demo:wide', data, [wide(23)]).leftOut).toEqual([]);
    expect(lower('demo:wide', data, [wide(24)])).toEqual({
      files: [],
      entries: [],
      leftOut: [
        {
          element: { id: 'demo:wide', kind: 'msm:block' },
          reason: 'too-large',
          words: 'Its model is 31 pixels wide; Bedrock draws a block at most 30.',
        },
      ],
    });
  });

  it('takes a weathering block as a plain block, its ageing, scraping and waxing named', () => {
    expect(WEATHERING_GOES_PLAIN).toBe(true);
    const lowering = lower(
      'demo:tin_block',
      {
        format: 1,
        model: 'demo:block/ruby_block',
        loot: 'self',
        components: {
          'msm:weathering': { stage: 'unaffected', next: 'demo:exposed_tin_block' },
          'msm:waxable': { into: 'demo:waxed_tin_block' },
        },
      },
      [cubeModel],
    );
    expect(lowering.files).toHaveLength(1);
    expect(lowering.leftOut.map((one) => [one.part, one.reason, one.at])).toEqual([
      ['its ageing', 'no-component', '/components/msm:weathering'],
      ['scraping it back a stage with an axe', 'no-component', '/components/msm:weathering'],
      ['waxing it with honeycomb', 'no-component', '/components/msm:waxable'],
    ]);
  });

  it("turns Java's slipperiness 0.98 into Bedrock's friction 0.02, and clamps what is past its range", () => {
    expect(componentValue(facts.blocks.values.friction, 0.98)).toEqual({
      value: 0.02,
      clamped: false,
    });
    expect(componentValue(facts.blocks.values.friction, 0.6)).toEqual({
      value: 0.4,
      clamped: false,
    });
    expect(componentValue(facts.blocks.values.friction, 0)).toEqual({ value: 0.9, clamped: true });
  });

  it('leaves out a door with its sentence', () => {
    expect(
      lower('demo:ruby_door', { format: 1, type: 'door', textures: { all: RUBY } }).leftOut,
    ).toEqual([
      {
        element: { id: 'demo:ruby_door', kind: 'msm:block' },
        reason: 'needs-code',
        words: 'Doors are left out: a Bedrock add-on makes them only with code.',
      },
    ]);
  });

  it("leaves out a block in Minecraft's namespace", () => {
    const lowering = lower('minecraft:stone', { format: 1, model: 'demo:block/ruby_block' }, [
      cubeModel,
    ]);
    expect(lowering.files).toEqual([]);
    expect(lowering.leftOut).toEqual([
      {
        element: { id: 'minecraft:stone', kind: 'msm:block' },
        reason: 'minecraft-content',
        words: "It changes one of Minecraft's own blocks, which stays in the Java mod.",
      },
    ]);
  });

  it("leaves out a block that draws Minecraft's own picture until its name is checked", () => {
    const lowering = lower('demo:stony', {
      format: 1,
      type: 'pillar',
      textures: { all: 'minecraft:block/stone' },
    });
    expect(lowering.leftOut).toEqual([
      {
        element: { id: 'demo:stony', kind: 'msm:block' },
        reason: 'not-checked',
        words:
          "It draws Minecraft's own picture minecraft:block/stone, whose Bedrock name MSM has not checked yet.",
      },
    ]);
  });

  it('draws a plant model as the built-in cross', () => {
    const plant = model('demo:block/weed', {
      parent: 'minecraft:block/cross',
      textures: { cross: 'demo:block/weed' },
    });
    const lowering = lower(
      'demo:weed',
      {
        format: 1,
        model: 'demo:block/weed',
        loot: 'self',
        components: { 'msm:shape': { preset: 'cross' } },
      },
      [plant],
    );
    const components = blockOf(lowering).components as JsonObject;
    expect(components['minecraft:geometry']).toBe('minecraft:geometry.cross');
    expect(components['minecraft:collision_box']).toBe(false);
    expect(components['minecraft:selection_box']).toEqual({
      origin: [-6, 0, -6],
      size: [12, 16, 12],
    });
  });

  it('writes the values by the facts, an unbreakable block, light and fire odds', () => {
    const components = blockOf(
      lower(
        'demo:lamp',
        {
          format: 1,
          model: 'demo:block/ruby_block',
          loot: 'self',
          components: {
            'msm:breakable': { hardness: -1, resistance: 1200 },
            'msm:light_emitter': { level: 15 },
            'msm:flammable': { burn_odds: 5, ignite_odds: 20 },
          },
        },
        [cubeModel],
      ),
    ).components as JsonObject;
    expect(components['minecraft:destructible_by_mining']).toBe(false);
    expect(components['minecraft:destructible_by_explosion']).toEqual({
      explosion_resistance: 1200,
    });
    expect(components['minecraft:light_emission']).toBe(15);
    expect(components['minecraft:flammable']).toEqual({
      catch_chance_modifier: 5,
      destroy_chance_modifier: 20,
    });
  });

  it('names its drops: a loot table of the project by its path, nothing through an empty table', () => {
    const table = element('minecraft:loot_table', 'demo:blocks/gem_ore', { pools: [] });
    const named = lower(
      'demo:gem_ore',
      { format: 1, model: 'demo:block/ruby_block', loot: 'demo:blocks/gem_ore' },
      [cubeModel, table],
    );
    expect((blockOf(named).components as JsonObject)['minecraft:loot']).toBe(
      'loot_tables/demo/blocks/gem_ore.json',
    );
    expect(named.files).toHaveLength(1);
    const none = lower('demo:husk', { format: 1, model: 'demo:block/ruby_block' }, [cubeModel]);
    expect((blockOf(none).components as JsonObject)['minecraft:loot']).toBe(
      'loot_tables/demo/blocks/husk.json',
    );
    expect(none.files[1]).toEqual({
      pack: 'behaviour',
      path: 'loot_tables/demo/blocks/husk.json',
      contents: { json: { pools: [] } },
    });
  });

  it('names what Bedrock is not given: its mod events, tool, sounds and creative tab', () => {
    const lowering = lower(
      'demo:chime',
      {
        format: 1,
        model: 'demo:block/ruby_block',
        loot: 'self',
        sound_type: 'amethyst',
        item: { creative_tab: 'demo:curios' },
        events: { ring: { actions: [] } },
        components: {
          'msm:breakable': { hardness: 2, tool: 'pickaxe' },
          'msm:on_interact': { event: 'ring' },
          'msm:ambient_particles': { particle: 'minecraft:flame' },
        },
      },
      [cubeModel],
    );
    expect(lowering.leftOut.map((one) => [one.part, one.reason, one.words])).toEqual([
      [
        'what it does when used',
        'no-runtime',
        "What it does when used is left out: Bedrock does not run MSM's mod.",
      ],
      [
        'its particles',
        'no-component',
        "Its particles are left out: Bedrock's particles work differently.",
      ],
      [
        'its tool',
        'no-component',
        'Bedrock is not told which tool it needs: any tool mines it, and it always drops.',
      ],
      [
        'its sounds',
        'not-checked',
        "Its amethyst sounds wait until MSM checks Bedrock's names for them: it sounds as Bedrock's default block.",
      ],
      [
        'its creative tab',
        'no-twin',
        'Its creative tab has no twin on Bedrock: it shows in the Construction group.',
      ],
    ]);
    // Each at its field (ADR 0160 D6, B1431).
    expect(lowering.leftOut.map((one) => one.at)).toEqual([
      '/components/msm:on_interact',
      '/components/msm:ambient_particles',
      '/components/msm:breakable/tool',
      '/sound_type',
      '/item/creative_tab',
    ]);
    expect(blockOf(lowering).description).toEqual({
      identifier: 'demo:chime',
      menu_category: { category: 'construction' },
    });
  });

  it('leaves out blocks that hold items', () => {
    const lowering = lower(
      'demo:crate',
      {
        format: 1,
        model: 'demo:block/ruby_block',
        components: { 'msm:container': { rows: 3 } },
      },
      [cubeModel],
    );
    expect(lowering.leftOut[0]?.reason).toBe('needs-code');
  });

  it('gives the same answer twice', () => {
    const data = {
      format: 1,
      type: 'directional',
      loot: 'self',
      textures: { front: RUBY, side: 'demo:block/side' },
    };
    expect(JSON.stringify(lower('demo:watcher', data))).toBe(
      JSON.stringify(lower('demo:watcher', data)),
    );
    expect((blockOf(lower('demo:watcher', data)).permutations as Json[]).length).toBe(5);
  });

  it("loads through the kind's hook", async () => {
    const kind = plugin.contributes.elementKinds?.find((one) => one.id === 'msm:block');
    const block = element('msm:block', 'demo:ruby_block', {
      format: 1,
      model: 'demo:block/ruby_block',
    });
    const lowering = await kind?.lowerBedrock?.(
      block,
      contextFor(facts, [block, cubeModel], 'demo:ruby_block'),
    );
    expect(lowering?.files.map((file) => file.path)).toEqual([
      'blocks/demo/ruby_block.json',
      'loot_tables/demo/blocks/ruby_block.json',
    ]);
  });
});
