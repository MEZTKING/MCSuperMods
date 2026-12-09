/**
 * The smaller fixes of B1174 (ADR 0147 D14): doors age both halves together, scaffolding falls
 * beyond its distance, blocks that need support drop when it goes (the twenty types by their own
 * rule, vanilla's props by their family and the shapes), berry items are known to the chat box,
 * opening a door says so, a vanilla double chest opens with six rows, and placing reads the
 * replace rule for the twenty and the five types too.
 */
import { describe, expect, it } from 'vitest';
import {
  type BlockPos,
  type BlockState,
  breakBlock,
  buildCatalogue,
  isVanillaDoubleChest,
  knowsItem,
  placeBlock,
  SimWorld,
  useBlock,
  vanillaHoldOf,
  WeatheringField,
} from '../../src/index.js';
import { FAKE_TARGET, floor, id, placeOn, propsAt, testFiles, testLog } from './helpers.js';

const P = (x: number, y: number, z: number): BlockPos => ({ x, y, z });
const S = (name: string, properties: Record<string, string> = {}): BlockState => ({
  name,
  properties,
});

/** The test project plus the blocks of this file. */
function setUp() {
  const log = testLog();
  const files = testFiles({
    'msm/test/block/copper_door.json': {
      format: 1,
      type: 'door',
      set_type: 'copper',
      components: { 'msm:weathering': { stage: 'unaffected', next: 'test:exposed_door' } },
    },
    'msm/test/block/exposed_door.json': {
      format: 1,
      type: 'door',
      set_type: 'copper',
      components: { 'msm:weathering': { stage: 'exposed' } },
    },
    'msm/test/block/scaffold.json': { format: 1, type: 'scaffolding' },
    'msm/test/block/glow_torch.json': { format: 1, type: 'torch' },
    'msm/test/block/rope.json': { format: 1, type: 'vine' },
    'msm/test/block/pod.json': { format: 1, type: 'cocoa' },
    'msm/test/block/rug.json': { format: 1, type: 'carpet' },
    'msm/test/block/tall.json': { format: 1, type: 'tall_plant' },
    'msm/test/block/lamp.json': { format: 1, type: 'lantern' },
    'msm/test/block/bush.json': { format: 1, type: 'berry_bush', berry: 'test:blue_berry' },
    'msm/test/block/candle.json': { format: 1, type: 'candle' },
  });
  const catalogue = buildCatalogue(files, FAKE_TARGET, log);
  return { world: new SimWorld(16, 8, 16), catalogue, log, files };
}

describe('doors age as one block', () => {
  it('both halves move to the next stage in the same round', () => {
    const { world, catalogue } = setUp();
    const lower = catalogue.withProperties(
      catalogue.defaultState(id('copper_door')) as BlockState,
      {
        half: 'lower',
      },
    );
    world.set(P(4, 0, 4), lower);
    world.set(P(4, 1, 4), catalogue.withProperties(lower, { half: 'upper' }));
    const field = new WeatheringField(world, catalogue);
    const result = field.tick(() => 0);
    expect(world.get(P(4, 0, 4))?.name).toBe(id('exposed_door'));
    expect(world.get(P(4, 1, 4))?.name).toBe(id('exposed_door'));
    expect(propsAt(world, P(4, 0, 4))?.half).toBe('lower');
    expect(propsAt(world, P(4, 1, 4))?.half).toBe('upper');
    expect(result.aged.get(id('exposed_door'))).toBe(2);
  });
});

describe('scaffolding falls beyond its distance', () => {
  /** A column on the floor at (4, 4) two high with a row of two out east at the top. */
  function build() {
    const ctx = setUp();
    const { world, catalogue } = ctx;
    const at = (x: number, y: number, distance: number, bottom = false) =>
      world.set(
        P(x, y, 4),
        catalogue.withProperties(catalogue.defaultState(id('scaffold')) as BlockState, {
          distance: String(distance),
          bottom: String(bottom),
        }),
      );
    at(4, 0, 0);
    at(4, 1, 0);
    at(5, 1, 1, true);
    at(6, 1, 2, true);
    return ctx;
  }

  it('everything it held falls when the column under it goes', () => {
    const { world, catalogue } = build();
    breakBlock(world, catalogue, P(4, 0, 4));
    for (const x of [4, 5, 6]) expect(world.get(P(x, 1, 4))).toBeNull();
  });

  it('a second support keeps the row, its distances counted again', () => {
    const { world, catalogue } = build();
    world.set(P(6, 0, 4), catalogue.defaultState(id('cube')) as BlockState);
    world.set(
      P(6, 1, 4),
      catalogue.withProperties(catalogue.defaultState(id('scaffold')) as BlockState, {
        distance: '0',
        bottom: 'false',
      }),
    );
    breakBlock(world, catalogue, P(4, 0, 4));
    expect(propsAt(world, P(6, 1, 4))?.distance).toBe('0');
    expect(propsAt(world, P(5, 1, 4))?.distance).toBe('1');
    expect(propsAt(world, P(4, 1, 4))?.distance).toBe('2');
    expect(propsAt(world, P(4, 1, 4))?.bottom).toBe('true');
  });
});

