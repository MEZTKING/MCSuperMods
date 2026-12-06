/**
 * The goldens of `msm:world_design`'s lowering (ADR 0139 D2, D8; B923): Blank, the five Make a
 * world flow presets at their default answers and Like Minecraft, on every built-in target, under
 * `fixtures/design/<target>/<name>.json` (`UPDATE_GOLDENS=1` rewrites them). The terrain
 * package's `test/design.test.ts` plays these files through the preview engine.
 *
 * Also: no design carries a cell cache (ADR 0139 D2, option (a) since B936: B928 measured that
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

const goldenUrl = (targetId: string, name: string): URL =>
  new URL(`./fixtures/design/${targetId}/${name}.json`, import.meta.url);

const idOf = (name: string): `${string}:${string}` => `demo:${name.replaceAll('-', '_')}`;

const recorded = (file: OutputFile): Json => ({
  contents: file.contents as Json,
  layer: file.layer,
  ...(file.merge === undefined ? {} : { merge: file.merge }),
  path: file.path,
  schema: file.schema ?? null,
});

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
    it.each(Object.keys(GOLDENS))('%s', async (name) => {
      const design = GOLDENS[name] as WorldDesignData;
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
      for (const [name, design] of Object.entries(GOLDENS)) {
        for (const file of lowerWorldDesign(element(idOf(name), design), target)) {
          const found = [...objects(file.contents as Json)].some((node) => 'default_block' in node);
          if (!has) expect(found, `${name} ${file.path}`).toBe(false);
        }
      }
    });

    it('writes no vanilla file: only its own folder and tag entries that merge', () => {
      for (const [name, design] of Object.entries(GOLDENS)) {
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
