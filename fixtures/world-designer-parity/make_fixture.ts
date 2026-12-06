/**
 * `node fixtures/world-designer-parity/make_fixture.ts` (from the repository root): writes the
 * World designer's parity fixture (ADR 0139 D13; plan brief B928). Each design is a
 * `msm:world_design` element of a project per target and group (`mc-<v>/<group>/msm.project.json`,
 * `content/`), lowered by the worldgen plugin's own `lowerWorldDesign` (B923's code, never edited
 * here) into `mc-<v>/<group>/lowered/data/`, as the data pack export writes the files (sorted keys,
 * two-space indents; the `#minecraft:normal` world preset tag entries merged). `designs.json`
 * lists every design with its number in the plan, its pair, its group and what the GameTest samples.
 *
 * Why two groups: a design's noises have fixed ids (`<ns>:<id>/noise/<name>`, ADR 0139 D2) and a
 * noise's random field comes from its id, so the two ends of a control are compared at the same
 * element id, which one data pack cannot hold twice. The low end (or Blank's values) is in group
 * `a`, the high end in group `b`; each group is a fixture jar of its own, measured by a server of
 * its own (`WorldDesignerParityTest`). Designs with no partner are in group `a`.
 *
 * One variant is not the lowering's own output: group `b`'s `wdp:world` is Blank with the target's
 * cell cache taken out of its files (`withoutCellCache`), the "same design without it" of the
 * cell cache check (ADR 0139 D2 and its risk). Every other file is exactly what the plugin lowers.
 *
 * Clean room: every file is the plugin's own output; vanilla content is named by id only.
 */
import '../../tools/shared/workspace-hooks.ts';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const packages = join(here, '..', '..', 'packages');

const worldgen = await import(join(packages, 'plugins/worldgen/src/index.ts'));
const { builtInTargets } = await import(join(packages, 'targets/all/src/index.ts'));
const { outputFileBytes } = await import(join(packages, 'exporters/src/contents.ts'));

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
type JsonObject = { [key: string]: Json };
interface OutputFile {
  path: string;
  contents: Json | Uint8Array;
  layer: string;
  merge?: string;
}

/** The fixture's namespace (World Designer Parity). */
const NS = 'wdp';

/** What the GameTest samples for a design (`WorldDesignerParityTest`). */
type Sample = 'terrain' | 'biomes' | 'ores';

interface Design {
  /** The element path; both ends of a control share it (same noise ids). */
  readonly pair: string;
  readonly group: 'a' | 'b';
  /** The design's number in the plan's list (B920 S11), or a role for the extra designs. */
  readonly number: string;
  readonly about: string;
  readonly sample: Sample;
  readonly data: JsonObject;
  /** Take the target's cell cache out of the lowered files (the cell cache check only). */
  readonly withoutCellCache?: boolean;
}

const BLANK = worldgen.WORLD_DESIGN_BLANK as JsonObject;

/** Blank with `changes` laid over it (objects merged key by key, everything else replaced). */
function blank(changes: JsonObject = {}): JsonObject {
  const merge = (base: Json, over: Json): Json => {
    if (
      typeof base === 'object' &&
      base !== null &&
      !Array.isArray(base) &&
      typeof over === 'object' &&
      over !== null &&
      !Array.isArray(over)
    ) {
      const out: JsonObject = { ...base };
      for (const [key, value] of Object.entries(over)) out[key] = merge(base[key] ?? null, value);
      return out;
    }
    return structuredClone(over);
  };
  return merge(structuredClone(BLANK), changes) as JsonObject;
}

/** A mountain world for How jagged: mostly land with the tallest mountains. */
const MOUNTAINS = {
  land_and_sea: { continents: { how_much_land: 0.35 } },
  hills_and_mountains: { mountain_top: 290 },
} as const;

