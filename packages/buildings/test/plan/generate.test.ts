import { describe, expect, it } from 'vitest';
import {
  type BlockColourTable,
  BUILDING_LIMITS,
  blockColourTableOf,
  blockCount,
  type CopiedBlocks,
  checkLimits,
  colourDistance,
  formatState,
  nameOfState,
  parseState,
  type Rgb,
  sameBlocks,
  sortBlocks,
  stateAt,
  type TargetBlockStates,
} from '../../src';
import {
  type BuildingPlan,
  blockFamilies,
  buildPlan,
  checkBuildingPlan,
  type PlanMass,
  WALL_FAMILY_DISTANCE,
  woodsOf,
} from '../../src/plan';
import { REFERENCE_PLANS } from './reference-plans';
import { BUILDING_BLOCKS, COLOURS, countOf, fingerprint, NO_COLOURS, STATES } from './target';

const SLATE = { colour: '#363637' } as const;
const WHITE = { colour: '#ece6df' } as const;

/** A plan of one part: a house 7 by 5, two floors, a gable roof without overhang. */
const house = (change: Partial<PlanMass> = {}, more: PlanMass[] = []): BuildingPlan => ({
  version: 1,
  name: 'House',
  masses: [
    {
      footprint: { shape: 'rectangle', width: 7, depth: 5 },
      floors: 2,
      walls: WHITE,
      roof: { shape: 'gable', pitch: 45, overhang: 0, material: SLATE },
      ...change,
    },
    ...more,
  ],
});

const build = (plan: BuildingPlan, colours: BlockColourTable = COLOURS): CopiedBlocks => {
  expect(checkBuildingPlan(plan)).toEqual({ ok: true, value: plan });
  return buildPlan(plan, STATES, colours, BUILDING_BLOCKS);
};

const name = (state: string | undefined): string | undefined =>
  state === undefined ? undefined : nameOfState(state);
const nameAt = (blocks: CopiedBlocks, x: number, y: number, z: number): string | undefined =>
  name(stateAt(blocks, x, y, z));
const stairs = (block: string, facing: string, shape = 'straight'): string =>
  `minecraft:${block}_stairs[facing=${facing},half=bottom,shape=${shape},waterlogged=false]`;
const slab = (block: string): string => `minecraft:${block}_slab[type=bottom,waterlogged=false]`;
/** A glass pane with the arms named, its properties in the order of a state string. */
const pane = (arms: string): string => {
  const arm = (side: string): string => `${side}=${arms.includes(side)}`;
  return `minecraft:glass_pane[${arm('east')},${arm('north')},${arm('south')},waterlogged=false,${arm('west')}]`;
};

/** The highest block of a column, or -1. */
const topOf = (blocks: CopiedBlocks, x: number, z: number): number => {
  let top = -1;
  for (let i = 0; i < blocks.blocks.length; i += 4) {
    if (blocks.blocks[i] === x && blocks.blocks[i + 2] === z) {
      top = Math.max(top, blocks.blocks[i + 1] as number);
    }
  }
  return top;
};

describe('buildPlan: the same plan, the same blocks', () => {
  it('builds every reference plan the same twice, on a table made anew', () => {
    const again = blockColourTableOf(
      COLOURS.blocks.map((block, i) => [
        block,
        {
          side: [...COLOURS.side.slice(i * 3, i * 3 + 3)] as unknown as Rgb,
          top: [...COLOURS.top.slice(i * 3, i * 3 + 3)] as unknown as Rgb,
        },
      ]),
    );
    for (const { id, plan } of REFERENCE_PLANS) {
      const one = buildPlan(plan, STATES, COLOURS, BUILDING_BLOCKS);
      const two = buildPlan(plan, STATES, again, { blocks: [...BUILDING_BLOCKS.blocks].reverse() });
      expect(sameBlocks(one, two), id).toBe(true);
      expect(two.palette, id).toEqual(one.palette);
      expect(fingerprint(two), id).toBe(fingerprint(one));
    }
  });

  it('does not go by the order of a plan members', () => {
    const plan = house({ windows: [{ count: 2 }], doors: [{ side: 'front' }] });
    const mass = plan.masses[0] as PlanMass;
    const shuffled = {
      masses: [Object.fromEntries(Object.entries(mass).reverse())],
      name: plan.name,
      version: 1,
    } as unknown as BuildingPlan;
    expect(fingerprint(buildPlan(shuffled, STATES, COLOURS, BUILDING_BLOCKS))).toBe(
      fingerprint(build(plan)),
    );
  });

  it('answers a copy in the one shape: sorted, cut to its blocks, every state the target own', () => {
    for (const { id, plan } of REFERENCE_PLANS) {
      const built = buildPlan(plan, STATES, COLOURS, BUILDING_BLOCKS);
      expect(built.blockEntities, id).toEqual([]);
      expect(built.entities, id).toEqual([]);
      expect(built.name, id).toBe(plan.name);
      expect(built.blocks, id).toBeInstanceOf(Int32Array);
      expect(sortBlocks(built.blocks.slice(), built.size), id).toEqual(built.blocks);
      const low = [Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY];
      const high = [-1, -1, -1];
      const used = new Set<number>();
      const seen = new Set<number>();
      for (let i = 0; i < built.blocks.length; i += 4) {
        const [x, y, z, state] = built.blocks.subarray(i, i + 4) as unknown as number[];
        [x, y, z].forEach((value, axis) => {
          low[axis] = Math.min(low[axis] as number, value as number);
          high[axis] = Math.max(high[axis] as number, value as number);
        });
        used.add(state as number);
        seen.add(((y as number) * 1024 + (z as number)) * 1024 + (x as number));
      }
      expect(seen.size, id).toBe(built.blocks.length / 4);
      expect(low, id).toEqual([0, 0, 0]);
      expect(high, id).toEqual(built.size.map((side) => side - 1));
      expect(used.size, id).toBe(built.palette.length);
      expect(new Set(built.palette).size, id).toBe(built.palette.length);
      for (const state of built.palette) {
        const { name: block, properties } = parseState(state);
        expect(formatState(block, properties), state).toBe(state);
        const entry = STATES[block.replace(/^minecraft:/, '')];
        expect(entry, state).toBeDefined();
        if (entry === undefined) continue;
        expect(Object.keys(properties).sort(), state).toEqual(Object.keys(entry[0]).sort());
        for (const [key, value] of Object.entries(properties)) {
          expect(entry[0][key], state).toContain(value);
        }
      }
      expect(checkLimits(built), id).toEqual([]);
    }
  });
});

