/**
 * `tools/measure-bedrock-recipes` (ADR 0160 F22, FX15): the archive reader, the stacking of the
 * vanilla packs and the stations' lists over made-up recipes (nothing of Mojang's), and the
 * committed files' form.
 */
import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { FILE, parseArgs } from './cli.ts';
import {
  BRARCHIVE_MAGIC,
  type CookedFile,
  cookedByStation,
  cookedFileText,
  inputKey,
  NOTE,
  readBrarchive,
  serverVersionOf,
  stackedFurnaceRecipes,
  vanillaPacks,
} from './read.ts';

/** A `.brarchive` of the given files, written as the reader reads one. */
function archive(files: readonly { name: string; text: string }[]): Uint8Array {
  const encoder = new TextEncoder();
  const texts = files.map((file) => encoder.encode(file.text));
  const table = 16 + files.length * 256;
  const bytes = new Uint8Array(table + texts.reduce((total, one) => total + one.length, 0));
  const view = new DataView(bytes.buffer);
  view.setBigUint64(0, BRARCHIVE_MAGIC, true);
  view.setUint32(8, files.length, true);
  view.setUint32(12, 1, true);
  let offset = 0;
  files.forEach((file, index) => {
    const at = 16 + index * 256;
    const name = encoder.encode(file.name);
    bytes[at] = name.length;
    bytes.set(name, at + 1);
    view.setUint32(at + 248, offset, true);
    view.setUint32(at + 252, texts[index]?.length ?? 0, true);
    bytes.set(texts[index] ?? new Uint8Array(), table + offset);
    offset += texts[index]?.length ?? 0;
  });
  return bytes;
}

const furnace = (id: string, input: unknown, tags: string[]): { name: string; text: string } => ({
  name: `${id}.json`,
  text: JSON.stringify({
    format_version: '1.12',
    'minecraft:recipe_furnace': {
      description: { identifier: `test:${id}` },
      tags,
      input,
      output: 'test:out',
    },
  }),
});

describe('measure-bedrock-recipes (FX15)', () => {
  it('reads an archive, and refuses bytes without the magic', () => {
    const files = [
      { name: 'a.json', text: '{"a":1}' },
      { name: 'b.json', text: '{"b":2}' },
    ];
    expect(readBrarchive(archive(files))).toEqual(files);
    expect(() => readBrarchive(new Uint8Array(16))).toThrow(/magic/);
  });

  it('stacks vanilla and its versioned packs up to the paired version, oldest first', () => {
    const names = ['chemistry', 'vanilla_1.20.10', 'vanilla', 'vanilla_1.9.0', 'vanilla_1.30.0'];
    expect(vanillaPacks(names, [1, 26, 60])).toEqual([
      'vanilla',
      'vanilla_1.9.0',
      'vanilla_1.20.10',
    ]);
  });

  it('reads an input as the item tables key it', () => {
    expect(inputKey('test:ore')).toBe('test:ore');
    expect(inputKey('test:ore:0')).toBe('test:ore');
    expect(inputKey('test:ore:3')).toBe('test:ore:3');
    expect(inputKey({ item: 'test:ore', data: 0 })).toBe('test:ore');
    expect(inputKey({ item: 'test:ore', data: 2 })).toBe('test:ore:2');
    expect(inputKey({ tag: 'test:logs' })).toBe('#test:logs');
    expect(inputKey(7)).toBeUndefined();
  });

  it("names each station's Java items, a later pack's recipe replacing an older one", () => {
    const older = [
      furnace('ore', 'test:ore', ['furnace', 'blast_furnace']),
      furnace('old_log', 'test:log:1', ['furnace']),
      furnace('raw', 'test:rawOld', ['furnace', 'smoker']),
    ];
    const newer = [
      furnace('old_log', 'test:log:1', ['deprecated']),
      furnace('logs', { tag: 'test:logs' }, ['furnace']),
    ];
    const recipes = stackedFurnaceRecipes([archive(older), archive(newer)].map(readBrarchive));
    const toJava = { 'test:ore': 'java:ore', 'test:raw': 'java:raw', 'test:log:1': 'java:log' };
    // An older name read through the list: here a made-up one, by a list of the test's own.
    const cooked = cookedByStation(
      recipes.map((one) => (one.input === 'test:rawOld' ? { ...one, input: 'test:raw' } : one)),
      ['smoker', 'furnace', 'blast_furnace', 'campfire'],
      toJava,
    );
    expect(cooked).toEqual({
      stations: {
        blast_furnace: ['java:ore'],
        campfire: [],
        furnace: ['java:ore', 'java:raw'],
        smoker: ['java:raw'],
      },
      tags: ['test:logs'],
      olderNames: [],
    });
    expect(() => cookedByStation(recipes, ['furnace'], toJava)).toThrow(/test:rawOld/);
  });

  it("reads Bedrock's older names the recipes still write", () => {
    const recipes = stackedFurnaceRecipes([
      readBrarchive(archive([furnace('mutton', 'minecraft:muttonRaw', ['smoker'])])),
    ]);
    expect(
      cookedByStation(recipes, ['smoker'], { 'minecraft:mutton': 'minecraft:mutton' }),
    ).toEqual({
      stations: { smoker: ['minecraft:mutton'] },
      tags: [],
      olderNames: ['minecraft:muttonRaw'],
    });
  });

  it("reads the server's version from its log, and its arguments", () => {
    expect(serverVersionOf('[2026-01-01 00:00:00:000 INFO] Version: 9.8.7.6\n')).toBe('9.8.7.6');
    expect(serverVersionOf('nothing')).toBeUndefined();
    expect(parseArgs([])).toBe('--server is required');
    expect(parseArgs(['--server', '/x', '--check'])).toMatchObject({ check: true });
  });

  it('keeps each committed file sorted, with its note and only item names', async () => {
    for (const id of ['mc-26.3', 'mc-26.4']) {
      const text = await readFile(
        new URL(`../../packages/targets/${id}/${FILE}`, import.meta.url),
        'utf8',
      );
      const file = JSON.parse(text) as CookedFile;
      expect(cookedFileText(file), id).toBe(text);
      expect(file.measured.note).toBe(NOTE);
      expect(file.measured.server).toMatch(/^\d+(\.\d+)+$/);
      for (const list of Object.values(file.stations)) {
        for (const name of list) expect(name).toMatch(/^minecraft:[a-z0-9_]+$/);
      }
    }
  });
});
