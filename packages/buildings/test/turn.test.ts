import { parseSnbt, printSnbt, readNbt } from '@msm/plugin-structures';
import { describe, expect, it } from 'vitest';
import {
  clampOrigin,
  defaultOrigin,
  mirror,
  sameBlocks,
  stateAt,
  trim,
  turn,
  turnBlockPos,
  turnBlocks,
  turnPoint,
  turnRotation16,
  turnState,
} from '../src';
import { copyOf, nbt } from './helpers';

const snbt = (bytes: Uint8Array): string => printSnbt(readNbt(bytes).root);

describe('turning a block state', () => {
  it('turns facings a quarter at a time: north, east, south, west', () => {
    const stairs =
      'minecraft:oak_stairs[facing=north,half=bottom,shape=inner_left,waterlogged=false]';
    expect(turnState(stairs, { turns: 1 })).toBe(
      'minecraft:oak_stairs[facing=east,half=bottom,shape=inner_left,waterlogged=false]',
    );
    expect(turnState(stairs, { turns: 2 })).toContain('facing=south');
    expect(turnState(stairs, { turns: 3 })).toContain('facing=west');
    expect(turnState('minecraft:hopper[enabled=true,facing=down]', { turns: 1 })).toBe(
      'minecraft:hopper[enabled=true,facing=down]',
    );
  });

  it('swaps the x and z axis on a quarter turn only', () => {
    expect(turnState('minecraft:oak_log[axis=x]', { turns: 1 })).toBe('minecraft:oak_log[axis=z]');
    expect(turnState('minecraft:oak_log[axis=y]', { turns: 1 })).toBe('minecraft:oak_log[axis=y]');
    expect(turnState('minecraft:oak_log[axis=x]', { turns: 2 })).toBe('minecraft:oak_log[axis=x]');
    expect(turnState('minecraft:nether_portal[axis=z]', { turns: 3 })).toBe(
      'minecraft:nether_portal[axis=x]',
    );
  });

  it('moves the side properties with the turn', () => {
    const pane =
      'minecraft:glass_pane[east=false,north=true,south=true,waterlogged=false,west=false]';
    expect(turnState(pane, { turns: 1 })).toBe(
      'minecraft:glass_pane[east=true,north=false,south=false,waterlogged=false,west=true]',
    );
    const wall =
      'minecraft:cobblestone_wall[east=none,north=tall,south=none,up=true,waterlogged=false,west=low]';
    expect(turnState(wall, { turns: 1 })).toBe(
      'minecraft:cobblestone_wall[east=tall,north=low,south=none,up=true,waterlogged=false,west=none]',
    );
    expect(turnState(wall, { turns: 0, mirror: 'front_back' })).toBe(
      'minecraft:cobblestone_wall[east=low,north=tall,south=none,up=true,waterlogged=false,west=none]',
    );
  });

  it('turns sixteenth rotations as the game does', () => {
    expect(turnState('minecraft:oak_sign[rotation=0,waterlogged=false]', { turns: 1 })).toBe(
      'minecraft:oak_sign[rotation=4,waterlogged=false]',
    );
    expect(turnRotation16(14, { turns: 1 })).toBe(2);
    // The game's own mirror: left_right is (8 - r) mod 16, front_back is (16 - r) mod 16.
    for (let r = 0; r < 16; r += 1) {
      expect(turnRotation16(r, { turns: 0, mirror: 'left_right' })).toBe((8 - r + 16) % 16);
      expect(turnRotation16(r, { turns: 0, mirror: 'front_back' })).toBe((16 - r) % 16);
    }
  });

  it('turns rails and jigsaw orientations', () => {
    const rail = (shape: string): string => `minecraft:rail[shape=${shape},waterlogged=false]`;
    expect(turnState(rail('north_south'), { turns: 1 })).toBe(rail('east_west'));
    expect(turnState(rail('east_west'), { turns: 1 })).toBe(rail('north_south'));
    expect(turnState(rail('ascending_east'), { turns: 1 })).toBe(rail('ascending_south'));
    expect(turnState(rail('south_east'), { turns: 1 })).toBe(rail('south_west'));
    expect(turnState(rail('south_west'), { turns: 1 })).toBe(rail('north_west'));
    expect(turnState(rail('north_west'), { turns: 1 })).toBe(rail('north_east'));
    expect(turnState(rail('north_east'), { turns: 1 })).toBe(rail('south_east'));
    expect(turnState(rail('south_east'), { turns: 0, mirror: 'left_right' })).toBe(
      rail('north_east'),
    );
    expect(turnState('minecraft:jigsaw[orientation=north_up]', { turns: 1 })).toBe(
      'minecraft:jigsaw[orientation=east_up]',
    );
    expect(turnState('minecraft:jigsaw[orientation=up_west]', { turns: 2 })).toBe(
      'minecraft:jigsaw[orientation=up_east]',
    );
  });

  it('mirrors facings and swaps left and right', () => {
    expect(
      turnState('minecraft:oak_door[facing=north,half=lower,hinge=left,open=false,powered=false]', {
        turns: 0,
        mirror: 'left_right',
      }),
    ).toBe('minecraft:oak_door[facing=south,half=lower,hinge=right,open=false,powered=false]');
    expect(
      turnState('minecraft:oak_door[facing=north,half=lower,hinge=left,open=false,powered=false]', {
        turns: 0,
        mirror: 'front_back',
      }),
    ).toBe('minecraft:oak_door[facing=north,half=lower,hinge=right,open=false,powered=false]');
    expect(
      turnState('minecraft:chest[facing=east,type=left,waterlogged=false]', {
        turns: 0,
        mirror: 'front_back',
      }),
    ).toBe('minecraft:chest[facing=west,type=right,waterlogged=false]');
    expect(
      turnState('minecraft:oak_stairs[facing=east,half=top,shape=outer_right,waterlogged=false]', {
        turns: 0,
        mirror: 'left_right',
      }),
    ).toBe('minecraft:oak_stairs[facing=east,half=top,shape=outer_left,waterlogged=false]');
    expect(
      turnState('minecraft:oak_slab[type=top,waterlogged=false]', {
        turns: 0,
        mirror: 'left_right',
      }),
    ).toBe('minecraft:oak_slab[type=top,waterlogged=false]');
  });

  it('comes back after four quarter turns and after two mirrors', () => {
    const states = [
      'minecraft:oak_stairs[facing=west,half=top,shape=outer_right,waterlogged=true]',
      'minecraft:rail[shape=north_east,waterlogged=false]',
      'minecraft:redstone_wire[east=side,north=up,power=3,south=none,west=side]',
      'minecraft:oak_sign[rotation=13,waterlogged=false]',
      'minecraft:jigsaw[orientation=down_south]',
      'minecraft:stone',
    ];
    for (const state of states) {
      let turned = state;
      for (let n = 0; n < 4; n += 1) turned = turnState(turned, { turns: 1 });
      expect(turned).toBe(state);
      for (const kind of ['left_right', 'front_back'] as const) {
        const once = turnState(state, { turns: 0, mirror: kind });
        expect(turnState(once, { turns: 0, mirror: kind })).toBe(state);
      }
      // Three quarter turns at once are three single ones.
      let three = state;
      for (let n = 0; n < 3; n += 1) three = turnState(three, { turns: 1 });
      expect(turnState(state, { turns: 3 })).toBe(three);
    }
  });
});