describe('buildPlan: walls, floors and what is inside', () => {
  const built = build(
    house({
      windows: [
        { sides: ['front'], count: 1, width: 3 },
        { sides: ['left'], floors: [2], count: 1 },
      ],
      doors: [
        { side: 'back', width: 2 },
        { side: 'right', height: 3 },
      ],
    }),
  );

  it('is as large as its outline, its walls and its roof', () => {
    // Two floors of four blocks, then a roof of 45 degrees over five blocks: three more.
    expect(built.size).toEqual([7, 11, 5]);
  });

  it('puts walls round the outline and a floor of the nearest wood on every storey', () => {
    for (const y of [0, 1, 3, 4, 5, 7]) {
      expect(nameAt(built, 0, y, 0), `corner ${y}`).toBe('minecraft:quartz_block');
      expect(nameAt(built, 6, y, 4), `corner ${y}`).toBe('minecraft:quartz_block');
      expect(nameAt(built, 2, y, 0), `back ${y}`).toBe('minecraft:quartz_block');
    }
    for (const y of [0, 4]) {
      for (let z = 1; z <= 3; z += 1) {
        for (let x = 1; x <= 5; x += 1) {
          if (x === 1 && z === 1 && y === 4) continue;
          expect(nameAt(built, x, y, z), `${x} ${y} ${z}`).toBe('minecraft:cherry_planks');
        }
      }
    }
    for (const y of [1, 2, 3, 5, 6, 7]) expect(stateAt(built, 3, y, 2)).toBeUndefined();
    expect(countOf(built, (state) => state === 'minecraft:cherry_planks')).toBe(29);
  });

  it('puts a ladder against a wall with no window or door, up through the floors', () => {
    for (let y = 1; y <= 4; y += 1) {
      expect(stateAt(built, 1, y, 1)).toBe('minecraft:ladder[facing=south,waterlogged=false]');
    }
    expect(stateAt(built, 1, 5, 1)).toBeUndefined();
    expect(countOf(built, (state) => state.startsWith('minecraft:ladder'))).toBe(4);
    expect(countOf(build(house({ floors: 1 })), (state) => state.includes('ladder'))).toBe(0);
  });

  it('spreads windows of glass panes along a side, joined to what is beside them', () => {
    // Three wide in the middle of the front, a block above each floor, two high.
    for (const y of [2, 3, 6, 7]) {
      for (const x of [2, 3, 4]) expect(stateAt(built, x, y, 4)).toBe(pane('east west'));
      expect(nameAt(built, 1, y, 4)).toBe('minecraft:quartz_block');
      expect(nameAt(built, 5, y, 4)).toBe('minecraft:quartz_block');
    }
    expect(nameAt(built, 3, 1, 4)).toBe('minecraft:quartz_block');
    expect(nameAt(built, 3, 5, 4)).toBe('minecraft:quartz_block');
    // One on the upper floor of the left side: a pane along the wall.
    expect(stateAt(built, 0, 6, 2)).toBe(pane('north south'));
    expect(stateAt(built, 0, 7, 2)).toBe(pane('north south'));
    expect(nameAt(built, 0, 2, 2)).toBe('minecraft:quartz_block');
    expect(countOf(built, (state) => state.includes('glass_pane'))).toBe(15);
  });

  it('hangs doors of the nearest wood, opening inwards, a pair hinged at its outer edges', () => {
    const door = (half: string, hinge: string, facing: string): string =>
      `minecraft:cherry_door[facing=${facing},half=${half},hinge=${hinge},open=false,powered=false]`;
    expect(stateAt(built, 3, 1, 0)).toBe(door('lower', 'right', 'south'));
    expect(stateAt(built, 3, 2, 0)).toBe(door('upper', 'right', 'south'));
    expect(stateAt(built, 4, 1, 0)).toBe(door('lower', 'left', 'south'));
    expect(stateAt(built, 4, 2, 0)).toBe(door('upper', 'left', 'south'));
    expect(nameAt(built, 3, 3, 0)).toBe('minecraft:quartz_block');
    // The door on the right, three high: a pane above it.
    expect(stateAt(built, 6, 1, 2)).toBe(door('lower', 'right', 'west'));
    expect(stateAt(built, 6, 2, 2)).toBe(door('upper', 'right', 'west'));
    expect(stateAt(built, 6, 3, 2)).toBe(pane('north south'));
  });

  it('places a door to the left or the right of a side, seen from the front', () => {
    const doorX = (place: 'left' | 'centre' | 'right'): number[] => {
      const made = build(house({ doors: [{ side: 'front', place }] }));
      return [0, 1, 2, 3, 4, 5, 6].filter((x) => nameAt(made, x, 1, 4)?.endsWith('_door'));
    };
    expect(doorX('left')).toEqual([2]);
    expect(doorX('centre')).toEqual([3]);
    expect(doorX('right')).toEqual([4]);
  });

  it('draws a band at every floor line and posts at the corners', () => {
    const made = build(
      house({ band: { colour: '#7e7e7e' }, cornerPosts: { block: 'minecraft:spruce_log' } }),
    );
    expect(nameAt(made, 3, 4, 0)).toBe('minecraft:stone');
    expect(nameAt(made, 3, 0, 0)).toBe('minecraft:quartz_block');
    expect(nameAt(made, 3, 3, 0)).toBe('minecraft:quartz_block');
    for (let y = 0; y <= 7; y += 1) {
      for (const [x, z] of [
        [0, 0],
        [6, 0],
        [0, 4],
        [6, 4],
      ] as const) {
        expect(stateAt(made, x, y, z)).toBe('minecraft:spruce_log[axis=y]');
      }
    }
    expect(countOf(made, (state) => state === 'minecraft:stone')).toBe(16);
  });

  it('takes the floor height the plan gives, 4 without one', () => {
    expect(build(house()).size[1]).toBe(11);
    expect(fingerprint(build(house({ floorHeight: 4 })))).toBe(fingerprint(build(house())));
    const tall = build(house({ floors: 1, floorHeight: 12 }));
    expect(tall.size[1]).toBe(15);
    expect(nameAt(tall, 0, 11, 0)).toBe('minecraft:quartz_block');
  });
});

