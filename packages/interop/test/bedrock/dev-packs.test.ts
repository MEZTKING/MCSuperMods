import { describe, expect, it } from 'vitest';
import {
  type BedrockDevPack,
  bedrockDevPacksFromFolders,
  readBedrockManifestHeader,
  safeBedrockPackFolderName,
  writeBedrockDevPacks,
} from '../../src/bedrock/dev-packs';
import { bedrockDevFoldersIn } from '../../src/bedrock/locations';
import { MemoryInstallFileSystem } from '../helpers/memory-install-fs';
import { StagingMemoryFs } from '../instances/helpers';

const COM_MOJANG = '/AppData/Minecraft Bedrock/Users/Shared/games/com.mojang';
const FOLDERS = bedrockDevFoldersIn(COM_MOJANG, 'release');
const BP = FOLDERS.behaviour;
const RP = FOLDERS.resources;
const BP_UUID = '11111111-1111-4111-8111-111111111111';
const RP_UUID = '22222222-2222-4222-8222-222222222222';
const OTHER_UUID = '33333333-3333-4333-8333-333333333333';
const encode = (text: string): Uint8Array => new TextEncoder().encode(text);
const decode = (bytes: Uint8Array | undefined): string => new TextDecoder().decode(bytes);

function manifest(name: string, uuid: string, version: number[] = [1, 0, 0]): string {
  return `${JSON.stringify({ format_version: 2, header: { name, uuid, version } }, null, 2)}\n`;
}

function pack(
  role: BedrockDevPack['role'],
  name: string,
  uuid: string,
  extra: Record<string, string> = {},
  version?: number[],
): BedrockDevPack {
  return {
    role,
    files: [
      { path: 'manifest.json', bytes: encode(manifest(name, uuid, version)) },
      ...Object.entries(extra).map(([path, text]) => ({ path, bytes: encode(text) })),
    ],
  };
}

const ADDON = [
  pack('behaviour', 'Ruby Tools', BP_UUID, { 'items/ruby.json': '{}' }),
  pack('resources', 'Ruby Tools', RP_UUID, { 'textures/items/ruby.png': 'png' }),
];

/** A renaming memory file system that also checks every visible pack folder is whole. */
function machine(): StagingMemoryFs & { halfMade: string[]; before: Set<string> } {
  const fs = new StagingMemoryFs() as StagingMemoryFs & { halfMade: string[]; before: Set<string> };
  fs.watched = [];
  fs.halfMade = [];
  fs.before = new Set();
  const check = (): void => {
    for (const parent of [BP, RP]) {
      for (const dir of fs.dirs) {
        if (!dir.startsWith(`${parent}/`)) continue;
        const name = dir.slice(parent.length + 1);
        if (name.includes('/') || name.startsWith('.') || fs.before.has(dir)) continue;
        if (!fs.files.has(`${dir}/manifest.json`)) fs.halfMade.push(dir);
      }
    }
  };
  for (const op of ['writeFile', 'mkdirp', 'remove', 'rename'] as const) {
    const original = fs[op].bind(fs) as (...args: string[]) => Promise<void>;
    (fs as unknown as Record<string, unknown>)[op] = async (...args: string[]) => {
      await original(...args);
      check();
    };
  }
  return fs;
}

