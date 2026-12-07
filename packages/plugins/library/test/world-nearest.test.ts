/**
 * World Types the flows did not write, at the nearest preset (ADR 0139 D22; B1038): step 1 reads
 * the land, the sea level, the height and the biome source; refuses flat and debug World Types
 * and those with a Nether, End or dimension of their own; lays the reading over each preset; and
 * scores two coarse maps. The lowering and the engine are the app's (`app/test/world-designer/
 * flow-world.test.tsx`).
 */
import type { Json, TargetFacts } from '@msm/plugin-api';
import { builtInTargets } from '@msm/targets';
import { describe, expect, it } from 'vitest';
import {
  biomeShares,
  mapAgreement,
  NEAR_HEIGHT,
  type NearestElement,
  nearestBySettings,
  nearestCandidates,
  nearestChanges,
  oldWorldFiles,
  readWorldType,
} from '../src/starters/world-nearest';
import * as viaSubpath from '../src/starters/world-recognise';

/** The first built-in target with the World designer's facts. */
const target = builtInTargets.find((bundle) => bundle.target.worldgen.designer !== undefined)
  ?.target as TargetFacts;

const PRESET = 'minecraft:worldgen/world_preset';
const NETHER = {
  type: 'minecraft:the_nether',
  generator: {
    type: 'minecraft:noise',
    settings: 'minecraft:nether',
    biome_source: { type: 'minecraft:multi_noise', preset: 'minecraft:nether' },
  },
};
const END = {
  type: 'minecraft:the_end',
  generator: {
    type: 'minecraft:noise',
    settings: 'minecraft:end',
    biome_source: { type: 'minecraft:the_end' },
  },
};

function world(overworld: Json, extra: Record<string, Json> = {}): NearestElement[] {
  return [
    {
      id: 'demo:handmade',
      kind: PRESET,
      data: {
        dimensions: {
          'minecraft:overworld': overworld,
          'minecraft:the_nether': NETHER,
          'minecraft:the_end': END,
          ...extra,
        },
      },
    },
    {
      id: 'demo:handmade/terrain',
      kind: 'minecraft:worldgen/noise_settings',
      data: { sea_level: 70, default_fluid: 'minecraft:water', noise: { min_y: -64, height: 384 } },
    },
    {
      id: 'demo:handmade/noise/land',
      kind: 'minecraft:worldgen/noise',
      data: { firstOctave: -7, amplitudes: [1] },
    },
    { id: 'demo:en_us', kind: 'minecraft:lang', data: { 'generator.demo.handmade': 'Hand Made' } },
  ];
}

const OWN_POINTS = {
  type: 'minecraft:overworld',
  generator: {
    type: 'minecraft:noise',
    settings: 'demo:handmade/terrain',
    biome_source: {
      type: 'minecraft:multi_noise',
      biomes: [
        { biome: 'minecraft:plains', parameters: {} },
        { biome: 'minecraft:desert', parameters: {} },
        { biome: 'minecraft:ocean', parameters: {} },
        { biome: 'demo:my_biome', parameters: {} },
        { biome: 'minecraft:plains', parameters: {} },
      ],
    },
  },
};

