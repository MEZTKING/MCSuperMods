/**
 * Changes a brought-in pack makes to the open mod, each one undo step (ADR 0151 D6, D7; B1246):
 * Add to my open mod with Keep mine, Use the pack's and Keep both (ADR 0156: only clashes in a
 * space are asked about), Make it editable, and Put the original back from `original/` through
 * main's reader. Every pack is MSM's own made-up files.
 */

import { type Json, stableStringify } from '@msm/core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  type AddChoice,
  type AddToModApplyOptions,
  addToMod,
  addToModClashes,
  addToModLabel,
  addToModPointLabel,
  type BringInSessionHost,
  MAKE_EDITABLE_LABEL,
  makeEditable,
  PUT_ORIGINAL_BACK_LABEL,
  putOriginalBack,
  readPackFiles,
  sourceListWith,
  sourceRecordsOf,
} from '../../src/renderer/src/bring-in/add-to-mod';
import type { BringInPlan } from '../../src/renderer/src/bring-in/map';
import { bringInStructureImporter } from '../../src/renderer/src/bring-in/map';
import { bringInPlaces } from '../../src/renderer/src/bring-in/places';
import { SOURCE_SETTING } from '../../src/renderer/src/bring-in/source-record';
import { writeNewMod } from '../../src/renderer/src/bring-in/write';
import type { ProjectSession } from '../../src/renderer/src/session/project-session';
import type { BringInOpened } from '../../src/shared/bring-in';
import {
  DEFAULT_TARGET,
  defaultTargetId,
  history,
  KINDS,
  madeUpStructure,
  makePng,
  packMcmeta,
  TARGETS,
} from './fixture';
import {
  type BringInRig,
  bringInRig,
  elementIn,
  madeUpSource,
  newModPlugins,
} from './write-session';

const twigs = (count: number) => ({
  type: 'minecraft:crafting_shapeless',
  ingredients: ['minecraft:stick'],
  result: { id: 'minecraft:stick', count },
});

/** The mod the tests add to: brought in whole from a made-up pack. */
async function modPack() {
  return {
    'pack.mcmeta': packMcmeta(DEFAULT_TARGET.packFormats.data),
    LICENSE: 'Made-up licence words of the first MSM test pack.\n',
    'data/msm_test/recipe/twigs.json': { json: twigs(2) },
    'data/msm_test/function/hello.mcfunction': 'say Hello from the mod\n',
    'data/msm_test/tags/block/soft.json': { json: { values: ['minecraft:dirt'] } },
    'data/msm_test/structure/hut.nbt': await madeUpStructure(),
    'data/msm_test/profiles/default.json': { json: { height: 4 } },
    'assets/msm_test/textures/block/ruby.png': makePng(2, 2),
    'assets/msm_test/blockstates/ruby.json': {
      json: { variants: { '': { model: 'msm_test:block/ruby' } } },
    },
  };
}

/** The pack added to it. */
function addedPack() {
  return {
    'pack.mcmeta': packMcmeta(DEFAULT_TARGET.packFormats.data),
    LICENSE: 'Made-up licence words of the second MSM test pack.\n',
    'data/msm_test/recipe/twigs.json': { json: twigs(5) },
    'data/msm_test/function/hello.mcfunction': 'say Hello from the pack\n',
    'data/msm_test/function/start.mcfunction': 'function msm_test:hello\n',
    'data/msm_test/tags/item/soft.json': { json: { values: ['minecraft:stick'] } },
    'data/msm_test/profiles/default.json': { json: { height: 9 } },
    'assets/msm_test/textures/block/ruby.png': makePng(3, 3),
    'assets/msm_test/textures/block/opal.png': makePng(2, 2),
    'assets/msm_test/items/ruby.json': {
      json: { model: { type: 'minecraft:model', model: 'msm_test:block/ruby' } },
    },
  };
}

let rig: BringInRig;

beforeEach(async () => {
  rig = await bringInRig();
});

afterEach(async () => {
  await rig.dispose();
});

/** The made-up mod brought in whole and opened. */
async function openMod(): Promise<{ session: ProjectSession; root: string; plan: BringInPlan }> {
  const opened = await rig.openPack(await modPack());
  const plan = await rig.map(opened);
  const session = rig.session();
  const outcome = await writeNewMod(
    { bringIn: rig.service, open: (root) => session.openPath(root) },
    {
      handle: opened.handle,
      parent: await rig.parent(),
      folderName: 'Made-up mod',
      keepOriginal: true,
      plan,
      name: 'Made-up mod',
      registry: session.registry,
      plugins: newModPlugins(),
      source: madeUpSource(),
    },
  );
  if (!outcome.ok) throw new Error(outcome.reason);
  await session.schemas();
  return { session, root: outcome.root, plan };
}