describe('bedrock/dev-packs: writing an add-on as development packs', () => {
  it('names a pack’s folder by the name given, made safe, over its manifest’s (B1434)', async () => {
    const fs = machine();
    const named = [
      { ...pack('behaviour', 'pack.name', BP_UUID), name: 'Ruby: Tools behaviour' },
      { ...pack('resources', 'pack.name', RP_UUID), name: 'Ruby: Tools resources' },
    ];
    const result = await writeBedrockDevPacks(fs, FOLDERS, named, ['a', 'b']);
    expect(result.ok && result.written.map((one) => one.folder)).toEqual([
      `${BP}/Ruby Tools behaviour`,
      `${RP}/Ruby Tools resources`,
    ]);
  });

  it('writes both packs as folders named from their manifests', async () => {
    const fs = machine();
    const result = await writeBedrockDevPacks(fs, FOLDERS, ADDON, ['a', 'b']);
    expect(result).toEqual({
      ok: true,
      written: [
        {
          role: 'behaviour',
          folder: `${BP}/Ruby Tools`,
          name: 'Ruby Tools',
          uuid: BP_UUID,
          version: [1, 0, 0],
          replaced: [],
        },
        {
          role: 'resources',
          folder: `${RP}/Ruby Tools`,
          name: 'Ruby Tools',
          uuid: RP_UUID,
          version: [1, 0, 0],
          replaced: [],
        },
      ],
    });
    expect(decode(fs.files.get(`${BP}/Ruby Tools/items/ruby.json`))).toBe('{}');
    expect(decode(fs.files.get(`${RP}/Ruby Tools/textures/items/ruby.png`))).toBe('png');
    // Nothing left of the staging folders, and no folder was ever visible half made.
    expect([...fs.dirs].filter((dir) => dir.includes('.msm-staging'))).toEqual([]);
    expect(fs.halfMade).toEqual([]);
  });

  it("replaces MSM's earlier folder by UUID, also under an old name, and leaves another add-on's alone", async () => {
    const fs = machine();
    fs.seed(`${BP}/Ruby Tools/manifest.json`, manifest('Ruby Tools', BP_UUID));
    fs.seed(`${BP}/Ruby Tools/items/old.json`, 'old');
    fs.seed(`${RP}/Old Name/manifest.json`, manifest('Old Name', RP_UUID.toUpperCase()));
    fs.seed(`${RP}/Ruby Tools/manifest.json`, manifest('Ruby Tools', OTHER_UUID));
    fs.seed(`${RP}/Ruby Tools/textures/theirs.png`, 'theirs');
    fs.seed(`${RP}/No manifest/readme.txt`, 'mine');
    fs.before.add(`${RP}/No manifest`);
    const update = [
      pack('behaviour', 'Ruby Tools', BP_UUID, { 'items/ruby.json': '{"v":2}' }, [1, 0, 1]),
      pack('resources', 'Ruby Tools', RP_UUID, { 'textures/items/ruby.png': 'png2' }, [1, 0, 1]),
    ];
    const result = await writeBedrockDevPacks(fs, FOLDERS, update, ['a', 'b']);
    expect(result.ok).toBe(true);
    const [behaviour, resources] = result.written;
    expect(behaviour).toMatchObject({
      name: 'Ruby Tools',
      version: [1, 0, 1],
      replaced: [`${BP}/Ruby Tools`],
    });
    expect(fs.files.has(`${BP}/Ruby Tools/items/old.json`)).toBe(false);
    expect(decode(fs.files.get(`${BP}/Ruby Tools/items/ruby.json`))).toBe('{"v":2}');
    // The resource pack's name is another add-on's, so it takes the next; its old folder goes.
    expect(resources).toMatchObject({ name: 'Ruby Tools (2)', replaced: [`${RP}/Old Name`] });
    expect(fs.dirs.has(`${RP}/Old Name`)).toBe(false);
    expect(decode(fs.files.get(`${RP}/Ruby Tools/textures/theirs.png`))).toBe('theirs');
    expect(decode(fs.files.get(`${RP}/Ruby Tools/manifest.json`))).toContain(OTHER_UUID);
    expect(decode(fs.files.get(`${RP}/No manifest/readme.txt`))).toBe('mine');
    expect(fs.halfMade).toEqual([]);
    // Written again: the same folders, nothing else touched.
    const again = await writeBedrockDevPacks(fs, FOLDERS, update, ['c', 'd']);
    expect(again.ok && again.written.map((one) => one.name)).toEqual([
      'Ruby Tools',
      'Ruby Tools (2)',
    ]);
    expect(fs.files.has(`${RP}/Ruby Tools/textures/theirs.png`)).toBe(true);
  });

  it('refuses a path leaving the pack folder and writes nothing of that pack', async () => {
    for (const path of [
      '../escape.json',
      'a/../../b.json',
      '/abs.json',
      'a\\b.json',
      'C:/x',
      'a//b',
      '',
    ]) {
      const fs = machine();
      const result = await writeBedrockDevPacks(
        fs,
        FOLDERS,
        [pack('behaviour', 'Ruby Tools', BP_UUID, { [path]: 'x' })],
        ['a'],
      );
      expect(result.ok ? 'ok' : result.code, path).toBe('unsafe-path');
      expect(fs.log, path).toEqual([]);
    }
  });

  it("refuses an earlier folder of MSM's whose real path leaves the development folder", async () => {
    const fs = machine();
    fs.seed('/elsewhere/Ruby Tools/manifest.json', manifest('Ruby Tools', BP_UUID));
    fs.link(`${BP}/Ruby Tools`, '/elsewhere/Ruby Tools');
    const result = await writeBedrockDevPacks(fs, FOLDERS, [ADDON[0] as BedrockDevPack], ['a']);
    expect(result.ok ? 'ok' : result.code).toBe('outside-folder');
    expect(fs.files.has('/elsewhere/Ruby Tools/manifest.json')).toBe(true);
    expect(fs.log.filter((entry) => !entry.includes('.msm-staging'))).toEqual([]);
  });

  it('puts an earlier folder back when the move into place fails', async () => {
    const fs = machine();
    fs.seed(`${BP}/Ruby Tools/manifest.json`, manifest('Ruby Tools', BP_UUID));
    const rename = fs.rename.bind(fs);
    let calls = 0;
    fs.rename = async (from: string, to: string) => {
      calls += 1;
      if (calls === 2) throw new Error('EPERM');
      await rename(from, to);
    };
    const result = await writeBedrockDevPacks(fs, FOLDERS, [ADDON[0] as BedrockDevPack], ['a']);
    expect(result.ok ? 'ok' : result.code).toBe('write-failed');
    expect(fs.files.has(`${BP}/Ruby Tools/manifest.json`)).toBe(true);
    expect([...fs.dirs].filter((dir) => dir.includes('.msm-staging'))).toEqual([]);
  });

  it('refuses the Store app game, a file system without rename, a bad manifest and a relative folder', async () => {
    const store = await writeBedrockDevPacks(
      machine(),
      bedrockDevFoldersIn('/x/com.mojang', 'store-app'),
      ADDON,
    );
    expect(store.ok ? 'ok' : store.code).toBe('not-writable');
    const plain = await writeBedrockDevPacks(new MemoryInstallFileSystem(), FOLDERS, ADDON);
    expect(plain.ok ? 'ok' : plain.code).toBe('no-rename');
    const bad = await writeBedrockDevPacks(machine(), FOLDERS, [
      { role: 'behaviour', files: [{ path: 'manifest.json', bytes: encode('{"header":{}}') }] },
    ]);
    expect(bad.ok ? 'ok' : bad.code).toBe('bad-manifest');
    const relative = await writeBedrockDevPacks(
      machine(),
      { behaviour: 'packs', resources: 'packs', writable: true },
      ADDON,
    );
    expect(relative.ok ? 'ok' : relative.code).toBe('not-absolute');
  });

  it('clears only stamped staging leftovers of an earlier run', async () => {
    const fs = machine();
    fs.seed(
      `${BP}/.msm-staging/old-run/.msm-managed.json`,
      '{"generator":"MCSuperMods","staging":true}',
    );
    fs.seed(`${BP}/.msm-staging/old-run/pack/manifest.json`, manifest('x', BP_UUID));
    fs.seed(`${BP}/.msm-staging/not-ours/file.txt`, 'keep');
    await writeBedrockDevPacks(fs, FOLDERS, [ADDON[0] as BedrockDevPack], ['a']);
    expect(fs.dirs.has(`${BP}/.msm-staging/old-run`)).toBe(false);
    expect(fs.files.has(`${BP}/.msm-staging/not-ours/file.txt`)).toBe(true);
  });

  it('makes folder names safe on Windows', () => {
    expect(safeBedrockPackFolderName('Ruby: Tools?', 'behaviour')).toBe('Ruby Tools');
    expect(safeBedrockPackFolderName('a/b\\c*"<>|', 'behaviour')).toBe('a b c');
    expect(safeBedrockPackFolderName('Ends with dot. ', 'resources')).toBe('Ends with dot');
    expect(safeBedrockPackFolderName('CON', 'resources')).toBe('CON pack');
    expect(safeBedrockPackFolderName('..', 'behaviour')).toBe('MSM behaviour pack');
    expect(safeBedrockPackFolderName('\u0000\u0001', 'resources')).toBe('MSM resource pack');
    expect(safeBedrockPackFolderName('x'.repeat(100), 'behaviour')).toHaveLength(64);
  });

  it('reads a header and groups the export folders by role', () => {
    expect(readBedrockManifestHeader(encode(manifest('A', BP_UUID, [1, 2, 3])))).toEqual({
      name: 'A',
      uuid: BP_UUID,
      version: [1, 2, 3],
    });
    expect(readBedrockManifestHeader(encode('{"header":{"uuid":"u","version":"2.0.1"}}'))).toEqual({
      name: '',
      uuid: 'u',
      version: [2, 0, 1],
    });
    expect(readBedrockManifestHeader(encode('{"header":{"uuid":"u","version":[1,0]}}'))).toBe(null);
    expect(readBedrockManifestHeader(encode('// not json'))).toBe(null);
    const packs = bedrockDevPacksFromFolders(
      [
        { path: 'MSM Bedrock report.txt', bytes: encode('report') },
        { path: 'Ruby resources/manifest.json', bytes: encode(manifest('R', RP_UUID)) },
        { path: 'Ruby behaviour/manifest.json', bytes: encode(manifest('B', BP_UUID)) },
        { path: 'Ruby behaviour/items/a.json', bytes: encode('{}') },
        { path: 'Stray/notes.txt', bytes: encode('x') },
      ],
      (bytes) => (decode(bytes).includes(BP_UUID) ? 'behaviour' : 'resources'),
    );
    expect(packs.map((one) => [one.role, one.name, one.files.map((file) => file.path)])).toEqual([
      ['behaviour', 'Ruby behaviour', ['manifest.json', 'items/a.json']],
      ['resources', 'Ruby resources', ['manifest.json']],
    ]);
  });
});
