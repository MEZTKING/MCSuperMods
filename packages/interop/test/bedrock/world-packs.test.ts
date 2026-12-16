import { describe, expect, it } from 'vitest';
import {
  BEDROCK_WORLD_MAYBE_OPEN_SENTENCE,
  BEDROCK_WORLD_OPEN_SENTENCE,
  type BedrockWorldLock,
  bedrockWorldOpenState,
  DEFAULT_WORLD_PACKS_LAYOUT,
  readBedrockWorldPacks,
  readJsonLayout,
  withBedrockWorldPacks,
  writeBedrockWorldPacks,
  writeJsonInLayout,
} from '../../src/bedrock/world-packs';
import { MemoryInstallFileSystem } from '../helpers/memory-install-fs';

const WORLD = '/AppData/Minecraft Bedrock/Users/Shared/games/com.mojang/minecraftWorlds/AbC=';
const BACKUP = '/msm/backups/world-packs/2026-12-16T12-00-00';
const BP = '11111111-1111-4111-8111-111111111111';
const RP = '22222222-2222-4222-8222-222222222222';
const THEIRS = '33333333-3333-4333-8333-333333333333';
const decode = (bytes: Uint8Array | undefined): string => new TextDecoder().decode(bytes);

/** A list as Bedrock is said to write it: tabs, ` : `, padded number lists, CRLF. */
const BEDROCK_STYLE = [
  '[',
  '\t{',
  `\t\t"pack_id" : "${THEIRS}",`,
  '\t\t"subpacks" : "high",',
  '\t\t"version" : [ 2, 1, 0 ]',
  '\t}',
  ']',
  '',
].join('\r\n');

const CLOSED: BedrockWorldLock = { platform: 'win32', readFile: async () => null };

function world(files: Record<string, string> = {}): MemoryInstallFileSystem {
  const fs = new MemoryInstallFileSystem();
  fs.seed(`${WORLD}/level.dat`, 'level');
  for (const [name, text] of Object.entries(files)) fs.seed(`${WORLD}/${name}`, text);
  return fs;
}

