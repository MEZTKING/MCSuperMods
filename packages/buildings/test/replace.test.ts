import { describe, expect, it } from 'vitest';
import {
  blockColourTableOf,
  type CopiedBlocks,
  replaceBlocks,
  SHAPE_FAMILIES,
  shapeFamily,
  stateAt,
  type TargetBlockStates,
} from '../src';
import { copyOf, nbt } from './helpers';

const BOOL = ['true', 'false'];
const stairs: TargetBlockStates[string] = [
  {
    facing: ['north', 'south', 'west', 'east'],
    half: ['top', 'bottom'],
    shape: ['straight', 'inner_left', 'inner_right', 'outer_left', 'outer_right'],
    waterlogged: BOOL,
  },
  { facing: 'north', half: 'bottom', shape: 'straight', waterlogged: 'false' },
];
const slab: TargetBlockStates[string] = [
  { type: ['top', 'bottom', 'double'], waterlogged: BOOL },
  { type: 'bottom', waterlogged: 'false' },
];
const plain: TargetBlockStates[string] = [{}, {}];

/** A small made-up target: enough blocks for every rule. */
const STATES: TargetBlockStates = {
  stone: plain,
  smooth_stone: plain,
  white_concrete: plain,
  red_concrete: plain,
  oak_planks: plain,
  dark_oak_planks: plain,
  spruce_planks: plain,
  oak_stairs: stairs,
  dark_oak_stairs: stairs,
  stone_brick_stairs: stairs,
  oak_slab: slab,
  smooth_stone_slab: slab,
  oak_sign: [
    { rotation: ['0', '1', '2', '3'], waterlogged: BOOL },
    { rotation: '0', waterlogged: 'false' },
  ],
  oak_wall_sign: [
    { facing: ['north', 'south', 'west', 'east'], waterlogged: BOOL },
    { facing: 'north', waterlogged: 'false' },
  ],
  chest: [
    {
      facing: ['north', 'south', 'west', 'east'],
      type: ['single', 'left', 'right'],
      waterlogged: BOOL,
    },
    { facing: 'north', type: 'single', waterlogged: 'false' },
  ],
  short_grass: plain,
  dirt_path: plain,
  'mymod:ruby_block': plain,
};

const FULL = [
  'minecraft:stone',
  'minecraft:white_concrete',
  'minecraft:red_concrete',
  'minecraft:oak_planks',
  'minecraft:gone_block',
];

const COLOURS = blockColourTableOf([
  ['minecraft:stone', { side: [126, 126, 126] }],
  ['minecraft:white_concrete', { side: [207, 213, 214] }],
  ['minecraft:red_concrete', { side: [142, 33, 33] }],
  ['minecraft:oak_planks', { side: [162, 131, 79] }],
  ['minecraft:dark_oak_planks', { side: [67, 43, 20] }],
  ['minecraft:spruce_planks', { side: [115, 85, 49] }],
  ['minecraft:oak_stairs', { side: [162, 131, 79] }],
  ['minecraft:dark_oak_stairs', { side: [67, 43, 20] }],
  ['minecraft:stone_brick_stairs', { side: [122, 122, 122] }],
]);

const one = (state: string, more: Partial<CopiedBlocks> = {}): CopiedBlocks =>
  copyOf(
    [4, 1, 1],
    [
      [0, 0, 0, state],
      [1, 0, 0, state],
      [3, 0, 0, 'minecraft:stone'],
    ],
    more,
  );

describe('shape families', () => {
  it('take the longest ending that fits', () => {
    expect(shapeFamily('oak_wall_sign')).toBe('_wall_sign');
    expect(shapeFamily('oak_sign')).toBe('_sign');
    expect(shapeFamily('red_stained_glass_pane')).toBe('_stained_glass_pane');
    expect(shapeFamily('glass_pane')).toBe('_pane');
    expect(shapeFamily('oak_trapdoor')).toBe('_trapdoor');
    expect(shapeFamily('oak_fence_gate')).toBe('_fence_gate');
    expect(shapeFamily('bricks')).toBe('_bricks');
    expect(shapeFamily('stone')).toBeUndefined();
    expect(shapeFamily('command_block')).toBeUndefined();
    for (const family of [
      '_stairs',
      '_slab',
      '_wall',
      '_fence',
      '_planks',
      '_log',
      '_pane',
      '_door',
      '_trapdoor',
      '_button',
      '_pressure_plate',
      '_carpet',
      '_wool',
    ]) {
      expect(SHAPE_FAMILIES).toContain(family);
    }
  });
});