describe('buildPlan: materials', () => {
  const PLAIN: TargetBlockStates[string] = [{}, {}];
  const states: TargetBlockStates = {
    plaster: PLAIN,
    marble: PLAIN,
    marble_stairs: STATES.stone_stairs as TargetBlockStates[string],
    marble_slab: STATES.stone_slab as TargetBlockStates[string],
    tile_block: PLAIN,
    tile_stairs: STATES.stone_stairs as TargetBlockStates[string],
    tile_slab: STATES.stone_slab as TargetBlockStates[string],
  };
  const facts = { blocks: ['minecraft:marble', 'minecraft:plaster', 'minecraft:tile_block'] };
  const asked: Rgb = [200, 200, 200];
  const table = (marble: Rgb): BlockColourTable =>
    blockColourTableOf([
      ['minecraft:plaster', { side: asked }],
      ['minecraft:marble', { side: marble }],
      ['minecraft:tile_block', { side: [40, 40, 40] }],
    ]);
  const box = (walls: PlanMass['walls'], roof: PlanMass['roof']['material']): BuildingPlan => ({
    version: 1,
    name: 'Box',
    masses: [
      {
        footprint: { shape: 'rectangle', width: 5, depth: 5 },
        floors: 1,
        walls,
        roof: { shape: 'pyramid', pitch: 45, overhang: 0, material: roof },
      },
    ],
  });
  const near: Rgb = [206, 200, 200];
  const far: Rgb = [222, 200, 200];

  it('prefers a full block with stairs within a colour distance of 6, else the nearest of all', () => {
    expect(WALL_FAMILY_DISTANCE).toBe(6);
    expect(colourDistance(asked, near)).toBeLessThan(6);
    expect(colourDistance(asked, far)).toBeGreaterThan(6);
    const plan = box({ colour: '#c8c8c8' }, { colour: '#282828' });
    const withFamily = buildPlan(plan, states, table(near), facts);
    expect(nameAt(withFamily, 0, 1, 0)).toBe('minecraft:marble');
    expect(withFamily.palette).not.toContain('minecraft:plaster');
    const without = buildPlan(plan, states, table(far), facts);
    expect(nameAt(without, 0, 1, 0)).toBe('minecraft:plaster');
    expect(without.palette).not.toContain('minecraft:marble');
  });

  it('makes roofs only of blocks that have stairs, however near another block is', () => {
    const plan = box({ colour: '#282828' }, { colour: '#c8c8c8' });
    const built = buildPlan(plan, states, table(far), facts);
    expect(built.palette.filter((state) => state.includes('plaster'))).toEqual([]);
    expect(
      built.palette.filter((state) => state.startsWith('minecraft:marble_stairs')),
    ).not.toEqual([]);
    expect(stateAt(built, 2, 6, 2)).toBe('minecraft:marble_slab[type=bottom,waterlogged=false]');
    expect(nameAt(built, 0, 1, 0)).toBe('minecraft:tile_block');
  });

  it('takes a building block only: a block the facts leave out is never chosen', () => {
    const plan = box({ colour: '#c8c8c8' }, { colour: '#c8c8c8' });
    const built = buildPlan(plan, states, table(near), { blocks: ['minecraft:tile_block'] });
    expect(new Set(built.palette.map(nameOfState))).toEqual(
      new Set(['minecraft:tile_block', 'minecraft:tile_stairs', 'minecraft:tile_slab']),
    );
  });

  it('uses a block the plan names as it is, a roof block with its stairs and slab', () => {
    const built = build(
      house({
        walls: { block: 'minecraft:red_wool' },
        roof: {
          shape: 'gable',
          pitch: 45,
          overhang: 0,
          material: { block: 'minecraft:oak_planks' },
        },
      }),
    );
    expect(nameAt(built, 0, 1, 0)).toBe('minecraft:red_wool');
    expect(stateAt(built, 3, 8, 0)).toBe(stairs('oak', 'south'));
    expect(stateAt(built, 3, 10, 2)).toBe(slab('oak'));
    // A block without stairs makes a roof of full blocks; a block the target lacks is kept by
    // its id, for the review step to replace.
    const plain = build(
      house({
        walls: { block: 'some_mod:marble' },
        roof: { shape: 'gable', pitch: 45, overhang: 0, material: { block: 'minecraft:calcite' } },
      }),
    );
    expect(stateAt(plain, 0, 1, 0)).toBe('some_mod:marble');
    expect(stateAt(plain, 3, 8, 0)).toBe('minecraft:calcite');
    expect(stateAt(plain, 3, 10, 2)).toBe('minecraft:calcite');
  });

  it('finds the families and the woods by name', () => {
    const families = blockFamilies(STATES);
    expect(families.find((family) => family.stairs === 'minecraft:stone_brick_stairs')).toEqual({
      full: 'minecraft:stone_bricks',
      stairs: 'minecraft:stone_brick_stairs',
      slab: 'minecraft:stone_brick_slab',
    });
    expect(families.find((family) => family.stairs === 'minecraft:quartz_stairs')?.full).toBe(
      'minecraft:quartz_block',
    );
    // Bamboo stairs are made of the planks, not of the plant.
    expect(families.find((family) => family.stairs === 'minecraft:bamboo_stairs')?.full).toBe(
      'minecraft:bamboo_planks',
    );
    // A slab without stairs is no family.
    expect(families.some((family) => family.full === 'minecraft:smooth_stone')).toBe(false);
    expect(families.map((family) => family.full)).toEqual(
      families.map((family) => family.full).sort(),
    );
    expect(woodsOf(STATES).find((wood) => wood.planks === 'minecraft:spruce_planks')).toEqual({
      planks: 'minecraft:spruce_planks',
      door: 'minecraft:spruce_door',
      stairs: 'minecraft:spruce_stairs',
      slab: 'minecraft:spruce_slab',
      log: 'minecraft:spruce_log',
    });
  });

  it('gives the right shape in one block when there are no colours', () => {
    const plan = house({ windows: [{ count: 1 }], doors: [{ side: 'front' }] });
    const coloured = build(plan);
    const bare = build(plan, NO_COLOURS);
    expect(bare.size).toEqual(coloured.size);
    expect(blockCount(bare.blocks)).toBe(blockCount(coloured.blocks));
    for (let i = 0; i < bare.blocks.length; i += 4) {
      expect(bare.blocks.subarray(i, i + 3)).toEqual(coloured.blocks.subarray(i, i + 3));
    }
    // The first family and the first wood by name.
    expect(nameAt(bare, 0, 1, 0)).toBe('minecraft:acacia_planks');
    expect(stateAt(bare, 3, 8, 0)).toBe(stairs('acacia', 'south'));
    expect(nameAt(bare, 3, 1, 4)).toBe('minecraft:acacia_door');
  });
});

