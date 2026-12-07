/**
 * The goldens of `msm:world_design`'s lowering (ADR 0139 D2, D8; B923): Blank, the five Make a
 * world flow presets at their default answers and Like Minecraft, on every built-in target, under
 * `fixtures/design/<target>/<name>.json` (`UPDATE_GOLDENS=1` rewrites them). The terrain
 * package's `test/design.test.ts` plays these files through the preview engine.
 *
 * Part 2 (B1034): each Nether and End choice on Empty sky's land (the smallest), under
 * `fixtures/design-dimensions/<target>/` (the terrain package plays `fixtures/design/` and counts
 * its seven); a design that names Minecraft's Nether and End keeps today's bytes; MCSuperMods Nether
 * names no Minecraft data id but blocks (its floors' too, B1047), biomes and the Nether's
 * dimension type (B1030 S22); an End of my own names vanilla's island density and material rule
 * by id, never vanilla's `end` settings, keeps the middle biome inside the middle radius and wraps
 * its final density in the target's cell cache.
 *
 * Also: no overworld carries a cell cache (ADR 0139 D2, option (a) since B936: B928 measured that
 * the target's cache changes the land on the game), a tall world's own dimension type carries the
 * overworld's sky, fog and cloud colours, no file on a target without
 * `default_block` has one, no vanilla file is written (only the design's own folder and tag
 * entries that merge), and lowering a design takes under 20 ms (median of 50).
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Element, Json, OutputFile, TargetFacts } from '@msm/plugin-api';
import { builtInTargets } from '@msm/targets';
import { describe, expect, it } from 'vitest';
import {
  isFlowPreset,
  lowerWorldDesign,
  WORLD_DESIGN_BLANK,
  WORLD_DESIGN_KIND_ID,
  WORLD_DESIGN_MSM_NETHER,
  WORLD_DESIGN_OWN_END,
  type WorldDesignData,
} from '../src/index';
import { sortedJson } from './support';

/** Set `UPDATE_GOLDENS=1` to rewrite the goldens instead of comparing. */
const UPDATE = process.env.UPDATE_GOLDENS === '1';

const element = (id: `${string}:${string}`, data: WorldDesignData | Json): Element => ({
  formatVersion: 1,
  id,
  kind: WORLD_DESIGN_KIND_ID,
  data: data as Json,
  meta: { createdAt: '2026-12-06T00:00:00.000Z' },
});

const one = (biome: string) => ({ biome, share: 1 });

/**
 * The five Make a world flows at their default answers as design values (the presets of ADR 0139
 * D8, B920 S7's `PRESETS`; B924 maps every answer). A scratch run of B923 lowered all 4,689
 * answers of the five flows this way on both targets and matched the flows' files byte for byte.
 */
const FLOW_PRESETS: Readonly<Record<string, WorldDesignData>> = {
  islands: {
    display_name: 'Sunny Isles',
    land: 'msm',
    land_and_sea: { sea_level: 63, continents: { how_much_land: -0.05, size: -8 } },
    biomes: {
      layout: 'bands',
      list: [one('minecraft:forest'), one('minecraft:cherry_grove')],
      sea_biomes: true,
      size: -9,
    },
    more: {
      base: 63,
      scale: 24,
      continents_rise: 48,
      detail: 0.15,
      noises: {
        land: { amplitudes: [1, 0.6, 0.3, 0.15] },
        temperature: { amplitudes: [1, 0.5] },
        detail: { octave: -5, amplitudes: [1, 0.5] },
      },
    },
  },
  mountains: {
    display_name: 'High Peaks',
    land: 'msm',
    land_and_sea: { sea_level: 63 },
    hills_and_mountains: { mountain_top: 240, jagged: 0.6 },
    biomes: {
      layout: 'bands',
      list: [one('minecraft:meadow'), one('minecraft:taiga'), one('minecraft:stony_peaks')],
      size: -9,
    },
    more: {
      base: 80,
      scale: 64,
      valley_depth: 40,
      detail: 0.12,
      snow_line: 150,
      noises: {
        mountains: { octave: -8, amplitudes: [1, 0.5, 0.25] },
        ridges: { octave: -6, amplitudes: [1, 0.5] },
        detail: { octave: -5, amplitudes: [1, 0.5] },
        temperature: { amplitudes: [1, 0.5] },
      },
    },
  },
  'one-biome': {
    display_name: 'Cherry World',
    land: 'msm',
    land_and_sea: { sea_level: 63 },
    hills_and_mountains: { lowland_hills: 19.2 },
    biomes: { layout: 'fixed', list: [one('minecraft:cherry_grove')] },
    more: {
      base: 72,
      scale: 32,
      detail: 0.08,
      noises: {
        hills: { octave: -7, amplitudes: [1, 0.5, 0.25] },
        detail: { octave: -4, amplitudes: [1] },
      },
    },
  },
  caves: {
    display_name: 'Deep Caves',
    land: 'caves',
    caves: { roof: true, lakes: 'water', glow: 'minecraft:glowstone' },
    surface: { rock: 'minecraft:stone' },
    biomes: { layout: 'fixed', list: [one('minecraft:dripstone_caves')] },
  },
  'empty-sky': {
    display_name: 'Sky Islands',
    land: 'empty',
    biomes: { layout: 'fixed', list: [one('minecraft:plains')] },
  },
};

