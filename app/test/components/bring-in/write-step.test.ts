/**
 * The dialog's last step over B1246's writer (ADR 0151 D7, D13; B1244): the source record made
 * from what the review knows, Bring it in through `writeNewMod`, and Add to my open mod through
 * `addToModClashes` and `addToMod`, against a stand-in main and a stand-in open mod; a Bedrock
 * pack's record and its TGA pictures turned into PNGs in the window (B1344).
 */

import {
  createElement,
  createEmptyProject,
  ElementKindRegistry,
  type Json,
  type ResourceLocation,
} from '@msm/core';
import { EDITION_SETTING } from '@msm/core/edition';
import { describe, expect, it, vi } from 'vitest';
import type { BringInSessionHost } from '../../../src/renderer/src/bring-in/add-to-mod';
import { readSourceRecord, SOURCE_SETTING } from '../../../src/renderer/src/bring-in/source-record';
import {
  bedrockReviewOf,
  reviewNameOf,
  reviewOf,
  whatItIs,
} from '../../../src/renderer/src/components/bring-in/use-bring-in';
import {
  addToModWith,
  bringItInWith,
  clashesWith,
  readReviewFiles,
  sourceRecordOf,
  type WriteStepDeps,
} from '../../../src/renderer/src/components/bring-in/write-step';
import type { ApplyChangesetResult } from '../../../src/renderer/src/session/project-session';
import type { BringInPlanFile, BringInWriteRequest } from '../../../src/shared/bring-in';
import { KINDS } from '../../bring-in/fixture';
import { madeUpBedrockAddon, windowAddonFacts } from './bedrock-fixture';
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
function openMod(settings: Record<string, Json> = {}): {
  host: BringInSessionHost;
  applied: { label?: string | undefined; settings?: unknown; kinds?: string[] }[];
} {
  const project = createEmptyProject('Ruby');
  project.settings = settings;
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
  const applied: { label?: string | undefined; settings?: unknown; kinds?: string[] }[] = [];
  const host: BringInSessionHost = {
    snapshot: { project, root: '/made-up/Ruby' },
    registry: { idSpacesFor: (kind) => kinds.idSpacesFor(kind) },
    referencesForRename: () => [],
    readAsset: async () => {
      throw new Error('Not in these tests.');
    },
    applyChangeset: async (items, label, options): Promise<ApplyChangesetResult> => {
      applied.push({
        label,
        settings: options?.settings,
        kinds: items.flatMap((item) => ('kind' in item ? [String(item.kind)] : [])),
      });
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

describe('a Bedrock pack (B1344, ADR 0151 R4)', () => {
  /** A made-up 2 by 1 TGA (true colour, 32 bits, rows from the top): MSM's own two pixels. */
  function madeUpTga(): Uint8Array {
    const header = new Uint8Array(18);
    header[2] = 2;
    header[12] = 2;
    header[14] = 1;
    header[16] = 32;
    header[17] = 0x28;
    return new Uint8Array([...header, 10, 20, 30, 255, 40, 50, 60, 128]);
  }

  async function bedrockReview() {
    const facts = await windowAddonFacts();
    const made = madeUpBedrockAddon(facts);
    const review = await bedrockReviewOf(
      made.opened,
      made.read,
      madeUpContext({ loadBedrockFacts: async () => facts }),
    );
    return { facts, made, review };
  }

  it('makes the new mod from a Bedrock pack a Bedrock project (ADR 0160 D4)', async () => {
    const { made, review } = await bedrockReview();
    const platform = stubBringIn(made);
    platform.writeProject = vi.fn(async (request: BringInWriteRequest) => ({
      ok: true as const,
      root: `${request.parent}/${request.folderName}`,
      files: request.files.length,
      copied: request.copies.length,
      bytes: 0,
      original: 'kept' as const,
    })) as unknown as typeof platform.writeProject;
    const said = await bringItInWith(depsOf(platform), review, {
      name: 'Made-up add-on',
      parent: '/made-up/mods',
      folderName: 'Made-up add-on',
      keepOriginal: true,
    });
    expect(said).toBeNull();
    const request = vi.mocked(platform.writeProject).mock.calls[0]?.[0] as BringInWriteRequest;
    const projectFile = request.files.find((file) => file.path === 'msm.project.json');
    expect(JSON.parse(projectFile?.text ?? '{}').settings[EDITION_SETTING]).toBe('bedrock');
    // The behaviour pack's two files and the sound list are Bedrock files of your own.
    expect(request.files.filter((file) => file.path.includes('/bedrock_file/'))).toHaveLength(3);
  });

  it('adds a Bedrock pack’s files of your own to a Bedrock mod, and leaves them out of a Java one', async () => {
    const { made, review } = await bedrockReview();
    const own = review.plan.files.filter(
      (file) => file.outcome === 'element' && file.kindId === 'msm:bedrock_file',
    );
    expect(own).toHaveLength(3);
    const java = openMod();
    expect(
      await addToModWith(depsOf(stubBringIn(made), java.host), review, new Map(), undefined),
    ).toBeNull();
    expect(java.applied[0]?.kinds).not.toContain('msm:bedrock_file');
    for (const edition of ['bedrock', 'both']) {
      const mod = openMod({ [EDITION_SETTING]: edition });
      expect(
        await addToModWith(depsOf(stubBringIn(made), mod.host), review, new Map(), undefined),
      ).toBeNull();
      expect(mod.applied[0]?.kinds?.filter((kind) => kind === 'msm:bedrock_file')).toHaveLength(3);
    }
  });

  it('names Bedrock in the record, with the manifest’s UUID, version and authors', async () => {
    const { review } = await bedrockReview();
    expect(whatItIs(review.opened)).toBe('A Bedrock add-on');
    expect(reviewNameOf(review)).toBe('MSM made-up looks');
    const record = sourceRecordOf(review, undefined, NOW);
    expect(record).toEqual({
      name: 'MSM made-up looks',
      authors: ['MSM Tester'],
      licence: {},
      sha512: 'a'.repeat(128),
      fileName: 'Made-up add-on.mcaddon',
      kind: 'bedrock-pack',
      version: '1.2.3',
      uuid: '0d5e1a2b-3c4d-4e5f-8a6b-7c8d9e0f1a2b',
      broughtIn: NOW(),
    });
    expect(readSourceRecord({ [SOURCE_SETTING]: record as never })).toMatchObject({ state: 'ok' });
  });

  it('turns a TGA into a PNG in the window for Add to my open mod, and gives a sidecar its text', async () => {
    const { made, review } = await bedrockReview();
    const tga = 'Looks.mcpack/textures/blocks/msm_tile.tga';
    const plan = {
      ...review.plan,
      files: [
        ...review.plan.files,
        {
          path: tga,
          size: 26,
          outcome: 'asset' as const,
          namespace: 'msm_made_up_looks',
          assetPath: 'textures/block/msm_tile.png',
          role: 'texture' as const,
          packPath: 'assets/msm_made_up_looks/textures/block/msm_tile.png',
          group: 'pictures' as const,
          convert: 'tga-to-png' as const,
        },
        {
          path: 'list#made',
          size: 2,
          outcome: 'asset' as const,
          namespace: 'msm_made_up_looks',
          assetPath: 'textures/block/msm_tile.png.mcmeta',
          role: 'texture-meta' as const,
          packPath: 'assets/msm_made_up_looks/textures/block/msm_tile.png.mcmeta',
          group: 'pictures' as const,
          text: '{}\n',
        },
      ],
    };
    const platform = stubBringIn({
      opened: made.opened,
      read: async (path) => (path === tga ? madeUpTga() : made.read(path)),
    });
    const read = await readReviewFiles(platform, { opened: review.opened, plan }, [
      tga,
      'list#made',
    ]);
    expect(read.failed).toEqual([]);
    expect([...(read.files.get(tga) ?? new Uint8Array()).subarray(0, 4)]).toEqual([
      0x89, 0x50, 0x4e, 0x47,
    ]);
    expect(new TextDecoder().decode(read.files.get('list#made'))).toBe('{}\n');
    // The sidecar is never asked of main.
    const asked = platform.read.mock.calls.flatMap(([request]) =>
      request.files.map((file) => file.path),
    );
    expect(asked).not.toContain('list#made');
  });
});