describe('buildPlan: roofs', () => {
  it('places the stairs of a gable by the way the roof rises, a slab on the ridge', () => {
    const built = build(house());
    for (let x = 0; x < 7; x += 1) {
      expect(stateAt(built, x, 8, 0)).toBe(stairs('deepslate_tile', 'south'));
      expect(stateAt(built, x, 9, 1)).toBe(stairs('deepslate_tile', 'south'));
      expect(stateAt(built, x, 10, 2)).toBe(slab('deepslate_tile'));
      expect(stateAt(built, x, 9, 3)).toBe(stairs('deepslate_tile', 'north'));
      expect(stateAt(built, x, 8, 4)).toBe(stairs('deepslate_tile', 'north'));
    }
    // The end walls go up to the underside of the roof; the loft between them is empty.
    for (const x of [0, 6]) {
      expect(nameAt(built, x, 8, 1)).toBe('minecraft:quartz_block');
      expect(nameAt(built, x, 8, 2)).toBe('minecraft:quartz_block');
      expect(nameAt(built, x, 9, 2)).toBe('minecraft:quartz_block');
      expect(nameAt(built, x, 8, 3)).toBe('minecraft:quartz_block');
    }
    expect(stateAt(built, 3, 8, 2)).toBeUndefined();
    expect(stateAt(built, 3, 9, 2)).toBeUndefined();
  });

  it('turns the ridge with the plan', () => {
    const built = build(
      house({
        roof: { shape: 'gable', pitch: 45, overhang: 0, ridge: 'front_to_back', material: SLATE },
      }),
    );
    for (let z = 0; z < 5; z += 1) {
      expect(stateAt(built, 0, 8, z)).toBe(stairs('deepslate_tile', 'east'));
      expect(stateAt(built, 2, 10, z)).toBe(stairs('deepslate_tile', 'east'));
      expect(stateAt(built, 3, 11, z)).toBe(slab('deepslate_tile'));
      expect(stateAt(built, 6, 8, z)).toBe(stairs('deepslate_tile', 'west'));
    }
    expect(built.size).toEqual([7, 12, 5]);
  });

  it('caps an even ridge with stairs meeting, not with a slab', () => {
    const built = build(house({ footprint: { shape: 'rectangle', width: 7, depth: 6 } }));
    for (let x = 0; x < 7; x += 1) {
      expect(stateAt(built, x, 10, 2)).toBe(stairs('deepslate_tile', 'south'));
      expect(stateAt(built, x, 10, 3)).toBe(stairs('deepslate_tile', 'north'));
    }
    expect(countOf(built, (state) => state.includes('_slab'))).toBe(0);
  });

  it('turns the stairs of a hip at its corners as the game does', () => {
    const built = build(house({ roof: { shape: 'hip', pitch: 45, overhang: 0, material: SLATE } }));
    expect(stateAt(built, 0, 8, 0)).toBe(stairs('deepslate_tile', 'south', 'outer_left'));
    expect(stateAt(built, 6, 8, 0)).toBe(stairs('deepslate_tile', 'south', 'outer_right'));
    expect(stateAt(built, 0, 8, 4)).toBe(stairs('deepslate_tile', 'north', 'outer_right'));
    expect(stateAt(built, 6, 8, 4)).toBe(stairs('deepslate_tile', 'north', 'outer_left'));
    expect(stateAt(built, 3, 8, 0)).toBe(stairs('deepslate_tile', 'south'));
    expect(stateAt(built, 0, 8, 2)).toBe(stairs('deepslate_tile', 'east'));
    expect(stateAt(built, 6, 8, 2)).toBe(stairs('deepslate_tile', 'west'));
    expect(stateAt(built, 1, 9, 1)).toBe(stairs('deepslate_tile', 'south', 'outer_left'));
    for (const x of [2, 3, 4]) expect(stateAt(built, x, 10, 2)).toBe(slab('deepslate_tile'));
    // A hip has no end walls above the eaves.
    expect(countOf(built, (state) => state === 'minecraft:quartz_block')).toBe(
      countOf(build(house({ roof: { shape: 'flat', material: SLATE } })), (state) =>
        state.startsWith('minecraft:quartz_block'),
      ),
    );
  });

  it('turns the stairs of a valley inwards and caps where two ridges meet', () => {
    const built = build(
      house({
        footprint: {
          shape: 'l',
          width: 9,
          depth: 9,
          cutWidth: 4,
          cutDepth: 4,
          cutCorner: 'front_right',
        },
        floors: 1,
        roof: { shape: 'hip', pitch: 45, overhang: 0, material: SLATE },
      }),
    );
    expect(stateAt(built, 4, 4, 4)).toBe(stairs('deepslate_tile', 'north', 'inner_left'));
    expect(stateAt(built, 3, 5, 3)).toBe(stairs('deepslate_tile', 'north', 'inner_left'));
    expect(stateAt(built, 2, 6, 2)).toBe(slab('deepslate_tile'));
    expect(stateAt(built, 5, 6, 2)).toBe(slab('deepslate_tile'));
    expect(stateAt(built, 2, 6, 5)).toBe(slab('deepslate_tile'));
  });

  it('closes the roof: from above no column of the outline is open', () => {
    const shapes = [
      'flat',
      'gable',
      'hip',
      'shed',
      'gambrel',
      'mansard',
      'pyramid',
      'cone',
      'dome',
      'spire',
    ] as const;
    const footprints: PlanMass['footprint'][] = [
      { shape: 'rectangle', width: 9, depth: 6 },
      { shape: 'circle', diameter: 9 },
      { shape: 't', width: 11, depth: 9, barDepth: 4, stemWidth: 5 },
    ];
    for (const footprint of footprints) {
      for (const shape of shapes) {
        for (const pitch of [20, 40, 60]) {
          const built = build(
            house({ footprint, floors: 1, roof: { shape, pitch, overhang: 0, material: SLATE } }),
          );
          const label = `${footprint.shape} ${shape} ${pitch}`;
          // Every column that has a floor or a wall has roof above the walls' top row.
          for (let z = 0; z < built.size[2]; z += 1) {
            for (let x = 0; x < built.size[0]; x += 1) {
              if (stateAt(built, x, 0, z) === undefined) continue;
              expect(topOf(built, x, z), `${label} at ${x}, ${z}`).toBeGreaterThanOrEqual(4);
            }
          }
          // And no step of the roof leaves a slit: a column's blocks reach down to where the
          // lowest column beside it stops.
          for (let z = 0; z < built.size[2]; z += 1) {
            for (let x = 0; x < built.size[0]; x += 1) {
              const top = topOf(built, x, z);
              if (top < 4) continue;
              let from = top;
              while (stateAt(built, x, from - 1, z) !== undefined) from -= 1;
              for (const [dx, dz] of [
                [1, 0],
                [-1, 0],
                [0, 1],
                [0, -1],
              ] as const) {
                const beside = topOf(built, x + dx, z + dz);
                if (beside < 3) continue;
                // A slab closes only the lower half of the side it shares.
                const half = stateAt(built, x + dx, beside, z + dz)?.includes('_slab') === true;
                expect(
                  from,
                  `${label}: ${x}, ${z} beside ${x + dx}, ${z + dz}`,
                ).toBeLessThanOrEqual(half ? beside : beside + 1);
              }
            }
          }
        }
      }
    }
  });

  it('gives every roof shape its own blocks', () => {
    const on = (footprint: PlanMass['footprint'], shape: PlanMass['roof']['shape']): string =>
      fingerprint(build(house({ footprint, roof: { shape, material: SLATE } })));
    const rectangle: PlanMass['footprint'] = { shape: 'rectangle', width: 11, depth: 8 };
    const circle: PlanMass['footprint'] = { shape: 'circle', diameter: 9 };
    const shapes = ['flat', 'gable', 'hip', 'shed', 'gambrel', 'mansard', 'dome', 'spire'] as const;
    expect(new Set(shapes.map((shape) => on(rectangle, shape))).size).toBe(8);
    // A pyramid is a hip: one peak on a square, a short ridge on any other outline.
    expect(on(rectangle, 'pyramid')).toBe(on(rectangle, 'hip'));
    // A cone is round on a round outline and follows any other in rings, as a pyramid does.
    expect(on(rectangle, 'cone')).toBe(on(rectangle, 'pyramid'));
    expect(on(circle, 'cone')).not.toBe(on(circle, 'pyramid'));
    expect(new Set([...shapes, 'cone' as const].map((shape) => on(circle, shape))).size).toBe(9);
  });

  it('steps a shallow roof by half blocks, with slabs', () => {
    const built = build(
      house({ roof: { shape: 'gable', pitch: 25, overhang: 0, material: SLATE } }),
    );
    expect(built.palette.filter((state) => state.includes('_stairs'))).toEqual([]);
    expect(stateAt(built, 3, 8, 0)).toBe(slab('deepslate_tile'));
    expect(stateAt(built, 3, 8, 1)).toBe('minecraft:deepslate_tiles');
    expect(stateAt(built, 3, 9, 2)).toBe(slab('deepslate_tile'));
    expect(built.size[1]).toBe(10);
  });

  it('hangs the eaves a block past the walls by default, not on an outline under 5 across', () => {
    const roof = { shape: 'gable', pitch: 45, material: SLATE } as const;
    const wide = build(house({ footprint: { shape: 'rectangle', width: 7, depth: 5 }, roof }));
    expect([wide.size[0], wide.size[2]]).toEqual([9, 7]);
    // The eave hangs a block below the walls' top.
    expect(stateAt(wide, 4, 7, 0)).toBe(stairs('deepslate_tile', 'south'));
    const narrow = build(house({ footprint: { shape: 'rectangle', width: 7, depth: 4 }, roof }));
    expect([narrow.size[0], narrow.size[2]]).toEqual([7, 4]);
    const asked = build(
      house({
        footprint: { shape: 'rectangle', width: 7, depth: 4 },
        roof: { ...roof, overhang: 1 },
      }),
    );
    expect([asked.size[0], asked.size[2]]).toEqual([9, 6]);
    const none = build(
      house({
        footprint: { shape: 'rectangle', width: 7, depth: 5 },
        roof: { ...roof, overhang: 0 },
      }),
    );
    expect([none.size[0], none.size[2]]).toEqual([7, 5]);
    const flat = build(house({ roof: { shape: 'flat', material: SLATE } }));
    expect([flat.size[0], flat.size[2]]).toEqual([7, 5]);
  });

  it('makes a spire two and a half times as tall as its outline is wide, at most 24', () => {
    const spire = (width: number): number =>
      build(
        house({
          footprint: { shape: 'rectangle', width, depth: width + 2 },
          floors: 1,
          roof: { shape: 'spire', overhang: 0, material: SLATE },
        }),
      ).size[1] - 4;
    expect(spire(4)).toBe(10);
    expect(spire(6)).toBe(15);
    expect(spire(9)).toBe(23);
    expect(spire(12)).toBe(24);
    const round = build(
      house({
        footprint: { shape: 'circle', diameter: 7 },
        floors: 1,
        roof: { shape: 'spire', overhang: 0, material: SLATE },
      }),
    );
    expect(round.size[1] - 4).toBe(18);
  });

  it('puts a low wall round a flat roof, and battlements on it', () => {
    const flat = build(house({ roof: { shape: 'flat', material: SLATE } }));
    expect(flat.size[1]).toBe(9);
    expect(nameAt(flat, 0, 8, 0)).toBe('minecraft:deepslate_tiles');
    const walled = build(house({ roof: { shape: 'flat', parapet: 2, material: SLATE } }));
    expect(walled.size[1]).toBe(11);
    for (const y of [8, 9, 10]) expect(nameAt(walled, 0, y, 0)).toBe('minecraft:quartz_block');
    expect(nameAt(walled, 3, 8, 2)).toBe('minecraft:deepslate_tiles');
    expect(stateAt(walled, 3, 9, 2)).toBeUndefined();
    const keep = build(
      house({ roof: { shape: 'flat', material: SLATE }, extras: { battlements: true } }),
    );
    expect(keep.size[1]).toBe(11);
    expect(nameAt(keep, 0, 10, 0)).toBe('minecraft:quartz_block');
    expect(stateAt(keep, 1, 10, 0)).toBeUndefined();
    expect(nameAt(keep, 2, 10, 0)).toBe('minecraft:quartz_block');
    expect(nameAt(keep, 1, 9, 0)).toBe('minecraft:quartz_block');
  });
});