/** Like Minecraft: Minecraft's land with vanilla's own biome layout, nothing reshaped. */
const LIKE_MINECRAFT: WorldDesignData = {
  display_name: 'Like Minecraft',
  land: 'minecraft',
  minecraft: { family: 'normal', like_minecraft: true },
  biomes: { layout: 'mix', list: [] },
};

/** Blank with two land kinds of my own in its mix (the heaviest lowering). */
const WITH_LANDS: WorldDesignData = {
  ...(structuredClone(WORLD_DESIGN_BLANK) as unknown as WorldDesignData),
  biomes: {
    layout: 'mix',
    list: [
      { biome: 'minecraft:plains', share: 30 },
      { land: 'gold_hills', share: 40 },
      { land: 'pine_wood', share: 30 },
    ],
    sea_biomes: true,
    size: -9,
  },
  lands: [
    {
      id: 'gold_hills',
      name: 'Gold hills',
      look: 'badlands',
      carvers: true,
      ores: { gold: 'more', diamond: 'none', iron: 'fewer' },
      structures: ['minecraft:village_desert', 'minecraft:desert_pyramid'],
    },
    { id: 'pine_wood', name: 'Pine wood', look: 'taiga', carvers: false },
  ],
};

const GOLDENS: Readonly<Record<string, WorldDesignData>> = {
  blank: WORLD_DESIGN_BLANK as unknown as WorldDesignData,
  ...FLOW_PRESETS,
  'like-minecraft': LIKE_MINECRAFT,
};

/** Part 2's choices on Empty sky's land (B1034), so each golden holds little but its Nether or End. */
const onEmpty = (change: Partial<WorldDesignData>): WorldDesignData => ({
  ...structuredClone(FLOW_PRESETS['empty-sky'] as WorldDesignData),
  ...change,
});
const PART_2: Readonly<Record<string, WorldDesignData>> = {
  'nether-own-biomes': onEmpty({
    nether: {
      kind: 'minecraft_biomes',
      biomes: {
        layout: 'mix',
        list: [
          { biome: 'minecraft:nether_wastes', share: 50 },
          { biome: 'minecraft:crimson_forest', share: 30 },
          { biome: 'minecraft:soul_sand_valley', share: 20 },
        ],
      },
    },
  }),
  'nether-one-biome': onEmpty({
    nether: {
      kind: 'minecraft_biomes',
      biomes: { layout: 'fixed', list: [{ biome: 'minecraft:warped_forest', share: 1 }] },
    },
  }),
  'nether-msm': onEmpty({ nether: structuredClone(WORLD_DESIGN_MSM_NETHER) }),
  'nether-msm-tall': onEmpty({
    nether: {
      kind: 'msm',
      open: 0.25,
      lava_sea: 48,
      roof: 320,
      rock: 'minecraft:blackstone',
      biome_size: -11,
      biomes: {
        layout: 'mix',
        list: [
          { biome: 'minecraft:basalt_deltas', share: 60 },
          { biome: 'minecraft:warped_forest', share: 40 },
        ],
      },
    },
  }),
  'end-own': onEmpty({ end: structuredClone(WORLD_DESIGN_OWN_END) }),
  'end-own-islands': onEmpty({
    end: {
      kind: 'own',
      outer_islands: 0.1,
      outer_biomes: { layout: 'fixed', list: [{ biome: 'minecraft:end_highlands', share: 1 }] },
    },
  }),
  'end-own-mix': onEmpty({
    end: {
      kind: 'own',
      outer_islands: -0.1,
      outer_biomes: {
        layout: 'mix',
        list: [
          { biome: 'minecraft:end_highlands', share: 30 },
          { biome: 'minecraft:end_midlands', share: 30 },
          { biome: 'minecraft:small_end_islands', share: 40 },
        ],
      },
    },
  }),
};