/** The land kind of my own of design 16: one plains-like biome over mostly land. */
const ownLand = (more: boolean): JsonObject =>
  blank({
    display_name: more ? 'Own land, more' : 'Own land',
    land_and_sea: { continents: { how_much_land: 0.35 } },
    biomes: { layout: 'mix', list: [{ land: 'deep', share: 100 }], sea_biomes: false },
    lands: [
      {
        id: 'deep',
        name: 'Deep plains',
        look: 'plains',
        carvers: false,
        ...(more
          ? { ores: { diamond: 'more' }, structures: ['minecraft:village_plains'] }
          : { ores: { diamond: 'normal' } }),
      },
    ],
  });

/** The Islands flow at its default answers (the worldgen plugin's design goldens, B923). */
const ISLANDS: JsonObject = {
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
};

/** Minecraft's land with Blank's four biomes in the allocator. */
const minecraftLand = (family: string, seaLevel: number): JsonObject => ({
  display_name: `Minecraft's land, ${family}, sea ${seaLevel}`,
  land: 'minecraft',
  land_and_sea: { sea_level: seaLevel },
  minecraft: { family },
  biomes: structuredClone(BLANK.biomes as JsonObject),
});

/** Like Minecraft: vanilla's biome layout over Minecraft's land, warmer or not. */
const likeMinecraft = (warmer: number): JsonObject => ({
  display_name: warmer === 0 ? 'Like Minecraft' : 'Like Minecraft, warmer',
  land: 'minecraft',
  minecraft: { family: 'normal', like_minecraft: true },
  biomes: { layout: 'mix', list: [], ...(warmer === 0 ? {} : { warmer }) },
});

