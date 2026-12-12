/**
 * The add-on (ADR 0151 D11; B1252): ADR 0150's catalogue, copy model, classification, banner and
 * Put back over a mod's own files, each change and each put back one undo step; the add-on's
 * record, the mod's listing, Play's field and the packs' paths. The mod is a made-up one: MSM's
 * own names, pictures from `makePng` and JSON written here; nobody's real mod.
 */

import { createMemoryFileSystem, type Project, utf8 } from '@msm/core';
import { describe, expect, it } from 'vitest';
import {
  ADD_ON_SETTING,
  addOnOf,
  addOnPackNames,
  addOnPackOf,
  addOnProject,
  addOnWords,
  baseListingOf,
  makeAddOn,
  modNamespacesOf,
  playAddOnOf,
  readBaseFile,
  requiredModsOf,
} from '../../src/renderer/src/bring-in/add-on';
import {
  baseFileOf,
  onPlayWithChangedCopy,
  playsWithChangedCopy,
  setPlayWithChangedCopy,
  testChangedCopyOf,
} from '../../src/renderer/src/bring-in/add-on-play';
import {
  readSourceRecord,
  type SourceRecord,
  sourceRecordJson,
} from '../../src/renderer/src/bring-in/source-record';
import {
  type MinecraftEntry,
  type MinecraftListing,
  minecraftCatalogue,
} from '../../src/renderer/src/minecraft-files/catalogue';
import { baseChangesOf } from '../../src/renderer/src/minecraft-files/classify';
import { changeOf, putBack } from '../../src/renderer/src/minecraft-files/copy-model';
import type { BringInOpened, BringInPlatform } from '../../src/shared/bring-in';
import type { TestInMinecraftChangedCopy } from '../../src/shared/platform';
import { bringInOpenedSample } from '../helpers/bring-in-samples';
import { makePng } from '../helpers/synthetic-jar';
import { placesFor } from '../minecraft-files/fixture';
import { newSession } from '../session-fixture';

const SHA = 'c'.repeat(128);
const json = (value: unknown) => utf8.encode(JSON.stringify(value));

/** The made-up mod's files, at its own paths in the namespace `lumen`. */
const MOD_FILES: Readonly<Record<string, Uint8Array>> = {
  'assets/lumen/textures/block/lamp.png': makePng(16, 16),
  'assets/lumen/blockstates/lamp.json': json({
    variants: {
      'lit=false': { model: 'lumen:block/lamp' },
      'lit=true': { model: 'lumen:block/lamp_on' },
    },
  }),
  'assets/lumen/lang/en_us.json': json({ 'block.lumen.lamp': 'Made-up lamp' }),
  'data/lumen/recipe/lamp.json': json({
    type: 'minecraft:crafting_shapeless',
    ingredients: ['minecraft:torch'],
    result: { id: 'lumen:lamp', count: 1 },
  }),
  'data/lumen/tags/block/glowing.json': json({ values: ['lumen:lamp'] }),
};

const LISTING: MinecraftListing = {
  version: 'test',
  jar: Object.entries(MOD_FILES).map(([path, bytes]) => ({ path, size: bytes.length })),
  store: [],
};

/** The record of the made-up mod as Bring it in writes it. */
function modRecord(): SourceRecord {
  return {
    name: 'Lumen',
    authors: ['MSM test'],
    licence: { id: 'MIT' },
    sha512: SHA,
    fileName: 'lumen-1.0.jar',
    kind: 'fabric-mod',
    broughtIn: '2026-12-11T00:00:00.000Z',
    version: '1.0',
  };
}

async function setUp() {
  const fs = createMemoryFileSystem();
  const { session } = newSession(fs);
  await session.newProject();
  const places = await placesFor(session.target);
  const entries = minecraftCatalogue({
    listing: LISTING,
    places,
    names: null,
    namespaces: ['lumen'],
  }).entries;
  const entry = (path: string): MinecraftEntry => {
    const found = entries.find((each) => each.path === path);
    if (found === undefined) throw new Error(`No entry for ${path}`);
    return found;
  };
  const project = () => session.snapshot.project as Project;
  const listed = new Set(LISTING.jar.map((file) => file.path));
  const changes = () => baseChangesOf(project(), ['lumen'], listed, places);
  const change = async (path: string, options: { sidecar?: Uint8Array } = {}) => {
    const found = entry(path);
    const keyed = found.role === 'language' || found.how === 'by-key';
    const made = changeOf(found, keyed ? null : (MOD_FILES[path] ?? null), project(), {
      base: 'Lumen',
      ...options,
    });
    await session.applyChangeset(made.items, made.label, { writes: made.writes });
    return made;
  };
  return { fs, session, places, entries, entry, project, changes, change };
}

