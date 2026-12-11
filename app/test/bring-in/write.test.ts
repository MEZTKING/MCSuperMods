/**
 * Writing the new mod (ADR 0151 D7, B1246): the review's plan to main's `writeProject` plan
 * (the project file and every element as core's save writes them, copy instructions for the
 * assets and kept files), written by main's real service run in place and opened by a session;
 * two things of one name written as two files and opened as two things (ADR 0156); the check
 * after the review (D6).
 */

import { ElementKindRegistry, projectFilesOf } from '@msm/core';
import type { SchemaProblem } from '@msm/schemas';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readSourceRecord, SOURCE_SETTING } from '../../src/renderer/src/bring-in/source-record';
import {
  checkPlanElements,
  isWritablePath,
  keptAssetPathOf,
  newModFiles,
  newModFolderName,
  writeNewMod,
} from '../../src/renderer/src/bring-in/write';
import { useUiStore } from '../../src/renderer/src/store/ui-store';
import { DEFAULT_TARGET, KINDS, madeUpStructure, makePng, packMcmeta } from './fixture';
import {
  type BringInRig,
  bringInRig,
  elementIn,
  madeUpOgg,
  madeUpSource,
  newModPlugins,
  textAt,
} from './write-session';

const RECIPE = {
  type: 'minecraft:crafting_shapeless',
  ingredients: ['minecraft:stick'],
  result: { id: 'minecraft:stick', count: 2 },
};

function registry(): ElementKindRegistry {
  const out = new ElementKindRegistry();
  for (const kind of KINDS) out.register(kind);
  return out;
}

/** A made-up content pack: data and looks, a picture, a sound, kept files and a template. */
async function contentPack() {
  return {
    'pack.mcmeta': packMcmeta(DEFAULT_TARGET.packFormats.data),
    'pack.png': makePng(4, 4),
    LICENSE: 'Made-up licence words of an MSM test pack.\n',
    'data/msm_test/recipe/twigs.json': { json: RECIPE },
    'data/msm_test/function/hello.mcfunction': 'say Hello from a made-up pack\n',
    'data/msm_test/structure/hut.nbt': await madeUpStructure(),
    'data/msm_test/profiles/default.json': { json: { height: 4 } },
    'assets/msm_test/textures/block/ruby.png': makePng(2, 2),
    'assets/msm_test/sounds/ruby/chime.ogg': madeUpOgg(),
    'assets/msm_test/optifine/sky/world0/sky1.properties': 'fade=made-up\n',
  };
}

let rig: BringInRig;

beforeEach(async () => {
  rig = await bringInRig();
});

afterEach(async () => {
  await rig.dispose();
});

