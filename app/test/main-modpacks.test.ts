import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createModpackService } from '../src/main/platform/modpacks';
import { writeFileAtomic } from '../src/main/platform/node-platform';

let temp: string;
let roots: string[];
let picks: (string | null)[];

function service(
  download?: (url: string) => Promise<Uint8Array>,
  post?: (url: string, body: string) => Promise<Uint8Array>,
) {
  return createModpackService({
    settings: {
      modpackRoots: async () => roots,
      addModpackRoot: async (root) => {
        if (!roots.includes(root)) roots.push(root);
        return roots;
      },
      removeModpackRoot: async (root) => {
        roots = roots.filter((entry) => entry !== root);
        return roots;
      },
    },
    pickDirectory: async () => picks.shift() ?? null,
    writeFileAtomic,
    caseInsensitive: false,
    ...(download === undefined ? {} : { download }),
    ...(post === undefined ? {} : { post }),
  });
}

async function project(name: string, files: Record<string, string> = {}): Promise<string> {
  const root = join(temp, name);
  await mkdir(root, { recursive: true });
  await writeFile(
    join(root, 'msm.project.json'),
    JSON.stringify({ formatVersion: 1, name, namespaces: [name], targets: ['mc-26.3'] }),
  );
  for (const [path, text] of Object.entries(files)) {
    await mkdir(join(root, path, '..'), { recursive: true });
    await writeFile(join(root, path), text);
  }
  return root;
}

beforeEach(async () => {
  temp = await mkdtemp(join(tmpdir(), 'msm-modpacks-'));
  roots = [];
  picks = [];
});

afterEach(async () => {
  await rm(temp, { recursive: true, force: true });
});