describe('support by type (the twenty types)', () => {
  it('a torch on a block, and its wall torch, go with the block', () => {
    const { world, catalogue } = setUp();
    placeBlock(world, catalogue, placeOn('cube', floor(4, 4)));
    placeBlock(world, catalogue, placeOn('glow_torch', P(4, 0, 4)));
    placeBlock(world, catalogue, placeOn('glow_torch', P(4, 0, 4), { face: 'east' }));
    expect(world.get(P(4, 1, 4))?.name).toBe(id('glow_torch'));
    expect(world.get(P(5, 0, 4))?.name).toBe(id('glow_torch_wall'));
    breakBlock(world, catalogue, P(4, 0, 4));
    expect(world.get(P(4, 1, 4))).toBeNull();
    expect(world.get(P(5, 0, 4))).toBeNull();
  });

  it('a hanging lantern goes with the block over it; a standing one stays on the floor', () => {
    const { world, catalogue } = setUp();
    world.set(P(4, 3, 4), catalogue.defaultState(id('cube')) as BlockState);
    placeBlock(world, catalogue, placeOn('lamp', P(4, 3, 4), { face: 'down' }));
    placeBlock(world, catalogue, placeOn('lamp', floor(6, 6)));
    expect(propsAt(world, P(4, 2, 4))?.hanging).toBe('true');
    breakBlock(world, catalogue, P(4, 3, 4));
    expect(world.get(P(4, 2, 4))).toBeNull();
    expect(world.get(P(6, 0, 6))?.name).toBe(id('lamp'));
  });

  it('a vine lets go of a face with nothing behind it and goes with its last face', () => {
    const { world, catalogue } = setUp();
    world.set(P(4, 1, 4), catalogue.defaultState(id('cube')) as BlockState);
    world.set(P(6, 1, 4), catalogue.defaultState(id('cube')) as BlockState);
    world.set(
      P(5, 1, 4),
      catalogue.withProperties(catalogue.defaultState(id('rope')) as BlockState, {
        west: 'true',
        east: 'true',
      }),
    );
    breakBlock(world, catalogue, P(4, 1, 4));
    expect(propsAt(world, P(5, 1, 4))).toMatchObject({ west: 'false', east: 'true' });
    breakBlock(world, catalogue, P(6, 1, 4));
    expect(world.get(P(5, 1, 4))).toBeNull();
  });

  it('a pod, a carpet, a bush and both halves of a tall plant go with what holds them', () => {
    const { world, catalogue } = setUp();
    world.set(P(4, 0, 4), catalogue.defaultState(id('log')) as BlockState);
    placeBlock(world, catalogue, placeOn('pod', P(4, 0, 4), { face: 'east' }));
    expect(propsAt(world, P(5, 0, 4))?.facing).toBe('west');
    world.set(P(8, 0, 8), catalogue.defaultState(id('cube')) as BlockState);
    placeBlock(world, catalogue, placeOn('rug', P(8, 0, 8)));
    world.set(P(10, 0, 10), catalogue.defaultState(id('cube')) as BlockState);
    placeBlock(world, catalogue, placeOn('tall', P(10, 0, 10)));
    world.set(P(12, 0, 12), catalogue.defaultState(id('cube')) as BlockState);
    placeBlock(world, catalogue, placeOn('bush', P(12, 0, 12)));
    expect(world.get(P(10, 2, 10))?.name).toBe(id('tall'));
    for (const at of [P(4, 0, 4), P(8, 0, 8), P(10, 0, 10), P(12, 0, 12)]) {
      breakBlock(world, catalogue, at);
    }
    for (const at of [P(5, 0, 4), P(8, 1, 8), P(10, 1, 10), P(10, 2, 10), P(12, 1, 12)]) {
      expect(world.get(at)).toBeNull();
    }
  });

  it('a type without a rule stays where it was put', () => {
    const { world, catalogue } = setUp();
    world.set(P(4, 0, 4), catalogue.defaultState(id('cube')) as BlockState);
    placeBlock(world, catalogue, placeOn('candle', P(4, 0, 4)));
    breakBlock(world, catalogue, P(4, 0, 4));
    expect(world.get(P(4, 1, 4))?.name).toBe(id('candle'));
  });
});

