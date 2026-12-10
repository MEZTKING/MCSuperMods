import { inflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { parseArgs, perTarget } from './cli.ts';
import { deflatedBase64, factsModule, packFacts, snbtMembers } from './encode.ts';
import { caseProbes, pairProbes } from './legacy.ts';
import { type Measured, renamesOf } from './measure.ts';
import { compound, int, list, readNbt, string, toSnbt, writeNbt } from './nbt.ts';
import { buildRegion, chunkInRegion, regionFileName } from './region.ts';
import { type BlockList, formatState, parseState, TargetStates } from './states.ts';

const BLOCKS: BlockList = {
  air: [{}, {}],
  stone: [{}, {}],
  lamp: [{ lit: ['true', 'false'] }, { lit: 'false' }],
  slab: [
    { type: ['top', 'bottom'], wet: ['true', 'false'] },
    { type: 'bottom', wet: 'false' },
  ],
};

describe('states', () => {
  it('parses and formats a state with sorted properties', () => {
    expect(parseState('minecraft:slab[wet=true,type=top]')).toEqual({
      name: 'minecraft:slab',
      properties: { wet: 'true', type: 'top' },
    });
    expect(formatState('minecraft:slab', { wet: 'true', type: 'top' })).toBe(
      'minecraft:slab[type=top,wet=true]',
    );
    expect(formatState('minecraft:stone', {})).toBe('minecraft:stone');
  });

  it('leaves defaults out, fills them in, and refuses what the target does not have', () => {
    const states = new TargetStates(BLOCKS);
    expect(states.minimal('minecraft:slab', { type: 'bottom', wet: 'true' })).toBe(
      'minecraft:slab[wet=true]',
    );
    expect(states.full('minecraft:slab[wet=true]')).toBe('minecraft:slab[type=bottom,wet=true]');
    expect(states.full('minecraft:stone')).toBe('minecraft:stone');
    expect(() => states.minimal('minecraft:glass', {})).toThrow(/no block/);
    expect(() => states.minimal('minecraft:lamp', { lit: 'maybe' })).toThrow(/lit=maybe/);
  });
});

describe('nbt and regions', () => {
  it('writes a compound that reads back the same, keys sorted in SNBT', () => {
    const tag = compound({ b: int(2), a: list([string('x'), string('y')]) });
    const back = readNbt(writeNbt(tag));
    expect(toSnbt(back)).toBe('{a:["x","y"],b:2}');
  });

  it('puts a chunk where the region header says, with no time in the bytes', () => {
    const root = compound({ xPos: int(33), zPos: int(-1) });
    const region = buildRegion([{ cx: 33, cz: -1, root }]);
    expect(regionFileName(33, -1)).toBe('r.1.-1.mca');
    expect(region.length % 4096).toBe(0);
    expect(region.subarray(4096, 8192).every((byte) => byte === 0)).toBe(true);
    const found = chunkInRegion(region, 33, -1);
    expect(found === null ? null : toSnbt(found)).toBe('{xPos:33,zPos:-1}');
    expect(chunkInRegion(region, 34, -1)).toBeNull();
    expect(Buffer.from(buildRegion([{ cx: 33, cz: -1, root }])).equals(Buffer.from(region))).toBe(
      true,
    );
    expect(() =>
      buildRegion([
        { cx: 33, cz: -1, root },
        { cx: 0, cz: 0, root },
      ]),
    ).toThrow(/is not in r\.1\.-1\.mca/);
  });
});

describe('the probes', () => {
  it('asks about every id and data pair once', () => {
    const probes = pairProbes();
    expect(probes).toHaveLength(4096);
    expect(new Set(probes.map((probe) => probe.key)).size).toBe(4096);
    expect(probes[84 * 16 + 1]).toMatchObject({ key: '84:1', blocks: [{ id: 84, data: 1 }] });
  });

  it('asks about beds, skulls, banners, notes and pots', () => {
    const keys = caseProbes(['minecraft:cactus']).map((probe) => probe.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys.filter((key) => key.startsWith('bed:'))).toHaveLength(16);
    expect(keys.filter((key) => key.startsWith('skull:'))).toHaveLength(120);
    expect(keys.filter((key) => key.startsWith('banner:'))).toHaveLength(32);
    expect(keys.filter((key) => key.startsWith('note:'))).toHaveLength(50);
    expect(keys.filter((key) => key.startsWith('pot:minecraft:cactus:'))).toHaveLength(16);
  });
});

describe('renamesOf', () => {
  it('keeps the last data version at which a name had its old meaning', () => {
    expect(
      renamesOf([
        [100, 'minecraft:path', 'minecraft:new_path'],
        [200, 'minecraft:path', 'minecraft:new_path[x=1]'],
        [300, 'minecraft:path', 'minecraft:path'],
        [200, 'minecraft:stone', 'minecraft:stone'],
        [200, 'minecraft:gone', 'minecraft:air'],
      ]),
    ).toEqual([
      { from: 'minecraft:gone', to: null, lastDataVersion: 200 },
      { from: 'minecraft:path', to: 'minecraft:new_path', lastDataVersion: 200 },
    ]);
  });

  it('refuses a name the game takes for two different blocks', () => {
    expect(() =>
      renamesOf([
        [100, 'minecraft:path', 'minecraft:a'],
        [200, 'minecraft:path', 'minecraft:b'],
      ]),
    ).toThrow(/one rename cannot say both/);
  });
});

function measured(): Measured {
  const legacyTable = new Array<string>(4096).fill('minecraft:air');
  legacyTable[16] = 'minecraft:stone';
  legacyTable[17] = 'minecraft:lamp[lit=true]';
  return {
    legacyTable,
    cases: {
      'note:0:0': 'minecraft:lamp',
      'pot:minecraft:cactus:0': 'minecraft:slab[wet=true]',
      'pot:minecraft:cactus:1': 'minecraft:flower_pot',
    },
    namedStates: [
      ['minecraft:old[half=top,wet=true]', 'minecraft:slab[type=top,wet=true]'],
      ['minecraft:old[half=bottom,wet=true]', 'minecraft:slab[wet=true]'],
      ['minecraft:old[half=bottom,wet=false]', 'minecraft:slab'],
      ['minecraft:old[half=top,wet=false]', 'minecraft:slab[type=top]'],
    ],
    renames: [{ from: 'minecraft:path', to: 'minecraft:stone', lastDataVersion: 7 }],
    blockEntityIds: {
      Lamp: {
        id: null,
        fields: {
          on: { from: '1b', to: null, state: 'minecraft:lamp[lit=true]' },
          Name: { from: '"a,b"', to: '{name:"a,b"}' },
          Items: { from: '[{Count:1b}]', to: '{Items:[{count:1}]}' },
          Same: { from: '2', to: '{Same:2}' },
          Gone: { from: '3', to: null },
        },
      },
    },
    save: {
      statusKey: 'Status',
      fullStatus: 'minecraft:full',
      heightmaps: ['B', 'A'],
      regionFolder: 'x/overworld/region',
    },
    buildingBlocks: {
      blocks: ['minecraft:stone'],
      leftOut: { 'minecraft:lamp': 'glows', 'minecraft:slab': 'needs_support' },
    },
  };
}

describe('packFacts', () => {
  it('packs the states by block, the tables as differences and the pots that hold something', () => {
    const packed = packFacts(measured(), BLOCKS);
    expect(packed.stateBlocks).toBe('air lamp slab stone');
    expect(packed.stateSets).toEqual(['', '|lit=true', '|type=top|type=top,wet=true|wet=true']);
    expect(packed.stateSetOf).toEqual([0, 1, 2, 0]);
    expect(packed.stateDefaults).toEqual(['', 'lit=false', 'type=bottom,wet=false']);
    expect(packed.stateDefaultOf).toEqual([0, 1, 2, 0]);
    // air 0, lamp 1, lit lamp 2, slab 3, top slab 4, wet top slab 5, wet slab 6, stone 7
    expect(packed.table.slice(15, 19)).toEqual([0, 7, -5, -2]);
    expect(packed.cases.note).toEqual(['0:0', [1]]);
    expect(packed.cases.bed).toEqual(['', []]);
    expect(packed.cases.flowerPot).toEqual(['minecraft:cactus:0', [6]]);
    expect(packed.cases.skull).toEqual(['', []]);
    expect(packed.named).toEqual([
      [
        'old',
        [
          ['half', 'bottom', 'top'],
          ['wet', 'false', 'true'],
        ],
      ],
    ]);
    expect(packed.namedStates).toEqual([3, 3, -2, 1]);
    expect(packed.renames).toEqual([['path', 'stone', 7]]);
    expect(packed.blockEntityIds.Lamp?.forms.on?.state).toBe('minecraft:lamp[lit=true]');
    // Dropped when it went into the state, renamed when only the key changed, else left alone.
    expect(packed.blockEntityIds.Lamp?.fields).toEqual({ on: null, Name: 'name' });
    expect(Object.keys(packed.blockEntityIds.Lamp?.forms ?? {})).toEqual([
      'Gone',
      'Items',
      'Name',
      'Same',
      'on',
    ]);
    expect(packed.save).toEqual(['Status', 'minecraft:full', ['A', 'B'], 'x/overworld/region']);
    expect(packed.blocks).toBe('stone');
    expect(packed.leftOut).toEqual({ glows: 'lamp', needs_support: 'slab' });
  });

  it('refuses a bed whose colour changes more than its name, and a skull turned another way', () => {
    const bed = measured();
    bed.legacyTable[26 * 16] = 'minecraft:lamp[lit=true]';
    bed.cases['bed:3'] = 'minecraft:slab[lit=true]';
    expect(() => packFacts(bed, BLOCKS)).not.toThrow();
    bed.cases['bed:4'] = 'minecraft:slab';
    expect(() => packFacts(bed, BLOCKS)).toThrow(/more than its name/);
    const skull = measured();
    skull.cases['skull:1:0:0'] = 'minecraft:slab';
    skull.cases['skull:1:0:1'] = 'minecraft:slab[wet=true]';
    expect(() => packFacts(skull, BLOCKS)).toThrow(/skull 1:0:1/);
  });

  it('splits the SNBT of a compound into its members', () => {
    expect(snbtMembers('{a:1,b:{c:[1,2],d:"x,y:z"},e:"q\\"}"}')).toEqual([
      ['a', '1'],
      ['b', '{c:[1,2],d:"x,y:z"}'],
      ['e', '"q\\"}"'],
    ]);
    expect(snbtMembers('{}')).toEqual([]);
    expect(() => snbtMembers('[1]')).toThrow(/not a compound/);
  });

  it('refuses named states that are not every combination of their properties', () => {
    const partial = measured();
    partial.namedStates.pop();
    expect(() => packFacts(partial, BLOCKS)).toThrow(/every combination/);
  });

  it('writes the same module for the same measurement, as deflated JSON in base64', () => {
    const packed = packFacts(measured(), BLOCKS);
    const text = factsModule('mc-x', '1.0', packed);
    expect(text).toBe(factsModule('mc-x', '1.0', packFacts(measured(), BLOCKS)));
    expect(text).toMatch(
      /^\/\*\*\n \* What the dedicated server of mc-x \(Minecraft 1\.0\) answered/,
    );
    expect(text.endsWith("';\n")).toBe(true);
    const json = inflateRawSync(Buffer.from(deflatedBase64(packed), 'base64')).toString('utf8');
    expect(JSON.parse(json)).toEqual(packed);
  });
});

describe('the command line', () => {
  it('reads its options', () => {
    const options = parseArgs(['--check', '--work', '/tmp/w', '--echo'], { JAVA_HOME: '/jdk' });
    expect(options).toMatchObject({ check: true, echo: true, keep: false, workDir: '/tmp/w' });
    expect(typeof options === 'string' ? '' : options.java).toBe('/jdk/bin/java');
    expect(parseArgs(['--nope'], {})).toBe('unknown option --nope');
    expect(parseArgs(['--target'], {})).toBe('--target needs a value');
    expect(parseArgs(['--target', 'mc-none'], {})).toBe('no target mc-none');
  });

  it('names a dump after its target', () => {
    expect(perTarget('/a/facts.json', 'mc-1.0')).toBe('/a/facts.mc-1.0.json');
    expect(perTarget('/a/facts', 'mc-1.0')).toBe('/a/facts.mc-1.0');
  });
});
