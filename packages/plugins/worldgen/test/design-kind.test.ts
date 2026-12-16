/**
 * The kind `msm:world_design` (ADR 0139 D1, D4, B922; notes in its "Close (B930)"): its
 * shape, its format (`::msm::world_design::WorldDesign`, `@msm/schemas`' `world_design.mcdoc`)
 * on the real indexes of every built-in target, the Blank preset as its default data, a sorted
 * 2-space round trip, and its lowering (B923): paths from the target's folders, `default_block`
 * only where the target has it, and every file of every sample valid against its schema with the
 * ids it writes. The goldens, the controls and the validators are the other `design-*.test.ts`;
 * the export through both exporters is `packages/exporters/test/world-design.test.ts`.
 */
import type { Element, ElementKind, Json, OutputFile, TargetFacts } from '@msm/plugin-api';
import {
  createRegistryIndex,
  MSM_SCHEMA_REFS,
  type SchemaProblem,
  validateJson,
} from '@msm/schemas';
import { builtInTargets } from '@msm/targets';
import { describe, expect, it } from 'vitest';
import plugin, {
  lowerWorldDesign,
  WORLD_DESIGN_BLANK,
  WORLD_DESIGN_KIND_ID,
  WORLD_DESIGN_MSM_NETHER,
  WORLD_DESIGN_MSM_NETHER_ABSENT,
  WORLD_DESIGN_NETHER_ROOF_IN_VANILLA_TYPE,
  WORLD_DESIGN_OWN_END,
  WORLD_DESIGN_RANGES,
  type WorldDesignData,
  worldDesignKind,
} from '../src/index';
import { indexesFor, sortedJson, type TargetIndexes } from './support';

const element = (id: `${string}:${string}`, data: Json): Element => ({
  formatVersion: 1,
  id,
  kind: WORLD_DESIGN_KIND_ID,
  data,
  meta: { createdAt: '2026-12-06T00:00:00.000Z' },
});

const asJson = (data: WorldDesignData): Json => data as unknown as Json;

/** The Islands flow's default answers as design values (B920 S7's `PRESETS`). */
const ISLANDS: WorldDesignData = {
  display_name: 'Sunny Isles',
  land: 'msm',
  land_and_sea: { sea_level: 63, continents: { how_much_land: -0.05, size: -8 } },
  biomes: {
    layout: 'bands',
    list: [
      { biome: 'minecraft:forest', share: 1 },
      { biome: 'minecraft:cherry_grove', share: 1 },
    ],
    sea_biomes: true,
    size: -9,
  },
  surface: { rock: 'minecraft:stone' },
  more: {
    base: 63,
    scale: 24,
    continents_rise: 48,
    noises: {
      land: { amplitudes: [1, 0.6, 0.3, 0.15] },
      temperature: { amplitudes: [1, 0.5] },
      detail: { octave: -5, amplitudes: [1, 0.5] },
    },
    detail: 0.15,
  },
};

/** Tall mountains at their default answers. */
const MOUNTAINS: WorldDesignData = {
  display_name: 'High Peaks',
  land: 'msm',
  land_and_sea: { sea_level: 63 },
  hills_and_mountains: { mountain_top: 240, jagged: 0.6 },
  biomes: {
    layout: 'bands',
    list: [
      { biome: 'minecraft:meadow', share: 1 },
      { biome: 'minecraft:taiga', share: 1 },
      { biome: 'minecraft:stony_peaks', share: 1 },
    ],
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
    },
  },
};

/** Minecraft's land, large biomes, sea level 90, warmer, a land kind of my own in the mix. */
const MINECRAFT_LAND: WorldDesignData = {
  display_name: 'Big Warm World',
  land: 'minecraft',
  land_and_sea: { sea_level: 90 },
  minecraft: { family: 'large_biomes', fewer_caves: 0.05, biome_scale: 0.25 },
  biomes: {
    layout: 'mix',
    list: [
      { biome: 'minecraft:plains', share: 40 },
      { land: 'gold_hills', share: 60 },
    ],
    warmer: 0.3,
  },
  lands: [
    {
      id: 'gold_hills',
      name: 'Gold hills',
      look: 'badlands',
      like: 'minecraft:badlands',
      top_block: 'minecraft:red_sand',
      carvers: true,
      ores: { gold: 'more', diamond: 'none' },
      ore_counts: { gold: 20 },
      structures: ['minecraft:village_desert', 'minecraft:desert_pyramid'],
    },
  ],
};