describe('buildPlan: parts together', () => {
  const tower: PlanMass = {
    at: { x: 2, y: 6, z: 2 },
    footprint: { shape: 'rectangle', width: 5, depth: 5 },
    floors: 1,
    walls: { colour: '#8e2121' },
    roof: { shape: 'pyramid', pitch: 45, overhang: 0, material: SLATE },
  };
  const hall = (roof: PlanMass['roof']): BuildingPlan =>
    house({ footprint: { shape: 'rectangle', width: 9, depth: 9 }, floors: 1, roof }, [tower]);

  it('cuts the roof of a part flat under a part standing on it: the skirt roof', () => {
    const built = build(hall({ shape: 'hip', pitch: 45, overhang: 1, material: SLATE }));
    // The lower roof, box grown by its overhang: eaves at 3, then 4 and 5 round the upper part.
    expect(stateAt(built, 0, 3, 5)).toBe(stairs('deepslate_tile', 'east'));
    expect(stateAt(built, 1, 4, 5)).toBe(stairs('deepslate_tile', 'east'));
    expect(stateAt(built, 2, 5, 5)).toBe(stairs('deepslate_tile', 'east'));
    // Under the upper part the roof is flat, right below its floor.
    for (let z = 3; z <= 7; z += 1) {
      for (let x = 3; x <= 7; x += 1) {
        expect(stateAt(built, x, 5, z)).toBe('minecraft:deepslate_tiles');
        expect(nameAt(built, x, 6, z)).not.toBe('minecraft:deepslate_tiles');
      }
    }
    // The upper part stands whole: its floor, its walls, its own roof.
    expect(nameAt(built, 3, 6, 3)).toBe('minecraft:red_concrete');
    expect(nameAt(built, 5, 6, 5)).toBe('minecraft:mangrove_planks');
    expect(nameAt(built, 3, 9, 3)).toBe('minecraft:red_concrete');
    expect(stateAt(built, 5, 8, 5)).toBeUndefined();
    expect(stateAt(built, 5, 12, 5)).toBe(slab('deepslate_tile'));
    // Without the upper part the lower roof goes on up to its peak.
    const alone = build(
      house({
        footprint: { shape: 'rectangle', width: 9, depth: 9 },
        floors: 1,
        roof: { shape: 'hip', pitch: 45, overhang: 1, material: SLATE },
      }),
    );
    expect(alone.size[1]).toBe(9);
    expect(stateAt(alone, 5, 8, 5)).toBe(slab('deepslate_tile'));
  });

  it('never lets a steep lower roof pass the floor of the part standing on it', () => {
    const built = build(hall({ shape: 'hip', pitch: 70, overhang: 0, material: SLATE }));
    for (let i = 0; i < built.blocks.length; i += 4) {
      const state = built.palette[built.blocks[i + 3] as number] as string;
      if (!state.includes('deepslate_tile')) continue;
      const [x, y, z] = built.blocks.subarray(i, i + 3) as unknown as [number, number, number];
      const underTower = x >= 2 && x <= 6 && z >= 2 && z <= 6;
      if (y < 10) expect(y, `${x}, ${z}`).toBeLessThanOrEqual(5);
      if (underTower && y < 10) expect(y).toBe(5);
    }
  });

  it('joins parts that overlap into one space, each keeping its own walls outside', () => {
    const wing: PlanMass = {
      at: { x: 4, y: 0, z: 3 },
      footprint: { shape: 'rectangle', width: 6, depth: 6 },
      floors: 2,
      walls: { colour: '#8e2121' },
      roof: { shape: 'flat', material: SLATE },
    };
    const built = build(house({ roof: { shape: 'flat', material: SLATE } }, [wing]));
    // Where the wing's wall runs through the house's space there is no wall, and the other way.
    expect(stateAt(built, 4, 1, 3)).toBeUndefined();
    expect(stateAt(built, 5, 2, 3)).toBeUndefined();
    expect(stateAt(built, 6, 1, 4)).toBeUndefined();
    expect(stateAt(built, 5, 1, 3)).toBeUndefined();
    // Each part has its ladder, the wing's against its own wall where the two parts meet.
    expect(stateAt(built, 1, 1, 1)).toBe('minecraft:ladder[facing=south,waterlogged=false]');
    expect(stateAt(built, 5, 1, 4)).toBe('minecraft:ladder[facing=east,waterlogged=false]');
    // Outside the other part each wall stands.
    expect(nameAt(built, 9, 1, 5)).toBe('minecraft:red_concrete');
    expect(nameAt(built, 4, 1, 8)).toBe('minecraft:red_concrete');
    expect(nameAt(built, 0, 1, 2)).toBe('minecraft:quartz_block');
    expect(nameAt(built, 4, 1, 5)).toBe('minecraft:red_concrete');
    expect(nameAt(built, 6, 1, 2)).toBe('minecraft:quartz_block');
  });

  it('stands parts side by side by their places', () => {
    const second: PlanMass = {
      at: { x: 7, y: 0, z: 0 },
      footprint: { shape: 'rectangle', width: 7, depth: 5 },
      floors: 2,
      walls: { colour: '#8e2121' },
      roof: { shape: 'gable', pitch: 45, overhang: 0, material: SLATE },
    };
    const built = build(house({}, [second]));
    expect(built.size).toEqual([14, 11, 5]);
    expect(nameAt(built, 6, 1, 2)).toBe('minecraft:quartz_block');
    expect(nameAt(built, 7, 1, 2)).toBe('minecraft:red_concrete');
    // A place below zero only moves the box: the building is cut to its blocks.
    const moved = build(house({ at: { x: -20, y: 0, z: -30 } }));
    expect(fingerprint(moved)).toBe(fingerprint(build(house())));
  });
});