/** The session as the changes' host, recording the options each change was applied with. */
function hostOf(session: ProjectSession, applied: AddToModApplyOptions[] = []): BringInSessionHost {
  return {
    get snapshot() {
      return session.snapshot;
    },
    registry: session.registry,
    referencesForRename: (project, id, kind) => session.referencesForRename(project, id, kind),
    readAsset: (namespace, path) => session.readAsset(namespace, path),
    applyChangeset: (items, label, options = {}) => {
      applied.push(options);
      return session.applyChangeset(items, label, options);
    },
  };
}

const reader = (opened: BringInOpened) => (paths: readonly string[]) =>
  readPackFiles(rig.service, opened.handle, paths);

const projectText = (session: ProjectSession) => stableStringify(session.snapshot.project as never);

describe('Add to my open mod (ADR 0151 D7)', () => {
  it('asks only about things that meet the mod’s own in a space (ADR 0156)', async () => {
    const { session } = await openMod();
    const plan = await rig.map(await rig.openPack(addedPack()));
    const clashes = addToModClashes(plan, session.snapshot.project as never, (kind) =>
      session.registry.idSpacesFor(kind),
    );
    expect(
      clashes.map((clash) =>
        clash.thing.type === 'element'
          ? [clash.thing.kindId, clash.thing.id, clash.choices.join(' ')]
          : [clash.thing.namespace, clash.thing.assetPath, clash.choices.join(' ')],
      ),
    ).toEqual(
      expect.arrayContaining([
        ['minecraft:recipe', 'msm_test:twigs', 'mine pack both'],
        ['minecraft:function', 'msm_test:hello', 'mine pack both'],
        ['msm_test', 'textures/block/ruby.png', 'mine pack'],
        ['msm_test', 'kept/datapack/data/msm_test/profiles/default.json', 'mine pack'],
        ['msm_test', 'kept/datapack/LICENSE', 'mine pack'],
      ]),
    );
    // The pack's item definition beside the mod's block state, and its item tag beside the
    // mod's block tag, share names without meeting.
    expect(clashes.some((clash) => clash.path === 'assets/msm_test/items/ruby.json')).toBe(false);
    expect(clashes.some((clash) => clash.path === 'data/msm_test/tags/item/soft.json')).toBe(false);
    expect(clashes).toHaveLength(5);
  });

  it('applies Keep mine, Use the pack’s and Keep both as one step that one Undo takes back', async () => {
    const { session } = await openMod();
    const opened = await rig.openPack(addedPack(), 'Second pack.zip');
    const plan = await rig.map(opened);
    const before = projectText(session);
    const clashes = addToModClashes(plan, session.snapshot.project as never, (kind) =>
      session.registry.idSpacesFor(kind),
    );
    const keyOf = (path: string) => clashes.find((clash) => clash.path === path)?.key as string;
    const choices = new Map<string, AddChoice>([
      [keyOf('data/msm_test/recipe/twigs.json'), 'pack'],
      [keyOf('data/msm_test/function/hello.mcfunction'), 'both'],
      [keyOf('assets/msm_test/textures/block/ruby.png'), 'mine'],
      [keyOf('data/msm_test/profiles/default.json'), 'pack'],
    ]);
    const applied: AddToModApplyOptions[] = [];
    const undoBefore = session.snapshot.undoLabel;
    const result = await addToMod(hostOf(session, applied), {
      plan,
      packName: 'Second pack',
      read: reader(opened),
      choices,
      source: madeUpSource('Second pack.zip'),
    });
    expect(result.renamed).toEqual([
      { from: 'msm_test:hello', to: 'msm_test:hello_2', kindId: 'minecraft:function' },
    ]);
    expect(result.keptMine).toBe(2);
    expect(result.skipped).toBe(0);
    // Use the pack's: the mod's recipe takes the pack's data.
    expect(elementIn(session, 'msm_test:twigs', 'minecraft:recipe')?.data).toEqual(twigs(5));
    // Keep both: the pack's function renamed, the pack's own line naming it rewritten.
    expect(elementIn(session, 'msm_test:hello', 'minecraft:function')?.data).toEqual({
      lines: ['say Hello from the mod'],
    });
    expect(elementIn(session, 'msm_test:hello_2', 'minecraft:function')?.data).toEqual({
      lines: ['say Hello from the pack'],
    });
    expect(elementIn(session, 'msm_test:start', 'minecraft:function')?.data).toEqual({
      lines: ['function msm_test:hello_2'],
    });
    // No clash: the item tag and the item definition beside the mod's block tag and block state.
    expect(elementIn(session, 'msm_test:soft', 'minecraft:tag/item')).toBeDefined();
    expect(elementIn(session, 'msm_test:soft', 'minecraft:tag/block')).toBeDefined();
    expect(elementIn(session, 'msm_test:ruby', 'minecraft:item_definition')).toBeDefined();
    // Files: a new picture added, the pack's kept file over the mod's, the mod's picture kept.
    const assets = session.snapshot.project?.namespaces[0]?.assets.map((asset) => asset.path);
    expect(assets).toContain('textures/block/opal.png');
    expect(
      new TextDecoder().decode(
        await session.readAsset('msm_test', 'kept/datapack/data/msm_test/profiles/default.json'),
      ),
    ).toContain('9');
    expect(await session.readAsset('msm_test', 'textures/block/ruby.png')).toEqual(makePng(2, 2));
    // One step, with the point before it and the source record joining the mod's.
    expect(session.snapshot.undoLabel).toBe(addToModLabel('Second pack'));
    expect(applied).toHaveLength(1);
    expect(applied[0]?.history).toEqual({ before: addToModPointLabel('Second pack') });
    const sources = applied[0]?.settings?.[SOURCE_SETTING] as Json[];
    expect(sources).toHaveLength(2);
    expect(sourceRecordsOf({ [SOURCE_SETTING]: sources }).map((record) => record.fileName)).toEqual(
      ['Made-up pack.zip', 'Second pack.zip'],
    );
    expect(session.undo()).toBe(true);
    expect(projectText(session)).toBe(before);
    expect(session.snapshot.undoLabel).toBe(undoBefore);
    await session.flushAssetFiles();
    expect(
      new TextDecoder().decode(
        await session.readAsset('msm_test', 'kept/datapack/data/msm_test/profiles/default.json'),
      ),
    ).toContain('4');
  });

  it('keeps the mod’s own for a clash with no choice, and its own pack settings', async () => {
    const { session } = await openMod();
    const opened = await rig.openPack(addedPack(), 'Second pack.zip');
    const plan = await rig.map(opened);
    const result = await addToMod(hostOf(session), {
      plan,
      packName: 'Second pack',
      read: reader(opened),
      source: null,
    });
    expect(result.keptMine).toBe(5);
    expect(result.leftOut.map((entry) => entry.reason)).toContain(
      'The mod keeps its own pack settings.',
    );
    expect(elementIn(session, 'msm_test:twigs', 'minecraft:recipe')?.data).toEqual(twigs(2));
    expect(elementIn(session, 'msm_test:hello_2', 'minecraft:function')).toBeUndefined();
  });
});