/** Every golden: today's designs and part 2's. */
const ALL: Readonly<Record<string, WorldDesignData>> = { ...GOLDENS, ...PART_2 };

/**
 * A golden's file: today's under `fixtures/design/` (which the terrain package plays through the
 * preview engine), part 2's under `fixtures/design-dimensions/`.
 */
const goldenUrl = (targetId: string, name: string): URL =>
  new URL(
    `./fixtures/${name in PART_2 ? 'design-dimensions' : 'design'}/${targetId}/${name}.json`,
    import.meta.url,
  );

const idOf = (name: string): `${string}:${string}` => `demo:${name.replaceAll('-', '_')}`;

const recorded = (file: OutputFile): Json => ({
  contents: file.contents as Json,
  layer: file.layer,
  ...(file.merge === undefined ? {} : { merge: file.merge }),
  path: file.path,
  schema: file.schema ?? null,
});

/** The world preset's stem for `dimension`; throws when the design wrote none. */
function stemOf(
  files: readonly OutputFile[],
  dimension: string,
): { type: string; generator: Record<string, Json> } {
  const preset = files.find((file) => file.path.includes('/world_preset/'));
  const dimensions = (preset?.contents as { dimensions?: Record<string, Json> } | undefined)
    ?.dimensions;
  const stem = dimensions?.[dimension];
  if (typeof stem !== 'object' || stem === null || Array.isArray(stem)) {
    throw new Error(`no ${dimension} stem`);
  }
  return stem as { type: string; generator: Record<string, Json> };
}

/** Every object in `value`, depth first. */
function* objects(value: Json): Generator<{ [key: string]: Json }> {
  if (Array.isArray(value)) {
    for (const item of value) yield* objects(item);
  } else if (typeof value === 'object' && value !== null) {
    yield value;
    for (const item of Object.values(value)) yield* objects(item);
  }
}

const CACHE_TYPES = new Set(['minecraft:interpolated', 'minecraft:upscale']);
const cacheTypes = (files: readonly OutputFile[]): string[] =>
  files.flatMap((file) =>
    [...objects(file.contents as Json)]
      .map((node) => node.type)
      .filter((type): type is string => typeof type === 'string' && CACHE_TYPES.has(type)),
  );

const median = (values: number[]): number => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] as number;
};

describe('the flow presets', () => {
  it('are flow presets; Blank is a design of its own', () => {
    for (const [name, design] of Object.entries(FLOW_PRESETS)) {
      expect(isFlowPreset(design), name).toBe(true);
    }
    expect(isFlowPreset(WORLD_DESIGN_BLANK as unknown as WorldDesignData)).toBe(false);
  });
});

describe('the targets', () => {
  const designers = builtInTargets.map((bundle) => bundle.target.worldgen.designer);

  it('have the two cell caches, and one has no default_block', () => {
    expect(new Set(designers.map((designer) => designer?.cellCache?.type))).toEqual(
      new Set(['minecraft:interpolated', 'minecraft:upscale']),
    );
    // The older target (`interpolated`) has `default_block`; the newer (`upscale`) has not.
    for (const designer of designers) {
      expect(designer?.noiseSettingsFields.includes('default_block')).toBe(
        designer?.cellCache?.type === 'minecraft:interpolated',
      );
    }
  });
});