describe('readWorldType (step 1)', () => {
  it('reads a World Type of its own: MCSuperMods land, its sea level, its points', () => {
    const read = readWorldType(world(OWN_POINTS), 'demo:handmade', target);
    if (!read.ok) throw new Error(read.refusal.reason);
    expect(read.reading).toMatchObject({
      worldName: 'Hand Made',
      named: true,
      listed: false,
      land: { kind: 'msm' },
      seaLevel: 70,
      height: null,
      biomes: {
        kind: 'points',
        biomes: ['minecraft:plains', 'minecraft:desert', 'minecraft:ocean', 'demo:my_biome'],
      },
      addsNetherOrEnd: false,
    });
    expect(read.replaces).toEqual([
      { kind: PRESET, id: 'demo:handmade' },
      { kind: 'minecraft:worldgen/noise_settings', id: 'demo:handmade/terrain' },
      { kind: 'minecraft:worldgen/noise', id: 'demo:handmade/noise/land' },
    ]);
    expect(read.shared.lang.key).toBe('generator.demo.handmade');
  });

  it("reads Minecraft's land by its settings: Like Minecraft, and a family with its own biomes", () => {
    const like = readWorldType(
      world({
        type: 'minecraft:overworld',
        generator: {
          type: 'minecraft:noise',
          settings: 'minecraft:overworld',
          biome_source: { type: 'minecraft:multi_noise', preset: 'minecraft:overworld' },
        },
      }),
      'demo:handmade',
      target,
    );
    expect(like.ok && like.reading.land).toEqual({ kind: 'like_minecraft', family: 'normal' });
    const large = readWorldType(
      world({
        type: 'minecraft:overworld',
        generator: {
          type: 'noise',
          settings: 'large_biomes',
          biome_source: { type: 'fixed', biome: 'desert' },
        },
      }),
      'demo:handmade',
      target,
    );
    if (!large.ok) throw new Error(large.refusal.reason);
    expect(large.reading.land).toEqual({ kind: 'minecraft', family: 'large_biomes' });
    expect(large.reading.biomes).toEqual({ kind: 'fixed', biome: 'minecraft:desert' });
    expect(large.reading.seaLevel).toBe(null);
  });

  it('reads the height of its own dimension type, which it replaces when no one else uses it', () => {
    const elements = [
      ...world({ ...OWN_POINTS, type: 'demo:tall' }),
      {
        id: 'demo:tall',
        kind: 'minecraft:dimension_type',
        data: { min_y: -128, height: 512, has_ceiling: false },
      },
    ];
    const read = readWorldType(elements, 'demo:handmade', target);
    if (!read.ok) throw new Error(read.refusal.reason);
    expect(read.reading.height).toEqual({ min_y: -128, height: 512 });
    expect(read.replaces).toContainEqual({ kind: 'minecraft:dimension_type', id: 'demo:tall' });
    const shared = readWorldType(
      [...elements, { id: 'demo:cave', kind: 'minecraft:dimension', data: { type: 'demo:tall' } }],
      'demo:handmade',
      target,
    );
    expect(shared.ok && shared.replaces.some((entry) => entry.id === 'demo:tall')).toBe(false);
  });

  it('refuses flat and debug World Types, and a Nether, End or dimension of their own', () => {
    const code = (elements: NearestElement[]) => {
      const read = readWorldType(elements, 'demo:handmade', target);
      return read.ok ? 'offered' : read.refusal.code;
    };
    expect(
      code(
        world({ type: 'minecraft:overworld', generator: { type: 'minecraft:flat', settings: {} } }),
      ),
    ).toBe('flat');
    expect(
      code(world({ type: 'minecraft:overworld', generator: { type: 'minecraft:debug' } })),
    ).toBe('debug');
    expect(
      code(
        world(OWN_POINTS, {
          'minecraft:the_nether': {
            ...NETHER,
            generator: { ...NETHER.generator, settings: 'demo:x' },
          },
        }),
      ),
    ).toBe('nether');
    expect(
      code(world(OWN_POINTS, { 'minecraft:the_end': { ...END, type: 'demo:end_type' } })),
    ).toBe('end');
    expect(code(world(OWN_POINTS, { 'demo:moon': END }))).toBe('dimension');
    const flat = readWorldType(
      world({ type: 'minecraft:overworld', generator: { type: 'minecraft:flat', settings: {} } }),
      'demo:handmade',
      target,
    );
    expect(flat.ok ? '' : flat.refusal.reason).toBe(
      'Hand Made is a flat world. The World designer makes land from noise, not flat layers, so it stays with its files.',
    );
  });

  it("a World Type without the Nether or the End is offered, and gets Minecraft's", () => {
    const elements = world(OWN_POINTS);
    const preset = elements[0] as unknown as { data: { dimensions: Record<string, Json> } };
    delete preset.data.dimensions['minecraft:the_end'];
    const read = readWorldType(elements, 'demo:handmade', target);
    expect(read.ok && read.reading.addsNetherOrEnd).toBe(true);
  });

  it('is exported through the recogniser subpath', () => {
    expect(viaSubpath.readWorldType).toBe(readWorldType);
    expect(viaSubpath.nearestCandidates).toBe(nearestCandidates);
  });
});

