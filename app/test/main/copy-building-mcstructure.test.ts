/**
 * Bedrock's `.mcstructure` in Copy a building (B1147, ADR 0146 A8), over the default target's
 * own measured tables: a building written as a Bedrock structure and read back through the
 * jobs process's **From a file** comes back equal but for the changes it names; a banner and a
 * bed keep their colour, a double chest its pairing and a pot its plant, both ways.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import type { CopiedBlocks } from '@msm/buildings';
import { fullJavaState, readMcstructure, shortJavaState } from '@msm/interop';
import { defaultTargetId, targetById } from '@msm/targets';
import { beforeAll, describe, expect, it } from 'vitest';
import { createJobRunner } from '../../src/main/copy-building/jobs';
import {
  isMcstructureFile,
  readMcstructureCopy,
  writeMcstructureOfCopy,
} from '../../src/main/copy-building/mcstructure';
import type { JobEnvelope, JobHost, SourceResult } from '../../src/main/copy-building/protocol';

const targetId = defaultTargetId;
const mc = (name: string): string => `minecraft:${name}`;
let defaults: Map<string, string>;
let dataVersion: number;

beforeAll(() => {
  const bundle = targetById(targetId);
  if (bundle === undefined) throw new Error('no default target');
  dataVersion = bundle.target.dataVersion;
  const url = bundle.vendored.mcmetaBlocks;
  const stored = readFileSync(fileURLToPath(url));
  const text = new TextDecoder().decode(url.pathname.endsWith('.gz') ? gunzipSync(stored) : stored);
  const states = JSON.parse(text) as Record<string, [unknown, Record<string, string>]>;
  defaults = new Map();
  for (const [name, [, usual]] of Object.entries(states)) {
    const keys = Object.keys(usual).sort();
    defaults.set(
      mc(name),
      keys.length === 0
        ? mc(name)
        : `${mc(name)}[${keys.map((key) => `${key}=${usual[key]}`).join(',')}]`,
    );
  }
});

/** A building in the facts' form by place. */
const BUILDING: Record<string, string> = {
  '0 0 0': mc('stone_bricks'),
  '1 0 0': `${mc('oak_stairs')}[facing=east]`,
  '2 0 0': `${mc('oak_stairs')}[waterlogged=true]`,
  '3 0 0': `${mc('red_banner')}[rotation=4]`,
  '4 0 0': mc('lime_wall_banner'),
  '0 0 1': `${mc('blue_bed')}[facing=east]`,
  '1 0 1': `${mc('blue_bed')}[facing=east,part=head]`,
  '2 0 2': `${mc('chest')}[type=left]`,
  '3 0 2': `${mc('chest')}[type=right]`,
  '5 0 1': `${mc('trapped_chest')}[facing=east,type=left]`,
  '5 0 2': `${mc('trapped_chest')}[facing=east,type=right]`,
  '1 1 1': mc('potted_poppy'),
  '2 1 1': mc('potted_dead_bush'),
  '3 1 1': mc('flower_pot'),
  '4 1 1': `${mc('oak_door')}[powered=true]`,
  '0 1 2': mc('glass'),
};

function boxOf(places: Record<string, string>): CopiedBlocks {
  const palette: string[] = [];
  const blocks: number[] = [];
  for (const [place, state] of Object.entries(places)) {
    const full = fullJavaState(state, defaults);
    let at = palette.indexOf(full);
    if (at < 0) at = palette.push(full) - 1;
    blocks.push(...place.split(' ').map(Number), at);
  }
  return {
    size: [6, 2, 3],
    palette,
    blocks: Int32Array.from(blocks),
    blockEntities: [],
    entities: [],
  };
}

function byPlace(blocks: CopiedBlocks): Record<string, string> {
  const out: Record<string, string> = {};
  for (let i = 0; i < blocks.blocks.length; i += 4) {
    out[`${blocks.blocks[i]} ${blocks.blocks[i + 1]} ${blocks.blocks[i + 2]}`] = shortJavaState(
      blocks.palette[blocks.blocks[i + 3] as number] as string,
      defaults,
    );
  }
  return out;
}

