/**
 * A Bedrock pack in the Bring in dialog (ADR 0151 R4, B1344): MSM's own made-up packs read,
 * placed and made the dialog's plan, with and without a listing of the user's Minecraft (stand-in
 * names only), an add-on of a resource and a behaviour pack, a behaviour pack alone, and one pack
 * brought in end to end through main's real service: **Bring it in** (the TGA turned into a PNG in
 * main, the flipbook's sidecar written, the words, sounds and pack settings opened as elements,
 * the source record naming Bedrock) and **Add to my open mod** as one undo step.
 */

import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ElementKindRegistry } from '@msm/core';
import type { BedrockAddonFacts } from '@msm/plugin-api';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  madeUpBedrockBehaviourPack,
  madeUpBedrockForms,
  madeUpBedrockIconPath,
  madeUpBedrockResourcePack,
  madeUpPixel,
} from '../../../../packages/interop/test/helpers/made-up-packs';
import { tgaToPng } from '../../../src/main/bring-in/bedrock';
import { decodePng } from '../../../src/main/copy-building/png';
import { addToMod, readPackFiles } from '../../../src/renderer/src/bring-in/add-to-mod';
import {
  BEDROCK_NO_FACTS,
  type BedrockReviewSource,
  bedrockNameOf,
  bedrockReviewParts,
  readBedrockPacks,
  readPlanFiles,
} from '../../../src/renderer/src/bring-in/bedrock/bring-in-plan';
import {
  JAVA_SOUNDS_FOLDER,
  JAVA_TEXTURES_FOLDER,
} from '../../../src/renderer/src/bring-in/bedrock/places';
import type {
  AssetOutcome,
  BringInPlan,
  ElementOutcome,
} from '../../../src/renderer/src/bring-in/map';
import { madeOfReport } from '../../../src/renderer/src/bring-in/report';
import {
  readSourceRecord,
  type SourceRecord,
} from '../../../src/renderer/src/bring-in/source-record';
import { newModFiles, writeNewMod } from '../../../src/renderer/src/bring-in/write';
import type { MinecraftListing } from '../../../src/renderer/src/minecraft-files/catalogue';
import { defaultTargetId, KINDS, TARGETS } from '../fixture';
import { type BringInRig, bringInRig, elementIn, newModPlugins } from '../write-session';
import { addonFacts } from './facts';
import { openedBedrockPack } from './opened';

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47];

/** The made-up TGA's pixels as RGBA rows from the top (`madeUpPixel`'s pattern). */
function madeUpPixels(width: number, height: number): Uint8Array {
  const out: number[] = [];
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) out.push(...madeUpPixel(x, y));
  }
  return new Uint8Array(out);
}
const LOOKS_NAMESPACE = 'msm_made_up_looks';

/** A stand-in listing naming two of the made-up pack's pictures as Minecraft's (no files). */
function listing(facts: BedrockAddonFacts): MinecraftListing {
  const reading = facts.reading;
  if (reading === undefined) throw new Error('no reading facts');
  const png = reading.javaPictureForm;
  const at = (folder: string, name: string) =>
    `minecraft/${JAVA_TEXTURES_FOLDER}/${folder}/${name}${png}`;
  return {
    version: 'msm-made-up',
    jar: [{ path: `assets/${at(reading.pictureFolders.blockTextures, 'soft_stone')}`, size: 1 }],
    store: [{ key: at(reading.pictureFolders.itemTextures, 'soft_lump'), size: 1 }],
  };
}

/**
 * What the dialog gives the review: every kind and version, the facts and, when given, a listing.
 * A Java mod's route (R4 with R-h) unless `edition` says otherwise: the dialog's own default is a
 * Bedrock project (ADR 0160 D4), tested in `bedrock-project.test.ts`.
 */
async function source(
  withListing: MinecraftListing | null,
  edition: BedrockReviewSource['edition'] = 'java',
): Promise<BedrockReviewSource> {
  const facts = await addonFacts();
  return {
    kinds: KINDS,
    targets: TARGETS,
    defaultTargetId,
    loadBedrockFacts: async () => facts,
    loadListing: async () => withListing,
    edition,
  };
}

function assets(plan: BringInPlan): AssetOutcome[] {
  return plan.files.filter((file): file is AssetOutcome => file.outcome === 'asset');
}

