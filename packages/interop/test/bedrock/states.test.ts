import { describe, expect, it } from 'vitest';
import {
  type Mcstructure,
  mcstructureIndex,
  readMcstructure,
  writeMcstructure,
} from '../../src/bedrock/mcstructure';
import { type BedrockNbtCompound, bedrockNbt } from '../../src/bedrock/nbt';
import {
  type BedrockStateTables,
  type BedrockTableState,
  bedrockBlockEntityFor,
  bedrockToJava,
  fullJavaState,
  javaToBedrock,
  javaToMcstructure,
  type McstructureJavaBlocks,
  mcstructureToJava,
  shortJavaState,
} from '../../src/bedrock/states';

const n = bedrockNbt;
const PALETTE_VERSION = 18_000_000;
const mc = (name: string): string => `minecraft:${name}`;

/** Every property of each block's default state: a made-up target in the facts' form. */
const DEFAULTS = new Map<string, string>([
  [mc('air'), mc('air')],
  [mc('stone'), mc('stone')],
  [
    mc('oak_stairs'),
    `${mc('oak_stairs')}[facing=north,half=bottom,shape=straight,waterlogged=false]`,
  ],
  [mc('red_banner'), `${mc('red_banner')}[rotation=0]`],
  [mc('white_banner'), `${mc('white_banner')}[rotation=0]`],
  [mc('black_banner'), `${mc('black_banner')}[rotation=0]`],
  [mc('red_bed'), `${mc('red_bed')}[facing=north,occupied=false,part=foot]`],
  [mc('black_bed'), `${mc('black_bed')}[facing=north,occupied=false,part=foot]`],
  [mc('chest'), `${mc('chest')}[facing=north,type=single,waterlogged=false]`],
  [mc('flower_pot'), mc('flower_pot')],
  [mc('potted_poppy'), mc('potted_poppy')],
  [mc('poppy'), mc('poppy')],
  [
    mc('oak_door'),
    `${mc('oak_door')}[facing=north,half=lower,hinge=left,open=false,powered=false]`,
  ],
]);

const row = (
  name: string,
  states: BedrockTableState['states'] = [],
  layer2?: BedrockTableState['layer2'],
): BedrockTableState => ({ name: mc(name), states, ...(layer2 === undefined ? {} : { layer2 }) });
const water = { name: mc('water'), states: [['liquid_depth', 'int', 0]] as const };
const stairs = (facing: number) => [
  ['minecraft:corner', 'string', 'none'] as const,
  ['upside_down_bit', 'byte', 0] as const,
  ['weirdo_direction', 'int', facing] as const,
];
const bed = (direction: number, head: number) => [
  ['direction', 'int', direction] as const,
  ['head_piece_bit', 'byte', head] as const,
  ['occupied_bit', 'byte', 0] as const,
];
const cardinal = (facing: string) => [['minecraft:cardinal_direction', 'string', facing] as const];
const door = [
  ['door_hinge_bit', 'byte', 0] as const,
  ['minecraft:cardinal_direction', 'string', 'east'] as const,
  ['open_bit', 'byte', 0] as const,
  ['upper_block_bit', 'byte', 0] as const,
];