/** Like Minecraft, wetter: vanilla's own biome layout. */
const LIKE_MINECRAFT: WorldDesignData = {
  display_name: 'Like Minecraft',
  land: 'minecraft',
  minecraft: { family: 'normal', like_minecraft: true },
  biomes: { layout: 'mix', list: [], wetter: 0.3 },
};

/** Caves only and Empty sky at their default answers, and a tall world of my own. */
const CAVES: WorldDesignData = {
  display_name: 'Ember Caverns',
  land: 'caves',
  caves: { roof: true, lakes: 'lava', glow: 'minecraft:shroomlight' },
  surface: { rock: 'minecraft:blackstone' },
  biomes: { layout: 'fixed', list: [{ biome: 'minecraft:dripstone_caves', share: 1 }] },
};
const EMPTY: WorldDesignData = {
  display_name: 'Cloud Realm',
  land: 'empty',
  biomes: { layout: 'fixed', list: [{ biome: 'minecraft:plains', share: 1 }] },
};
const TALL: WorldDesignData = {
  ...(structuredClone(WORLD_DESIGN_BLANK) as unknown as WorldDesignData),
  display_name: 'Tall World',
  height: { min_y: -128, height: 512 },
  underground: { caves: 1, aquifers: 'wet', ore_veins: false, deepslate: -40 },
  hills_and_mountains: { mountain_top: 290, jagged: 3, lowland_hills: 40, rivers: 'many' },
  more: {
    cave_scale: -7,
    river_width: 0.09,
    preview_seed: 1234567890123,
    legacy_random_source: true,
  },
};

/** Part 2 (B1033): the wider ranges at their new ends, and every Nether and End choice. */
const blankDesign = (): WorldDesignData =>
  structuredClone(WORLD_DESIGN_BLANK) as unknown as WorldDesignData;
const LOW_SMOOTH: WorldDesignData = {
  ...blankDesign(),
  display_name: 'Low Hills',
  hills_and_mountains: { mountain_top: 60, jagged: 0 },
};
const JAGGED_PEAKS: WorldDesignData = {
  ...blankDesign(),
  display_name: 'Jagged Peaks',
  hills_and_mountains: { mountain_top: 290, jagged: 16, lowland_hills: 8, rivers: 'few' },
};
const NETHER_MINECRAFT: WorldDesignData = {
  ...blankDesign(),
  display_name: 'Plain Nether',
  nether: { kind: 'minecraft' },
  end: { kind: 'minecraft' },
};
const NETHER_OWN_BIOMES: WorldDesignData = {
  ...blankDesign(),
  display_name: 'Crimson Nether',
  nether: {
    kind: 'minecraft_biomes',
    biomes: { layout: 'fixed', list: [{ biome: 'minecraft:crimson_forest', share: 1 }] },
  },
};
const NETHER_MIX: WorldDesignData = {
  ...blankDesign(),
  display_name: 'Mixed Nether',
  nether: {
    kind: 'minecraft_biomes',
    biomes: {
      layout: 'mix',
      list: [
        { biome: 'minecraft:nether_wastes', share: 50 },
        { biome: 'minecraft:warped_forest', share: 30 },
        { biome: 'minecraft:basalt_deltas', share: 20 },
      ],
    },
  },
};
const NETHER_MSM: WorldDesignData = {
  ...blankDesign(),
  display_name: 'Our Nether',
  nether: structuredClone(WORLD_DESIGN_MSM_NETHER),
};
const NETHER_MSM_LOW: WorldDesignData = {
  ...blankDesign(),
  display_name: 'Low Nether',
  nether: {
    kind: 'msm',
    open: -0.25,
    lava_sea: 16,
    roof: 96,
    rock: 'minecraft:blackstone',
    biome_size: -7,
    biomes: { layout: 'fixed', list: [{ biome: 'minecraft:soul_sand_valley', share: 1 }] },
  },
};
const NETHER_MSM_HIGH: WorldDesignData = {
  ...blankDesign(),
  display_name: 'High Nether',
  nether: {
    kind: 'msm',
    open: 0.25,
    lava_sea: 48,
    roof: 320,
    rock: 'minecraft:basalt',
    biome_size: -11,
    biomes: { layout: 'mix', list: [{ biome: 'minecraft:nether_wastes', share: 1 }] },
  },
};
const END_OWN: WorldDesignData = {
  ...blankDesign(),
  display_name: 'Our End',
  end: structuredClone(WORLD_DESIGN_OWN_END),
};
const END_OWN_MIX: WorldDesignData = {
  ...blankDesign(),
  display_name: 'Bigger End',
  end: {
    kind: 'own',
    outer_islands: 0.1,
    outer_biomes: {
      layout: 'mix',
      list: [
        { biome: 'minecraft:end_highlands', share: 60 },
        { biome: 'minecraft:end_barrens', share: 40 },
      ],
    },
  },
};
const END_OWN_FIXED: WorldDesignData = {
  ...blankDesign(),
  display_name: 'Fewer Islands',
  end: {
    kind: 'own',
    outer_islands: -0.1,
    outer_biomes: { layout: 'fixed', list: [{ biome: 'minecraft:small_end_islands', share: 1 }] },
  },
};