describe('buildPlan: extras', () => {
  it('runs a chimney from the ground through the roof', () => {
    const built = build(house({ extras: { chimneys: [{ x: 5, z: 1, above: 2 }] } }));
    for (let y = 0; y <= 11; y += 1) expect(nameAt(built, 5, y, 1)).toBe('minecraft:bricks');
    expect(stateAt(built, 5, 12, 1)).toBeUndefined();
    expect(built.size[1]).toBe(12);
    const stone = build(
      house({
        extras: {
          chimneys: [{ x: 5, z: 1, above: 1, material: { block: 'minecraft:cobblestone' } }],
        },
      }),
    );
    expect(nameAt(stone, 5, 10, 1)).toBe('minecraft:cobblestone');
    expect(stateAt(stone, 5, 11, 1)).toBeUndefined();
    // The ladder keeps clear of a chimney in its corner.
    const corner = build(house({ extras: { chimneys: [{ x: 1, z: 1, above: 1 }] } }));
    expect(nameAt(corner, 1, 2, 1)).toBe('minecraft:bricks');
    expect(countOf(corner, (state) => state.startsWith('minecraft:ladder'))).toBe(4);
  });

  it('builds a porch: a raised floor, a deck, posts, a roof and stairs down to the ground', () => {
    const built = build(
      house({
        doors: [{ side: 'front' }],
        extras: { porch: { side: 'front', width: 3, depth: 2, steps: 2 } },
      }),
    );
    // The ground floor is two blocks up on a foundation of the walls' block.
    expect(built.size).toEqual([7, 13, 10]);
    expect(nameAt(built, 3, 0, 2)).toBe('minecraft:quartz_block');
    expect(nameAt(built, 3, 1, 2)).toBe('minecraft:quartz_block');
    expect(nameAt(built, 3, 2, 2)).toBe('minecraft:cherry_planks');
    expect(nameAt(built, 3, 3, 4)).toBe('minecraft:cherry_door');
    // The deck before the door, level with the floor, three wide and two deep.
    for (const x of [2, 3, 4]) {
      for (const z of [5, 6]) {
        for (const y of [0, 1, 2]) expect(nameAt(built, x, y, z)).toBe('minecraft:cherry_planks');
        expect(stateAt(built, x, 6, z)).toBe(slab('deepslate_tile'));
      }
    }
    for (const y of [3, 4, 5]) {
      expect(stateAt(built, 2, y, 6)).toBe('minecraft:cherry_log[axis=y]');
      expect(stateAt(built, 4, y, 6)).toBe('minecraft:cherry_log[axis=y]');
      expect(stateAt(built, 3, y, 6)).toBeUndefined();
    }
    // Three steps down to the ground, rising towards the door.
    expect(stateAt(built, 3, 2, 7)).toBe(stairs('cherry', 'north'));
    expect(stateAt(built, 3, 1, 8)).toBe(stairs('cherry', 'north'));
    expect(stateAt(built, 3, 0, 9)).toBe(stairs('cherry', 'north'));
    expect(nameAt(built, 3, 0, 8)).toBe('minecraft:cherry_planks');
    expect(stateAt(built, 3, 1, 9)).toBeUndefined();
    const open = build(
      house({
        doors: [{ side: 'front' }],
        extras: { porch: { side: 'front', width: 3, depth: 2, steps: 2, roofed: false } },
      }),
    );
    expect(countOf(open, (state) => state.includes('_log'))).toBe(0);
    expect(stateAt(open, 3, 6, 5)).toBeUndefined();
  });

  it('hangs four sails on the side the plan names', () => {
    const mill: Partial<PlanMass> = {
      footprint: { shape: 'circle', diameter: 7 },
      floors: 4,
      walls: { colour: '#8e2121' },
      roof: { shape: 'cone', overhang: 0, material: SLATE },
    };
    const bare = build(house(mill));
    const front = build(house({ ...mill, extras: { sails: { length: 6, face: 'front' } } }));
    // A hub two blocks before the wall, four arms of six of the walls' wood, white cloth along
    // each from the third block.
    const cloth = (blocks: CopiedBlocks): number =>
      countOf(blocks, (state) => state === 'minecraft:quartz_block');
    expect(cloth(bare)).toBe(0);
    expect(cloth(front)).toBe(32);
    expect(blockCount(front.blocks) - blockCount(bare.blocks)).toBe(2 + 24 + 32);
    expect(front.size).toEqual([13, 21, 9]);
    const hub = [6, 14, 8] as const;
    expect(nameAt(front, ...hub)).toBe('minecraft:mangrove_planks');
    expect(nameAt(front, 6, 14, 7)).toBe('minecraft:mangrove_planks');
    for (let i = 1; i <= 6; i += 1) {
      expect(nameAt(front, 6 + i, 14 + i, 8)).toBe('minecraft:mangrove_planks');
      expect(nameAt(front, 6 - i, 14 - i, 8)).toBe('minecraft:mangrove_planks');
      expect(nameAt(front, 6 - i, 14 + i, 8)).toBe('minecraft:mangrove_planks');
    }
    expect(nameAt(front, 9, 16, 8)).toBe('minecraft:quartz_block');
    expect(nameAt(front, 8, 17, 8)).toBe('minecraft:quartz_block');
    const left = build(house({ ...mill, extras: { sails: { length: 6, face: 'left' } } }));
    expect(left.size).toEqual([9, 21, 13]);
    expect(cloth(left)).toBe(32);
    const long = build(house({ ...mill, extras: { sails: { length: 16, face: 'front' } } }));
    expect(cloth(long)).toBeGreaterThan(cloth(front));
  });
});