const DESIGNS: readonly Design[] = [
  { pair: 'world', group: 'a', number: '1', about: 'Blank', sample: 'terrain', data: blank() },
  {
    pair: 'world',
    group: 'b',
    number: 'cache',
    about: 'Blank with the cell cache taken out of its files (the cell cache check)',
    sample: 'terrain',
    data: blank(),
    withoutCellCache: true,
  },
  {
    pair: 'land',
    group: 'a',
    number: '2',
    about: 'How much land at its low end (-0.35, mostly sea)',
    sample: 'terrain',
    data: blank({ land_and_sea: { continents: { how_much_land: -0.35 } } }),
  },
  {
    pair: 'land',
    group: 'b',
    number: '3',
    about: 'How much land at its high end (0.35, mostly land)',
    sample: 'terrain',
    data: blank({ land_and_sea: { continents: { how_much_land: 0.35 } } }),
  },
  {
    pair: 'continents',
    group: 'a',
    number: 'twin',
    about: "Blank's values, the partner of design 4",
    sample: 'biomes',
    data: blank(),
  },
  {
    pair: 'continents',
    group: 'b',
    number: '4',
    about: 'Bigger continents (size -11, Blank -9)',
    sample: 'biomes',
    data: blank({ land_and_sea: { continents: { size: -11 } } }),
  },
  {
    pair: 'mountains',
    group: 'a',
    number: 'twin',
    about: "Blank's values, the partner of design 5",
    sample: 'terrain',
    data: blank(),
  },
  {
    pair: 'mountains',
    group: 'b',
    number: '5',
    about: 'Tallest mountains (top 290, Blank 200)',
    sample: 'terrain',
    data: blank({ hills_and_mountains: { mountain_top: 290 } }),
  },
  {
    pair: 'rivers',
    group: 'a',
    number: 'twin',
    about: "Blank's values (few rivers), the partner of design 6",
    sample: 'biomes',
    data: blank(),
  },
  {
    pair: 'rivers',
    group: 'b',
    number: '6',
    about: 'Many rivers',
    sample: 'biomes',
    data: blank({ hills_and_mountains: { rivers: 'many' } }),
  },
  {
    pair: 'caves',
    group: 'a',
    number: '7',
    about: 'Caves none (0)',
    sample: 'terrain',
    data: blank({ underground: { caves: 0 } }),
  },
  {
    pair: 'caves',
    group: 'b',
    number: '8',
    about: 'Caves many (1)',
    sample: 'terrain',
    data: blank({ underground: { caves: 1 } }),
  },
  {
    pair: 'aquifers',
    group: 'a',
    number: 'twin',
    about: "Blank's values (aquifers normal), the partner of design 9",
    sample: 'terrain',
    data: blank(),
  },
  {
    pair: 'aquifers',
    group: 'b',
    number: '9',
    about: 'Underground water None',
    sample: 'terrain',
    data: blank({ underground: { aquifers: 'none' } }),
  },
  {
    pair: 'veins',
    group: 'a',
    number: 'twin',
    about: "Blank's values (big ore veins on), the partner of design 10",
    sample: 'terrain',
    data: blank(),
  },
  {
    pair: 'veins',
    group: 'b',
    number: '10',
    about: 'Big ore veins off',
    sample: 'terrain',
    data: blank({ underground: { ore_veins: false } }),
  },
  {
    pair: 'tall',
    group: 'a',
    number: '11',
    about: 'A tall world with its own dimension type (min_y -128, height 512)',
    sample: 'terrain',
    data: blank({ display_name: 'Tall world', height: { min_y: -128, height: 512 } }),
  },
  {
    pair: 'tall',
    group: 'b',
    number: 'twin',
    about: "Blank's values, the partner of design 11 (the same columns)",
    sample: 'terrain',
    data: blank(),
  },
  {
    pair: 'jagged',
    group: 'a',
    number: 'jagged low',
    about: 'How jagged at its low end (0) on a mountain world',
    sample: 'terrain',
    data: blank({
      ...MOUNTAINS,
      hills_and_mountains: { ...MOUNTAINS.hills_and_mountains, jagged: 0 },
    }),
  },
  {
    pair: 'jagged',
    group: 'b',
    number: 'jagged high',
    about: 'How jagged at its high end (3) on a mountain world',
    sample: 'terrain',
    data: blank({
      ...MOUNTAINS,
      hills_and_mountains: { ...MOUNTAINS.hills_and_mountains, jagged: 3 },
    }),
  },
  {
    pair: 'lowlands',
    group: 'a',
    number: 'lowlands low',
    about: 'How flat are the lowlands at its low end (hills 0 blocks)',
    sample: 'terrain',
    data: blank({ hills_and_mountains: { lowland_hills: 0 } }),
  },
  {
    pair: 'lowlands',
    group: 'b',
    number: 'lowlands high',
    about: 'How flat are the lowlands at its high end (hills 40 blocks)',
    sample: 'terrain',
    data: blank({ hills_and_mountains: { lowland_hills: 40 } }),
  },
  {
    pair: 'mix',
    group: 'a',
    number: '12',
    about: 'A five-biome mix (40, 25, 15, 10, 10 %)',
    sample: 'biomes',
    data: blank({
      biomes: {
        list: [
          { biome: 'minecraft:plains', share: 40 },
          { biome: 'minecraft:forest', share: 25 },
          { biome: 'minecraft:desert', share: 15 },
          { biome: 'minecraft:taiga', share: 10 },
          { biome: 'minecraft:savanna', share: 10 },
        ],
      },
    }),
  },
  {
    pair: 'islands',
    group: 'a',
    number: '13',
    about: 'The Islands flow preset at its default answers (no cell cache)',
    sample: 'terrain',
    data: ISLANDS,
  },
  {
    pair: 'minecraft',
    group: 'a',
    number: 'twin',
    about: "Minecraft's land, normal, sea level 63: the partner of design 14",
    sample: 'terrain',
    data: minecraftLand('normal', 63),
  },
  {
    pair: 'minecraft',
    group: 'b',
    number: '14',
    about: "Minecraft's land, large biomes, sea level 90",
    sample: 'terrain',
    data: minecraftLand('large_biomes', 90),
  },
  {
    pair: 'like',
    group: 'a',
    number: 'twin',
    about: 'Like Minecraft: the partner of design 15',
    sample: 'biomes',
    data: likeMinecraft(0),
  },
  {
    pair: 'like',
    group: 'b',
    number: '15',
    about: 'Like Minecraft, warmer (0.3)',
    sample: 'biomes',
    data: likeMinecraft(0.3),
  },
  {
    pair: 'own',
    group: 'a',
    number: 'twin',
    about: 'A land kind of my own, diamonds normal, no village tag: the partner of design 16',
    sample: 'ores',
    data: ownLand(false),
  },
  {
    pair: 'own',
    group: 'b',
    number: '16',
    about: 'A land kind of my own with diamonds more and the village_plains tag',
    sample: 'ores',
    data: ownLand(true),
  },
];

