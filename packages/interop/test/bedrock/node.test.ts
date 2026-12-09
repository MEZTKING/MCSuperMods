import { mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { countBedrockWorld } from '../../src/bedrock/count';
import { openBedrockWorld } from '../../src/bedrock/level';
import { LevelDb } from '../../src/bedrock/leveldb';
import { readMcworld, writeMcworld } from '../../src/bedrock/mcworld';
import {
  nodeBedrockEnv,
  nodeBedrockFiles,
  nodeBedrockWorldFiles,
  nodeMcworldFolder,
  nodeMcworldSink,
  nodeMcworldSource,
  nodeMcworldWriter,
} from '../../src/bedrock/node';
import { TEST_FACTS } from './facts';
import { gameWorld } from './fixtures';
import { OPTIONS, openDb, rejection, value } from './helpers';

async function writeTree(root: string, files: ReadonlyMap<string, Uint8Array>): Promise<void> {
  for (const [path, bytes] of files) {
    const target = join(root, ...path.split('/'));
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, bytes);
  }
}

/** Every file under a folder, by forward-slash path, with its size and time of change. */
async function tree(root: string, prefix = ''): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  for (const entry of await readdir(join(root, prefix), { withFileTypes: true })) {
    const path = prefix === '' ? entry.name : `${prefix}/${entry.name}`;
    if (entry.isDirectory()) Object.assign(out, await tree(root, path));
    else {
      const info = await stat(join(root, path));
      out[path] = `${info.size}@${info.mtimeMs}`;
    }
  }
  return out;
}

describe('bedrock/node', () => {
  let root: string;
  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'msm-bedrock-'));
  });
  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it('reads a world folder on disk as it reads one in memory, and leaves it untouched', async () => {
    const fixture = gameWorld();
    const worldDir = join(root, 'world');
    await writeTree(worldDir, fixture.files);
    const before = await tree(worldDir);

    const world = value(
      await openBedrockWorld(nodeBedrockWorldFiles(worldDir), TEST_FACTS, OPTIONS),
    );
    expect(world.level.name).toBe('Game world');
    const onDisk = value(await countBedrockWorld(world.db, TEST_FACTS));
    const inMemory = value(await countBedrockWorld(await openDb(fixture.files), TEST_FACTS));
    expect(onDisk).toEqual(inMemory);
    await world.close();

    // Nothing was written, locked or deleted: the same files, sizes and times.
    expect(await tree(worldDir)).toEqual(before);
  });

  it('lists files only, reads ranges, and reads short or nothing at the end of a file', async () => {
    const folder = join(root, 'db');
    await mkdir(join(folder, 'lost'), { recursive: true });
    await writeFile(join(folder, 'CURRENT'), 'MANIFEST-000002\n');
    await writeFile(
      join(folder, '000005.ldb'),
      Uint8Array.from({ length: 1000 }, (_, i) => i & 0xff),
    );
    const files = nodeBedrockFiles(folder);
    expect((await files.list()).sort()).toEqual(['000005.ldb', 'CURRENT']);
    expect(new TextDecoder().decode(await files.read('CURRENT'))).toBe('MANIFEST-000002\n');
    expect([...(await files.readRange('000005.ldb', 10, 4))]).toEqual([10, 11, 12, 13]);
    expect((await files.readRange('000005.ldb', 990, 100)).length).toBe(10);
    expect((await files.readRange('000005.ldb', 1000, 100)).length).toBe(0);
    expect((await files.readRange('000005.ldb', 5000, 100)).length).toBe(0);
    await expect(files.read('../db/CURRENT')).rejects.toThrow();
    await expect(files.read('missing')).rejects.toThrow();
    await files.close();
    // Closing twice is harmless, and a file can be opened again afterwards.
    await files.close();
    expect((await files.read('CURRENT')).length).toBe(16);
    await files.close();
  });

  it('turns a folder that is not there into a refusal of the reader', async () => {
    expect(await rejection(LevelDb.open(nodeBedrockFiles(join(root, 'nowhere')), OPTIONS))).toBe(
      'read-failed',
    );
  });

  it('packs a world folder into a .mcworld on disk and unpacks it to the same files', async () => {
    const fixture = gameWorld();
    const worldDir = join(root, 'world');
    await writeTree(worldDir, fixture.files);
    const zipPath = join(root, 'world.mcworld');
    const writer = await nodeMcworldWriter(zipPath);
    const written = value(await writeMcworld(nodeMcworldFolder(worldDir), writer));
    await writer.close();
    expect((await stat(zipPath)).size).toBe(written.bytes);
    expect(written.files.every((file) => !file.path.includes('\\'))).toBe(true);
    // An existing file is never replaced.
    await expect(nodeMcworldWriter(zipPath)).rejects.toThrow();

    const source = await nodeMcworldSource(zipPath);
    const outDir = join(root, 'unpacked');
    await mkdir(outDir);
    const read = value(await readMcworld(source, nodeMcworldSink(outDir)));
    await source.close();
    expect(read.files.length).toBe(fixture.files.size);
    for (const [path, bytes] of fixture.files) {
      expect(new Uint8Array(await readFile(join(outDir, ...path.split('/'))))).toEqual(bytes);
    }
    expect(Object.keys(await tree(outDir)).sort()).toEqual([...fixture.files.keys()].sort());
  });

  it('never writes outside the folder it unpacks into, nor over a file that is there', async () => {
    const outDir = join(root, 'out');
    await mkdir(outDir);
    const sink = nodeMcworldSink(outDir);
    await expect(sink.create('../escaped.txt')).rejects.toThrow();
    await expect(sink.create('db/../../escaped.txt')).rejects.toThrow();
    const writer = await sink.create('db/CURRENT');
    await writer.write(new TextEncoder().encode('one'));
    await writer.write(new TextEncoder().encode('two'));
    await writer.close();
    expect(await readFile(join(outDir, 'db', 'CURRENT'), 'utf8')).toBe('onetwo');
    await expect(sink.create('db/CURRENT')).rejects.toThrow();
    expect(Object.keys(await tree(root))).toEqual(['out/db/CURRENT']);
    await expect(nodeMcworldFolder(outDir).readRange('../x', 0, 1)).rejects.toThrow();
  });

  it("gives this process's platform", () => {
    expect(nodeBedrockEnv().platform).toBe(process.platform);
  });
});