describe('the source records (D7, D13)', () => {
  it('turns one record into a list and adds to a list', () => {
    const first = madeUpSource('First.zip');
    const second = madeUpSource('Second.zip');
    const one = { [SOURCE_SETTING]: sourceListWith({}, first)[0] as Json };
    expect(sourceRecordsOf(one)).toEqual([first]);
    const two = sourceListWith(one, second);
    expect(sourceRecordsOf({ [SOURCE_SETTING]: two })).toEqual([first, second]);
    const three = sourceListWith({ [SOURCE_SETTING]: two }, first);
    expect(three).toHaveLength(3);
    expect(sourceRecordsOf({})).toEqual([]);
  });

  it('says whether the session wrote the record in the step', async () => {
    const { session } = await openMod();
    const opened = await rig.openPack(addedPack(), 'Second pack.zip');
    const plan = await rig.map(opened);
    let settings: Record<string, Json> = { ...session.snapshot.project?.settings };
    const host = hostOf(session);
    const honouring: BringInSessionHost = {
      ...host,
      get snapshot() {
        const project = session.snapshot.project;
        return { ...session.snapshot, project: project === null ? null : { ...project, settings } };
      },
      applyChangeset: async (items, label, options = {}) => {
        if (options.settings !== undefined) settings = { ...settings, ...options.settings };
        return session.applyChangeset(items, label, options);
      },
    };
    const result = await addToMod(honouring, {
      plan,
      packName: 'Second pack',
      read: reader(opened),
      source: madeUpSource('Second pack.zip'),
    });
    expect(result.recordWritten).toBe(true);
  });
});