describe('turning a copy', () => {
  const copy = copyOf(
    [3, 2, 2],
    [
      [0, 0, 0, 'minecraft:oak_stairs[facing=north,half=bottom,shape=straight,waterlogged=false]'],
      [2, 0, 0, 'minecraft:stone'],
      [2, 1, 1, 'minecraft:chest[facing=east,type=single,waterlogged=false]'],
      [1, 0, 1, 'minecraft:oak_log[axis=x]'],
    ],
    {
      blockEntities: [{ pos: [2, 1, 1], nbt: nbt('{Items:[],id:"minecraft:chest"}') }],
      entities: [
        {
          pos: [0.5, 0.5, 0.03125],
          nbt: nbt(
            '{Facing:3b,Rotation:[0.0f,0.0f],block_pos:[I;0,0,0],id:"minecraft:item_frame"}',
          ),
        },
      ],
      dataVersion: 4000,
    },
  );

  it('moves blocks as the game turns a template: (x, z) to (-z, x)', () => {
    const turned = turn(copy, 1);
    expect(turned.size).toEqual([2, 2, 3]);
    expect(stateAt(turned, 1, 0, 0)).toBe(
      'minecraft:oak_stairs[facing=east,half=bottom,shape=straight,waterlogged=false]',
    );
    expect(stateAt(turned, 1, 0, 2)).toBe('minecraft:stone');
    expect(stateAt(turned, 0, 1, 2)).toBe(
      'minecraft:chest[facing=south,type=single,waterlogged=false]',
    );
    expect(stateAt(turned, 0, 0, 1)).toBe('minecraft:oak_log[axis=z]');
    expect(turned.blockEntities[0]?.pos).toEqual([0, 1, 2]);
    expect(turned.dataVersion).toBe(4000);
    expect(turnBlockPos([2, 1, 1], copy.size, { turns: 1 })).toEqual([0, 1, 2]);
    // In order again.
    expect(sameBlocks(turned, { ...turned, blocks: turned.blocks.slice() })).toBe(true);
    for (let n = 1; n < turned.blocks.length / 4; n += 1) {
      const a = turned.blocks.subarray((n - 1) * 4, n * 4);
      const b = turned.blocks.subarray(n * 4, n * 4 + 4);
      const order =
        (b[1] as number) - (a[1] as number) ||
        (b[2] as number) - (a[2] as number) ||
        (b[0] as number) - (a[0] as number);
      expect(order).toBeGreaterThan(0);
    }
  });

  it('turns an entity with the way it looks and its own block', () => {
    const turned = turn(copy, 1);
    const frame = turned.entities[0];
    expect(frame?.pos).toEqual([2 - 0.03125, 0.5, 0.5]);
    // A frame facing south (3) faces west (4) after a quarter turn; its yaw follows.
    expect(snbt(frame?.nbt as Uint8Array)).toBe(
      '{Facing:4b,Rotation:[90.0f,0.0f],block_pos:[I;1,0,0],id:"minecraft:item_frame"}',
    );
    const mirrored = mirror(copy, 'left_right');
    expect(mirrored.entities[0]?.pos).toEqual([0.5, 0.5, 2 - 0.03125]);
    expect(snbt(mirrored.entities[0]?.nbt as Uint8Array)).toBe(
      '{Facing:2b,Rotation:[180.0f,0.0f],block_pos:[I;0,0,1],id:"minecraft:item_frame"}',
    );
    expect(turnPoint([0.5, 0.5, 0.03125], copy.size, { turns: 2 })).toEqual([
      2.5,
      0.5,
      2 - 0.03125,
    ]);
  });

  it('turns a painting by its four-sided facing', () => {
    const painting = copyOf([2, 2, 2], [[0, 0, 0, 'minecraft:stone']], {
      entities: [{ pos: [0.5, 0.5, 1.03], nbt: nbt('{facing:0b,id:"minecraft:painting"}') }],
    });
    expect(snbt(turn(painting, 1).entities[0]?.nbt as Uint8Array)).toBe(
      '{facing:1b,id:"minecraft:painting"}',
    );
    expect(snbt(mirror(painting, 'left_right').entities[0]?.nbt as Uint8Array)).toBe(
      '{facing:2b,id:"minecraft:painting"}',
    );
  });

  it('comes back after four quarter turns, two half turns and two mirrors', () => {
    let turned = copy;
    for (let n = 0; n < 4; n += 1) turned = turn(turned, 1);
    expect(sameBlocks(turned, copy)).toBe(true);
    expect(sameBlocks(turn(turn(copy, 2), 2), copy)).toBe(true);
    expect(sameBlocks(turn(turn(copy, 1), 3), copy)).toBe(true);
    expect(sameBlocks(mirror(mirror(copy, 'left_right'), 'left_right'), copy)).toBe(true);
    expect(sameBlocks(mirror(mirror(copy, 'front_back'), 'front_back'), copy)).toBe(true);
    expect(sameBlocks(turn(copy, 1), copy)).toBe(false);
    // Both mirrors are a half turn.
    expect(sameBlocks(mirror(mirror(copy, 'left_right'), 'front_back'), turn(copy, 2))).toBe(true);
    // A turn and a mirror in one go are the turn, then the mirror.
    expect(
      sameBlocks(
        turnBlocks(copy, { turns: 1, mirror: 'front_back' }),
        mirror(turn(copy, 1), 'front_back'),
      ),
    ).toBe(true);
    expect(turn(copy, 0)).toBe(copy);
  });

  it('keeps one palette entry for states that turn into one', () => {
    const two = copyOf(
      [2, 1, 1],
      [
        [0, 0, 0, 'minecraft:oak_log[axis=y]'],
        [1, 0, 0, 'minecraft:oak_log[axis=y]'],
      ],
    );
    expect(turn(two, 1).palette).toEqual(['minecraft:oak_log[axis=y]']);
  });
});