describe('.mcstructure in Copy a building', () => {
  it('knows a Bedrock structure by its ending', () => {
    expect(isMcstructureFile('Castle.McStructure')).toBe(true);
    expect(isMcstructureFile('castle.nbt')).toBe(false);
  });

  it('writes a building and reads it back equal but for the named changes', async () => {
    const written = await writeMcstructureOfCopy(boxOf(BUILDING), targetId, defaults);
    if (written.bytes === undefined) throw new Error(JSON.stringify(written.problems));
    // A door's `powered` is not kept by Bedrock: named on the way out.
    expect(written.problems).toEqual([
      {
        severity: 'warning',
        code: 'buildings.bedrock-export-changed',
        message: `Blocks that change on the way to Bedrock: ${mc('oak_door')}[powered=true] comes back as ${mc('oak_door')}.`,
      },
    ]);
    const read = await readMcstructureCopy(written.bytes, targetId, dataVersion, defaults);
    if (read.blocks === undefined) throw new Error(JSON.stringify(read.problems));
    expect(read.problems).toEqual([]);
    expect(read.blocks.dataVersion).toBe(dataVersion);
    expect(byPlace(read.blocks)).toEqual({
      ...BUILDING,
      '4 1 1': mc('oak_door'),
    });
  });

  it('carries colour, pairing and plant into the Bedrock block entities', async () => {
    const written = await writeMcstructureOfCopy(boxOf(BUILDING), targetId, defaults);
    const read = readMcstructure(written.bytes as Uint8Array);
    if (!read.ok) throw read.error;
    const structure = read.value;
    const entityAt = (x: number, y: number, z: number) =>
      structure.blockEntities.get((x * 2 + y) * 3 + z)?.v;
    const nameAt = (x: number, y: number, z: number) =>
      structure.palette[structure.layers[0][(x * 2 + y) * 3 + z] as number]?.name;
    // Banners and beds are one Bedrock block each: the colour is the block entity's.
    expect(nameAt(3, 0, 0)).toBe(mc('standing_banner'));
    expect(entityAt(3, 0, 0)).toMatchObject({ id: { t: 8, v: 'Banner' }, Base: { t: 3, v: 1 } });
    expect(entityAt(4, 0, 0)).toMatchObject({ Base: { t: 3, v: 10 } });
    expect(nameAt(0, 0, 1)).toBe(mc('bed'));
    expect(entityAt(0, 0, 1)).toMatchObject({ id: { t: 8, v: 'Bed' }, color: { t: 1, v: 11 } });
    expect(entityAt(2, 0, 2)).toMatchObject({ pairx: { t: 3, v: 3 }, pairz: { t: 3, v: 2 } });
    expect(entityAt(5, 0, 1)).toMatchObject({ pairx: { t: 3, v: 5 }, pairz: { t: 3, v: 2 } });
    expect(entityAt(1, 1, 1)).toMatchObject({
      id: { t: 8, v: 'FlowerPot' },
      PlantBlock: { t: 10, v: { name: { t: 8, v: mc('poppy') } } },
    });
    expect(entityAt(2, 1, 1)).toMatchObject({
      PlantBlock: { t: 10, v: { name: { t: 8, v: mc('deadbush') } } },
    });
    expect(entityAt(3, 1, 1)?.PlantBlock).toBeUndefined();
    // Water in the second layer of the waterlogged stair.
    expect(structure.palette[structure.layers[1][(2 * 2 + 0) * 3 + 0] as number]?.name).toBe(
      mc('water'),
    );
  });

  it('is read by the jobs process when From a file is given one', async () => {
    const written = await writeMcstructureOfCopy(boxOf(BUILDING), targetId, defaults);
    const runner = createJobRunner();
    const envelope: JobEnvelope = {
      kind: 'job',
      job: 1,
      targetId,
      colours: null,
      request: {
        type: 'readFile',
        copyId: 'c1',
        file: { name: 'Market.mcstructure', bytes: written.bytes as Uint8Array },
      },
    };
    const outcome = await runner.run(envelope, {} as JobHost);
    const result = outcome.result as SourceResult;
    if (!result.ok) throw new Error(JSON.stringify(result));
    expect(result.copy).toMatchObject({
      name: 'Market',
      source: { type: 'file', file_name: 'Market.mcstructure', format: 'mcstructure' },
      size: [6, 2, 3],
      dataVersion,
    });
    expect(result.copy.stats.blocks).toBe(Object.keys(BUILDING).length);
    expect(result.copy.replaced).toEqual([]);

    const broken = await runner.run(
      {
        ...envelope,
        job: 2,
        request: {
          type: 'readFile',
          copyId: 'c2',
          file: { name: 'x.mcstructure', bytes: new Uint8Array([10, 0]) },
        },
      },
      {} as JobHost,
    );
    expect(broken.result).toMatchObject({
      ok: false,
      problems: [{ severity: 'error', code: 'buildings.bad-mcstructure' }],
    });
  });

  it('names a Bedrock block and a state this Minecraft lacks in the review step', async () => {
    const written = await writeMcstructureOfCopy(
      boxOf({ '0 0 0': mc('stone') }),
      targetId,
      defaults,
    );
    const read = readMcstructure(written.bytes as Uint8Array);
    if (!read.ok) throw read.error;
    read.value.palette.push({ name: mc('glowingobsidian'), states: [] });
    read.value.layers[0][1] = read.value.palette.length - 1;
    // A state of a stair no table row has: the stair's usual state, named as a bad state.
    read.value.palette.push({
      name: mc('oak_stairs'),
      states: [
        ['upside_down_bit', 'byte', 0],
        ['weirdo_direction', 'int', 9],
      ],
    });
    read.value.layers[0][2] = read.value.palette.length - 1;
    const { writeMcstructure } = await import('@msm/interop');
    const bytes = writeMcstructure(read.value, { paletteVersion: 1 });
    const runner = createJobRunner();
    const outcome = await runner.run(
      {
        kind: 'job',
        job: 1,
        targetId,
        colours: null,
        request: { type: 'readFile', copyId: 'c1', file: { name: 'odd.mcstructure', bytes } },
      },
      {} as JobHost,
    );
    const result = outcome.result as SourceResult;
    if (!result.ok) throw new Error(JSON.stringify(result));
    const changed = result.copy.problems.find(
      (problem) => problem.code === 'buildings.bedrock-blocks-changed',
    );
    expect(changed?.severity).toBe('warning');
    expect(changed?.message).toContain(
      `${mc('glowingobsidian')} has no Java block and is replaced on the next step`,
    );
    expect(changed?.message).toContain(
      `weirdo_direction=9] is a state this Minecraft does not know`,
    );
    // The review step's Blocks that change names both, and adding the copy is not blocked.
    expect(result.copy.replaced).toContainEqual(
      expect.objectContaining({ from: mc('glowingobsidian'), why: 'not_in_target' }),
    );
    expect(result.copy.replaced).toContainEqual({
      from: `${mc('oak_stairs')}[upside_down_bit=0,weirdo_direction=9]`,
      to: `${mc('oak_stairs')}[facing=north,half=bottom,shape=straight,waterlogged=false]`,
      count: 1,
      why: 'bad_state',
    });
    expect(result.copy.problems.filter((problem) => problem.severity === 'error')).toEqual([]);
  });
});