describe('blocks that change', () => {
  it('leaves a copy the target has alone and says nothing', () => {
    const copy = one('minecraft:oak_stairs[facing=east,half=top,shape=straight,waterlogged=false]');
    const result = replaceBlocks(copy, { blockStates: STATES });
    expect(result.replaced).toEqual([]);
    expect(result.droppedBlockEntities).toBe(0);
    expect(result.blocks.palette).toEqual(copy.palette);
    expect(result.blocks.blocks).toEqual(copy.blocks);
  });

  it("step 1: follows the renames the game makes, by the file's data version", () => {
    const facts = {
      renames: [
        { from: 'minecraft:grass', to: 'minecraft:short_grass', lastDataVersion: 3600 },
        { from: 'minecraft:grass_path', to: 'minecraft:dirt_path', lastDataVersion: 2700 },
        // A name given to another block later: `stone_slab` meant smooth stone until 1.14.
        { from: 'minecraft:oak_slab', to: 'minecraft:smooth_stone_slab', lastDataVersion: 1900 },
        { from: 'minecraft:old_a', to: 'minecraft:old_b', lastDataVersion: 1000 },
        { from: 'minecraft:old_b', to: 'minecraft:stone', lastDataVersion: 2000 },
        { from: 'minecraft:old_b', to: 'minecraft:oak_planks', lastDataVersion: 3000 },
        { from: 'minecraft:vanished', to: null, lastDataVersion: 3000 },
      ],
      fullBlocks: FULL,
    };
    const old = replaceBlocks(one('minecraft:grass', { dataVersion: 3000 }), {
      blockStates: STATES,
      facts,
    });
    expect(old.replaced).toEqual([
      { from: 'minecraft:grass', to: 'minecraft:short_grass', count: 2, why: 'renamed' },
    ]);
    expect(stateAt(old.blocks, 0, 0, 0)).toBe('minecraft:short_grass');

    // The same name in a file from after the rename means today's block.
    const slabState = 'minecraft:oak_slab[type=top,waterlogged=false]';
    expect(
      replaceBlocks(one(slabState, { dataVersion: 2500 }), { blockStates: STATES, facts }).replaced,
    ).toEqual([]);
    const oldSlab = replaceBlocks(one(slabState, { dataVersion: 1500 }), {
      blockStates: STATES,
      facts,
    });
    expect(oldSlab.replaced).toEqual([
      { from: 'minecraft:oak_slab', to: 'minecraft:smooth_stone_slab', count: 2, why: 'renamed' },
    ]);
    expect(stateAt(oldSlab.blocks, 0, 0, 0)).toBe(
      'minecraft:smooth_stone_slab[type=top,waterlogged=false]',
    );
    // A file that does not say how old it is keeps a name the target has.
    expect(replaceBlocks(one(slabState), { blockStates: STATES, facts }).replaced).toEqual([]);
    expect(
      replaceBlocks(one('minecraft:grass_path'), { blockStates: STATES, facts }).replaced[0],
    ).toMatchObject({
      to: 'minecraft:dirt_path',
      why: 'renamed',
    });

    // Renames chain, each by the version the one before ends at.
    expect(
      replaceBlocks(one('minecraft:old_a', { dataVersion: 900 }), { blockStates: STATES, facts })
        .replaced[0],
    ).toMatchObject({
      from: 'minecraft:old_a',
      to: 'minecraft:stone',
      why: 'renamed',
    });
    expect(
      replaceBlocks(one('minecraft:old_b', { dataVersion: 2500 }), { blockStates: STATES, facts })
        .replaced[0],
    ).toMatchObject({
      to: 'minecraft:oak_planks',
    });
    // A block that is gone goes on to the next steps.
    expect(
      replaceBlocks(one('minecraft:vanished', { dataVersion: 100 }), { blockStates: STATES, facts })
        .replaced[0],
    ).toMatchObject({
      from: 'minecraft:vanished',
      why: 'not_in_target',
    });
  });

  it('step 2: a legacy pair the table lacks takes the nearest full block, reason legacy', () => {
    const result = replaceBlocks(one('msm:legacy/300_2'), {
      blockStates: STATES,
      facts: { fullBlocks: FULL },
    });
    expect(result.replaced).toEqual([
      { from: 'msm:legacy/300_2', to: 'minecraft:stone', count: 2, why: 'legacy' },
    ]);
  });

  it('step 3: a block of the same shape family, nearest by colour, keeping the states it has', () => {
    const state =
      'minecraft:pale_oak_stairs[facing=west,half=top,shape=outer_left,waterlogged=true]';
    const result = replaceBlocks(one(state), {
      blockStates: STATES,
      facts: { fullBlocks: FULL },
      colours: COLOURS,
      sourceColours: { 'minecraft:pale_oak_stairs': [75, 50, 25] },
    });
    expect(result.replaced).toEqual([
      {
        from: 'minecraft:pale_oak_stairs',
        to: 'minecraft:dark_oak_stairs',
        count: 2,
        why: 'not_in_target',
      },
    ]);
    expect(stateAt(result.blocks, 1, 0, 0)).toBe(
      'minecraft:dark_oak_stairs[facing=west,half=top,shape=outer_left,waterlogged=true]',
    );
    // Without a colour the names decide: the family's block with the most words in common.
    const byName = replaceBlocks(one('minecraft:pale_oak_planks'), {
      blockStates: STATES,
      facts: { fullBlocks: FULL },
      colours: COLOURS,
    });
    expect(byName.replaced[0]).toMatchObject({ to: 'minecraft:oak_planks', why: 'not_in_target' });
    // A wall sign stays a wall sign, and the states the family lacks are dropped.
    const sign = replaceBlocks(
      one('minecraft:cherry_wall_sign[facing=east,lit=true,waterlogged=false]'),
      { blockStates: STATES },
    );
    expect(stateAt(sign.blocks, 0, 0, 0)).toBe(
      'minecraft:oak_wall_sign[facing=east,waterlogged=false]',
    );
    expect(sign.replaced).toHaveLength(1);
  });

  it("step 4: otherwise the nearest full block by colour, from the facts' building blocks", () => {
    const options = { blockStates: STATES, facts: { fullBlocks: FULL }, colours: COLOURS };
    const red = replaceBlocks(one('minecraft:resin_block'), {
      ...options,
      sourceColours: { 'minecraft:resin_block': [200, 60, 30] },
    });
    expect(red.replaced).toEqual([
      {
        from: 'minecraft:resin_block',
        to: 'minecraft:red_concrete',
        count: 2,
        why: 'not_in_target',
      },
    ]);
    // No colour: a block with a word in common (the facts' earlier one of two), else the facts' first.
    expect(replaceBlocks(one('minecraft:pink_concrete_thing'), options).replaced[0]?.to).toBe(
      'minecraft:white_concrete',
    );
    expect(replaceBlocks(one('minecraft:red_thing'), options).replaced[0]?.to).toBe(
      'minecraft:red_concrete',
    );
    expect(replaceBlocks(one('minecraft:mystery'), options).replaced[0]?.to).toBe(
      'minecraft:stone',
    );
  });

  it("replaces another mod's blocks the same way and names them with their mod", () => {
    const result = replaceBlocks(
      one('create:andesite_stairs[facing=south,half=bottom,shape=straight,waterlogged=false]'),
      {
        blockStates: STATES,
        facts: { fullBlocks: FULL },
      },
    );
    expect(result.replaced[0]).toMatchObject({
      from: 'create:andesite_stairs',
      why: 'other_mod',
      count: 2,
    });
    expect(result.replaced[0]?.to).toMatch(/_stairs$/);
    // A block of another namespace the target has (the project's own) stays.
    expect(replaceBlocks(one('mymod:ruby_block'), { blockStates: STATES }).replaced).toEqual([]);
  });

  it('A4: a property or a value the block lacks takes the default and is counted as bad_state', () => {
    const state =
      'minecraft:oak_stairs[facing=up,half=top,lit=true,shape=straight,waterlogged=false]';
    const result = replaceBlocks(one(state), { blockStates: STATES });
    expect(result.replaced).toEqual([
      {
        from: state,
        to: 'minecraft:oak_stairs[facing=north,half=top,shape=straight,waterlogged=false]',
        count: 2,
        why: 'bad_state',
      },
    ]);
    expect(stateAt(result.blocks, 0, 0, 0)).toBe(
      'minecraft:oak_stairs[facing=north,half=top,shape=straight,waterlogged=false]',
    );
    // A property left out is filled with the default and is not a fault.
    const short = replaceBlocks(one('minecraft:oak_stairs[facing=east]'), { blockStates: STATES });
    expect(short.replaced).toEqual([]);
    expect(stateAt(short.blocks, 0, 0, 0)).toBe(
      'minecraft:oak_stairs[facing=east,half=bottom,shape=straight,waterlogged=false]',
    );
  });

  it("takes the user's Use instead choice, reason chosen", () => {
    const result = replaceBlocks(one('minecraft:pale_oak_planks'), {
      blockStates: STATES,
      facts: { fullBlocks: FULL },
      choices: {
        'minecraft:pale_oak_planks': 'minecraft:oak_slab[type=double]',
        'minecraft:stone': 'minecraft:no_such_block',
      },
    });
    expect(result.replaced).toEqual([
      { from: 'minecraft:pale_oak_planks', to: 'minecraft:oak_slab', count: 2, why: 'chosen' },
    ]);
    expect(stateAt(result.blocks, 0, 0, 0)).toBe(
      'minecraft:oak_slab[type=double,waterlogged=false]',
    );
    // A choice the target lacks is not taken.
    expect(stateAt(result.blocks, 3, 0, 0)).toBe('minecraft:stone');
  });

  it('joins states that become one, drops block entities of blocks that became another, and removes a block with no stand-in', () => {
    const copy = copyOf(
      [5, 1, 1],
      [
        [0, 0, 0, 'othermod:crate[facing=north]'],
        [1, 0, 0, 'minecraft:chest[facing=north,type=single,waterlogged=false]'],
        [2, 0, 0, 'minecraft:stone'],
        [3, 0, 0, 'minecraft:mystery'],
        [4, 0, 0, 'minecraft:mystery_two'],
      ],
      {
        blockEntities: [
          { pos: [0, 0, 0], nbt: nbt('{id:"othermod:crate"}') },
          { pos: [1, 0, 0], nbt: nbt('{id:"minecraft:chest"}') },
        ],
        dataVersion: 4000,
        name: 'Hut',
        author: 'Someone',
      },
    );
    const result = replaceBlocks(copy, {
      blockStates: STATES,
      facts: { fullBlocks: ['minecraft:stone'] },
    });
    expect(result.blocks.palette).toEqual([
      'minecraft:stone',
      'minecraft:chest[facing=north,type=single,waterlogged=false]',
    ]);
    expect(result.blocks.blocks.length).toBe(5 * 4);
    expect(result.droppedBlockEntities).toBe(1);
    expect(result.blocks.blockEntities).toEqual([
      { pos: [1, 0, 0], nbt: nbt('{id:"minecraft:chest"}') },
    ]);
    expect(result.blocks).toMatchObject({ dataVersion: 4000, name: 'Hut', author: 'Someone' });
    expect(
      result.replaced.map((line) => `${line.from}>${line.to}:${line.count}:${line.why}`),
    ).toEqual([
      'minecraft:mystery>minecraft:stone:1:not_in_target',
      'minecraft:mystery_two>minecraft:stone:1:not_in_target',
      'othermod:crate>minecraft:stone:1:other_mod',
    ]);
    // Every line carries its reason and a count.
    for (const line of result.replaced) {
      expect(line.why).toBeTruthy();
      expect(line.count).toBeGreaterThan(0);
    }

    const bare = replaceBlocks(copy, { blockStates: STATES });
    expect(bare.blocks.blocks.length).toBe(2 * 4);
    expect(bare.replaced.every((line) => line.to === 'minecraft:air')).toBe(true);
    expect(stateAt(bare.blocks, 0, 0, 0)).toBeUndefined();
    expect(stateAt(bare.blocks, 2, 0, 0)).toBe('minecraft:stone');
  });

  it('gives the same answer every time', () => {
    const copy = one(
      'minecraft:pale_oak_stairs[facing=west,half=top,shape=outer_left,waterlogged=true]',
    );
    const options = { blockStates: STATES, facts: { fullBlocks: FULL }, colours: COLOURS };
    expect(replaceBlocks(copy, options)).toEqual(replaceBlocks(copy, options));
  });
});
