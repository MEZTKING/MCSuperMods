/**
 * The dialog's last step over B1246's writer (ADR 0151 D7, D13; B1244): the source record made
 * from what the review knows, Bring it in through `writeNewMod`, and Add to my open mod through
 * `addToModClashes` and `addToMod`, against a stand-in main and a stand-in open mod.
 */

import {
  createElement,
  createEmptyProject,
  ElementKindRegistry,
  type ResourceLocation,
} from '@msm/core';
import { describe, expect, it, vi } from 'vitest';
import type { BringInSessionHost } from '../../../src/renderer/src/bring-in/add-to-mod';
import { readSourceRecord, SOURCE_SETTING } from '../../../src/renderer/src/bring-in/source-record';
import { reviewOf } from '../../../src/renderer/src/components/bring-in/use-bring-in';
import {
  addToModWith,
  bringItInWith,
  clashesWith,
  sourceRecordOf,
  type WriteStepDeps,
} from '../../../src/renderer/src/components/bring-in/write-step';
import type { ApplyChangesetResult } from '../../../src/renderer/src/session/project-session';
import type { BringInPlanFile, BringInWriteRequest } from '../../../src/shared/bring-in';
import { KINDS } from '../../bring-in/fixture';
import {
  type MadeUpOpened,
  madeUpContext,
  madeUpDataPack,
  madeUpFabricMod,
  stubBringIn,
} from './fixture';

const SHA512 = 'c'.repeat(128);
const NOW = (): string => '2026-12-11T00:00:00.000Z';

async function reviewWith(made: MadeUpOpened, sha512: string | null = SHA512) {
  const opened = { ...made.opened, sha512 };
  return reviewOf(opened, made.read, madeUpContext());
}

function registry(): ElementKindRegistry {
  const kinds = new ElementKindRegistry();
  for (const kind of KINDS) kinds.register(kind);
  return kinds;
}

/** An open mod holding a recipe called `msm_test:twigs`, as the made-up data pack has one. */
function openMod(): {
  host: BringInSessionHost;
  applied: { label?: string | undefined; settings?: unknown }[];
} {
  const project = createEmptyProject('Ruby');
  project.namespaces.push({
    name: 'msm_test',
    assets: [],
    elements: [
      createElement({
        id: 'msm_test:twigs' as ResourceLocation,
        kind: 'minecraft:recipe',
        data: { type: 'minecraft:crafting_shapeless', ingredients: ['minecraft:dirt'] },
        now: NOW,
      }),
    ],
  });
  const kinds = registry();
  const applied: { label?: string | undefined; settings?: unknown }[] = [];
  const host: BringInSessionHost = {
    snapshot: { project, root: '/made-up/Ruby' },
    registry: { idSpacesFor: (kind) => kinds.idSpacesFor(kind) },
    referencesForRename: () => [],
    readAsset: async () => {
      throw new Error('Not in these tests.');
    },
    applyChangeset: async (items, label, options): Promise<ApplyChangesetResult> => {
      applied.push({ label, settings: options?.settings });
      return { applied: items.map((item) => item.itemId), skipped: [], written: [] };
    },
  };
  return { host, applied };
}

function depsOf(platform: ReturnType<typeof stubBringIn>, host = openMod().host): WriteStepDeps {
  return {
    bringIn: platform,
    registry: registry(),
    plugins: ['msm:datapack'],
    open: vi.fn(async (root: string) => ({ ok: true as const, root })) as WriteStepDeps['open'],
    host,
  };
}

describe('the source record (ADR 0151 D13)', () => {
  it('is made from the file when nothing else is known, and reads back', async () => {
    const review = await reviewWith(madeUpDataPack());
    const record = sourceRecordOf(review, undefined, NOW);
    expect(record).toEqual({
      name: 'msm-made-up-data-pack',
      authors: [],
      licence: {},
      sha512: SHA512,
      fileName: 'msm-made-up-data-pack.zip',
      kind: 'datapack',
      broughtIn: '2026-12-11T00:00:00.000Z',
    });
  });

  it('takes a mod’s own name, authors, licence, version and home page', async () => {
    const review = await reviewWith(madeUpFabricMod());
    const record = sourceRecordOf(review, undefined, NOW);
    const meta = review.opened.mod?.meta[0];
    expect(record).toMatchObject({
      name: meta?.name,
      authors: meta?.authors,
      kind: 'fabric-mod',
      ...(meta?.licences[0] === undefined ? {} : { licence: { id: meta.licences[0] } }),
      ...(meta?.version === null ? {} : { version: meta?.version }),
    });
    expect(readSourceRecord({ [SOURCE_SETTING]: JSON.parse(JSON.stringify(record)) }).state).toBe(
      'ok',
    );
  });

  it('prefers what Modrinth said, and leaves out a link that is not a web page', async () => {
    const review = await reviewWith(madeUpDataPack());
    const record = sourceRecordOf(
      review,
      {
        name: 'Made-up Pack',
        authors: ['Ann', ' '],
        licence: { id: 'MIT', url: 'file:///licence' },
        link: 'javascript:alert(1)',
        version: '1.0.0',
      },
      NOW,
    );
    expect(record).toMatchObject({
      name: 'Made-up Pack',
      authors: ['Ann'],
      licence: { id: 'MIT' },
      version: '1.0.0',
    });
    expect(record?.link).toBeUndefined();
  });

  it('is left out for a folder, which has no SHA-512', async () => {
    const review = await reviewWith(madeUpDataPack(), null);
    expect(sourceRecordOf(review, undefined, NOW)).toBeNull();
  });
});