describe('Make it editable (ADR 0151 D6)', () => {
  it('reads a structure template brought in as bytes into an element, as one step', async () => {
    const { session } = await openMod();
    const places = await bringInPlaces(KINDS, DEFAULT_TARGET);
    const before = projectText(session);
    const outcome = await makeEditable(
      hostOf(session),
      { namespace: 'msm_test', path: 'kept/datapack/data/msm_test/structure/hut.nbt' },
      places,
      { kinds: KINDS, target: DEFAULT_TARGET, importStructure: bringInStructureImporter },
    );
    expect(outcome).toEqual({
      ok: true,
      element: { id: 'msm_test:hut', kind: 'minecraft:structure_template' },
    });
    const hut = elementIn(session, 'msm_test:hut', 'minecraft:structure_template');
    expect(hut?.data).toMatchObject({ size: [3, 1, 3] });
    expect(
      session.snapshot.project?.namespaces[0]?.assets.some(
        (asset) => asset.path === 'kept/datapack/data/msm_test/structure/hut.nbt',
      ),
    ).toBe(false);
    expect(session.snapshot.undoLabel).toBe(MAKE_EDITABLE_LABEL);
    expect(session.undo()).toBe(true);
    expect(projectText(session)).toBe(before);
  });

  it('refuses a kept file with no editor, and one whose name the mod already uses', async () => {
    const { session } = await openMod();
    const places = await bringInPlaces(KINDS, DEFAULT_TARGET);
    const reading = {
      kinds: KINDS,
      target: DEFAULT_TARGET,
      importStructure: bringInStructureImporter,
    };
    expect(
      await makeEditable(
        hostOf(session),
        { namespace: 'msm_test', path: 'kept/datapack/LICENSE' },
        places,
        reading,
      ),
    ).toEqual({
      ok: false,
      reason: 'MCSuperMods has no editor for this file, so it stays as it is.',
    });
    session.addElement({ id: 'msm_test:hut', kind: 'minecraft:structure_template' });
    expect(
      await makeEditable(
        hostOf(session),
        { namespace: 'msm_test', path: 'kept/datapack/data/msm_test/structure/hut.nbt' },
        places,
        reading,
      ),
    ).toEqual({
      ok: false,
      reason: 'Something in the mod already has this name. Rename it first, then try again.',
    });
  });
});

describe('Put the original back (ADR 0151 D7)', () => {
  async function deps() {
    return {
      bringIn: rig.service,
      kinds: KINDS,
      targets: TARGETS,
      defaultTargetId,
      history: await history(),
      target: DEFAULT_TARGET,
      importStructure: bringInStructureImporter,
    };
  }

  it('puts one element back as it was in the pack, as one step', async () => {
    const { session } = await openMod();
    session.setElementData('msm_test:twigs', twigs(64), { kind: 'minecraft:recipe' });
    const changed = projectText(session);
    const outcome = await putOriginalBack(
      hostOf(session),
      { element: { id: 'msm_test:twigs', kind: 'minecraft:recipe' } },
      await deps(),
    );
    expect(outcome).toEqual({
      ok: true,
      element: { id: 'msm_test:twigs', kind: 'minecraft:recipe' },
    });
    expect(elementIn(session, 'msm_test:twigs', 'minecraft:recipe')?.data).toEqual(twigs(2));
    expect(session.snapshot.undoLabel).toBe(PUT_ORIGINAL_BACK_LABEL);
    expect(session.undo()).toBe(true);
    expect(projectText(session)).toBe(changed);
  });

  it('puts a picture back byte for byte, and refuses what the original did not hold', async () => {
    const { session } = await openMod();
    await session.applyChangeset([], 'Paint', {
      writes: [{ namespace: 'msm_test', path: 'textures/block/ruby.png', bytes: makePng(5, 5) }],
    });
    const outcome = await putOriginalBack(
      hostOf(session),
      { asset: { namespace: 'msm_test', path: 'textures/block/ruby.png' } },
      await deps(),
    );
    expect(outcome).toEqual({ ok: true });
    expect(await session.readAsset('msm_test', 'textures/block/ruby.png')).toEqual(makePng(2, 2));
    expect(session.undo()).toBe(true);
    await session.flushAssetFiles();
    expect(await session.readAsset('msm_test', 'textures/block/ruby.png')).toEqual(makePng(5, 5));
    expect(
      await putOriginalBack(
        hostOf(session),
        { element: { id: 'msm_test:nothing', kind: 'minecraft:recipe' } },
        await deps(),
      ),
    ).toEqual({
      ok: false,
      reason: 'This was not in the original, so there is nothing to put back.',
    });
  });
});