function elements(plan: BringInPlan): ElementOutcome[] {
  return plan.files.filter((file): file is ElementOutcome => file.outcome === 'element');
}

function registry(): ElementKindRegistry {
  const out = new ElementKindRegistry();
  for (const kind of KINDS) out.register(kind);
  return out;
}

/** The made-up resource pack in a top folder, as main answers it. */
async function looks(name = 'Made-up looks.mcpack') {
  const facts = await addonFacts();
  return { facts, pack: openedBedrockPack(name, { '': madeUpBedrockResourcePack(facts) }, facts) };
}

describe('a Bedrock pack’s review (ADR 0151 R4)', () => {
  it('reads only the lists and words, and makes pictures, sounds, words and pack settings', async () => {
    const { facts, pack } = await looks();
    const f = madeUpBedrockForms(facts);
    const r = facts.paths.resources;
    const folders = facts.reading?.pictureFolders;
    const asked: string[] = [];
    const read = async (path: string) => {
      asked.push(path);
      return pack.read(path);
    };
    const { plan, bedrock } = await bedrockReviewParts(
      pack.opened,
      read,
      await source(listing(facts)),
    );
    // Only the lists and language files cross to the window; no picture or sound.
    expect(asked.sort()).toEqual(
      [
        r.terrainTextureList,
        r.itemTextureList,
        r.flipbookList,
        r.soundDefinitions,
        `${facts.paths.texts}/${f.english}${facts.paths.extensions.lang}`,
        `${facts.paths.texts}/${f.norwegian}${facts.paths.extensions.lang}`,
      ].sort(),
    );
    expect(bedrockNameOf(pack.opened)).toBe('MSM made-up looks');
    expect(plan.kind).toBe('bedrock-pack');
    expect(plan.mainNamespace).toBe(LOOKS_NAMESPACE);
    expect(madeOfReport(plan).versionLine).toContain('It comes in on Minecraft');

    const block = `${JAVA_TEXTURES_FOLDER}/${folders?.blockTextures}`;
    const pictures = assets(plan)
      .filter((file) => file.role === 'texture')
      .map((file) => [file.namespace, file.assetPath, file.convert ?? null, file.changes ?? null]);
    expect(pictures).toEqual(
      expect.arrayContaining([
        ['minecraft', `${block}/soft_stone${f.png}`, null, { of: 'minecraft', how: 'replaces' }],
        [LOOKS_NAMESPACE, `${block}/msm_tile${f.png}`, 'tga-to-png', null],
        [
          'minecraft',
          `${JAVA_TEXTURES_FOLDER}/${folders?.itemTextures}/soft_lump${f.png}`,
          null,
          { of: 'minecraft', how: 'replaces' },
        ],
      ]),
    );
    expect(pictures).toHaveLength(5);
    // The flipbook as a sidecar MSM writes, told apart from its list's own path.
    const sidecar = assets(plan).find((file) => file.role === 'texture-meta');
    expect(sidecar).toMatchObject({
      namespace: LOOKS_NAMESPACE,
      assetPath: `${block}/glow_stone_msm${f.png}.mcmeta`,
      path: `${r.flipbookList}#${LOOKS_NAMESPACE}/${block}/glow_stone_msm${f.png}.mcmeta`,
    });
    expect(JSON.parse(sidecar?.text ?? '')).toEqual({
      [facts.reading?.javaAnimation.field as string]: {
        [facts.reading?.javaAnimation.ticksPerFrame as string]: 4,
      },
    });
    // The Ogg sound, its event in the sound events' element; the other form left out.
    expect(
      assets(plan)
        .filter((file) => file.group === 'sounds')
        .map((file) => file.assetPath),
    ).toEqual([`${JAVA_SOUNDS_FOLDER}/msm/tone${f.ogg}`]);
    const byRole = (role: string) => elements(plan).filter((file) => file.role === role);
    expect(byRole('sound-event').map((file) => file.data)).toEqual([
      { 'msm_made_up.tone': { sounds: [`${LOOKS_NAMESPACE}:msm/tone`] } },
    ]);
    // Words: each language one element of the mod's own namespace.
    expect(byRole('language').map((file) => [file.id.split(':')[0], file.data])).toEqual([
      [LOOKS_NAMESPACE, { 'block.msm_made_up.soft_stone': 'Soft stone' }],
      [LOOKS_NAMESPACE, { 'block.msm_made_up.soft_stone': 'Myk stein' }],
    ]);
    // The pack settings and the pack picture.
    expect(elements(plan).find((file) => file.group === 'pack')).toMatchObject({
      id: `${LOOKS_NAMESPACE}:pack`,
      data: { pack: { description: 'Made up by MSM for its tests' } },
    });
    expect(assets(plan).find((file) => file.role === 'pack-picture')?.path).toBe(facts.paths.icon);
    // The review's own card: matched, the mod's, sounds, words, left out.
    expect(bedrock.report.groups.map((group) => group.id)).toEqual([
      'matched',
      'own-pictures',
      'sounds',
      'words',
      'left-out',
    ]);
  });

  it('puts every picture in the mod without Minecraft set up, and says so', async () => {
    const { pack } = await looks();
    const { plan, bedrock } = await bedrockReviewParts(pack.opened, pack.read, await source(null));
    expect(assets(plan).some((file) => file.namespace === 'minecraft')).toBe(false);
    expect(bedrock.report.groups.map((group) => group.id)).not.toContain('matched');
    expect(bedrock.report.groups.find((group) => group.id === 'own-pictures')?.note).toContain(
      'Set up Minecraft',
    );
  });

  it('brings in an add-on’s resource pack and names its behaviour pack’s parts', async () => {
    const facts = await addonFacts();
    const ending = facts.paths.extensions.pack;
    const pack = openedBedrockPack(
      'Made-up add-on.mcaddon',
      {
        [`Looks${ending}/`]: madeUpBedrockResourcePack(facts),
        [`Rules${ending}/`]: madeUpBedrockBehaviourPack(facts),
      },
      facts,
    );
    const { plan, bedrock } = await bedrockReviewParts(pack.opened, pack.read, await source(null));
    expect(assets(plan).filter((file) => file.role === 'texture')).toHaveLength(5);
    expect(assets(plan).every((file) => file.path.startsWith(`Looks${ending}/`))).toBe(true);
    expect(bedrock.report.groups.at(-1)?.id).toBe('behaviour');
  });

  it('brings nothing in from a behaviour pack alone but its pack settings', async () => {
    const facts = await addonFacts();
    const pack = openedBedrockPack(
      'Rules.mcpack',
      { '': madeUpBedrockBehaviourPack(facts) },
      facts,
    );
    const { plan, bedrock } = await bedrockReviewParts(pack.opened, pack.read, await source(null));
    expect(plan.files.map((file) => ('group' in file ? file.group : null))).toEqual(['pack']);
    expect(bedrockNameOf(pack.opened)).toBe('MSM made-up rules');
    expect(bedrock.report.summary).toBe('Nothing of this pack comes into a Java mod.');
  });

  it('refuses in one sentence when the version has no Bedrock facts', async () => {
    const { pack } = await looks();
    const without = { ...(await source(null)), loadBedrockFacts: async () => null };
    await expect(bedrockReviewParts(pack.opened, pack.read, without)).rejects.toThrow(
      BEDROCK_NO_FACTS,
    );
  });

  it('passes over a list it cannot read', async () => {
    const facts = await addonFacts();
    const files = madeUpBedrockResourcePack(facts);
    files[facts.paths.resources.flipbookList] = '{ not json';
    const pack = openedBedrockPack('Looks.mcpack', { '': files }, facts);
    const reads = await readBedrockPacks(
      pack.opened.entries,
      pack.opened.bedrock as never,
      facts,
      pack.read,
    );
    expect(reads['']?.flipbooks).toBeUndefined();
    expect(reads['']?.terrain).toBeDefined();
  });

  it('lays out the new mod: the TGA copied as a PNG, the sidecar written as text', async () => {
    const { facts, pack } = await looks();
    const { plan } = await bedrockReviewParts(pack.opened, pack.read, await source(null));
    const laid = newModFiles({
      plan,
      name: 'MSM made-up looks',
      folderName: 'MSM made-up looks',
      registry: registry(),
      plugins: [],
      source: null,
    });
    const tga = laid.copies.find((copy) => copy.convert === 'tga-to-png');
    expect(tga?.to).toMatch(/msm_tile\.png$/);
    expect(laid.files.find((file) => file.path.endsWith('.png.mcmeta'))?.path).toBe(
      `assets/${LOOKS_NAMESPACE}/${JAVA_TEXTURES_FOLDER}/${facts.reading?.pictureFolders.blockTextures}/glow_stone_msm.png.mcmeta`,
    );
    expect(laid.copies.some((copy) => copy.from.includes('#'))).toBe(false);
    expect(laid.notWritten).toEqual([]);
  });
});

