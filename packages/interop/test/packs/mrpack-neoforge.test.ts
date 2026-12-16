/**
 * B1406 (ADR 0159 D7, B1400 NQ11): a NeoForge `.mrpack` is planned for a target with NeoForge,
 * keeping the pack's own NeoForge build as a Fabric pack keeps its `fabricLoader`, and refused in
 * words for a target without; Quilt and Forge stay refused by name.
 */

import { describe, expect, it } from 'vitest';
import {
  type MrpackIndex,
  type MrpackTarget,
  openPackArchive,
  planModpackFromMrpack,
  readMrpackIndex,
} from '../../src/index';
import {
  MADE_UP_GAME,
  MADE_UP_LOADER,
  type MadeUpMrpackOptions,
  madeUpMrpack,
  madeUpOverrides,
  rangeOf,
  zipOf,
} from '../helpers/made-up-packs';

/** The pack's own NeoForge build, older than any pin (B1400 NQ11). */
const PACK_BUILD = '99.0.0-beta';

const TARGETS: MrpackTarget[] = [
  { id: 'mc-msm-made-up-8', mcVersion: 'msm-made-up-8' },
  { id: 'mc-msm-made-up-9', mcVersion: MADE_UP_GAME, neoforge: 'beta' },
];

async function read(options: MadeUpMrpackOptions = {}): Promise<MrpackIndex> {
  const bytes = zipOf(madeUpMrpack(options));
  return readMrpackIndex(await openPackArchive(rangeOf(bytes), bytes.byteLength));
}

function neoforgePack(minecraft: string): Promise<MrpackIndex> {
  return read({
    index: { dependencies: { minecraft, neoforge: PACK_BUILD } },
    overrides: madeUpOverrides(),
  });
}

describe('a NeoForge modpack', () => {
  it('is planned for a target with NeoForge, keeping its own build', async () => {
    const index = await neoforgePack(MADE_UP_GAME);
    const plan = planModpackFromMrpack(index, TARGETS);
    if (!plan.ok) throw new Error(plan.sentence);
    expect(plan).toMatchObject({
      targetId: 'mc-msm-made-up-9',
      minecraft: MADE_UP_GAME,
      loader: 'neoforge',
      neoforge: PACK_BUILD,
      fabricLoader: null,
    });
    expect(plan.modrinthMods.map((entry) => entry.file.path)).toEqual(['mods/msm-soft-stone.jar']);
    expect(plan.kept).toBe(index.overrides);
  });

  it('keeps a Fabric pack as it was, with no NeoForge build', async () => {
    const plan = planModpackFromMrpack(await read(), TARGETS);
    expect(plan).toMatchObject({
      ok: true,
      loader: 'fabric',
      fabricLoader: MADE_UP_LOADER,
      neoforge: null,
    });
  });

  it('is refused in words for a target without NeoForge, naming those with it', async () => {
    const plan = planModpackFromMrpack(await neoforgePack('msm-made-up-8'), TARGETS);
    expect(plan).toEqual({
      ok: false,
      reasons: ['loader'],
      minecraft: 'msm-made-up-8',
      loaders: ['NeoForge'],
      sentence: `This modpack is made for NeoForge, and MSM makes NeoForge modpacks for Minecraft ${MADE_UP_GAME}. MSM cannot bring it in.`,
    });
  });

  it('is refused as Fabric only when no target has NeoForge', async () => {
    const fabricOnly = TARGETS.map(({ id, mcVersion }) => ({ id, mcVersion }));
    const plan = planModpackFromMrpack(await neoforgePack(MADE_UP_GAME), fabricOnly);
    expect(plan).toMatchObject({
      ok: false,
      reasons: ['loader'],
      loaders: ['NeoForge'],
      sentence:
        'This modpack is made for NeoForge, and MSM makes modpacks for Fabric only. MSM cannot bring it in.',
    });
  });

  it('still refuses Quilt and Forge by name, saying both loaders MSM makes', async () => {
    for (const [loader, words] of [
      ['quilt-loader', 'Quilt'],
      ['forge', 'Forge'],
    ] as const) {
      const plan = planModpackFromMrpack(
        await read({ index: { dependencies: { minecraft: MADE_UP_GAME, [loader]: '1' } } }),
        TARGETS,
      );
      expect(plan).toEqual({
        ok: false,
        reasons: ['loader'],
        minecraft: MADE_UP_GAME,
        loaders: [words],
        sentence: `This modpack is made for ${words}, and MSM makes modpacks for Fabric and NeoForge only. MSM cannot bring it in.`,
      });
    }
  });

  it('refuses a pack that names both Fabric and NeoForge', async () => {
    const plan = planModpackFromMrpack(
      await read({
        index: {
          dependencies: {
            minecraft: MADE_UP_GAME,
            'fabric-loader': MADE_UP_LOADER,
            neoforge: PACK_BUILD,
          },
        },
      }),
      TARGETS,
    );
    expect(plan).toMatchObject({
      ok: false,
      reasons: ['loader'],
      loaders: [],
      sentence:
        'This modpack names both Fabric and NeoForge, and a modpack runs on one of them. MSM cannot bring it in.',
    });
  });

  it('names the version first when the pack is for a Minecraft MSM lacks', async () => {
    const plan = planModpackFromMrpack(await neoforgePack('msm-made-up-1'), TARGETS);
    expect(plan).toMatchObject({
      ok: false,
      reasons: ['minecraft-version'],
      loaders: [],
      sentence:
        'This modpack is for Minecraft msm-made-up-1, and MSM makes modpacks for Minecraft msm-made-up-8 and msm-made-up-9. MSM cannot bring it in.',
    });
  });
});