describe('modpack service', () => {
  it('reads a member card: things, target and the mod element, only for a listed member (B750)', async () => {
    const s = service();
    const ruby = await project('ruby', {
      'content/ruby/item/gem.json': '{"kind":"msm:item"}',
      'content/ruby/block/ore.json': '{"kind":"msm:block"}',
      'content/ruby/mod/mod.json': JSON.stringify({
        kind: 'msm:mod',
        data: { mod_id: 'ruby_mod', name: 'Ruby Mod', version: '2.1.0' },
      }),
    });
    const plain = await project('plain');
    picks.push(join(temp, 'pack'));
    await s.create('Pack', 'mc-26.3');
    await s.addProject(join(temp, 'pack'), ruby);
    await s.addProject(join(temp, 'pack'), plain);
    const card = await s.memberSummary(join(temp, 'pack'), '../ruby');
    expect(card).toMatchObject({
      things: 2,
      picture: null,
      target: 'mc-26.3',
      modId: 'ruby_mod',
      modName: 'Ruby Mod',
      modVersion: '2.1.0',
    });
    expect(await s.memberSummary(join(temp, 'pack'), '../plain')).toMatchObject({
      things: 0,
      modId: null,
      modName: null,
      modVersion: null,
    });
    await expect(s.memberSummary(join(temp, 'pack'), '../secret')).rejects.toThrow(/not a project/);
    await expect(s.memberSummary(join(temp, 'elsewhere'), '../ruby')).rejects.toThrow(
      /not in the Modpacks list/,
    );
    await rm(plain, { recursive: true, force: true });
    await expect(s.memberSummary(join(temp, 'pack'), '../plain')).rejects.toThrow(/not found/);
  });

  it('creates a modpack, adds projects relatively and lists it', async () => {
    const s = service();
    const ruby = await project('ruby', { 'content/ruby/item/gem.json': '{}' });
    picks.push(join(temp, 'pack'));
    const created = await s.create('  ', 'mc-26.3');
    expect(created?.modpack.name).toBe('My modpack');
    const added = await s.addProject(join(temp, 'pack'), ruby);
    expect(added?.modpack.projects).toEqual([{ path: '../ruby' }]);
    expect(added?.members[0]).toMatchObject({ found: true, name: 'ruby', targetId: 'mc-26.3' });
    await expect(s.addProject(join(temp, 'pack'), ruby)).rejects.toThrow(/already/);
    await expect(s.addProject(join(temp, 'pack'), temp)).rejects.toThrow(
      /not an MCSuperMods project/,
    );
    expect(await s.list()).toEqual([{ root: join(temp, 'pack'), name: 'My modpack', found: true }]);
    const text = await readFile(join(temp, 'pack', 'msm.modpack.json'), 'utf8');
    expect(text).toMatch(/^\{\n {2}"formatVersion": 1,/);
  });

  it('snapshots only listed members, only their project files, and never follows links', async () => {
    const s = service();
    const ruby = await project('ruby', {
      'content/ruby/item/gem.json': '{"kind":"msm:item"}',
      'assets/ruby/textures/item/gem.png': 'png',
      '.msm/trash/old.json': 'trash',
      'notes.txt': 'not part of the project',
    });
    await writeFile(join(temp, 'secret.txt'), 'secret');
    await symlink(join(temp, 'secret.txt'), join(ruby, 'content', 'link.txt'));
    picks.push(join(temp, 'pack'));
    await s.create('Pack', 'mc-26.3');
    await s.addProject(join(temp, 'pack'), ruby);
    const files = await s.readProject(join(temp, 'pack'), '../ruby');
    expect(files.map((file) => file.path).sort()).toEqual([
      'assets/ruby/textures/item/gem.png',
      'content/ruby/item/gem.json',
      'msm.project.json',
    ]);
    await expect(s.readProject(join(temp, 'pack'), '../secret')).rejects.toThrow(/not a project/);
    await expect(s.readProject(join(temp, 'elsewhere'), '../ruby')).rejects.toThrow(
      /not in the Modpacks list/,
    );
  });

  it('writes only valid modpacks and forgets without deleting', async () => {
    const s = service();
    picks.push(join(temp, 'pack'));
    const view = await s.create('Pack', 'mc-26.3');
    if (view === null) throw new Error('not created');
    await expect(
      s.write(view.root, { ...view.modpack, projects: [{ path: 'a\\b' }] }),
    ).rejects.toThrow();
    const renamed = await s.write(view.root, { ...view.modpack, name: 'Renamed', version: '2.0' });
    expect(renamed.modpack).toMatchObject({ name: 'Renamed', version: '2.0' });
    await s.forget(view.root);
    expect(await s.list()).toEqual([]);
    expect(await readFile(join(view.root, 'msm.modpack.json'), 'utf8')).toContain('Renamed');
  });

  it('turns Modrinth lookup failures into plain errors', async () => {
    const s = service(async (url) => {
      throw new Error(`GET ${url} returned HTTP 404.`);
    });
    await expect(s.lookupMod('nope', '26.3')).rejects.toThrow('Modrinth has no such project.');
  });

  it('checks pinned mods for another version in one call, with plain errors (ADR 0136 D9)', async () => {
    const posted: string[] = [];
    const s = service(undefined, async (url) => {
      posted.push(url);
      return new TextEncoder().encode(
        JSON.stringify({
          ['a'.repeat(40)]: {
            id: 'NEWVER01',
            project_id: 'AANobbMI',
            version_number: '0.7.0',
            files: [
              {
                primary: true,
                filename: 'sodium-0.7.0.jar',
                url: 'https://cdn.modrinth.com/data/AANobbMI/versions/NEWVER01/sodium-0.7.0.jar',
                hashes: { sha1: 'c'.repeat(40), sha512: 'd'.repeat(128) },
                size: 7,
              },
            ],
          },
        }),
      );
    });
    const updates = await s.checkMods(['a'.repeat(40), 'b'.repeat(40)], '99.2');
    expect(posted).toEqual(['https://api.modrinth.com/v2/version_files/update']);
    expect(updates.map((update) => [update.from, update.file.versionId])).toEqual([
      ['a'.repeat(40), 'NEWVER01'],
    ]);
    const offline = service(undefined, async () => {
      throw new Error('fetch failed');
    });
    await expect(offline.checkMods(['a'.repeat(40)], '99.2')).rejects.toThrow(
      'Modrinth could not be reached: fetch failed',
    );
  });
});