/** `value` with every cell cache node (`interpolated`, `upscale`) replaced by its input. */
function withoutCache(value: Json): Json {
  if (Array.isArray(value)) return value.map(withoutCache);
  if (typeof value === 'object' && value !== null) {
    if (
      (value.type === 'minecraft:interpolated' || value.type === 'minecraft:upscale') &&
      'input' in value
    ) {
      return withoutCache(value.input as Json);
    }
    const out: JsonObject = {};
    for (const [key, item] of Object.entries(value)) out[key] = withoutCache(item);
    return out;
  }
  return value;
}

const element = (design: Design, target: string) => ({
  data: design.data,
  formatVersion: 1,
  id: `${NS}:${design.pair}`,
  kind: worldgen.WORLD_DESIGN_KIND_ID,
  meta: {
    createdAt: '2026-12-06T00:00:00.000Z',
    notes: `World designer parity (B928), design ${design.number}: ${design.about}${design.withoutCellCache ? ` (the lowered files of this group have the ${target} cell cache taken out)` : ''}.`,
  },
});

const sorted = (value: unknown): string => {
  const sort = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(sort);
    if (typeof v === 'object' && v !== null) {
      return Object.fromEntries(
        Object.keys(v as object)
          .sort()
          .map((k) => [k, sort((v as Record<string, unknown>)[k])]),
      );
    }
    return v;
  };
  return `${JSON.stringify(sort(value), null, 2)}\n`;
};

async function put(path: string, text: string | Uint8Array): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, text);
}

for (const bundle of builtInTargets) {
  const target = bundle.target;
  const targetDir = join(here, target.id);
  for (const group of ['a', 'b'] as const) {
    const dir = join(targetDir, group);
    await rm(join(dir, 'content'), { recursive: true, force: true });
    await rm(join(dir, 'lowered'), { recursive: true, force: true });
    const designs = DESIGNS.filter((design) => design.group === group);
    await put(
      join(dir, 'msm.project.json'),
      sorted({
        formatVersion: 1,
        name: `World Designer Parity ${group.toUpperCase()}`,
        namespaces: [NS],
        plugins: ['msm.worldgen'],
        settings: {},
        targets: [target.id],
      }),
    );
    const tags = new Map<string, Set<string>>();
    let count = 0;
    for (const design of designs) {
      const el = element(design, target.id);
      await put(join(dir, 'content', NS, 'world_design', `${design.pair}.json`), sorted(el));
      const files = worldgen.lowerWorldDesign(el, target) as OutputFile[];
      for (const file of files) {
        if (file.layer !== 'datapack') continue;
        if (file.merge === 'tag') {
          const values = tags.get(file.path) ?? new Set<string>();
          for (const value of (file.contents as { values: string[] }).values) values.add(value);
          tags.set(file.path, values);
          continue;
        }
        const contents = design.withoutCellCache
          ? withoutCache(file.contents as Json)
          : file.contents;
        await put(
          join(dir, 'lowered', ...file.path.split('/')),
          outputFileBytes({ ...file, contents }),
        );
        count += 1;
      }
    }
    for (const [path, values] of tags) {
      await put(
        join(dir, 'lowered', ...path.split('/')),
        sorted({ replace: false, values: [...values].sort() }),
      );
      count += 1;
    }
    console.log(`${target.id} ${group}: ${designs.length} designs, ${count} files`);
  }
}

await put(
  join(here, 'designs.json'),
  sorted({
    about:
      'The designs of the World designer parity fixture (B928), written by make_fixture.ts: element id, group, number in the plan (B920 S11) or role, what WorldDesignerParityTest samples.',
    designs: DESIGNS.map((design) => ({
      about: design.about,
      group: design.group,
      id: `${NS}:${design.pair}`,
      number: design.number,
      sample: design.sample,
      withoutCellCache: design.withoutCellCache ?? false,
    })),
  }),
);