const VALID: Record<string, WorldDesignData> = {
  blank: WORLD_DESIGN_BLANK as unknown as WorldDesignData,
  islands: ISLANDS,
  mountains: MOUNTAINS,
  'minecraft land': MINECRAFT_LAND,
  'like minecraft': LIKE_MINECRAFT,
  caves: CAVES,
  empty: EMPTY,
  tall: TALL,
  'low and smooth': LOW_SMOOTH,
  'jagged peaks': JAGGED_PEAKS,
  "Minecraft's Nether and End named": NETHER_MINECRAFT,
  "Minecraft's Nether, one biome": NETHER_OWN_BIOMES,
  "Minecraft's Nether, a mix": NETHER_MIX,
  'MCSuperMods Nether': NETHER_MSM,
  'MCSuperMods Nether, low ends': NETHER_MSM_LOW,
  'MCSuperMods Nether, high ends': NETHER_MSM_HIGH,
  'an End of my own': END_OWN,
  'an End of my own, a mix': END_OWN_MIX,
  'an End of my own, one biome': END_OWN_FIXED,
};

/** Errors and unknown-id warnings, as `path code`. */
const problems = (indexes: TargetIndexes, schema: string, value: Json): string[] =>
  validateJson(value, indexes.schemaIndex.resolveSchemaRef(schema), {
    registries: indexes.registries,
  })
    .filter(
      (problem: SchemaProblem) =>
        problem.severity === 'error' || problem.code === 'schema.unknown-id',
    )
    .map((problem) => `${problem.path} ${problem.code}`);

/** A copy of the Blank preset with `change` applied to it. */
function blankWith(change: (data: Record<string, Json>) => void): Json {
  const data = structuredClone(WORLD_DESIGN_BLANK) as Record<string, Json>;
  change(data);
  return data;
}

const at = (data: Record<string, Json>, key: string): Record<string, Json> =>
  data[key] as Record<string, Json>;

/** The ids the lowered files define, by registry, so references between them resolve. */
function idsOfFiles(files: readonly OutputFile[], target: TargetFacts): Record<string, string[]> {
  const ids: Record<string, string[]> = {};
  const worldgen = target.folders.data.worldgen;
  for (const file of files) {
    const match = new RegExp(`^data/([^/]+)/${worldgen}/([^/]+)/(.+)\\.json$`).exec(file.path);
    const type = /^data\/([^/]+)\/dimension_type\/(.+)\.json$/.exec(file.path);
    if (type !== null) {
      const [, namespace, path] = type as unknown as [string, string, string];
      ids.dimension_type = [...(ids.dimension_type ?? []), `${namespace}:${path}`];
    }
    if (match === null) continue;
    const [, namespace, registry, path] = match as unknown as [string, string, string, string];
    const key = `worldgen/${registry}`;
    ids[key] = [...(ids[key] ?? []), `${namespace}:${path}`];
  }
  return ids;
}