describe('newModFiles (ADR 0151 D7)', () => {
  it('lays out the project file, every element as core saves it, and a copy for each file', async () => {
    const opened = await rig.openPack(await contentPack());
    const plan = await rig.map(opened);
    const source = madeUpSource();
    const laid = newModFiles({
      plan,
      name: 'Made-up pack',
      folderName: 'Made-up pack',
      registry: registry(),
      plugins: newModPlugins(),
      source,
      now: () => '2026-12-11T00:00:00.000Z',
    });
    const project = JSON.parse(
      laid.files.find((file) => file.path === 'msm.project.json')?.text ?? '{}',
    );
    expect(project).toMatchObject({
      name: 'Made-up pack',
      namespaces: ['msm_test'],
      targets: [plan.target.targetId],
    });
    expect(readSourceRecord(project.settings)).toEqual({ state: 'ok', record: source });
    // Each element file is exactly what core's save writes.
    const saved = projectFilesOf(laid.project, registry());
    for (const file of laid.files) {
      expect(file.text, file.path).toBe(new TextDecoder().decode(saved.get(file.path)));
    }
    expect(laid.files.map((file) => file.path)).toEqual(
      expect.arrayContaining([
        'content/msm_test/recipe/twigs.json',
        'content/msm_test/function/hello.json',
      ]),
    );
    // Pictures, sounds and kept files are copies; the template not read comes in as its bytes.
    expect(Object.fromEntries(laid.copies.map((copy) => [copy.from, copy.to]))).toEqual({
      'pack.png': 'assets/msm_test/pack.png',
      LICENSE: `assets/msm_test/${keptAssetPathOf('datapack', 'LICENSE')}`,
      'data/msm_test/structure/hut.nbt': `assets/msm_test/${keptAssetPathOf('datapack', 'data/msm_test/structure/hut.nbt')}`,
      'data/msm_test/profiles/default.json': `assets/msm_test/${keptAssetPathOf('datapack', 'data/msm_test/profiles/default.json')}`,
      'assets/msm_test/textures/block/ruby.png': 'assets/msm_test/textures/block/ruby.png',
      'assets/msm_test/sounds/ruby/chime.ogg': 'assets/msm_test/sounds/ruby/chime.ogg',
      'assets/msm_test/optifine/sky/world0/sky1.properties': `assets/msm_test/${keptAssetPathOf('resourcepack', 'assets/msm_test/optifine/sky/world0/sky1.properties')}`,
    });
    expect(laid.readLater).toBe(1);
    expect(laid.notWritten).toEqual([]);
  });

  it('gives a pack with no namespace of its own the mod’s, and leaves out a name no computer can hold', async () => {
    const opened = await rig.openPack({
      'pack.mcmeta': packMcmeta(DEFAULT_TARGET.packFormats.resource),
      'assets/minecraft/textures/block/stone.png': makePng(2, 2),
      'aux.txt': 'A made-up file Windows cannot hold.\n',
    });
    const plan = await rig.map(opened);
    const laid = newModFiles({
      plan,
      name: 'Stone looks',
      folderName: 'Stone looks',
      registry: registry(),
      plugins: newModPlugins(),
      source: null,
    });
    expect(laid.project.namespaces.map((namespace) => namespace.name)).toEqual([
      'minecraft',
      'stone_looks',
    ]);
    expect(laid.keptNamespace).toBe('stone_looks');
    expect(laid.notWritten.map((entry) => entry.path)).toEqual(['aux.txt']);
    expect(laid.project.settings).toEqual({});
  });

  it('names the folder after the file and checks paths as main does', () => {
    expect(newModFolderName('Made-up pack v1.2.zip')).toBe('Made-up pack v1.2');
    expect(newModFolderName('weird:name?.jar')).toBe('weird name');
    expect(newModFolderName('con.zip')).toBe('Brought-in pack');
    expect(isWritablePath('assets/msm_test/kept/datapack/LICENSE')).toBe(true);
    expect(isWritablePath('assets/msm_test/kept/datapack/a:b')).toBe(false);
    expect(isWritablePath('content/msm_test/recipe/nul.json')).toBe(false);
  });
});