describe('Bring it in (ADR 0151 D7)', () => {
  it('writes the plan through main with the choice and the record, then opens the new mod', async () => {
    const made = madeUpDataPack();
    const platform = stubBringIn(made);
    platform.writeProject = vi.fn(async (request: BringInWriteRequest) => ({
      ok: true as const,
      root: `${request.parent}/${request.folderName}`,
      files: request.files.length,
      copied: request.copies.length,
      bytes: 0,
      original: 'kept' as const,
    })) as unknown as typeof platform.writeProject;
    const deps = depsOf(platform);
    const review = await reviewWith(made);
    const said = await bringItInWith(deps, review, {
      name: 'Twigs of my own',
      parent: '/made-up/mods',
      folderName: 'Twigs of my own',
      keepOriginal: true,
    });
    expect(said).toBeNull();
    const request = vi.mocked(platform.writeProject).mock.calls[0]?.[0] as BringInWriteRequest;
    expect(request).toMatchObject({
      handle: review.opened.handle,
      parent: '/made-up/mods',
      folderName: 'Twigs of my own',
      keepOriginal: true,
    });
    const projectFile = request.files.find(
      (file: BringInPlanFile) => file.path === 'msm.project.json',
    );
    expect(projectFile).toBeDefined();
    expect(deps.open).toHaveBeenCalledWith('/made-up/mods/Twigs of my own');
  });

  it('shows the new mod’s What this mod does once it is open (B1248)', async () => {
    const made = madeUpDataPack();
    const platform = stubBringIn(made);
    platform.writeProject = vi.fn(async (request: BringInWriteRequest) => ({
      ok: true as const,
      root: `${request.parent}/${request.folderName}`,
      files: request.files.length,
      copied: request.copies.length,
      bytes: 0,
      original: 'kept' as const,
    })) as unknown as typeof platform.writeProject;
    const show = vi.fn();
    const deps = { ...depsOf(platform), show };
    const said = await bringItInWith(deps, await reviewWith(made), {
      name: 'Twigs',
      parent: '/made-up/mods',
      folderName: 'Twigs',
      keepOriginal: false,
    });
    expect(said).toBeNull();
    expect(show).toHaveBeenCalledWith('/made-up/mods/Twigs');
    expect(vi.mocked(deps.open).mock.invocationCallOrder[0]).toBeLessThan(
      show.mock.invocationCallOrder[0] ?? 0,
    );
  });

  it('says main’s sentence when the folder cannot be written', async () => {
    const made = madeUpDataPack();
    const deps = depsOf(stubBringIn(made));
    const review = await reviewWith(made);
    const said = await bringItInWith(deps, review, {
      name: 'Twigs',
      parent: '/made-up/mods',
      folderName: 'Twigs',
      keepOriginal: false,
    });
    expect(said).toBe('Not in these tests.');
    expect(deps.open).not.toHaveBeenCalled();
  });
});

describe('Add to my open mod (ADR 0151 D7)', () => {
  it('finds the open mod’s recipe of the same name and adds the pack as one step', async () => {
    const made = madeUpDataPack();
    const platform = stubBringIn(made);
    const mod = openMod();
    const deps = depsOf(platform, mod.host);
    const review = await reviewWith(made);
    const clashes = clashesWith(deps, review);
    expect(clashes.map((clash) => clash.path)).toEqual(['data/msm_test/recipe/twigs.json']);
    expect(clashes[0]?.choices).toEqual(['mine', 'pack', 'both']);
    const said = await addToModWith(
      deps,
      review,
      new Map([[clashes[0]?.key ?? '', 'pack' as const]]),
      undefined,
    );
    expect(said).toBeNull();
    expect(mod.applied).toHaveLength(1);
    expect(mod.applied[0]?.label).toBe('Add msm-made-up-data-pack');
    expect(mod.applied[0]?.settings).toMatchObject({
      [SOURCE_SETTING]: [expect.objectContaining({ sha512: SHA512 })],
    });
  });

  it('has no clashes and says so with no mod open', async () => {
    const made = madeUpDataPack();
    const mod = openMod();
    const host = { ...mod.host, snapshot: { project: null, root: null } };
    const deps = depsOf(stubBringIn(made), host);
    const review = await reviewWith(made);
    expect(clashesWith(deps, review)).toEqual([]);
    expect(await addToModWith(deps, review, new Map(), undefined)).toBe('Open a mod first.');
  });
});