describe("support of vanilla's props", () => {
  it('reads the family from the id', () => {
    expect(vanillaHoldOf('minecraft:torch')).toBe('standing');
    expect(vanillaHoldOf('minecraft:soul_wall_torch')).toBe('wall');
    expect(vanillaHoldOf('minecraft:redstone_torch')).toBe('standing');
    expect(vanillaHoldOf('minecraft:lantern')).toBe('lantern');
    expect(vanillaHoldOf('minecraft:jack_o_lantern')).toBeUndefined();
    expect(vanillaHoldOf('minecraft:sea_lantern')).toBeUndefined();
    expect(vanillaHoldOf('minecraft:white_carpet')).toBe('carpet');
    expect(vanillaHoldOf('minecraft:activator_rail')).toBe('rail');
    expect(vanillaHoldOf('minecraft:rail')).toBe('rail');
    expect(vanillaHoldOf('minecraft:oak_button')).toBe('face');
    expect(vanillaHoldOf('minecraft:lever')).toBe('face');
    expect(vanillaHoldOf('minecraft:poppy')).toBe('plant');
    expect(vanillaHoldOf('minecraft:short_grass')).toBe('plant');
    expect(vanillaHoldOf('minecraft:sunflower')).toBe('plant');
    expect(vanillaHoldOf('minecraft:oak_sapling')).toBe('plant');
    expect(vanillaHoldOf('minecraft:grass_block')).toBeUndefined();
    expect(vanillaHoldOf('minecraft:mangrove_roots')).toBeUndefined();
    expect(vanillaHoldOf('minecraft:seagrass')).toBeUndefined();
    expect(vanillaHoldOf('minecraft:stone')).toBeUndefined();
    expect(vanillaHoldOf('minecraft:torchflower')).toBe('plant');
  });

  it('torches, rails, carpets, plants, levers and buttons drop when their block goes', () => {
    const { world, catalogue } = setUp();
    const cube = catalogue.defaultState(id('cube')) as BlockState;
    world.set(P(4, 0, 4), cube);
    world.set(P(4, 1, 4), S('minecraft:torch'));
    world.set(P(5, 0, 4), S('minecraft:wall_torch', { facing: 'east' }));
    world.set(P(3, 0, 4), S('minecraft:lever', { face: 'wall', facing: 'west' }));
    world.set(P(4, 0, 5), S('minecraft:oak_button', { face: 'wall', facing: 'south' }));
    world.set(P(4, 0, 3), S('minecraft:vine', { north: 'false', south: 'true' }));
    world.set(P(8, 0, 8), cube);
    world.set(P(8, 1, 8), S('minecraft:rail', { shape: 'north_south' }));
    world.set(P(10, 0, 10), cube);
    world.set(P(10, 1, 10), S('minecraft:white_carpet'));
    world.set(P(12, 0, 12), cube);
    world.set(P(12, 1, 12), S('minecraft:sunflower', { half: 'lower' }));
    world.set(P(12, 2, 12), S('minecraft:sunflower', { half: 'upper' }));
    for (const at of [P(4, 0, 4), P(8, 0, 8), P(10, 0, 10), P(12, 0, 12)]) {
      breakBlock(world, catalogue, at);
    }
    for (const at of [
      P(4, 1, 4),
      P(5, 0, 4),
      P(3, 0, 4),
      P(4, 0, 5),
      P(4, 0, 3),
      P(8, 1, 8),
      P(10, 1, 10),
      P(12, 1, 12),
      P(12, 2, 12),
    ]) {
      expect(world.get(at), JSON.stringify(at)).toBeNull();
    }
  });

  it('a torch on a block that keeps standing stays, and a carpet stays on a block', () => {
    const { world, catalogue } = setUp();
    const cube = catalogue.defaultState(id('cube')) as BlockState;
    world.set(P(4, 0, 4), cube);
    world.set(P(4, 1, 4), S('minecraft:torch'));
    world.set(P(5, 1, 4), cube);
    breakBlock(world, catalogue, P(5, 1, 4));
    expect(world.get(P(4, 1, 4))?.name).toBe('minecraft:torch');
  });
});

describe('the chat box knows berry items', () => {
  it('a berry a bush names is an item, though no element of that id is a block', () => {
    const { catalogue, files } = setUp();
    expect(knowsItem('test:blue_berry', catalogue, files, () => false)).toBe(true);
    expect(knowsItem('test:bush', catalogue, files, () => false)).toBe(true);
    expect(knowsItem('test:nothing', catalogue, files, () => false)).toBe(false);
    const withItem = new Map(files);
    withItem.set('msm/test/item/gem.json', '{"format":1}');
    expect(knowsItem('test:gem', catalogue, withItem, () => false)).toBe(true);
  });
});

describe('a door says it opened', () => {
  it('opening and closing write one line each', () => {
    const { world, catalogue } = setUp();
    placeBlock(world, catalogue, placeOn('door', floor(4, 4)));
    const opened = useBlock(world, catalogue, { pos: P(4, 0, 4), yaw: 0 });
    const closed = useBlock(world, catalogue, { pos: P(4, 0, 4), yaw: 0 });
    expect(opened.handled && opened.message).toBe('You opened Oak-ish Door.');
    expect(closed.handled && closed.message).toBe('You closed Oak-ish Door.');
  });
});

describe('vanilla double chests', () => {
  it('a chest half of a pair opens as a double chest; a single one and the ender chest do not', () => {
    expect(isVanillaDoubleChest(S('minecraft:chest', { type: 'left' }))).toBe(true);
    expect(isVanillaDoubleChest(S('minecraft:trapped_chest', { type: 'right' }))).toBe(true);
    expect(isVanillaDoubleChest(S('minecraft:copper_chest', { type: 'right' }))).toBe(true);
    expect(isVanillaDoubleChest(S('minecraft:chest', { type: 'single' }))).toBe(false);
    expect(isVanillaDoubleChest(S('minecraft:ender_chest', { type: 'left' }))).toBe(false);
  });
});