describe("bedrock/world-packs: a closed world's pack lists", () => {
  it('adds the packs to new lists, with a backup note that they were missing', async () => {
    const fs = world();
    const result = await writeBedrockWorldPacks(fs, {
      worldDir: WORLD,
      behaviour: { uuid: BP, version: [1, 0, 0] },
      resources: { uuid: RP, version: [1, 0, 0] },
      backupDir: BACKUP,
      lock: CLOSED,
    });
    expect(result).toEqual({
      ok: true,
      written: ['world_behavior_packs.json', 'world_resource_packs.json'],
      backedUp: true,
    });
    expect(decode(fs.files.get(`${WORLD}/world_behavior_packs.json`))).toBe(
      `[\n  {\n    "pack_id": "${BP}",\n    "version": [1, 0, 0]\n  }\n]\n`,
    );
    expect(JSON.parse(decode(fs.files.get(`${BACKUP}/msm-world-packs-backup.json`)))).toEqual({
      generator: 'MCSuperMods',
      missing: ['world_behavior_packs.json', 'world_resource_packs.json'],
    });
    // Only the two lists and the backup were written; level.dat untouched.
    expect(fs.log.filter((entry) => entry.startsWith(`write ${WORLD}`))).toEqual([
      `write ${WORLD}/world_behavior_packs.json`,
      `write ${WORLD}/world_resource_packs.json`,
    ]);
  });

  it("updates its own entry by UUID, keeps foreign entries and the file's own layout, backs up first", async () => {
    const before = [
      '[',
      '\t{',
      `\t\t"pack_id" : "${THEIRS}",`,
      '\t\t"version" : [ 2, 1, 0 ]',
      '\t},',
      '\t{',
      `\t\t"pack_id" : "${BP.toUpperCase()}",`,
      '\t\t"version" : [ 1, 0, 0 ]',
      '\t}',
      ']',
      '',
    ].join('\r\n');
    const fs = world({
      'world_behavior_packs.json': before,
      'world_resource_packs.json': BEDROCK_STYLE,
    });
    const result = await writeBedrockWorldPacks(fs, {
      worldDir: WORLD,
      behaviour: { uuid: BP, version: [1, 0, 1] },
      resources: { uuid: RP, version: [1, 0, 1] },
      backupDir: BACKUP,
      lock: CLOSED,
    });
    expect(result.ok && result.written).toEqual([
      'world_behavior_packs.json',
      'world_resource_packs.json',
    ]);
    expect(decode(fs.files.get(`${WORLD}/world_behavior_packs.json`))).toBe(
      before.replace('[ 1, 0, 0 ]', '[ 1, 0, 1 ]'),
    );
    expect(decode(fs.files.get(`${WORLD}/world_resource_packs.json`))).toBe(
      `${BEDROCK_STYLE.slice(0, -'\t}\r\n]\r\n'.length)}\t},\r\n\t{\r\n\t\t"pack_id" : "${RP}",\r\n\t\t"version" : [ 1, 0, 1 ]\r\n\t}\r\n]\r\n`,
    );
    expect(decode(fs.files.get(`${BACKUP}/world_behavior_packs.json`))).toBe(before);
    expect(decode(fs.files.get(`${BACKUP}/world_resource_packs.json`))).toBe(BEDROCK_STYLE);
    const backupIndex = fs.log.indexOf(`write ${BACKUP}/world_behavior_packs.json`);
    const listIndex = fs.log.indexOf(`write ${WORLD}/world_behavior_packs.json`);
    expect(backupIndex).toBeGreaterThanOrEqual(0);
    expect(backupIndex).toBeLessThan(listIndex);
    const read = await readBedrockWorldPacks(fs, WORLD);
    expect(read.ok && read.resources.map((entry) => entry.packId)).toEqual([THEIRS, RP]);
  });

  it('writes nothing, and makes no backup, when the lists already hold the packs', async () => {
    const list = `[{"pack_id":"${BP}","version":[1,0,0]}]`;
    const fs = world({ 'world_behavior_packs.json': list });
    const result = await writeBedrockWorldPacks(fs, {
      worldDir: WORLD,
      behaviour: { uuid: BP, version: [1, 0, 0] },
      backupDir: BACKUP,
      lock: CLOSED,
    });
    expect(result).toEqual({ ok: true, written: [], backedUp: false });
    expect(fs.log).toEqual([]);
  });

  it('keeps a one-line file on one line', async () => {
    const fs = world({
      'world_behavior_packs.json': `[{"pack_id":"${THEIRS}","version":[1,0,0]}]`,
    });
    await writeBedrockWorldPacks(fs, {
      worldDir: WORLD,
      behaviour: { uuid: BP, version: [3, 0, 0] },
      backupDir: BACKUP,
      lock: CLOSED,
    });
    expect(decode(fs.files.get(`${WORLD}/world_behavior_packs.json`))).toBe(
      `[{"pack_id":"${THEIRS}","version":[1,0,0]},{"pack_id":"${BP}","version":[3,0,0]}]`,
    );
  });

  it('refuses a world Bedrock has open, and says so when the lock cannot tell', async () => {
    const held: BedrockWorldLock = {
      platform: 'win32',
      readFile: async () => {
        throw Object.assign(new Error('busy'), { code: 'EBUSY' });
      },
    };
    const fs = world();
    const open = await writeBedrockWorldPacks(fs, {
      worldDir: WORLD,
      behaviour: { uuid: BP, version: [1, 0, 0] },
      backupDir: BACKUP,
      lock: held,
    });
    expect(open).toEqual({ ok: false, code: 'open', message: BEDROCK_WORLD_OPEN_SENTENCE });
    expect(fs.log).toEqual([]);
    const unknown = await writeBedrockWorldPacks(fs, {
      worldDir: WORLD,
      behaviour: { uuid: BP, version: [1, 0, 0] },
      backupDir: BACKUP,
      lock: { platform: 'linux', readFile: async () => null },
    });
    expect(unknown).toMatchObject({ ok: true, notice: BEDROCK_WORLD_MAYBE_OPEN_SENTENCE });
    let asked = '';
    await bedrockWorldOpenState(
      {
        platform: 'win32',
        readFile: async (path) => {
          asked = path;
          return new Uint8Array(0);
        },
      },
      WORLD,
    );
    expect(asked).toBe(`${WORLD}/db/LOCK`);
    expect(
      await bedrockWorldOpenState(
        {
          platform: 'win32',
          readFile: async () => {
            throw new Error('odd');
          },
        },
        WORLD,
      ),
    ).toBe('unknown');
  });

  it('refuses a list that is not a JSON list and writes neither', async () => {
    for (const text of ['{"pack_id":"x"}', '[ not json', '"text"']) {
      const fs = world({ 'world_resource_packs.json': text });
      const result = await writeBedrockWorldPacks(fs, {
        worldDir: WORLD,
        behaviour: { uuid: BP, version: [1, 0, 0] },
        resources: { uuid: RP, version: [1, 0, 0] },
        backupDir: BACKUP,
        lock: CLOSED,
      });
      expect(result.ok ? 'ok' : result.code, text).toBe('bad-list');
      expect(fs.log, text).toEqual([]);
    }
  });

  it('reads and writes a layout back byte for byte, with a byte order mark', () => {
    for (const text of [
      BEDROCK_STYLE,
      `﻿${BEDROCK_STYLE}`,
      `[\n    {\n        "pack_id": "a",\n        "version": [1,0,0]\n    }\n]`,
      '[]',
      '[]\n',
    ]) {
      const body = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
      expect(writeJsonInLayout(JSON.parse(body), readJsonLayout(text)), text).toBe(text);
    }
    expect(readJsonLayout('')).toMatchObject({ indent: '', finalLineEnd: false });
    expect(DEFAULT_WORLD_PACKS_LAYOUT.indent).toBe('  ');
  });

  it('adds with sorted keys at the end and never removes an entry', () => {
    const entries = [
      { version: [1, 0, 0], pack_id: THEIRS },
      'odd',
      { pack_id: BP, version: [0, 1, 0], extra: 1 },
    ];
    const { entries: out, changed } = withBedrockWorldPacks(entries, [
      { uuid: BP, version: [0, 2, 0] },
      { uuid: RP, version: [1, 0, 0] },
    ]);
    expect(changed).toBe(true);
    expect(out).toEqual([
      { version: [1, 0, 0], pack_id: THEIRS },
      'odd',
      { pack_id: BP, version: [0, 2, 0], extra: 1 },
      { pack_id: RP, version: [1, 0, 0] },
    ]);
    expect(Object.keys(out[3] as object)).toEqual(['pack_id', 'version']);
    expect(Object.keys(out[2] as object)).toEqual(['pack_id', 'version', 'extra']);
  });
});