describe('the kind msm:world_design', () => {
  const kind = (): ElementKind => {
    const found = plugin.contributes.elementKinds?.find((entry) => entry.id === 'msm:world_design');
    if (found === undefined) throw new Error('no msm:world_design');
    return found;
  };

  it('is contributed with its schema, folder, live view and the Blank preset', () => {
    expect(kind()).toBe(worldDesignKind);
    expect(kind().schema).toBe(MSM_SCHEMA_REFS.worldDesign);
    expect(kind().schema).toBe('msm:world_design');
    expect(kind().folder).toBe('world_design');
    expect(kind().registry).toBeUndefined();
    expect(kind().previewKind).toBe('worldgen_map');
    expect(kind().defaultDataFor).toBeUndefined();
    expect(kind().defaultData).toEqual(WORLD_DESIGN_BLANK);
    expect(kind().defaultData).not.toBe(WORLD_DESIGN_BLANK);
  });

  it('starts as Blank: MCSuperMods land with every control it uses set', () => {
    const blank = WORLD_DESIGN_BLANK as unknown as WorldDesignData;
    expect(blank.land).toBe('msm');
    expect(blank.biomes.layout).toBe('mix');
    expect(blank.biomes.list.reduce((sum, entry) => sum + entry.share, 0)).toBe(100);
    expect(blank.underground?.aquifers).toBe('normal');
    expect(blank.height).toBeUndefined();
  });

  it("keeps today's designs: no preset has a Nether or an End, absent means Minecraft's (B1033)", () => {
    expect('nether' in (WORLD_DESIGN_BLANK as object)).toBe(false);
    expect('end' in (WORLD_DESIGN_BLANK as object)).toBe(false);
    expect(kind().defaultData).not.toHaveProperty('nether');
    expect(kind().defaultData).not.toHaveProperty('end');
    // The MCSuperMods Nether starts at the values an absent control means.
    const { kind: netherKind, biomes, ...controls } = WORLD_DESIGN_MSM_NETHER;
    expect(netherKind).toBe('msm');
    expect(controls).toEqual(WORLD_DESIGN_MSM_NETHER_ABSENT);
    expect(biomes?.list.reduce((sum, entry) => sum + entry.share, 0)).toBe(100);
    expect(new Set(biomes?.list.map((entry) => entry.biome)).size).toBe(5);
    expect(WORLD_DESIGN_OWN_END).toEqual({ kind: 'own', outer_islands: 0 });
    // The roof keeps vanilla's Nether type up to 256 and the format holds it at 320 at most.
    expect(WORLD_DESIGN_NETHER_ROOF_IN_VANILLA_TYPE).toBe(256);
    expect(WORLD_DESIGN_RANGES.netherRoof.max).toBe(320);
    expect(WORLD_DESIGN_MSM_NETHER_ABSENT.roof).toBeLessThanOrEqual(
      WORLD_DESIGN_NETHER_ROOF_IN_VANILLA_TYPE,
    );
  });

  it('round-trips through a sorted, 2-space project file unchanged', () => {
    for (const [name, data] of Object.entries(VALID)) {
      const text = sortedJson(data);
      expect(text, name).toMatch(/^\{\n {2}"/);
      const back = JSON.parse(text) as Json;
      expect(back, name).toEqual(data);
      expect(sortedJson(back), name).toBe(text);
      // The keys come out sorted at every level.
      const keys = Object.keys(back as object);
      expect(keys, name).toEqual([...keys].sort());
    }
  });
});

describe.each(builtInTargets.map((bundle) => [bundle.target.id, bundle] as const))(
  'msm:world_design on %s',
  (_id, bundle) => {
    // The World designer is a fact of the target (`worldgen.designer`; ADR 0158 D9).
    const hasDesigner = bundle.target.worldgen.designer !== undefined;
    const target = bundle.target;
    const schema = MSM_SCHEMA_REFS.worldDesign;

    it.each(Object.entries(VALID))(
      'the %s design validates with no problem',
      async (_name, data) => {
        const indexes = await indexesFor(bundle);
        expect(problems(indexes, schema, asJson(data))).toEqual([]);
      },
    );

    it('rejects values outside the format', async () => {
      const indexes = await indexesFor(bundle);
      const check = (change: (data: Record<string, Json>) => void): string[] =>
        problems(indexes, schema, blankWith(change));
      expect(check((d) => (d.land = 'mars'))).toEqual(['/land schema.invalid-enum']);
      expect(check((d) => delete d.biomes)).toEqual(['/biomes schema.missing-field']);
      expect(check((d) => delete d.display_name)).toEqual(['/display_name schema.missing-field']);
      expect(check((d) => (d.display_name = ''))).toEqual(['/display_name schema.invalid-length']);
      expect(check((d) => (at(d, 'biomes').layout = 'shares'))).toEqual([
        '/biomes/layout schema.invalid-enum',
      ]);
      expect(check((d) => (at(d, 'underground').aquifers = 'lava'))).toEqual([
        '/underground/aquifers schema.invalid-enum',
      ]);
      expect(check((d) => (at(d, 'hills_and_mountains').jagged = 16.5))).toEqual([
        '/hills_and_mountains/jagged schema.out-of-range',
      ]);
      expect(check((d) => (at(d, 'hills_and_mountains').mountain_top = 59))).toEqual([
        '/hills_and_mountains/mountain_top schema.out-of-range',
      ]);
      expect(check((d) => (at(d, 'hills_and_mountains').mountain_top = 291))).toEqual([
        '/hills_and_mountains/mountain_top schema.out-of-range',
      ]);
      expect(check((d) => (at(d, 'hills_and_mountains').lowland_hills = 41))).toEqual([
        '/hills_and_mountains/lowland_hills schema.out-of-range',
      ]);
      expect(check((d) => (at(d, 'land_and_sea').coastline = 0.5))).toEqual([
        '/land_and_sea/coastline schema.out-of-range',
      ]);
      expect(check((d) => (at(d, 'biomes').warmer = -0.5))).toEqual([
        '/biomes/warmer schema.out-of-range',
      ]);
      expect(check((d) => (at(at(d, 'land_and_sea'), 'continents').size = -5))).toEqual([
        '/land_and_sea/continents/size schema.out-of-range',
      ]);
      expect(check((d) => (d.minecraft = { family: 'flat' }))).toEqual([
        '/minecraft/family schema.invalid-enum',
      ]);
      expect(check((d) => (d.seed = 1))).toEqual(['/seed schema.unknown-field']);
      expect(
        check((d) => (at(d, 'biomes').list = [{ biome: 'minecraft:nowhere', share: 1 }])),
      ).toEqual(['/biomes/list/0/biome schema.unknown-id']);
    });

    it('rejects a Nether or an End outside the format (B1033)', async () => {
      const indexes = await indexesFor(bundle);
      const check = (key: 'nether' | 'end', value: unknown): string[] =>
        problems(
          indexes,
          schema,
          blankWith((d) => (d[key] = value as Json)),
        );
      const msm = (change: Record<string, unknown>): unknown => ({
        ...structuredClone(WORLD_DESIGN_MSM_NETHER),
        ...change,
      });
      expect(check('nether', { kind: 'vanilla' })).toEqual(['/nether/kind schema.invalid-enum']);
      expect(check('nether', {})).toEqual(['/nether/kind schema.missing-field']);
      expect(check('nether', msm({ open: 0.3 }))).toEqual(['/nether/open schema.out-of-range']);
      expect(check('nether', msm({ open: -0.3 }))).toEqual(['/nether/open schema.out-of-range']);
      expect(check('nether', msm({ lava_sea: 15 }))).toEqual([
        '/nether/lava_sea schema.out-of-range',
      ]);
      expect(check('nether', msm({ lava_sea: 49 }))).toEqual([
        '/nether/lava_sea schema.out-of-range',
      ]);
      expect(check('nether', msm({ roof: 80 }))).toEqual(['/nether/roof schema.out-of-range']);
      expect(check('nether', msm({ roof: 336 }))).toEqual(['/nether/roof schema.out-of-range']);
      expect(check('nether', msm({ biome_size: -6 }))).toEqual([
        '/nether/biome_size schema.out-of-range',
      ]);
      expect(check('nether', msm({ biome_size: -12 }))).toEqual([
        '/nether/biome_size schema.out-of-range',
      ]);
      expect(check('nether', msm({ rock: 'minecraft:nowhere' }))).toEqual([
        '/nether/rock schema.unknown-id',
      ]);
      expect(check('nether', msm({ more_islands: true }))).toEqual([
        '/nether/more_islands schema.unknown-field',
      ]);
      expect(check('nether', msm({ biomes: { layout: 'bands', list: [] } }))).toEqual([
        '/nether/biomes/layout schema.invalid-enum',
        '/nether/biomes/list schema.invalid-length',
      ]);
      expect(
        check('nether', msm({ biomes: { layout: 'mix', list: [{ land: 'mine', share: 1 }] } })),
      ).toEqual([
        '/nether/biomes/list/0/biome schema.missing-field',
        '/nether/biomes/list/0/land schema.unknown-field',
      ]);
      expect(
        check(
          'nether',
          msm({ biomes: { layout: 'mix', list: [{ biome: 'minecraft:nowhere', share: 1 }] } }),
        ),
      ).toEqual(['/nether/biomes/list/0/biome schema.unknown-id']);
      expect(
        check(
          'nether',
          msm({
            biomes: { layout: 'mix', list: [{ biome: 'minecraft:crimson_forest', share: 101 }] },
          }),
        ),
      ).toEqual(['/nether/biomes/list/0/share schema.out-of-range']);
      expect(check('end', { kind: 'vanilla' })).toEqual(['/end/kind schema.invalid-enum']);
      expect(check('end', { kind: 'own', outer_islands: 0.2 })).toEqual([
        '/end/outer_islands schema.out-of-range',
      ]);
      expect(check('end', { kind: 'own', outer_islands: -0.2 })).toEqual([
        '/end/outer_islands schema.out-of-range',
      ]);
      // "More islands" was dropped by the spike (B1030 S19): not a field.
      expect(check('end', { kind: 'own', more_islands: 0.1 })).toEqual([
        '/end/more_islands schema.unknown-field',
      ]);
      expect(check('end', { kind: 'own', outer_biomes: { layout: 'bands', list: [] } })).toEqual([
        '/end/outer_biomes/layout schema.invalid-enum',
        '/end/outer_biomes/list schema.invalid-length',
      ]);
    });

    it("holds part 2's ranges exactly as WORLD_DESIGN_RANGES says (B1033)", async () => {
      const indexes = await indexesFor(bundle);
      const paths: Record<keyof typeof WORLD_DESIGN_RANGES, readonly string[]> = {
        mountainTop: ['hills_and_mountains', 'mountain_top'],
        jagged: ['hills_and_mountains', 'jagged'],
        netherOpen: ['nether', 'open'],
        netherLavaSea: ['nether', 'lava_sea'],
        netherRoof: ['nether', 'roof'],
        netherBiomeSize: ['nether', 'biome_size'],
        endOuterIslands: ['end', 'outer_islands'],
      };
      const integer = new Set(['mountainTop', 'netherLavaSea', 'netherRoof', 'netherBiomeSize']);
      for (const [name, range] of Object.entries(WORLD_DESIGN_RANGES)) {
        const [group, field] = paths[name as keyof typeof WORLD_DESIGN_RANGES] as [string, string];
        const step = integer.has(name) ? 1 : 0.01;
        const at = (value: number): string[] =>
          problems(
            indexes,
            schema,
            blankWith((d) => {
              if (group === 'nether')
                d.nether = structuredClone(WORLD_DESIGN_MSM_NETHER) as unknown as Json;
              if (group === 'end') d.end = structuredClone(WORLD_DESIGN_OWN_END) as unknown as Json;
              (d[group] as Record<string, Json>)[field] = value;
            }),
          );
        expect(at(range.min), `${name} min`).toEqual([]);
        expect(at(range.max), `${name} max`).toEqual([]);
        const out = [`/${group}/${field} schema.out-of-range`];
        expect(at(range.min - step), `${name} below`).toEqual(out);
        expect(at(range.max + step), `${name} above`).toEqual(out);
      }
    });

    it.runIf(hasDesigner)(
      'lowers Blank to the World Type, its land, its tag entry and its name',
      () => {
        const files = lowerWorldDesign(element('demo:worlds/sunny', WORLD_DESIGN_BLANK), target);
        const worldgen = `data/demo/${target.folders.data.worldgen}`;
        const paths = files.map((file) => file.path);
        expect(paths[0]).toBe(`${worldgen}/noise_settings/worlds/sunny/terrain.json`);
        expect(paths.slice(-3)).toEqual([
          `${worldgen}/world_preset/worlds/sunny.json`,
          `data/minecraft/${target.folders.data.tags}/worldgen/world_preset/normal.json`,
          `assets/demo/${target.folders.resource.lang}/en_us.json`,
        ]);
        expect(files.map((file) => file.layer)).toEqual([
          ...Array<string>(files.length - 1).fill('datapack'),
          'resourcepack',
        ]);
        const settings = files[0] as OutputFile;
        const preset = files[files.length - 3] as OutputFile;
        const overworld = (preset.contents as { dimensions: Record<string, Json> }).dimensions[
          'minecraft:overworld'
        ] as { generator: { settings: string; biome_source: { biomes: { biome: string }[] } } };
        expect(overworld.generator.settings).toBe('demo:worlds/sunny/terrain');
        expect(
          new Set(overworld.generator.biome_source.biomes.map((entry) => entry.biome)),
        ).toEqual(
          new Set([
            'minecraft:deep_ocean',
            'minecraft:ocean',
            'minecraft:beach',
            'minecraft:river',
            'minecraft:snowy_plains',
            'minecraft:forest',
            'minecraft:plains',
            'minecraft:desert',
          ]),
        );
        expect('default_block' in (settings.contents as object)).toBe(
          target.worldgen.noiseSettingsDefaultBlock !== false,
        );
        expect(files[files.length - 2]?.contents).toEqual({ values: ['demo:worlds/sunny'] });
        expect(files[files.length - 2]?.merge).toBe('tag');
        expect(files[files.length - 1]?.contents).toEqual({
          'generator.demo.worlds.sunny': 'My World',
        });
        expect(files[files.length - 1]?.merge).toBe('object');
        // The design's controls reach the files.
        const other = lowerWorldDesign(element('demo:worlds/sunny', asJson(TALL)), target);
        expect(other).not.toEqual(files);
        expect(other[other.length - 1]?.contents).toEqual({
          'generator.demo.worlds.sunny': 'Tall World',
        });
      },
    );

    it.runIf(hasDesigner).each(Object.entries(VALID))(
      'every lowered file of the %s design validates against its schema',
      async (_name, data) => {
        const indexes = await indexesFor(bundle);
        const files = lowerWorldDesign(element('demo:sunny_isles', asJson(data)), target);
        const registries = createRegistryIndex({
          vanilla: indexes.vanilla,
          project: idsOfFiles(files, target),
        });
        for (const file of files) {
          const node = indexes.schemaIndex.resolveSchemaRef(file.schema ?? '');
          const found = validateJson(file.contents as Json, node, { registries })
            .filter((p) => p.severity === 'error' || p.code === 'schema.unknown-id')
            .map((p) => `${p.path} ${p.code}`);
          expect(found, file.path).toEqual([]);
        }
      },
    );

    it.runIf(hasDesigner)('lowers the same files every time (pure and deterministic)', () => {
      const design = element('demo:sunny_isles', asJson(ISLANDS));
      expect(lowerWorldDesign(design, target)).toEqual(lowerWorldDesign(design, target));
    });
  },
);