describe('a Bedrock pack brought in through main (ADR 0151 R4)', () => {
  let rig: BringInRig;

  beforeEach(async () => {
    rig = await bringInRig();
  });

  afterEach(async () => {
    await rig.dispose();
  });

  /** The made-up pack opened by main's real reader, and its plan. */
  async function reviewed(iconForm: 'png' | 'tga' = 'png') {
    const facts = await addonFacts();
    const opened = await rig.openPack(
      madeUpBedrockResourcePack(facts, { iconForm }),
      'Made-up looks.mcpack',
    );
    expect(opened.bedrock).toBeDefined();
    const read = async (path: string) => {
      const got = await readPackFiles(rig.service, opened.handle, [path]);
      const bytes = got.files.get(path);
      if (bytes === undefined) throw new Error(got.failed[0]?.message ?? path);
      return bytes;
    };
    const { plan } = await bedrockReviewParts(opened, read, await source(null));
    return { opened, plan, facts };
  }

  /** Main's TGA reader, as the window's stands in for it in **Add to my open mod**. */
  const toPng = (bytes: Uint8Array): Uint8Array => {
    const png = tgaToPng(bytes);
    if (!png.ok) throw new Error(png.reason);
    return png.png;
  };

  it('writes and opens the new mod with its words, sounds and pack settings', async () => {
    const { opened, plan, facts } = await reviewed();
    const session = rig.session();
    const record: SourceRecord = {
      name: 'MSM made-up looks',
      authors: [],
      licence: {},
      sha512: opened.sha512 as string,
      fileName: opened.name,
      kind: 'bedrock-pack',
      version: '1.2.3',
      uuid: opened.bedrock?.packs[0]?.uuid as string,
      broughtIn: '2026-12-12T00:00:00.000Z',
    };
    const outcome = await writeNewMod(
      { bringIn: rig.service, open: (root) => session.openPath(root) },
      {
        handle: opened.handle,
        parent: await rig.parent(),
        folderName: 'MSM made-up looks',
        keepOriginal: true,
        plan,
        name: 'MSM made-up looks',
        registry: session.registry,
        plugins: newModPlugins(),
        source: record,
      },
    );
    expect(outcome).toMatchObject({ ok: true, notWritten: [] });
    if (!outcome.ok) return;
    expect(outcome.written.leftOut).toBeUndefined();
    const files = await rig.filesBelow(outcome.root);
    const block = `${JAVA_TEXTURES_FOLDER}/${facts.reading?.pictureFolders.blockTextures}`;
    expect(files).toEqual(
      expect.arrayContaining([
        `assets/${LOOKS_NAMESPACE}/${block}/msm_tile.png`,
        `assets/${LOOKS_NAMESPACE}/${block}/glow_stone_msm.png.mcmeta`,
        `assets/${LOOKS_NAMESPACE}/${JAVA_SOUNDS_FOLDER}/msm/tone.ogg`,
        `assets/${LOOKS_NAMESPACE}/pack.png`,
        'original/Made-up looks.mcpack',
      ]),
    );
    // The TGA turned into a PNG in main.
    const tile = await readFile(
      join(outcome.root, 'assets', LOOKS_NAMESPACE, block, 'msm_tile.png'),
    );
    expect([...tile.subarray(0, 4)]).toEqual(PNG_SIGNATURE);
    // The words, the sound events and the pack settings open as elements.
    for (const file of elements(plan)) {
      expect(elementIn(session, file.id, file.kindId)?.data, file.id).toEqual(file.data);
    }
    const project = session.snapshot.project;
    expect(readSourceRecord(project?.settings ?? {})).toEqual({ state: 'ok', record });
  });

  /** A new mod written from the plan through main; its folder. */
  async function writtenMod(plan: BringInPlan, handle: string): Promise<string> {
    const session = rig.session();
    const outcome = await writeNewMod(
      { bringIn: rig.service, open: (root) => session.openPath(root) },
      {
        handle,
        parent: await rig.parent(),
        folderName: 'MSM made-up looks',
        keepOriginal: false,
        plan,
        name: 'MSM made-up looks',
        registry: session.registry,
        plugins: newModPlugins(),
        source: null,
      },
    );
    if (!outcome.ok) throw new Error('The new mod was not written.');
    expect(outcome.written.leftOut).toBeUndefined();
    return outcome.root;
  }

  it('makes a TGA icon the new mod’s pack picture as a PNG of its pixels (B1353)', async () => {
    const { opened, plan, facts } = await reviewed('tga');
    const icon = assets(plan).find((file) => file.role === 'pack-picture');
    expect(icon).toMatchObject({
      path: madeUpBedrockIconPath(facts, 'tga'),
      convert: 'tga-to-png',
      packPath: 'pack.png',
    });
    const root = await writtenMod(plan, opened.handle);
    const png = decodePng(await readFile(join(root, 'assets', LOOKS_NAMESPACE, 'pack.png')));
    expect(png).toEqual({ width: 4, height: 4, pixels: madeUpPixels(4, 4) });
  });

  it('copies a PNG icon as it is (B1353)', async () => {
    const { opened, plan, facts } = await reviewed('png');
    const icon = assets(plan).find((file) => file.role === 'pack-picture');
    expect(icon?.path).toBe(madeUpBedrockIconPath(facts, 'png'));
    expect(icon?.convert).toBeUndefined();
    const root = await writtenMod(plan, opened.handle);
    const written = await readFile(join(root, 'assets', LOOKS_NAMESPACE, 'pack.png'));
    const own = madeUpBedrockResourcePack(facts)[facts.paths.icon] as Uint8Array;
    expect([...written]).toEqual([...own]);
  });

  it('turns a TGA icon into a PNG in the window for Add to my open mod (B1353)', async () => {
    const { opened, plan } = await reviewed('tga');
    const icon = assets(plan).find((file) => file.role === 'pack-picture');
    const got = await readPlanFiles(rig.service, opened.handle, plan, [icon?.path ?? ''], toPng);
    expect(got.failed).toEqual([]);
    const png = decodePng(got.files.get(icon?.path ?? '') ?? new Uint8Array());
    expect(png).toEqual({ width: 4, height: 4, pixels: madeUpPixels(4, 4) });
  });

  it('adds it to the open mod as one undo step, the TGA a PNG and the sidecar its text', async () => {
    const { opened, plan } = await reviewed();
    const session = rig.session();
    const folder = join(await rig.parent(), 'My mod');
    await mkdir(folder);
    expect((await session.newProject({ folder })).ok).toBe(true);
    const count = () =>
      session.snapshot.project?.namespaces.flatMap((ns) => ns.elements).length ?? 0;
    const before = count();
    const read = (paths: readonly string[]) =>
      readPlanFiles(rig.service, opened.handle, plan, paths, toPng);
    const got = await read(assets(plan).map((file) => file.path));
    expect(got.failed).toEqual([]);
    const tga = assets(plan).find((file) => file.convert === 'tga-to-png');
    expect([...(got.files.get(tga?.path ?? '') ?? new Uint8Array()).subarray(0, 4)]).toEqual(
      PNG_SIGNATURE,
    );
    const sidecar = assets(plan).find((file) => file.text !== undefined);
    expect(new TextDecoder().decode(got.files.get(sidecar?.path ?? ''))).toBe(sidecar?.text);

    await addToMod(session, {
      plan,
      packName: 'MSM made-up looks',
      read,
      choices: new Map(),
      source: null,
    });
    // Everything but the pack settings: the open mod keeps its own (one a mod, ADR 0156).
    expect(count()).toBe(before + elements(plan).filter((file) => file.group !== 'pack').length);
    expect(session.snapshot.canUndo).toBe(true);
    session.undo();
    expect(count()).toBe(before);
    // The undo's files written before the folder goes.
    await session.flushAssetFiles();
    await session.flushValidation();
  });
});