/** Tables in the measured shape, the rows as the built-in targets' tables have them. */
const TABLES: BedrockStateTables = {
  toBedrock: {
    [mc('air')]: row('air'),
    [mc('stone')]: row('stone'),
    [mc('oak_stairs')]: row('oak_stairs', stairs(3)),
    [`${mc('oak_stairs')}[waterlogged=true]`]: row('oak_stairs', stairs(3), water),
    [`${mc('oak_stairs')}[facing=east]`]: row('oak_stairs', stairs(0)),
    [mc('red_banner')]: row('standing_banner', [['ground_sign_direction', 'int', 0]]),
    [`${mc('red_banner')}[rotation=4]`]: row('standing_banner', [
      ['ground_sign_direction', 'int', 4],
    ]),
    [`${mc('white_banner')}[rotation=4]`]: row('standing_banner', [
      ['ground_sign_direction', 'int', 4],
    ]),
    [mc('red_bed')]: row('bed', bed(2, 0)),
    [`${mc('red_bed')}[part=head]`]: row('bed', bed(2, 1)),
    [mc('chest')]: row('chest', cardinal('north')),
    [`${mc('chest')}[type=left]`]: row('chest', cardinal('north')),
    [`${mc('chest')}[type=right]`]: row('chest', cardinal('north')),
    [`${mc('chest')}[facing=east,type=left]`]: row('chest', cardinal('east')),
    [`${mc('chest')}[facing=east,type=right]`]: row('chest', cardinal('east')),
    [mc('flower_pot')]: row('flower_pot', [['update_bit', 'byte', 0]]),
    [mc('potted_poppy')]: row('flower_pot', [['update_bit', 'byte', 0]]),
    [mc('poppy')]: row('poppy'),
    [mc('oak_door')]: row('wooden_door', door),
    [`${mc('oak_door')}[powered=true]`]: row('wooden_door', door),
  },
  toJava: {
    [mc('air')]: mc('air'),
    [mc('stone')]: mc('stone'),
    [`${mc('oak_stairs')}[minecraft:corner=none,upside_down_bit=0,weirdo_direction=3]`]:
      mc('oak_stairs'),
    [`${mc('oak_stairs')}[minecraft:corner=none,upside_down_bit=0,weirdo_direction=3]+${mc('water')}[liquid_depth=0]`]: `${mc('oak_stairs')}[waterlogged=true]`,
    [`${mc('oak_stairs')}[minecraft:corner=none,upside_down_bit=0,weirdo_direction=0]`]: `${mc('oak_stairs')}[facing=east]`,
    [`${mc('standing_banner')}[ground_sign_direction=0]`]: mc('black_banner'),
    [`${mc('standing_banner')}[ground_sign_direction=4]`]: `${mc('black_banner')}[rotation=4]`,
    [`${mc('bed')}[direction=2,head_piece_bit=0,occupied_bit=0]`]: mc('black_bed'),
    [`${mc('bed')}[direction=2,head_piece_bit=1,occupied_bit=0]`]: `${mc('black_bed')}[part=head]`,
    [`${mc('chest')}[minecraft:cardinal_direction=north]`]: mc('chest'),
    [`${mc('chest')}[minecraft:cardinal_direction=east]`]: `${mc('chest')}[facing=east]`,
    [`${mc('flower_pot')}[update_bit=0]`]: mc('flower_pot'),
    [mc('poppy')]: mc('poppy'),
    [`${mc('wooden_door')}[door_hinge_bit=0,minecraft:cardinal_direction=east,open_bit=0,upper_block_bit=0]`]:
      mc('oak_door'),
  },
  blockEntityKinds: [
    {
      id: 'Banner',
      blocks: [mc('standing_banner'), mc('wall_banner')],
      fields: ['Base'],
      java: {
        [`${mc('standing_banner')}|0`]: mc('black_banner'),
        [`${mc('standing_banner')}|1`]: mc('red_banner'),
        [`${mc('standing_banner')}|15`]: mc('white_banner'),
      },
    },
    {
      id: 'Bed',
      blocks: [mc('bed')],
      fields: ['color'],
      java: { '*|0': mc('white_bed'), '*|14': mc('red_bed'), '*|15': mc('black_bed') },
    },
    {
      id: 'FlowerPot',
      blocks: [mc('flower_pot')],
      fields: ['PlantBlock.name'],
      java: { '*|': mc('flower_pot'), [`*|${mc('poppy')}`]: mc('potted_poppy') },
    },
  ],
};

function readBack(bytes: Uint8Array): Mcstructure {
  const result = readMcstructure(bytes);
  if (!result.ok) throw result.error;
  return result.value;
}

/** Java blocks by place, in the facts' form, for comparing. */
function byPlace(blocks: McstructureJavaBlocks): Map<string, string> {
  const out = new Map<string, string>();
  for (let i = 0; i < blocks.blocks.length; i += 4) {
    const state = blocks.palette[blocks.blocks[i + 3] as number] as string;
    out.set(
      `${blocks.blocks[i]} ${blocks.blocks[i + 1]} ${blocks.blocks[i + 2]}`,
      shortJavaState(state, DEFAULTS),
    );
  }
  return out;
}