describe('writeNewMod (ADR 0151 D7)', () => {
  it('writes the new mod through main and opens it on Home’s My things', async () => {
    const opened = await rig.openPack(await contentPack());
    const plan = await rig.map(opened);
    const session = rig.session();
    const parent = await rig.parent();
    const outcome = await writeNewMod(
      { bringIn: rig.service, open: (root) => session.openPath(root) },
      {
        handle: opened.handle,
        parent,
        folderName: 'Made-up pack',
        keepOriginal: true,
        plan,
        name: 'Made-up pack',
        registry: session.registry,
        plugins: newModPlugins(),
        source: madeUpSource(),
      },
    );
    expect(outcome).toMatchObject({ ok: true, readLater: 1, notWritten: [] });
    if (!outcome.ok) return;
    expect(outcome.written.original).toBe('kept');
    const files = await rig.filesBelow(outcome.root);
    expect(files).toEqual(
      expect.arrayContaining([
        'msm.project.json',
        'content/msm_test/recipe/twigs.json',
        'content/msm_test/function/hello.json',
        'assets/msm_test/textures/block/ruby.png',
        'assets/msm_test/kept/datapack/LICENSE',
        'original/Made-up pack.zip',
      ]),
    );
    expect(await textAt(outcome.root, 'assets/msm_test/kept/datapack/LICENSE')).toBe(
      'Made-up licence words of an MSM test pack.\n',
    );
    // Opened: the elements, the assets and the record; nothing selected, so Home shows.
    const { snapshot } = session;
    expect(snapshot.root).toBe(outcome.root);
    expect(elementIn(session, 'msm_test:twigs', 'minecraft:recipe')?.data).toEqual(RECIPE);
    expect(snapshot.project?.namespaces[0]?.assets.map((asset) => asset.path).sort()).toEqual(
      expect.arrayContaining(['pack.png', 'kept/datapack/data/msm_test/structure/hut.nbt']),
    );
    expect(snapshot.project?.settings[SOURCE_SETTING]).toMatchObject({ name: 'Made-up pack' });
    expect(snapshot.dirty).toBe(false);
    expect(snapshot.canUndo).toBe(false);
    expect(useUiStore.getState().selectedId).toBeNull();
  });

  it('writes a block state and an item definition of one name as two files and opens two things (ADR 0156)', async () => {
    const opened = await rig.openPack({
      'pack.mcmeta': packMcmeta(DEFAULT_TARGET.packFormats.resource),
      'assets/msm_test/blockstates/ruby.json': {
        json: { variants: { '': { model: 'msm_test:block/ruby' } } },
      },
      'assets/msm_test/items/ruby.json': {
        json: { model: { type: 'minecraft:model', model: 'msm_test:block/ruby' } },
      },
    });
    const plan = await rig.map(opened);
    const session = rig.session();
    const outcome = await writeNewMod(
      { bringIn: rig.service, open: (root) => session.openPath(root) },
      {
        handle: opened.handle,
        parent: await rig.parent(),
        folderName: 'Ruby looks',
        keepOriginal: false,
        plan,
        name: 'Ruby looks',
        registry: session.registry,
        plugins: newModPlugins(),
        source: null,
      },
    );
    if (!outcome.ok) throw new Error(outcome.reason);
    const files = await rig.filesBelow(outcome.root);
    const ruby = files.filter((path) => path.startsWith('content/') && path.endsWith('/ruby.json'));
    expect(ruby).toHaveLength(2);
    expect(elementIn(session, 'msm_test:ruby', 'minecraft:block_definition')).toBeDefined();
    expect(elementIn(session, 'msm_test:ruby', 'minecraft:item_definition')).toBeDefined();
    expect(
      session.snapshot.problems.filter((problem) => problem.code === 'element.duplicate-id'),
    ).toEqual([]);
  });

  it('says when main refuses, and writes nothing', async () => {
    const opened = await rig.openPack(await contentPack());
    const plan = await rig.map(opened);
    const session = rig.session();
    const parent = await rig.parent();
    const request = {
      handle: opened.handle,
      parent,
      folderName: 'Twice',
      keepOriginal: false,
      plan,
      name: 'Twice',
      registry: session.registry,
      plugins: newModPlugins(),
      source: null,
    };
    const deps = { bringIn: rig.service, open: (root: string) => session.openPath(root) };
    expect((await writeNewMod(deps, request)).ok).toBe(true);
    const again = await writeNewMod(deps, request);
    expect(again).toEqual({
      ok: false,
      reason:
        'A folder of that name is already there and is not empty. Choose another name or folder.',
    });
  });
});

describe('checkPlanElements (ADR 0151 D6, after the review)', () => {
  it('keeps a failing element as it is, ready to be made editable, and a clean one as it is', async () => {
    const opened = await rig.openPack({
      'pack.mcmeta': packMcmeta(DEFAULT_TARGET.packFormats.data),
      'data/msm_test/recipe/twigs.json': { json: RECIPE },
      'data/msm_test/recipe/broken.json': { json: { type: 'minecraft:crafting_shapeless' } },
    });
    const plan = await rig.map(opened);
    expect(plan.validated).toBe(false);
    const validate = (element: { id: string }): SchemaProblem[] =>
      element.id === 'msm_test:broken'
        ? [
            {
              severity: 'error',
              code: 'schema.missing-field',
              path: '/ingredients',
              message: 'ingredients is missing',
            } as SchemaProblem,
          ]
        : [];
    const checked = checkPlanElements(plan, { kinds: KINDS, validate });
    expect(checked.validated).toBe(true);
    expect(
      checked.files.find((each) => each.path === 'data/msm_test/recipe/twigs.json'),
    ).toMatchObject({ outcome: 'element' });
    expect(
      checked.files.find((each) => each.path === 'data/msm_test/recipe/broken.json'),
    ).toMatchObject({
      outcome: 'kept',
      layer: 'datapack',
      keptPath: 'data/msm_test/recipe/broken.json',
      wouldBe: { kindId: 'minecraft:recipe', id: 'msm_test:broken' },
    });
    expect(checkPlanElements(checked, { kinds: KINDS, validate: () => [] })).toBe(checked);
  });
});
