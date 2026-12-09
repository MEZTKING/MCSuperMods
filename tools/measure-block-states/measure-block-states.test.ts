import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { outputs } from './cli.ts';
import {
  deflatedBase64,
  differences,
  expand,
  generatedModule,
  type PackedPreviewFacts,
  pack,
  packRow,
  readSweep,
} from './pack.ts';

const HEAD = '{"sweep":"block states","format":1,"blocks":2}';

const SWEEP = [
  HEAD,
  '{"soundType":"stone","break":"minecraft:block.stone.break","volume":1.0,"pitch":1.0}',
  '{"soundType":"wood","break":"minecraft:block.wood.break","volume":1.0,"pitch":1.0}',
  '{"shape":0,"boxes":[]}',
  '{"shape":1,"boxes":[[0,0,0,16,16,16]]}',
  '{"shape":2,"boxes":[[0,0,0,16,8,16]]}',
  '{"block":"minecraft:ice","properties":[],"defaultState":0,"friction":0.98,"collision":1,"outline":1,"lightEmission":0,"lightBlock":1,"flags":2,"soundType":"stone"}',
  '{"block":"minecraft:oak_slab","properties":[["type",["top","bottom","double"]],["waterlogged",["true","false"]]],"defaultState":3,"collision":{"by":[0],"values":[2,2,1]},"outline":{"by":[0],"values":[2,2,1]},"lightEmission":0,"lightBlock":{"by":[0,1],"values":[1,0,1,0,15,15]},"flags":0,"soundType":"wood","fluid":{"by":[1],"values":["minecraft:water#8",null]}}',
  '{"hand":{"damage":1.0,"attackSpeed":4.0}}',
  '{"item":"minecraft:iron_sword","damage":6.0,"attackSpeed":1.6}',
  '{"fuel":"minecraft:coal","ticks":1600}',
  '{"fuel":"minecraft:lava_bucket","ticks":20000,"remainder":"minecraft:bucket"}',
  '',
].join('\n');

describe('reading a sweep', () => {
  it('reads every kind of line', () => {
    const sweep = readSweep(SWEEP);
    expect(Object.keys(sweep.blocks)).toEqual(['minecraft:ice', 'minecraft:oak_slab']);
    expect(sweep.shapes).toHaveLength(3);
    expect(sweep.soundTypes.wood?.break).toBe('minecraft:block.wood.break');
    expect(sweep.hand).toEqual({ damage: 1, attackSpeed: 4 });
    expect(sweep.fuel['minecraft:lava_bucket']).toEqual({
      ticks: 20_000,
      remainder: 'minecraft:bucket',
    });
  });

  it('refuses another format, an unknown line and shapes out of order', () => {
    expect(() => readSweep(SWEEP.replace('"format":1', '"format":2'))).toThrow(/format 1/);
    expect(() => readSweep(`${SWEEP}{"what":1}\n`)).toThrow(/unknown line/);
    expect(() => readSweep(SWEEP.replace('"shape":2', '"shape":5'))).toThrow(/out of order/);
  });
});

describe('packing', () => {
  it('drops the namespace, keeps the fields and sorts every record', () => {
    const packed = pack(readSweep(SWEEP), true);
    expect(Object.keys(packed.blocks)).toEqual(['ice', 'oak_slab']);
    expect(packed.surfaces).toEqual({ ice: { friction: 0.98 } });
    expect(packed.soundTypes?.stone).toEqual({ break: 'block.stone.break', volume: 1, pitch: 1 });
    expect(packed.items).toEqual({ iron_sword: [6, 1.6] });
    expect(packed.fuel).toEqual({ coal: 1600, lava_bucket: [20_000, 'bucket'] });
    const slab = packed.blocks.oak_slab;
    if (slab === undefined) throw new Error('no slab');
    expect(expand(slab[5], slab[0])).toEqual([1, 0, 1, 0, 15, 15]);
    expect(expand(slab[9] ?? null, slab[0])).toEqual([
      'water#8',
      null,
      'water#8',
      null,
      'water#8',
      null,
    ]);
    // Without the sound types for a target whose blocks name sound sets.
    expect(pack(readSweep(SWEEP), false).soundTypes).toBeUndefined();
  });

  it('refuses what the API cannot say', () => {
    const sweep = readSweep(SWEEP);
    const ice = sweep.blocks['minecraft:ice'];
    if (ice === undefined) throw new Error('no ice');
    expect(() => packRow({ ...ice, collisionByEntity: [1, 1, 0] })).toThrow(/scaffolding/);
    expect(() => packRow({ ...ice, blockEntity: { by: [0], values: [true, null] } })).toThrow(
      /some states only/,
    );
  });

  it('gives the same bytes every time, and they inflate back', () => {
    const packed = pack(readSweep(SWEEP), true);
    const text = deflatedBase64(packed);
    expect(deflatedBase64(pack(readSweep(SWEEP), true))).toBe(text);
    const back = JSON.parse(inflateRawSync(Buffer.from(text, 'base64')).toString('utf8'));
    expect(back).toEqual(packed);
    expect(generatedModule(['A comment.'], 'MEASURED', text)).toBe(
      `/**\n * A comment.\n */\nexport const MEASURED =\n  '${text}';\n`,
    );
  });
});

describe('differences from the previous target', () => {
  it('renames sounds, adds shapes and lists only what changed', () => {
    const base = pack(readSweep(SWEEP), true);
    const next = pack(
      readSweep(
        SWEEP.replaceAll('"soundType":"wood"', '"soundType":"oak"')
          .replace('"shape":2,"boxes":[[0,0,0,16,8,16]]', '"shape":2,"boxes":[[0,0,0,16,4,16]]')
          .replace('"friction":0.98,', ''),
      ),
      true,
    );
    const diff = differences(base, next);
    expect(diff.soundRenames).toEqual({ wood: 'oak' });
    // The new half slab is appended after the previous target's shapes.
    expect(diff.shapes).toEqual([[[0, 0, 0, 16, 4, 16]]]);
    const slab = diff.blocks.oak_slab;
    expect(slab?.[2]).toEqual({ b: [0], v: [3, 3, 1] });
    expect(diff.blocks.ice).toBeUndefined();
    expect(diff.surfaces).toEqual({ ice: null });
    expect(diff.hand).toBeUndefined();
    expect(diff.items).toEqual({});
    expect(diff.fuel).toEqual({});
  });

  it('is empty between a sweep and itself', () => {
    const base: PackedPreviewFacts = pack(readSweep(SWEEP), true);
    expect(differences(base, base)).toEqual({
      shapes: [],
      soundRenames: {},
      blocks: {},
      surfaces: {},
      offsets: {},
      items: {},
      fuel: {},
    });
  });
});

describe('the committed facts', () => {
  it('are what the committed sweeps pack to, byte for byte', async () => {
    const root = resolve(fileURLToPath(new URL('../..', import.meta.url)));
    const files = await outputs(root);
    expect(files.length).toBeGreaterThanOrEqual(3);
    for (const { path, text } of files) expect(await readFile(path, 'utf8'), path).toBe(text);
  });
});