/** A Java box from short states by place, the palette with every property. */
function javaBox(
  places: Record<string, string>,
  size: [number, number, number],
): McstructureJavaBlocks {
  const palette: string[] = [];
  const blocks: number[] = [];
  for (const [place, state] of Object.entries(places)) {
    const full = fullJavaState(state, DEFAULTS);
    let at = palette.indexOf(full);
    if (at < 0) at = palette.push(full) - 1;
    blocks.push(...place.split(' ').map(Number), at);
  }
  return { size, palette, blocks: Int32Array.from(blocks), blockEntities: [], entities: [] };
}

describe('the states between the editions', () => {
  it('turns a state from the facts form to every property and back', () => {
    const full = fullJavaState(`${mc('oak_stairs')}[facing=east]`, DEFAULTS);
    expect(full).toBe(
      `${mc('oak_stairs')}[facing=east,half=bottom,shape=straight,waterlogged=false]`,
    );
    expect(shortJavaState(full, DEFAULTS)).toBe(`${mc('oak_stairs')}[facing=east]`);
    expect(shortJavaState(fullJavaState(mc('stone'), DEFAULTS), DEFAULTS)).toBe(mc('stone'));
  });

  it('reads by the table, by the block entity, by the default, else names the block', () => {
    const banner = row('standing_banner', [['ground_sign_direction', 'int', 4]]);
    expect(bedrockToJava(banner, null, undefined, TABLES)).toEqual({
      state: `${mc('black_banner')}[rotation=4]`,
      via: 'table',
    });
    expect(
      bedrockToJava(banner, null, n.compound({ id: n.string('Banner'), Base: n.int(1) }), TABLES),
    ).toEqual({
      state: `${mc('red_banner')}[rotation=4]`,
      via: 'block-entity',
    });
    const pot = row('flower_pot', [['update_bit', 'byte', 0]]);
    const plant = n.compound({
      id: n.string('FlowerPot'),
      PlantBlock: n.compound({ name: n.string(mc('poppy')), states: n.compound({}) }),
    });
    expect(bedrockToJava(pot, null, plant, TABLES).state).toBe(mc('potted_poppy'));
    expect(bedrockToJava(pot, null, n.compound({ id: n.string('FlowerPot') }), TABLES).state).toBe(
      mc('flower_pot'),
    );
    // A state the table lacks (a newer game's): the block's default.
    expect(bedrockToJava(row('oak_stairs', stairs(7)), null, undefined, TABLES)).toEqual({
      state: mc('oak_stairs'),
      via: 'default',
    });
    // A block only Bedrock has: its own name, for Copy a building's rule to replace.
    expect(bedrockToJava(row('glowingobsidian'), null, undefined, TABLES)).toEqual({
      state: mc('glowingobsidian'),
      via: 'unknown',
    });
    // Water in the second layer.
    expect(bedrockToJava(row('oak_stairs', stairs(3)), water, undefined, TABLES).state).toBe(
      `${mc('oak_stairs')}[waterlogged=true]`,
    );
  });

  it('writes by the table, else the default state, else nothing', () => {
    expect(javaToBedrock(`${mc('oak_stairs')}[facing=east]`, TABLES)).toEqual({
      block: row('oak_stairs', stairs(0)),
      via: 'table',
    });
    expect(javaToBedrock(`${mc('oak_stairs')}[facing=up]`, TABLES)?.via).toBe('default');
    expect(javaToBedrock('mymod:lamp', TABLES)).toBeNull();
  });

  it('gives the block entity that carries a colour or a plant, with its types', () => {
    const banner = bedrockBlockEntityFor(mc('red_banner'), TABLES, PALETTE_VERSION);
    expect(banner).toEqual(n.compound({ id: n.string('Banner'), Base: n.int(1) }));
    expect(bedrockBlockEntityFor(mc('red_bed'), TABLES, PALETTE_VERSION)).toEqual(
      n.compound({ id: n.string('Bed'), color: n.byte(14) }),
    );
    expect(bedrockBlockEntityFor(mc('potted_poppy'), TABLES, PALETTE_VERSION)).toEqual(
      n.compound({
        id: n.string('FlowerPot'),
        PlantBlock: n.compound({
          name: n.string(mc('poppy')),
          states: n.compound({}),
          version: n.int(PALETTE_VERSION),
        }),
      }),
    );
    expect(bedrockBlockEntityFor(mc('flower_pot'), TABLES, PALETTE_VERSION)).toEqual(
      n.compound({ id: n.string('FlowerPot') }),
    );
    expect(bedrockBlockEntityFor(mc('stone'), TABLES, PALETTE_VERSION)).toBeUndefined();
  });
});