describe('buildPlan: limits', () => {
  it('stops one block past the limit, so the limits refuse the plan', () => {
    const block: PlanMass = {
      footprint: { shape: 'rectangle', width: 128, depth: 128 },
      floors: 60,
      floorHeight: 4,
      walls: WHITE,
      roof: { shape: 'flat', material: SLATE },
    };
    const plan: BuildingPlan = {
      version: 1,
      name: 'Too large',
      masses: [block, { ...block, at: { x: 128, y: 0, z: 0 } }],
    };
    expect(checkBuildingPlan(plan).ok).toBe(true);
    const started = performance.now();
    const built = buildPlan(plan, STATES, COLOURS, BUILDING_BLOCKS);
    const took = performance.now() - started;
    expect(blockCount(built.blocks)).toBe(BUILDING_LIMITS.blocks + 1);
    expect(checkLimits(built).map((refusal) => refusal.limit)).toEqual(['blocks']);
    console.log(
      `B1120 a plan past the limit: stopped at ${blockCount(built.blocks)} blocks in ${took.toFixed(0)} ms`,
    );
  });

  it('does not throw on a plan that was not checked', () => {
    const wild = {
      version: 1,
      name: 'Wild',
      masses: [
        {
          at: { x: 1e9, y: -5, z: Number.NaN },
          footprint: { shape: 'rectangle', width: 0, depth: -3 },
          floors: 0,
          floorHeight: 99,
          walls: {},
          roof: { shape: 'gable', pitch: 500, overhang: 40, material: { colour: 'red' } },
          windows: [{ count: 1e6, width: 0, floors: [0, 99] }],
          doors: [{ side: 'front', width: 9 }],
          extras: {
            chimneys: [{ x: 500, z: -1, above: 99 }],
            porch: { side: 'left', width: 0, depth: 0, steps: 99 },
            sails: { length: 99, face: 'back' },
          },
        },
        {
          footprint: { shape: 'polygon', corners: [] },
          floors: 1,
          walls: WHITE,
          roof: { shape: 'dome', material: SLATE },
        },
      ],
    } as unknown as BuildingPlan;
    expect(checkBuildingPlan(wild).ok).toBe(false);
    const built = buildPlan(wild, STATES, COLOURS, BUILDING_BLOCKS);
    expect(blockCount(built.blocks)).toBeGreaterThan(0);
    expect(checkLimits(built)).toEqual([]);
    expect(
      buildPlan({ version: 1, name: 'Empty', masses: [] }, STATES, COLOURS, BUILDING_BLOCKS),
    ).toMatchObject({
      size: [0, 0, 0],
      palette: [],
    });
  });
});
