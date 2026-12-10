/**
 * `placeOf`'s namespace option (ADR 0151 D4, B1242): Minecraft's namespace by default, so every
 * caller of Change something in Minecraft is unchanged; another namespace, or any, for a
 * brought-in pack.
 */

import { describe, expect, it } from 'vitest';
import { placeOf } from '../../src/renderer/src/minecraft-files/catalogue';
import { placesFor } from './fixture';

describe('placeOf in any namespace (ADR 0151 D4)', () => {
  it('places only Minecraft’s namespace by default', async () => {
    const places = await placesFor();
    expect(placeOf('data/msm_test/recipe/twigs.json', places)).toBeNull();
    expect(placeOf('data/minecraft/recipe/stick.json', places)).toMatchObject({
      kind: { kindId: 'minecraft:recipe' },
    });
  });

  it('places one named namespace, and no other', async () => {
    const places = await placesFor();
    const options = { namespace: 'msm_test' };
    expect(placeOf('data/msm_test/recipe/twigs.json', places, options)).toMatchObject({
      kind: { kindId: 'minecraft:recipe' },
    });
    expect(placeOf('data/minecraft/recipe/stick.json', places, options)).toBeNull();
  });

  it('places every namespace with `any`, by the same kinds and roles', async () => {
    const places = await placesFor();
    const any = { namespace: 'any' };
    expect(placeOf('data/msm_test/tags/block/soft.json', places, any)).toMatchObject({
      kind: { kindId: 'minecraft:tag/block' },
    });
    expect(placeOf('assets/msm_test/textures/block/moss.png', places, any)).toEqual({
      role: 'texture',
    });
    expect(placeOf('assets/msm_test/lang/en_gb.json', places, any)).toMatchObject({
      role: 'language',
    });
    expect(placeOf('assets/msm_test/sounds.json', places, any)).toMatchObject({
      role: 'sound-event',
    });
    expect(placeOf('assets/msm_test/texts/splashes.txt', places, any)).toEqual({ role: 'texts' });
    expect(placeOf('data/msm_test/structure/hut.nbt', places, any)).toMatchObject({
      kind: { kindId: 'minecraft:structure_template' },
    });
    // Minecraft's own list of files it does not offer still answers in its namespace.
    expect(placeOf('assets/minecraft/gpu_warnlist.json', places, any)).toMatchObject({
      notOffered: { id: 'gpu-warnlist' },
    });
    expect(placeOf('assets/msm_test/optifine/sky.properties', places, any)).toBeNull();
  });
});