describe('nearestCandidates (step 2)', () => {
  it('lays the sea level and the biomes over every preset, each design once', () => {
    const read = readWorldType(world(OWN_POINTS), 'demo:handmade', target);
    if (!read.ok) throw new Error(read.refusal.reason);
    const shares = { 'minecraft:plains': 75, 'minecraft:desert': 25, 'minecraft:ocean': 40 };
    const candidates = nearestCandidates(read.reading, target, shares);
    expect(candidates.map((entry) => entry.preset)).toEqual([
      'blank',
      'islands',
      'mountains',
      'one-biome',
      'caves',
      'empty-sky',
      'like-minecraft',
    ]);
    const blank = candidates[0]?.design as Record<string, Json>;
    expect(blank.display_name).toBe('Hand Made');
    expect((blank.land_and_sea as Record<string, Json>).sea_level).toBe(70);
    // Sea biomes come from the land; a biome the designer does not offer is left out.
    expect(blank.biomes).toMatchObject({
      layout: 'mix',
      list: [
        { biome: 'minecraft:plains', share: 75 },
        { biome: 'minecraft:desert', share: 25 },
      ],
    });
    const caves = candidates.find((entry) => entry.preset === 'caves')?.design as Record<
      string,
      Json
    >;
    expect(caves.biomes).toEqual({
      layout: 'fixed',
      list: [{ biome: 'minecraft:plains', share: 100 }],
    });
    const changes = nearestChanges(read.reading, candidates[0] as never, target);
    expect(changes).toContain('The sea level stays at 70.');
    expect(changes).toContain('Biomes the designer does not offer are left out: demo:my_biome.');
    expect(changes).toContain('It is listed under More > World Type when you make a world.');
  });

  it("on Minecraft's land every preset becomes that land and family; Like Minecraft stays itself", () => {
    const read = readWorldType(
      world({
        type: 'minecraft:overworld',
        generator: {
          type: 'minecraft:noise',
          settings: 'minecraft:amplified',
          biome_source: { type: 'minecraft:multi_noise', preset: 'minecraft:overworld' },
        },
      }),
      'demo:handmade',
      target,
    );
    if (!read.ok) throw new Error(read.refusal.reason);
    const candidates = nearestCandidates(read.reading, target);
    for (const entry of candidates) {
      expect(entry.design.land).toBe('minecraft');
      expect(entry.design.minecraft).toMatchObject({ family: 'amplified' });
    }
    const like = candidates.find((entry) => entry.preset === 'like-minecraft');
    expect(like?.design.minecraft).toEqual({ family: 'amplified', like_minecraft: true });
    expect(nearestBySettings(read.reading, candidates).preset).toBe('like-minecraft');
  });

  it('picks from step 1 alone: Empty sky for air, Caves only for a ceiling, One biome for one', () => {
    const air = world({
      type: 'demo:sky',
      generator: {
        type: 'minecraft:noise',
        settings: 'demo:handmade/terrain',
        biome_source: { type: 'minecraft:fixed', biome: 'minecraft:plains' },
      },
    });
    const settings = air[1] as { data: Record<string, Json> };
    settings.data = { ...settings.data, default_fluid: 'minecraft:air' };
    const pick = (elements: NearestElement[]) => {
      const read = readWorldType(elements, 'demo:handmade', target);
      if (!read.ok) throw new Error(read.refusal.reason);
      return nearestBySettings(read.reading, nearestCandidates(read.reading, target)).preset;
    };
    expect(pick(air)).toBe('empty-sky');
    settings.data = { ...settings.data, default_fluid: 'minecraft:water' };
    expect(pick(air)).toBe('one-biome');
    expect(
      pick([
        ...air,
        {
          id: 'demo:sky',
          kind: 'minecraft:dimension_type',
          data: { has_ceiling: true, min_y: 0, height: 128 },
        },
      ]),
    ).toBe('caves');
    expect(pick(world(OWN_POINTS))).toBe('blank');
  });
});

describe('mapAgreement', () => {
  it('counts cells with the same biome and a surface within four blocks', () => {
    const a = { biomes: ['p', 'p', 'd', 'd'], heights: [64, 70, 64, 64] };
    expect(mapAgreement(a, a)).toBe(1);
    expect(
      mapAgreement(a, { biomes: ['p', 'p', 'p', 'd'], heights: [64 + NEAR_HEIGHT, 75, 64, 60] }),
    ).toBe(0.5);
    expect(mapAgreement(a, { biomes: ['p'], heights: [64] })).toBe(0);
    expect(biomeShares([a, { biomes: ['p', 'p', 'p', 'p'], heights: [] }])).toEqual({
      p: 75,
      d: 25,
    });
  });

  it('lists the old world files by folder, only the folders asked for', () => {
    expect(
      oldWorldFiles(world(OWN_POINTS), ['worldgen/noise_settings', 'worldgen/world_preset']),
    ).toEqual({
      'worldgen/world_preset': { 'demo:handmade': world(OWN_POINTS)[0]?.data },
      'worldgen/noise_settings': { 'demo:handmade/terrain': world(OWN_POINTS)[1]?.data },
    });
  });
});