describe('a building through .mcstructure and back', () => {
  const SIZE: [number, number, number] = [6, 2, 3];
  const BUILDING: Record<string, string> = {
    '0 0 0': mc('stone'),
    '1 0 0': `${mc('oak_stairs')}[facing=east]`,
    '2 0 0': `${mc('oak_stairs')}[waterlogged=true]`,
    '3 0 0': `${mc('red_banner')}[rotation=4]`,
    '4 0 0': `${mc('white_banner')}[rotation=4]`,
    '0 0 1': mc('red_bed'),
    '0 0 2': `${mc('red_bed')}[part=head]`,
    // A double chest facing north: its left half has the other a step east.
    '2 0 2': `${mc('chest')}[type=left]`,
    '3 0 2': `${mc('chest')}[type=right]`,
    // One facing east: its left half has the other a step south.
    '5 0 1': `${mc('chest')}[facing=east,type=left]`,
    '5 0 2': `${mc('chest')}[facing=east,type=right]`,
    '1 1 1': mc('potted_poppy'),
    '2 1 1': mc('flower_pot'),
    '3 1 1': mc('chest'),
    '4 1 1': `${mc('oak_door')}[powered=true]`,
    '5 1 1': 'mymod:lamp',
  };

  it('comes back equal except for the named replacements', () => {
    const box = javaBox(BUILDING, SIZE);
    box.blockEntities.push({ pos: [3, 1, 1], nbt: new Uint8Array([10, 0, 0, 0]) });
    const written = javaToMcstructure(box, {
      tables: TABLES,
      defaults: DEFAULTS,
      paletteVersion: PALETTE_VERSION,
    });
    expect(written.changes).toEqual([
      { from: "block entities' contents", to: '', count: 1, why: 'block-entity-contents' },
      {
        from: `${mc('oak_door')}[powered=true]`,
        to: mc('oak_door'),
        count: 1,
        why: 'comes-back-as',
      },
      { from: 'mymod:lamp', to: '', count: 1, why: 'unknown-block' },
    ]);
    const bytes = writeMcstructure(written.structure, { paletteVersion: PALETTE_VERSION });
    const read = mcstructureToJava(readBack(bytes), { tables: TABLES, defaults: DEFAULTS });
    expect(read.changes).toEqual([]);
    const expected = new Map(Object.entries(BUILDING));
    expected.set('4 1 1', mc('oak_door'));
    expected.delete('5 1 1');
    expect(byPlace(read.blocks)).toEqual(expected);
  });

  it('fills the box with air, keeps water in the second layer and pairs the chests', () => {
    const { structure } = javaToMcstructure(javaBox(BUILDING, SIZE), {
      tables: TABLES,
      defaults: DEFAULTS,
      paletteVersion: PALETTE_VERSION,
    });
    const at = (x: number, y: number, z: number) => mcstructureIndex(SIZE, x, y, z);
    const nameAt = (x: number, y: number, z: number, layer: 0 | 1 = 0) =>
      structure.palette[structure.layers[layer][at(x, y, z)] as number]?.name;
    expect(nameAt(0, 1, 0)).toBe(mc('air'));
    expect(nameAt(2, 0, 0, 1)).toBe(mc('water'));
    expect(structure.layers[1][at(1, 0, 0)]).toBe(-1);
    const chest = (x: number, y: number, z: number) =>
      structure.blockEntities.get(at(x, y, z)) as BedrockNbtCompound;
    expect(chest(2, 0, 2).v).toMatchObject({
      id: { t: 8, v: 'Chest' },
      pairx: { t: 3, v: 3 },
      pairz: { t: 3, v: 2 },
      pairlead: { t: 1, v: 0 },
    });
    expect(chest(3, 0, 2).v).toMatchObject({ pairx: { t: 3, v: 2 }, pairlead: { t: 1, v: 1 } });
    expect(chest(5, 0, 1).v).toMatchObject({ pairx: { t: 3, v: 5 }, pairz: { t: 3, v: 2 } });
    expect(structure.blockEntities.get(at(3, 1, 1))).toBeUndefined();
    expect(chest(0, 0, 1).v).toMatchObject({ id: { t: 8, v: 'Bed' }, color: { t: 1, v: 14 } });
  });

  it('reads a structure from Bedrock: a white banner, a pot, a pair, and names what it drops', () => {
    const size: [number, number, number] = [3, 1, 2];
    const count = size[0] * size[1] * size[2];
    const at = (x: number, z: number) => mcstructureIndex(size, x, 0, z);
    const structure: Mcstructure = {
      formatVersion: 1,
      size,
      origin: [40, 70, 40],
      palette: [
        { name: mc('standing_banner'), states: [['ground_sign_direction', 'int', 0]] },
        { name: mc('flower_pot'), states: [['update_bit', 'byte', 0]] },
        { name: mc('chest'), states: [['minecraft:cardinal_direction', 'string', 'east']] },
        { name: mc('glowingobsidian'), states: [] },
        { name: mc('oak_stairs'), states: stairs(7).map((state) => [...state]) as never },
      ],
      layers: [Int32Array.from([0, 1, 2, 2, 3, 4]), new Int32Array(count).fill(-1)],
      blockEntities: new Map([
        [at(0, 0), n.compound({ id: n.string('Banner'), Base: n.int(15) })],
        [
          at(0, 1),
          n.compound({
            id: n.string('FlowerPot'),
            PlantBlock: n.compound({ name: n.string(mc('poppy')) }),
          }),
        ],
        // World places, from the origin: the chests at x 41, z 40 and 41.
        [
          at(1, 0),
          n.compound({
            id: n.string('Chest'),
            x: n.int(41),
            z: n.int(40),
            pairx: n.int(41),
            pairz: n.int(41),
            pairlead: n.byte(1),
            Items: n.list(10, []),
          }),
        ],
        [
          at(1, 1),
          n.compound({
            id: n.string('Chest'),
            x: n.int(41),
            z: n.int(41),
            pairx: n.int(41),
            pairz: n.int(40),
          }),
        ],
      ]),
      entities: [n.compound({ identifier: n.string(mc('painting')) })],
    };
    const read = mcstructureToJava(structure, { tables: TABLES, defaults: DEFAULTS });
    expect(byPlace(read.blocks)).toEqual(
      new Map([
        ['0 0 0', mc('white_banner')],
        ['1 0 0', `${mc('chest')}[facing=east,type=left]`],
        ['0 0 1', mc('potted_poppy')],
        ['1 0 1', `${mc('chest')}[facing=east,type=right]`],
        ['2 0 0', mc('glowingobsidian')],
        ['2 0 1', mc('oak_stairs')],
      ]),
    );
    expect(read.changes).toEqual([
      { from: `${mc('chest')}'s contents`, to: '', count: 1, why: 'block-entity-contents' },
      { from: mc('glowingobsidian'), to: mc('glowingobsidian'), count: 1, why: 'unknown-block' },
      {
        from: `${mc('oak_stairs')}[minecraft:corner=none,upside_down_bit=0,weirdo_direction=7]`,
        to: mc('oak_stairs'),
        count: 1,
        why: 'default-state',
      },
      { from: mc('painting'), to: '', count: 1, why: 'entity-left-out' },
    ]);
  });
  it('keeps the Bedrock states of a state the table lacks, when asked, for a later check', () => {
    const structure: Mcstructure = {
      formatVersion: 1,
      size: [1, 1, 1],
      origin: [0, 0, 0],
      palette: [{ name: mc('oak_stairs'), states: [['weirdo_direction', 'int', 7]] }],
      layers: [Int32Array.of(0), Int32Array.of(-1)],
      blockEntities: new Map(),
      entities: [],
    };
    const kept = mcstructureToJava(structure, {
      tables: TABLES,
      defaults: DEFAULTS,
      keepUnknownStates: true,
    });
    expect(kept.blocks.palette).toEqual([`${mc('oak_stairs')}[weirdo_direction=7]`]);
    expect(kept.changes.map((change) => change.why)).toEqual(['default-state']);
    const plain = mcstructureToJava(structure, { tables: TABLES, defaults: DEFAULTS });
    expect(plain.blocks.palette).toEqual([DEFAULTS.get(mc('oak_stairs'))]);
  });
});