describe('trim and the origin', () => {
  it('cuts the box down to what it holds and says by how much', () => {
    const copy = copyOf(
      [10, 8, 10],
      [
        [3, 2, 4, 'minecraft:stone'],
        [5, 2, 6, 'minecraft:bricks'],
      ],
      {
        blockEntities: [{ pos: [5, 2, 6], nbt: nbt('{id:"minecraft:chest"}') }],
        entities: [{ pos: [6.5, 4.25, 4.5], nbt: nbt('{id:"minecraft:armor_stand"}') }],
      },
    );
    const { blocks, moved } = trim(copy);
    expect(moved).toEqual([3, 2, 4]);
    expect(blocks.size).toEqual([4, 3, 3]);
    expect(stateAt(blocks, 0, 0, 0)).toBe('minecraft:stone');
    expect(stateAt(blocks, 2, 0, 2)).toBe('minecraft:bricks');
    expect(blocks.blockEntities[0]?.pos).toEqual([2, 0, 2]);
    expect(blocks.entities[0]?.pos).toEqual([3.5, 2.25, 0.5]);
    expect(trim(blocks).blocks).toBe(blocks);
    expect(trim(blocks).moved).toEqual([0, 0, 0]);
  });

  it('keeps an empty copy as it is', () => {
    const empty = copyOf([4, 4, 4], []);
    expect(trim(empty).blocks).toBe(empty);
  });

  it('starts the origin in the middle of the bottom layer and keeps it in the box', () => {
    expect(defaultOrigin([96, 41, 70])).toEqual([48, 0, 35]);
    expect(defaultOrigin([1, 1, 1])).toEqual([0, 0, 0]);
    expect(clampOrigin([99, -3, 4.7], [10, 5, 5])).toEqual([9, 0, 4]);
  });

  it('reads the helper compound back', () => {
    expect(printSnbt(parseSnbt('{a:1b}'))).toBe('{a:1b}');
  });
});