describe.each(builtInTargets.map((bundle) => [bundle.target.id, bundle.target] as const))(
  'world design goldens on %s',
  (targetId, target: TargetFacts) => {
    it.each(Object.keys(ALL))('%s', async (name) => {
      const design = ALL[name] as WorldDesignData;
      const files = lowerWorldDesign(element(idOf(name), design), target);
      const actual = sortedJson(files.map(recorded));
      const url = goldenUrl(targetId, name);
      if (UPDATE) {
        await mkdir(dirname(fileURLToPath(url)), { recursive: true });
        await writeFile(url, actual);
      }
      expect(actual).toBe(await readFile(url, 'utf8'));
    });

    it('writes no cell cache, for a flow preset or a design of its own (B936)', () => {
      for (const [name, design] of Object.entries(GOLDENS)) {
        expect(cacheTypes(lowerWorldDesign(element(idOf(name), design), target)), name).toEqual([]);
      }
      // Part 2: only an End of my own, once, in its own noise settings (ADR 0139 D17 as amended).
      for (const [name, design] of Object.entries(PART_2)) {
        const files = lowerWorldDesign(element(idOf(name), design), target);
        const expected =
          design.end?.kind === 'own' ? [target.worldgen.designer?.cellCache?.type] : [];
        expect(cacheTypes(files), name).toEqual(expected);
        for (const file of files) {
          if (!file.path.endsWith('/end/terrain.json')) {
            expect(cacheTypes([file]), `${name} ${file.path}`).toEqual([]);
          }
        }
      }
      const blank = lowerWorldDesign(element('demo:blank', WORLD_DESIGN_BLANK), target);
      const finalDensity = blank.find((file) => file.path.endsWith('/blank/final_density.json'));
      expect(finalDensity).toBeDefined();
      expect(cacheTypes(blank)).toEqual([]);
    });

    it("gives a tall world's own type the overworld's sky, fog and cloud colours (B936)", () => {
      const tall = {
        ...(WORLD_DESIGN_BLANK as unknown as WorldDesignData),
        height: { min_y: -128, height: 512 },
      } as WorldDesignData;
      const files = lowerWorldDesign(element('demo:tall', tall), target);
      const type = files.find((file) => file.path.includes('/dimension_type/'));
      const attributes = (type?.contents as { attributes?: Record<string, Json> } | undefined)
        ?.attributes;
      expect(attributes?.['minecraft:visual/sky_color']).toBe('#78a7ff');
      expect(attributes?.['minecraft:visual/fog_color']).toBe('#c0d8ff');
      expect(attributes?.['minecraft:visual/cloud_color']).toBe('#ccffffff');
    });

    it('writes default_block only where the target has it', () => {
      const has = target.worldgen.designer?.noiseSettingsFields.includes('default_block');
      for (const [name, design] of Object.entries(ALL)) {
        for (const file of lowerWorldDesign(element(idOf(name), design), target)) {
          const found = [...objects(file.contents as Json)].some((node) => 'default_block' in node);
          if (!has) expect(found, `${name} ${file.path}`).toBe(false);
        }
      }
    });

    it('writes no vanilla file: only its own folder and tag entries that merge', () => {
      for (const [name, design] of Object.entries(ALL)) {
        const id = idOf(name);
        const [namespace] = id.split(':') as [string];
        for (const file of lowerWorldDesign(element(id, design), target)) {
          const own =
            file.path.startsWith(`data/${namespace}/`) ||
            file.path.startsWith(`assets/${namespace}/`);
          if (own) continue;
          // Elsewhere only tag entries, merged with the game's (never `replace: true`).
          expect(file.merge, `${name} ${file.path}`).toBe('tag');
          expect((file.contents as { replace?: boolean }).replace ?? false).toBe(false);
        }
      }
    });

    it("keeps today's bytes when a design names Minecraft's Nether and End", () => {
      for (const [name, design] of Object.entries(GOLDENS)) {
        const named = { ...design, nether: { kind: 'minecraft' }, end: { kind: 'minecraft' } };
        expect(
          lowerWorldDesign(element(idOf(name), named as WorldDesignData), target),
          name,
        ).toEqual(lowerWorldDesign(element(idOf(name), design), target));
      }
    });

    it('names no Minecraft data id in MCSuperMods Nether but blocks, biomes and its type (S22)', () => {
      const nether = target.worldgen.designer?.nether;
      if (nether === undefined) throw new Error('no Nether facts');
      for (const name of ['nether-msm', 'nether-msm-tall']) {
        const files = lowerWorldDesign(
          element(idOf(name), PART_2[name] as WorldDesignData),
          target,
        );
        const stem = stemOf(files, 'minecraft:the_nether');
        const own = files.filter((file) => /\/nether\/(?!type\.json)/.test(file.path));
        expect(own.length, name).toBeGreaterThan(0);
        const named = new Set<string>();
        const walk = (value: Json, key: string): void => {
          if (typeof value === 'string') {
            if (key !== 'type' && value.startsWith('minecraft:')) named.add(value);
          } else if (Array.isArray(value)) {
            for (const item of value) walk(item, key);
          } else if (typeof value === 'object' && value !== null) {
            for (const [k, v] of Object.entries(value)) walk(v, k);
          }
        };
        for (const file of own) walk(file.contents as Json, '');
        walk(stem.generator, '');
        // The rock, bedrock, the lava sea and the five biomes' floors (B1047).
        const blocks = [
          'bedrock',
          'lava',
          'netherrack',
          'blackstone',
          'basalt',
          'crimson_nylium',
          'warped_nylium',
          'nether_wart_block',
          'warped_wart_block',
          'soul_sand',
          'soul_soil',
          'gravel',
        ].map((b) => `minecraft:${b}`);
        const biomes = nether.biomes.map((biome) => biome.id);
        expect(
          [...named].filter((id) => !blocks.includes(id) && !biomes.includes(id)),
          name,
        ).toEqual([]);
        // The type: Minecraft's by id up to a roof of 256, the design's own above it.
        expect(stem.type, name).toBe(
          name === 'nether-msm'
            ? nether.dimensionType
            : `demo:${name.replaceAll('-', '_')}/nether/type`,
        );
      }
    });

    it("lays Minecraft's Nether with own biomes over the target's Nether climate", () => {
      const nether = target.worldgen.designer?.nether;
      if (nether === undefined) throw new Error('no Nether facts');
      const files = lowerWorldDesign(
        element('demo:own_biomes', PART_2['nether-own-biomes'] as WorldDesignData),
        target,
      );
      const stem = stemOf(files, 'minecraft:the_nether');
      expect(stem.type).toBe(nether.dimensionType);
      expect(stem.generator.settings).toBe(nether.noiseSettings);
      // Nether wastes (half the share) in the first row, up to the median of vanilla's temperature.
      const median = nether.climate.temperature.find(([, share]) => share >= 0.5);
      const first = ((
        stem.generator.biome_source as { biomes: { parameters: { temperature: number[] } }[] }
      ).biomes[0]?.parameters.temperature ?? [])[1] as number;
      expect(first).toBeGreaterThan(-0.1);
      expect(first).toBeLessThanOrEqual((median as readonly [number, number])[0]);
    });

    it("keeps an End of my own's middle Minecraft's, from the target's facts (S18, S20)", () => {
      const end = target.worldgen.designer?.end;
      if (end === undefined) throw new Error('no End facts');
      for (const name of ['end-own', 'end-own-islands', 'end-own-mix']) {
        const files = lowerWorldDesign(
          element(idOf(name), PART_2[name] as WorldDesignData),
          target,
        );
        const stem = stemOf(files, 'minecraft:the_end');
        expect(stem.type, name).toBe(end.dimensionType);
        // Never vanilla's `end` settings with a data biome source.
        expect(stem.generator.settings, name).toBe(`${idOf(name)}/end/terrain`);
        const biomes = (
          stem.generator.biome_source as {
            biomes: { biome: string; parameters: { continentalness: number[] } }[];
          }
        ).biomes;
        expect(biomes[0], name).toEqual(
          expect.objectContaining({
            biome: end.middleBiome,
            parameters: expect.objectContaining({ continentalness: [-2, 0] }),
          }),
        );
        for (const outer of biomes.slice(1)) {
          expect(
            end.outerBiomes.map((biome) => biome.id),
            name,
          ).toContain(outer.biome);
          expect(outer.parameters.continentalness, name).toEqual([0, 2]);
        }
        const settings = files.find((file) => file.path.endsWith('/end/terrain.json'));
        const text = JSON.stringify(settings?.contents);
        for (const id of [end.islands, end.slopedCheese, end.materialRule]) {
          expect(text, name).toContain(`"${id}"`);
        }
        expect(text, name).toContain(`"right":-${end.middleRadius}`);
        expect(text.includes(`"right":-${end.outerFrom}`), name).toBe(name !== 'end-own');
      }
    });

    it('lowers a design in under 20 ms (median of 50)', () => {
      for (const design of [WORLD_DESIGN_BLANK as unknown as WorldDesignData, WITH_LANDS]) {
        const input = element('demo:timed', design);
        lowerWorldDesign(input, target);
        const times: number[] = [];
        for (let i = 0; i < 50; i += 1) {
          const start = performance.now();
          lowerWorldDesign(input, target);
          times.push(performance.now() - start);
        }
        expect(median(times)).toBeLessThan(20);
      }
    });
  },
);