describe('the catalogue over a mod’s own files (ADR 0151 D11)', () => {
  it('places each file of the mod in its namespace, with the mod’s ids', async () => {
    const { entries } = await setUp();
    expect(entries.map((entry) => [entry.packPath, entry.id, entry.how]).sort()).toEqual([
      ['assets/lumen/blockstates/lamp.json', 'lumen:lamp', 'replaces'],
      ['assets/lumen/lang/en_us.json', 'lumen:en_us', 'by-key'],
      ['assets/lumen/textures/block/lamp.png', 'lumen:block/lamp', 'replaces'],
      ['data/lumen/recipe/lamp.json', 'lumen:lamp', 'replaces'],
      ['data/lumen/tags/block/glowing.json', 'lumen:glowing', 'adds-to'],
    ]);
  });

  it('leaves another namespace’s files out, as Minecraft’s catalogue does', async () => {
    const places = await placesFor();
    const { entries, unplaced } = minecraftCatalogue({
      listing: LISTING,
      places,
      names: null,
      namespaces: ['other_mod'],
    });
    expect(entries).toEqual([]);
    expect(unplaced.length).toBe(LISTING.jar.length);
  });
});

describe('Change this in Lumen, Compare and Put Lumen’s back (ADR 0151 D11)', () => {
  it('changes a picture at the mod’s path in one undo step, and puts it back in one', async () => {
    const { fs, session, change, changes, project } = await setUp();
    const made = await change('assets/lumen/textures/block/lamp.png');
    expect(made.label).toMatch(/^Change Lumen's /);
    expect(session.snapshot.undoLabel).toBe(made.label);
    expect(await fs.readFile('assets/lumen/textures/block/lamp.png')).toEqual(
      MOD_FILES['assets/lumen/textures/block/lamp.png'],
    );
    const [record] = changes();
    expect(record).toEqual({
      packPath: 'assets/lumen/textures/block/lamp.png',
      how: 'replaces',
      asset: 'textures/block/lamp.png',
      namespace: 'lumen',
    });
    if (record === undefined) throw new Error('No change');
    const target = { asset: record.asset ?? '', namespace: 'lumen' };
    const back = putBack(project(), target, 'Lamp', { base: 'Lumen' });
    expect(back.label).toBe("Put Lumen's Lamp back");
    await session.applyChangeset(back.items, back.label, { removes: back.removeAssets });
    expect(changes()).toEqual([]);
    expect(session.undo()).toBe(true);
    expect(changes()).toHaveLength(1);
  });

  it('changes a recipe whole and puts it back, one undo step each', async () => {
    const { session, change, changes, project } = await setUp();
    await change('data/lumen/recipe/lamp.json');
    expect(changes()).toEqual([
      {
        packPath: 'data/lumen/recipe/lamp.json',
        how: 'replaces',
        element: 'lumen:lamp',
        namespace: 'lumen',
      },
    ]);
    const element = project()
      .namespaces.find((each) => each.name === 'lumen')
      ?.elements.find((each) => each.kind === 'minecraft:recipe');
    expect(element?.data).toMatchObject({ result: { id: 'lumen:lamp' } });
    const back = putBack(project(), { element: 'lumen:lamp', kind: 'minecraft:recipe' }, 'Lamp', {
      base: 'Lumen',
    });
    await session.applyChangeset(back.items, back.label);
    expect(session.snapshot.undoLabel).toBe("Put Lumen's Lamp back");
    expect(changes()).toEqual([]);
    expect(session.undo()).toBe(true);
    expect(changes()).toHaveLength(1);
  });

  it('adds to the mod’s tag until one of its entries is taken out', async () => {
    const { session, change, changes } = await setUp();
    await change('data/lumen/tags/block/glowing.json');
    expect(changes()).toEqual([
      expect.objectContaining({ packPath: 'data/lumen/tags/block/glowing.json', how: 'adds-to' }),
    ]);
    const tag = changes()[0]?.element;
    expect(tag).toBe('lumen:glowing');
    session.setElementData('lumen:glowing', { replace: true, values: ['minecraft:stone'] });
    expect(changes()[0]?.how).toBe('replaces');
  });

  it('changes the mod’s words one line at a time and puts one line back', async () => {
    const { session, change, changes, project } = await setUp();
    const made = await change('assets/lumen/lang/en_us.json');
    expect('element' in made.opens && made.opens.element).toBe('lumen:en_us');
    session.setElementData('lumen:en_us', { 'block.lumen.lamp': 'Glow lamp', 'msm.two': 'Two' });
    expect(changes()).toEqual([
      expect.objectContaining({ packPath: 'assets/lumen/lang/en_us.json', how: 'by-key' }),
    ]);
    const back = putBack(project(), { element: 'lumen:en_us', line: 'msm.two' }, 'Two', {
      base: 'Lumen',
    });
    await session.applyChangeset(back.items, back.label);
    expect(
      project()
        .namespaces.find((each) => each.name === 'lumen')
        ?.elements.find((each) => each.id === 'lumen:en_us')?.data,
    ).toEqual({ 'block.lumen.lamp': 'Glow lamp' });
    expect(session.undo()).toBe(true);
  });

  it('writes a block state whole (the game merges a part variant by variant, B1247 G2)', async () => {
    const { change, changes, project } = await setUp();
    await change('assets/lumen/blockstates/lamp.json');
    const state = project()
      .namespaces.find((each) => each.name === 'lumen')
      ?.elements.find((each) => each.kind === 'minecraft:block_definition');
    expect(Object.keys((state?.data as { variants?: object } | undefined)?.variants ?? {})).toEqual(
      ['lit=false', 'lit=true'],
    );
    expect(changes()[0]?.how).toBe('replaces');
  });

  it('lowers the changes at the mod’s own paths, into the data pack and the resource pack', async () => {
    const { session, change } = await setUp();
    await change('data/lumen/recipe/lamp.json');
    await change('assets/lumen/textures/block/lamp.png');
    const lowered = await session.lowerExpandedProject();
    const paths = lowered.files.map((file) => file.path);
    expect(paths).toContain('data/lumen/recipe/lamp.json');
    expect(addOnPackOf('data/lumen/recipe/lamp.json', ['lumen'])).toEqual({
      pack: 'data',
      changesMod: true,
    });
    expect(addOnPackOf('assets/lumen/textures/block/lamp.png', ['lumen'])).toEqual({
      pack: 'resource',
      changesMod: true,
    });
    expect(addOnPackOf('data/my_mod/recipe/own.json', ['lumen'])).toEqual({
      pack: 'data',
      changesMod: false,
    });
    expect(addOnPackOf('fabric.mod.json', ['lumen'])).toEqual({ pack: null, changesMod: false });
  });
});

describe('the add-on’s record, Play’s field and the packs (ADR 0151 D11)', () => {
  async function made() {
    const { session } = await setUp();
    return addOnProject({
      mod: modRecord(),
      base: { original: 'original/lumen-1.0.jar' },
      namespaces: ['lumen'],
      folderName: 'Lumen changes',
      targetId: session.target.id,
      plugins: [],
      registry: session.registry,
      now: () => '2026-12-11T12:00:00.000Z',
    });
  }

  it('makes the add-on’s project: the mod’s record with its base, and its namespaces', async () => {
    const { project, files } = await made();
    expect(project.name).toBe('Lumen changes');
    expect(project.namespaces.map((each) => each.name)).toEqual(['lumen', 'lumen_changes']);
    expect(project.settings[ADD_ON_SETTING]).toEqual({ namespaces: ['lumen'] });
    const addOn = addOnOf(project);
    expect(addOn).toMatchObject({
      name: 'Lumen',
      namespaces: ['lumen'],
      base: { original: 'original/lumen-1.0.jar' },
      record: { sha512: SHA, licence: { id: 'MIT' }, broughtIn: '2026-12-11T12:00:00.000Z' },
    });
    expect(files.map((file) => file.path)).toContain('msm.project.json');
    // The brought-in mod itself is not an add-on.
    expect(addOnOf({ settings: { 'msm.source': [] } })).toBeUndefined();
    expect(readSourceRecord({ 'msm.source': modRecord() as never }).state).toBe('ok');
  });

  it('gives Play the mod from the add-on’s copy, or says why it cannot', async () => {
    const addOn = addOnOf((await made()).project);
    if (addOn === undefined) throw new Error('No add-on');
    const jar = utf8.encode('made-up jar');
    expect(
      await playAddOnOf(addOn, async (path) => (path === 'original/lumen-1.0.jar' ? jar : null)),
    ).toEqual({
      namespaces: ['lumen'],
      base: { original: { fileName: 'lumen-1.0.jar', sha512: SHA, data: jar } },
    });
    expect(await playAddOnOf(addOn, async () => null)).toBe(
      "Your add-on's copy of Lumen is missing from its original folder, so Play cannot put Lumen in.",
    );
    const modrinth = {
      projectId: 'p',
      versionId: 'v',
      title: 'Lumen',
      fileName: 'lumen-1.0.jar',
      url: 'https://cdn.modrinth.com/data/p/versions/v/lumen-1.0.jar',
      sha1: 'd'.repeat(40),
      sha512: SHA,
      size: 3,
    };
    expect(await playAddOnOf({ ...addOn, base: { modrinth } }, async () => null)).toEqual({
      namespaces: ['lumen'],
      base: { modrinth },
    });
  });

  it('gives Play the changed copy, made at the Play, once the add-on plays with it (B1258)', async () => {
    const addOn = addOnOf((await made()).project);
    if (addOn === undefined) throw new Error('No add-on');
    const jar = utf8.encode('made-up jar');
    const copy = utf8.encode('made-up changed jar');
    const read = async (path: string) => (path === 'original/lumen-1.0.jar' ? jar : null);
    let makes = 0;
    const seen: boolean[] = [];
    const stop = onPlayWithChangedCopy(() => seen.push(playsWithChangedCopy(addOn)));
    setPlayWithChangedCopy(addOn, async () => {
      makes += 1;
      return { fileName: 'lumen-1.0-changed.jar', data: copy };
    });
    expect(await playAddOnOf(addOn, read)).toEqual({
      namespaces: ['lumen'],
      base: { original: { fileName: 'lumen-1.0.jar', sha512: SHA, data: jar } },
      changed: { fileName: 'lumen-1.0-changed.jar', data: copy },
    });
    expect(await playAddOnOf(addOn, read)).toHaveProperty('changed');
    expect(makes).toBe(2);
    // A copy that cannot be made stops Play with its sentence.
    setPlayWithChangedCopy(addOn, async () => 'Nope, in words.');
    expect(await playAddOnOf(addOn, read)).toBe('Nope, in words.');
    setPlayWithChangedCopy(addOn, null);
    expect(await playAddOnOf(addOn, read)).not.toHaveProperty('changed');
    expect(seen).toEqual([true, true, false]);
    stop();
  });

  it('gives Play and Test in Minecraft the changed copy of a Modrinth-pinned base (B1350)', async () => {
    const addOn = addOnOf((await made()).project);
    if (addOn === undefined) throw new Error('No add-on');
    const modrinth = {
      projectId: 'p',
      versionId: 'v',
      title: 'Lumen',
      fileName: 'lumen-1.1.jar',
      url: 'https://cdn.modrinth.com/data/p/versions/v/lumen-1.1.jar',
      sha1: 'd'.repeat(40),
      sha512: 'e'.repeat(128),
      size: 3,
    };
    const pinned = { ...addOn, base: { modrinth } };
    const record = { ...pinned.record, base: { modrinth } };
    const project = {
      settings: {
        'msm.source': [sourceRecordJson(record)],
        [ADD_ON_SETTING]: { namespaces: ['lumen'] },
      },
    };
    // The mod's own file as a game finds it: the pin's name and its SHA-512.
    expect(baseFileOf(pinned)).toEqual({ fileName: 'lumen-1.1.jar', sha512: 'e'.repeat(128) });
    expect(baseFileOf(addOn)).toEqual({ fileName: 'lumen-1.0.jar', sha512: SHA });
    const copy = utf8.encode('made-up changed jar');
    setPlayWithChangedCopy(pinned, async () => ({ fileName: 'lumen-1.1-changed.jar', data: copy }));
    try {
      expect(await playAddOnOf(pinned, async () => null)).toEqual({
        namespaces: ['lumen'],
        base: { modrinth },
        changed: { fileName: 'lumen-1.1-changed.jar', data: copy },
      });
      expect(await testChangedCopyOf(project)).toEqual({
        fileName: 'lumen-1.1-changed.jar',
        data: copy,
        replaces: 'lumen-1.1.jar',
      });
    } finally {
      setPlayWithChangedCopy(pinned, null);
    }
  });

  it('Test in Minecraft installs the changed copy in place of the mod, or nothing of it (B1349)', async () => {
    const { project, files } = await made();
    const fs = createMemoryFileSystem();
    for (const file of files) await fs.writeFile(file.path, utf8.encode(file.text));
    const { session, platform } = newSession(fs);
    // A made-up runtime jar to nest (MSM's own bytes).
    platform.exports = {
      ...platform.exports,
      runtimeJar: async () => new Uint8Array([0x50, 0x4b, 0x05, 0x06, 1, 2, 3]),
    };
    expect((await session.openProject()).ok).toBe(true);
    const runs: unknown[][] = [];
    platform.testInMinecraft.run = async (...args: unknown[]) => {
      runs.push(args);
      return {
        jarPath: '/game/mods/lumen_changes.jar',
        replaced: false,
        removed: [],
        fabricApi: 'present',
        fabricApiFile: 'fabric-api.jar',
        launched: false,
        note: null,
      };
    };
    const addOn = addOnOf(project);
    if (addOn === undefined) throw new Error('No add-on');

    // Without a changed copy: as before, the content jar alone.
    expect(await testChangedCopyOf(project)).toBeUndefined();
    expect((await session.testInMinecraft()).ok).toBe(true);
    expect(runs[0]?.[3]).toBeUndefined();

    // With one: the copy made now, in place of the mod's own file.
    const copy = utf8.encode('made-up changed jar');
    let makes = 0;
    setPlayWithChangedCopy(addOn, async () => {
      makes += 1;
      return { fileName: 'lumen-1.0-changed.jar', data: copy };
    });
    const wanted: TestInMinecraftChangedCopy = {
      fileName: 'lumen-1.0-changed.jar',
      data: copy,
      replaces: 'lumen-1.0.jar',
    };
    expect(await testChangedCopyOf(project)).toEqual(wanted);
    expect((await session.testInMinecraft()).ok).toBe(true);
    expect(runs[1]?.[3]).toEqual(wanted);
    expect(makes).toBe(2);

    // A copy that cannot be made stops it with its sentence, before anything is installed.
    setPlayWithChangedCopy(addOn, async () => 'Nope, in words.');
    await expect(session.testInMinecraft()).rejects.toThrow('Nope, in words.');
    expect(runs).toHaveLength(2);
    setPlayWithChangedCopy(addOn, null);
  });

  it('names the packs Export writes, with the mod and its version', async () => {
    const addOn = addOnOf((await made()).project);
    if (addOn === undefined) throw new Error('No add-on');
    expect(addOnPackNames(addOn)).toEqual({
      dataPack: 'Lumen changes for Lumen 1.0 data pack.zip',
      resourcePack: 'Lumen changes for Lumen 1.0 resource pack.zip',
    });
    expect(addOnWords('Lumen')).toMatchObject({
      change: 'Change this in Lumen',
      banner: 'This changes Lumen itself',
      compare: "Compare with Lumen's",
      putBack: "Put Lumen's back",
      group: 'Changes to Lumen',
    });
  });

  it('reads the mod’s namespaces and files, never a nested archive or code', () => {
    const entries = [
      { path: 'fabric.mod.json', size: 9, kind: 'json', nested: false, tooLarge: false },
      { path: 'dev/lumen/Lamp.class', size: 9, kind: 'class', nested: false, tooLarge: false },
      ...LISTING.jar.map((file) => ({ ...file, kind: 'json', nested: false, tooLarge: false })),
      {
        path: 'data/minecraft/tags/block/x.json',
        size: 9,
        kind: 'json',
        nested: false,
        tooLarge: false,
      },
      {
        path: 'data/c/tags/item/lamps.json',
        size: 9,
        kind: 'json',
        nested: false,
        tooLarge: false,
      },
      { path: 'META-INF/jars/inner.jar', size: 9, kind: 'archive', nested: true, tooLarge: false },
    ] as BringInOpened['entries'];
    expect(modNamespacesOf(entries)).toEqual(['c', 'lumen']);
    const listing = baseListingOf({ entries }, ['lumen'], 'test');
    expect(listing.jar.map((file) => file.path)).toEqual(
      LISTING.jar.map((file) => file.path).sort(),
    );
    expect(listing.store).toEqual([]);
  });

  it('lists the mods the mod needs that Play does not put in', () => {
    const need = (id: string) => ({ id, versions: ['*'] });
    expect(
      requiredModsOf({
        depends: [need('minecraft'), need('fabricloader'), need('fabric-api'), need('glowlib')],
      }).map((dependency) => dependency.id),
    ).toEqual(['glowlib']);
    expect(requiredModsOf(undefined)).toEqual([]);
  });

  it('makes the add-on beside the mod from the mod’s copy, and opens it', async () => {
    const calls: string[] = [];
    const opened = {
      ...bringInOpenedSample,
      name: 'lumen-1.0.jar',
      sha512: SHA,
      entries: [
        {
          path: 'assets/lumen/textures/block/lamp.png',
          size: 9,
          kind: 'picture',
          nested: false,
          tooLarge: false,
        },
      ],
    } as BringInOpened;
    let refused = 1;
    const bringIn: Pick<BringInPlatform, 'open' | 'close' | 'writeProject'> = {
      open: async (request) => {
        calls.push(`open ${JSON.stringify(request.source)}`);
        return { ok: true, opened };
      },
      close: async ({ handle }) => {
        calls.push(`close ${handle}`);
      },
      writeProject: async (request) => {
        calls.push(`write ${request.parent} ${request.folderName} ${request.keepOriginal}`);
        if (refused-- > 0) {
          return {
            ok: false,
            reason:
              'A folder of that name is already there and is not empty. Choose another name or folder.',
          };
        }
        return {
          ok: true,
          root: `${request.parent}/${request.folderName}`,
          files: 1,
          copied: 0,
          bytes: 9,
          original: 'kept',
        };
      },
    };
    const { session } = await setUp();
    const shown: string[] = [];
    const said = await makeAddOn(
      {
        bringIn,
        open: async (root) => {
          shown.push(root);
          return { ok: true } as never;
        },
      },
      {
        root: '/mods/Lumen',
        mod: modRecord(),
        targetId: session.target.id,
        plugins: [],
        registry: session.registry,
      },
    );
    expect(said).toBeNull();
    expect(calls).toEqual([
      'open {"type":"path","path":"/mods/Lumen/original/lumen-1.0.jar"}',
      'write /mods Lumen changes true',
      'write /mods Lumen changes 2 true',
      `close ${opened.handle}`,
    ]);
    expect(shown).toEqual(['/mods/Lumen changes 2']);
  });

  it('refuses a copy that changed since the mod was brought in', async () => {
    const { session } = await setUp();
    const bringIn: Pick<BringInPlatform, 'open' | 'close' | 'writeProject'> = {
      open: async () => ({ ok: true, opened: { ...bringInOpenedSample, sha512: 'e'.repeat(128) } }),
      close: async () => undefined,
      writeProject: async () => {
        throw new Error('not written');
      },
    };
    expect(
      await makeAddOn(
        { bringIn, open: async () => ({ ok: true }) as never },
        {
          root: '/m',
          mod: modRecord(),
          targetId: session.target.id,
          plugins: [],
          registry: session.registry,
        },
      ),
    ).toBe('The copy of this mod has changed since it was brought in, so no add-on was made.');
  });

  it('reads a large file of the mod in parts', async () => {
    const whole = utf8.encode('0123456789');
    const bringIn: Pick<BringInPlatform, 'read'> = {
      read: async ({ files }) => {
        const from = files[0]?.from ?? 0;
        return [
          {
            path: files[0]?.path ?? '',
            ok: true,
            bytes: whole.slice(from, from + 4),
            from,
            size: 10,
          },
        ];
      },
    };
    expect(await readBaseFile(bringIn, 'h', 'a.json')).toEqual(whole);
    const missing: Pick<BringInPlatform, 'read'> = {
      read: async ({ files }) => [
        { path: files[0]?.path ?? '', ok: false, reason: 'not-found', message: 'No such file.' },
      ],
    };
    expect(await readBaseFile(missing, 'h', 'a.json')).toBeNull();
  });
});
