import { describe, expect, it } from 'vitest';
import {
  memoryBedrockFiles,
  memoryBedrockWorldFiles,
  openBedrockWorld,
  readBedrockLevel,
  readBedrockLevelDat,
  summariseBedrockLevel,
  writeBedrockLevelDat,
} from '../../src/bedrock/level';
import type { BedrockFiles } from '../../src/bedrock/leveldb';
import { bedrockNbt, nbtString } from '../../src/bedrock/nbt';
import { TEST_FACTS } from './facts';
import { FIXTURES, gameWorld } from './fixtures';
import { OPTIONS, refusal, value } from './helpers';
import { text } from './leveldb-writer';
import { levelDat } from './world-writer';

describe('bedrock/level', () => {
  it('reads the header and the compound, and writes the same bytes back', () => {
    const bytes = levelDat({ name: 'My world', seed: -77n, version: [1, 21, 3, 1, 0] });
    const level = readBedrockLevelDat(bytes);
    expect(level.storageVersion).toBe(10);
    expect(level.declaredLength).toBe(bytes.length - 8);
    expect(level.actualLength).toBe(bytes.length - 8);
    expect(nbtString(level.root, 'LevelName')).toBe('My world');
    expect(writeBedrockLevelDat(level.storageVersion, level.root)).toEqual(bytes);
  });

  it('summarises name, version, seed and spawn', () => {
    const level = summariseBedrockLevel(
      readBedrockLevelDat(levelDat({ name: '  My world ', seed: -77n, version: [1, 21, 3, 1, 0] })),
      TEST_FACTS,
    );
    expect(level).toMatchObject({
      name: 'My world',
      version: [1, 21, 3, 1, 0],
      versionName: '1.21.3',
      seed: -77n,
      spawn: { x: 8, y: 101, z: -8 },
      storageVersion: 10,
      storageVersionKnown: true,
      networkVersion: 2223,
      gameType: 1,
      lastPlayed: 1796777658,
    });
  });

  it('takes the name from levelname.txt only when level.dat has none', async () => {
    const named = new Map([
      ['level.dat', levelDat({ name: 'In the level' })],
      ['levelname.txt', text('In the file\n')],
    ]);
    expect(value(await readBedrockLevel(memoryBedrockFiles(named), TEST_FACTS)).name).toBe(
      'In the level',
    );
    const blank = new Map([
      ['level.dat', levelDat({ name: '   ' })],
      ['levelname.txt', text('In the file\r\n')],
    ]);
    expect(value(await readBedrockLevel(memoryBedrockFiles(blank), TEST_FACTS)).name).toBe(
      'In the file',
    );
    const none = new Map([['level.dat', levelDat({})]]);
    expect(value(await readBedrockLevel(memoryBedrockFiles(none), TEST_FACTS)).name).toBeNull();
  });

  it('warns about a storage version it has not met instead of refusing', async () => {
    const files = new Map([['level.dat', levelDat({ name: 'Newer', storageVersion: 11 })]]);
    const level = value(await readBedrockLevel(memoryBedrockFiles(files), TEST_FACTS));
    expect(level.storageVersion).toBe(11);
    expect(level.storageVersionKnown).toBe(false);
  });

  it('copes with a level file that lacks what it summarises', () => {
    const bare = writeBedrockLevelDat(
      10,
      bedrockNbt.compound({ lastOpenedWithVersion: bedrockNbt.list(8, []) }),
    );
    expect(summariseBedrockLevel(readBedrockLevelDat(bare), TEST_FACTS)).toMatchObject({
      name: null,
      version: null,
      versionName: null,
      seed: null,
      spawn: null,
      networkVersion: null,
      gameType: null,
      lastPlayed: null,
    });
  });

  it('says no in a result, never by throwing', async () => {
    expect(refusal(await readBedrockLevel(memoryBedrockFiles(new Map()), TEST_FACTS))).toBe(
      'no-level-dat',
    );
    for (const bytes of [
      new Uint8Array(0),
      new Uint8Array(8),
      text("this is a Java world's gzip, or anything else"),
      levelDat({ name: 'cut' }).subarray(0, 40),
    ]) {
      const files = memoryBedrockFiles(new Map([['level.dat', bytes]]));
      expect(refusal(await readBedrockLevel(files, TEST_FACTS))).toBe('bad-level-dat');
    }
    const locked: BedrockFiles = {
      list: async () => ['level.dat'],
      read: () => Promise.reject(new Error('EBUSY')),
      readRange: () => Promise.reject(new Error('EBUSY')),
    };
    expect(refusal(await readBedrockLevel(locked, TEST_FACTS))).toBe('read-failed');
    const unlistable: BedrockFiles = { ...locked, list: () => Promise.reject(new Error('ENOENT')) };
    expect(refusal(await readBedrockLevel(unlistable, TEST_FACTS))).toBe('no-level-dat');
  });

  it('opens every fixture world: its level, then its database', async () => {
    for (const build of Object.values(FIXTURES)) {
      const fixture = build();
      const world = value(
        await openBedrockWorld(memoryBedrockWorldFiles(fixture.files), TEST_FACTS, OPTIONS),
      );
      expect(world.level.name).toBe(fixture.expected.name);
      expect(world.level.storageVersion).toBe(fixture.expected.storageVersion);
      expect(world.level.storageVersionKnown).toBe(true);
      expect(world.db.stats.manifest).toBe('MANIFEST-000002');
      await world.close();
    }
  });

  it('refuses a world folder without a database, in a result', async () => {
    const files = gameWorld().files;
    const noDb = new Map([...files].filter(([path]) => !path.startsWith('db/')));
    expect(
      refusal(await openBedrockWorld(memoryBedrockWorldFiles(noDb), TEST_FACTS, OPTIONS)),
    ).toBe('no-current');
    const noLevel = new Map([...files].filter(([path]) => path !== 'level.dat'));
    expect(
      refusal(await openBedrockWorld(memoryBedrockWorldFiles(noLevel), TEST_FACTS, OPTIONS)),
    ).toBe('no-level-dat');
  });
});
