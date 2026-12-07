/**
 * No dead control (ADR 0139 D2; B923): every control of `msm:world_design`, moved from one end
 * of its range to the other through the kind's own `lower`, changes the lowered files, and every
 * noise the design writes keeps its id (`<ns>:<path>/noise/<name>`) at both ends, so moving a
 * control reshapes the same world. The one exception is `more.preview_seed`, which only the
 * preview reads.
 *
 * Also the parts of each recipe: the inland mask only for a design of its own,
 * the river biome on its weirdness band, the land kinds' features in vanilla's order, the
 * look presets' features known to both targets.
 *
 * Part 2 (B1034): How tall are the mountains and How jagged at their wider ends
 * (`WORLD_DESIGN_RANGES`), every control of the Nether and the End at both ends of its range
 * (their noises under `<ns>:<path>/nether/noise/` and `<ns>:<path>/end/noise/`), and a Nether or
 * End control never touches the overworld's files.
 */
import type { Element, Json, OutputFile, TargetFacts } from '@msm/plugin-api';
import { builtInTargets } from '@msm/targets';
import { describe, expect, it } from 'vitest';
import { LOOK_FEATURES } from '../src/design/lands';
import {
  lowerWorldDesign,
  ownDesignTerms,
  WORLD_DESIGN_BLANK,
  WORLD_DESIGN_KIND_ID,
  WORLD_DESIGN_MSM_NETHER,
  WORLD_DESIGN_RANGES,
  type WorldDesignData,
} from '../src/index';

type Data = Record<string, Json>;

const element = (data: Json): Element => ({
  formatVersion: 1,
  id: 'demo:moved',
  kind: WORLD_DESIGN_KIND_ID,
  data,
  meta: { createdAt: '2026-12-06T00:00:00.000Z' },
});

const blank = (): Data => structuredClone(WORLD_DESIGN_BLANK) as Data;
const group = (data: Data, key: string): Data => {
  if (data[key] === undefined) data[key] = {};
  return data[key] as Data;
};

/** A land kind of my own in Blank's mix, for the land kind controls. */
function withLand(change: (land: Data) => void = () => {}): Data {
  const data = blank();
  const land: Data = { id: 'gold', name: 'Gold hills', look: 'badlands', carvers: true };
  change(land);
  data.lands = [land];
  (group(data, 'biomes').list as Json[]).push({ land: 'gold', share: 25 });
  return data;
}

/** Minecraft's land with the controls it honours. */
function minecraft(change: (data: Data) => void = () => {}): Data {
  const data: Data = {
    display_name: 'Reshaped',
    land: 'minecraft',
    land_and_sea: { sea_level: 63 },
    minecraft: { family: 'normal', fewer_caves: 0.05, biome_scale: 0.25 },
    biomes: {
      layout: 'mix',
      list: [
        { biome: 'minecraft:plains', share: 50 },
        { biome: 'minecraft:forest', share: 50 },
      ],
      warmer: 0.1,
      wetter: 0.1,
    },
  };
  change(data);
  return data;
}

function caves(change: (data: Data) => void = () => {}): Data {
  const data: Data = {
    display_name: 'Caves',
    land: 'caves',
    caves: { roof: true, lakes: 'water', glow: 'minecraft:glowstone' },
    surface: { rock: 'minecraft:stone' },
    biomes: { layout: 'fixed', list: [{ biome: 'minecraft:dripstone_caves', share: 1 }] },
  };
  change(data);
  return data;
}

/** One control at its two ends: a name and the two designs. */
type Control = readonly [string, Data, Data];

const ends = (name: string, make: (end: 'low' | 'high') => Data): Control => [
  name,
  make('low'),
  make('high'),
];
const onBlank = (name: string, change: (data: Data, end: 'low' | 'high') => void): Control =>
  ends(name, (end) => {
    const data = blank();
    change(data, end);
    return data;
  });
const pick = <T>(end: 'low' | 'high', low: T, high: T): T => (end === 'low' ? low : high);

const CONTROLS: readonly Control[] = [
  onBlank('display name', (d, e) => (d.display_name = pick(e, 'One', 'Two'))),
  onBlank('sea level', (d, e) => (group(d, 'land_and_sea').sea_level = pick(e, 40, 90))),
  onBlank('how much land', (d, e) => {
    group(group(d, 'land_and_sea'), 'continents').how_much_land = pick(e, -0.35, 0.35);
  }),
  onBlank('how big are the continents', (d, e) => {
    group(group(d, 'land_and_sea'), 'continents').size = pick(e, -7, -11);
  }),
  onBlank('coastline', (d, e) => (group(d, 'land_and_sea').coastline = pick(e, 0.05, 0.4))),
  onBlank('mountain top', (d, e) => {
    const range = WORLD_DESIGN_RANGES.mountainTop;
    group(d, 'hills_and_mountains').mountain_top = pick(e, range.min, range.max);
  }),
  onBlank('jagged', (d, e) => {
    const range = WORLD_DESIGN_RANGES.jagged;
    group(d, 'hills_and_mountains').jagged = pick(e, range.min, range.max);
  }),
  onBlank('jagged above its old end', (d, e) => {
    group(d, 'hills_and_mountains').jagged = pick(e, 3.1, WORLD_DESIGN_RANGES.jagged.max);
  }),
  onBlank('lowland hills', (d, e) => {
    group(d, 'hills_and_mountains').lowland_hills = pick(e, 1, 40);
  }),
  onBlank('rivers', (d, e) => (group(d, 'hills_and_mountains').rivers = pick(e, 'few', 'many'))),
  onBlank('biome layout', (d, e) => {
    group(d, 'biomes').layout = pick(e, 'mix', 'bands');
    group(d, 'biomes').wetter = 0.1;
  }),
  onBlank('biome shares', (d, e) => {
    const list = group(d, 'biomes').list as Data[];
    (list[0] as Data).share = pick(e, 5, 70);
  }),
  onBlank('biome list', (d, e) => {
    const list = group(d, 'biomes').list as Data[];
    (list[0] as Data).biome = pick(e, 'minecraft:snowy_plains', 'minecraft:ice_spikes');
  }),
  onBlank('sea biomes', (d, e) => (group(d, 'biomes').sea_biomes = pick(e, false, true))),
  onBlank('how big are the biomes', (d, e) => (group(d, 'biomes').size = pick(e, -7, -11))),
  onBlank('warmer or colder', (d, e) => (group(d, 'biomes').warmer = pick(e, -0.4, 0.4))),
  onBlank('wetter or drier', (d, e) => (group(d, 'biomes').wetter = pick(e, -0.4, 0.4))),
  onBlank('caves', (d, e) => (group(d, 'underground').caves = pick(e, 0.1, 1))),
  onBlank('aquifers', (d, e) => (group(d, 'underground').aquifers = pick(e, 'normal', 'wet'))),
  onBlank('ore veins', (d, e) => (group(d, 'underground').ore_veins = pick(e, false, true))),
  onBlank('deepslate', (d, e) => (group(d, 'underground').deepslate = pick(e, -40, 40))),
  onBlank('rock', (d, e) => {
    group(d, 'surface').rock = pick(e, 'minecraft:stone', 'minecraft:deepslate');
  }),
  onBlank('world height', (d, e) => {
    d.height = pick(e, { min_y: -64, height: 384 }, { min_y: -128, height: 512 });
  }),
  onBlank('base', (d, e) => (group(d, 'more').base = pick(e, 50, 90))),
  onBlank('scale', (d, e) => (group(d, 'more').scale = pick(e, 16, 48))),
  onBlank('continents rise', (d, e) => (group(d, 'more').continents_rise = pick(e, 24, 96))),
  ...(['land', 'coast', 'mountains', 'ridges', 'hills', 'detail', 'river'] as const).map((name) =>
    onBlank(`noise ${name}`, (d, e) => {
      group(group(d, 'more'), 'noises')[name] = {
        octave: pick(e, -10, -4),
        amplitudes: pick(e, [1, 0.5], [1, 0.25, 0.125]),
      };
    }),
  ),
  ...(['temperature', 'humidity', 'caverns', 'tunnels'] as const).map((name) =>
    onBlank(`noise ${name} amplitudes`, (d, e) => {
      group(group(d, 'more'), 'noises')[name] = { amplitudes: pick(e, [1, 0.5], [1, 0.25, 0.1]) };
    }),
  ),
  onBlank('detail', (d, e) => (group(d, 'more').detail = pick(e, 0.05, 0.3))),
  onBlank('valley depth', (d, e) => (group(d, 'more').valley_depth = pick(e, 10, 60))),
  onBlank('cave size', (d, e) => (group(d, 'more').cave_scale = pick(e, -5, -8))),
  onBlank('river width', (d, e) => (group(d, 'more').river_width = pick(e, 0.02, 0.12))),
  onBlank('snow line', (d, e) => (group(d, 'more').snow_line = pick(e, 100, 200))),
  onBlank('legacy random source', (d, e) => {
    group(d, 'more').legacy_random_source = pick(e, false, true);
  }),
  ends('land kind look', (e) => withLand((l) => (l.look = pick(e, 'plains', 'jungle')))),
  ends('land kind top block', (e) =>
    withLand((l) => (l.top_block = pick(e, 'minecraft:red_sand', 'minecraft:podzol'))),
  ),
  ends('land kind carvers', (e) => withLand((l) => (l.carvers = pick(e, false, true)))),
  ends('land kind ores', (e) =>
    withLand((l) => (l.ores = { gold: pick(e, 'none', 'more'), iron: pick(e, 'fewer', 'normal') })),
  ),
  ends('land kind ore counts', (e) =>
    withLand((l) => {
      l.ores = { gold: 'more' };
      l.ore_counts = { gold: pick(e, 2, 40) };
    }),
  ),
  ends('land kind structures', (e) =>
    withLand(
      (l) => (l.structures = pick(e, ['minecraft:village_desert'], ['minecraft:desert_pyramid'])),
    ),
  ),
  ends('land kind id', (e) => {
    const data = withLand((l) => (l.id = pick(e, 'gold', 'amber')));
    const list = group(data, 'biomes').list as Data[];
    (list[list.length - 1] as Data).land = pick(e, 'gold', 'amber');
    return data;
  }),
  ends("Minecraft's land family", (e) =>
    minecraft((d) => (group(d, 'minecraft').family = pick(e, 'normal', 'amplified'))),
  ),
  ends("Minecraft's land sea level", (e) =>
    minecraft((d) => (group(d, 'land_and_sea').sea_level = pick(e, 40, 90))),
  ),
  ends('fewer caves', (e) =>
    minecraft((d) => (group(d, 'minecraft').fewer_caves = pick(e, 0.01, 0.2))),
  ),
  ends("Minecraft's land biome size", (e) =>
    minecraft((d) => (group(d, 'minecraft').biome_scale = pick(e, 0.125, 0.5))),
  ),
  ends('like Minecraft', (e) =>
    minecraft((d) => (group(d, 'minecraft').like_minecraft = pick(e, false, true))),
  ),
  ends("Minecraft's land warmer", (e) =>
    minecraft((d) => (group(d, 'biomes').warmer = pick(e, -0.3, 0.3))),
  ),
  ends("Minecraft's land wetter", (e) =>
    minecraft((d) => (group(d, 'biomes').wetter = pick(e, -0.4, 0.4))),
  ),
  ends("Minecraft's land biome mix", (e) =>
    minecraft((d) => (group(d, 'biomes').layout = pick(e, 'mix', 'bands'))),
  ),
  ends('caves roof', (e) => caves((d) => (group(d, 'caves').roof = pick(e, false, true)))),
  ends('caves lakes', (e) => caves((d) => (group(d, 'caves').lakes = pick(e, 'lava', 'none')))),
  ends('caves glow', (e) =>
    caves(
      (d) => (group(d, 'caves').glow = pick(e, 'minecraft:glowstone', 'minecraft:shroomlight')),
    ),
  ),
  ends('caves rock', (e) =>
    caves((d) => (group(d, 'surface').rock = pick(e, 'minecraft:stone', 'minecraft:tuff'))),
  ),
  ends('caves biome', (e) =>
    caves(
      (d) =>
        (group(d, 'biomes').list = [
          { biome: pick(e, 'minecraft:dripstone_caves', 'minecraft:lush_caves'), share: 1 },
        ]),
    ),
  ),
  ends('empty biome', (e) => ({
    display_name: 'Empty',
    land: 'empty',
    biomes: {
      layout: 'fixed',
      list: [{ biome: pick(e, 'minecraft:plains', 'minecraft:the_void'), share: 1 }],
    },
  })),
  ends('kind of land', (e) => {
    const data = blank();
    data.land = pick(e, 'msm', 'empty');
    return data;
  }),
  // The Nether (ADR 0139 D16).
  onBlank('what the Nether is', (d, e) => {
    d.nether = pick<Json>(e, { kind: 'minecraft' }, msmNether());
  }),
  onBlank("what the Nether is, Minecraft's land", (d, e) => {
    d.nether = pick<Json>(e, { kind: 'minecraft' }, netherBiomes('minecraft_biomes', 'mix'));
  }),
  onBlank("Minecraft's Nether biome layout", (d, e) => {
    d.nether = netherBiomes('minecraft_biomes', pick(e, 'mix', 'fixed'));
  }),
  onBlank("Minecraft's Nether biome shares", (d, e) => {
    const nether = netherBiomes('minecraft_biomes', 'mix');
    ((nether.biomes as Data).list as Data[])[0] = {
      biome: 'minecraft:nether_wastes',
      share: pick(e, 5, 70),
    };
    d.nether = nether;
  }),
  onBlank("Minecraft's Nether one biome", (d, e) => {
    d.nether = {
      kind: 'minecraft_biomes',
      biomes: {
        layout: 'fixed',
        list: [{ biome: pick(e, 'minecraft:crimson_forest', 'minecraft:basalt_deltas'), share: 1 }],
      },
    };
  }),
  onBlank('MCSuperMods Nether biome layout', (d, e) => {
    d.nether = msmNether((n) => ((n.biomes as Data).layout = pick(e, 'mix', 'fixed')));
  }),
  onBlank('MCSuperMods Nether biome shares', (d, e) => {
    d.nether = msmNether((n) => {
      (((n.biomes as Data).list as Data[])[0] as Data).share = pick(e, 5, 70);
    });
  }),
  onBlank('MCSuperMods Nether biome list', (d, e) => {
    d.nether = msmNether((n) => {
      (((n.biomes as Data).list as Data[])[0] as Data).biome = pick(
        e,
        'minecraft:nether_wastes',
        'minecraft:crimson_forest',
      );
      (((n.biomes as Data).list as Data[])[2] as Data).biome = pick(
        e,
        'minecraft:crimson_forest',
        'minecraft:nether_wastes',
      );
    });
  }),
  onBlank('how open', (d, e) => {
    const range = WORLD_DESIGN_RANGES.netherOpen;
    d.nether = msmNether((n) => (n.open = pick(e, range.min, range.max)));
  }),
  onBlank('the lava sea', (d, e) => {
    const range = WORLD_DESIGN_RANGES.netherLavaSea;
    d.nether = msmNether((n) => (n.lava_sea = pick(e, range.min, range.max)));
  }),
  onBlank('the roof', (d, e) => {
    const range = WORLD_DESIGN_RANGES.netherRoof;
    d.nether = msmNether((n) => (n.roof = pick(e, range.min, range.max)));
  }),
  onBlank('the roof in vanilla type', (d, e) => {
    d.nether = msmNether((n) => (n.roof = pick(e, 96, 256)));
  }),
  onBlank('the roof in its own type', (d, e) => {
    d.nether = msmNether((n) => (n.roof = pick(e, 272, 320)));
  }),
  onBlank('the Nether rock', (d, e) => {
    d.nether = msmNether((n) => (n.rock = pick(e, 'minecraft:netherrack', 'minecraft:basalt')));
  }),
  onBlank('how big are the Nether biomes', (d, e) => {
    const range = WORLD_DESIGN_RANGES.netherBiomeSize;
    d.nether = msmNether((n) => (n.biome_size = pick(e, range.max, range.min)));
  }),
  // The End (ADR 0139 D17).
  onBlank('what the End is', (d, e) => {
    d.end = pick<Json>(e, { kind: 'minecraft' }, { kind: 'own' });
  }),
  onBlank('how much outer island land', (d, e) => {
    const range = WORLD_DESIGN_RANGES.endOuterIslands;
    d.end = { kind: 'own', outer_islands: pick(e, range.min, range.max) };
  }),
  onBlank('how much outer island land from none', (d, e) => {
    d.end = { kind: 'own', outer_islands: pick(e, 0, 0.05) };
  }),
  onBlank('the outer biomes', (d, e) => {
    d.end = pick<Json>(e, { kind: 'own' }, outerBiomes('fixed'));
  }),
  onBlank('one outer biome', (d, e) => {
    d.end = {
      kind: 'own',
      outer_biomes: {
        layout: 'fixed',
        list: [{ biome: pick(e, 'minecraft:end_highlands', 'minecraft:end_barrens'), share: 1 }],
      },
    };
  }),
  onBlank('the outer biome layout', (d, e) => {
    d.end = outerBiomes(pick(e, 'fixed', 'mix'));
  }),
  onBlank('the outer biome shares', (d, e) => {
    const end = outerBiomes('mix');
    (((end.outer_biomes as Data).list as Data[])[0] as Data).share = pick(e, 5, 70);
    d.end = end;
  }),
];

/** MCSuperMods Nether at its base, `change` applied. */
function msmNether(change: (nether: Data) => void = () => {}): Data {
  const nether = structuredClone(WORLD_DESIGN_MSM_NETHER) as unknown as Data;
  change(nether);
  return nether;
}

/** A Nether of `kind` with three biomes in `layout`. */
function netherBiomes(kind: string, layout: string): Data {
  return {
    kind,
    biomes: {
      layout,
      list: [
        { biome: 'minecraft:nether_wastes', share: 50 },
        { biome: 'minecraft:warped_forest', share: 30 },
        { biome: 'minecraft:basalt_deltas', share: 20 },
      ],
    },
  };
}

/** An End of my own with two outer biomes in `layout`. */
function outerBiomes(layout: string): Data {
  return {
    kind: 'own',
    outer_biomes: {
      layout,
      list: [
        { biome: 'minecraft:end_midlands', share: 60 },
        { biome: 'minecraft:small_end_islands', share: 40 },
      ],
    },
  };
}

/** The ids of the noises the files write. */
const noiseIds = (files: readonly OutputFile[]): string[] =>
  files
    .map((file) => /^data\/([^/]+)\/[^/]+\/noise\/(.+)\.json$/.exec(file.path))
    .filter((match): match is RegExpExecArray => match !== null)
    .map(([, namespace, path]) => `${namespace}:${path}`)
    .sort();

/** The files of the overworld alone: neither the Nether's nor the End's, nor the preset. */
const overworldFiles = (files: readonly OutputFile[]): OutputFile[] =>
  files.filter(
    (file) => !/\/moved\/(nether|end)\//.test(file.path) && !file.path.includes('/world_preset/'),
  );

/** The world preset's overworld stem. */
const overworldStem = (files: readonly OutputFile[]): Json | undefined =>
  (
    files.find((file) => file.path.includes('/world_preset/'))?.contents as
      | { dimensions: Record<string, Json> }
      | undefined
  )?.dimensions['minecraft:overworld'];

/**
 * Controls that turn a term on or off rather than move it: the caves' roof, How jagged from 0
 * (its ridges), MCSuperMods Nether (its noises), an outer biome mix (its climate noises).
 */
const SWITCHES = new Set(['caves roof', 'jagged', 'what the Nether is', 'the outer biome layout']);

/**
 * Every noise a design may write, by its id under the design's folder: fixed whatever the
 * controls say (the overworld's under `noise/`, the Nether's under `nether/noise/`, the outer
 * End biomes' under `end/noise/`).
 */
const NOISE_NAMES = new Set([
  ...[
    'land',
    'coast',
    'temperature',
    'humidity',
    'mountains',
    'ridges',
    'hills',
    'detail',
    'river',
    'caverns',
    'tunnels_a',
    'tunnels_b',
    'glow',
  ].map((name) => `noise/${name}`),
  ...['caverns', 'temperature', 'humidity', 'mix', 'bare', 'shore'].map(
    (name) => `nether/noise/${name}`,
  ),
  ...['temperature', 'humidity'].map((name) => `end/noise/${name}`),
]);

describe.each(builtInTargets.map((bundle) => [bundle.target.id, bundle.target] as const))(
  'world design controls on %s',
  (_id, target: TargetFacts) => {
    const lower = (data: Data): OutputFile[] => lowerWorldDesign(element(data), target);

    it.each(CONTROLS.map(([name, low, high]) => [name, low, high] as const))(
      '%s changes the files and keeps every noise id',
      (name, low, high) => {
        const a = lower(low);
        const b = lower(high);
        expect(JSON.stringify(a)).not.toBe(JSON.stringify(b));
        for (const id of [...noiseIds(a), ...noiseIds(b)]) {
          expect(id.startsWith('demo:moved/'), id).toBe(true);
          expect(NOISE_NAMES.has(id.slice('demo:moved/'.length)), id).toBe(true);
        }
        // A control moved within its range writes the same noises at both ends; a switch that
        // turns a term on (the caves' open top, its hills) adds that term's noise only.
        if (low.land === high.land && !SWITCHES.has(name)) {
          expect(noiseIds(a)).toEqual(noiseIds(b));
        }
      },
    );

    it.each(
      CONTROLS.filter(([, low, high]) => low.nether !== high.nether || low.end !== high.end).map(
        ([name, low, high]) => [name, low, high] as const,
      ),
    )('%s leaves the overworld alone', (_name, low, high) => {
      const a = lower(low);
      const b = lower(high);
      expect(overworldFiles(a)).toEqual(overworldFiles(b));
      expect(overworldStem(a)).toEqual(overworldStem(b));
    });

    it("lowers Minecraft's Nether and End, named or absent, to the same bytes", () => {
      const named = blank();
      named.nether = { kind: 'minecraft' };
      named.end = { kind: 'minecraft' };
      expect(lower(named)).toEqual(lower(blank()));
    });

    it('the preview seed is read only by the preview', () => {
      const a = blank();
      group(a, 'more').preview_seed = 1;
      const b = blank();
      group(b, 'more').preview_seed = 99;
      expect(lower(a)).toEqual(lower(b));
    });

    it('keeps mountains and rivers inland only on a design of its own', () => {
      const own = JSON.stringify(lower(blank()));
      expect(own).toContain('"type":"minecraft:clamp"');
      expect(ownDesignTerms(blank() as unknown as WorldDesignData)).toContain('rivers');
      const preset = blank();
      for (const key of ['underground', 'lands']) delete preset[key];
      group(preset, 'land_and_sea').coastline = 0;
      delete group(preset, 'hills_and_mountains').rivers;
      group(preset, 'biomes').layout = 'bands';
      expect(ownDesignTerms(preset as unknown as WorldDesignData)).toEqual([]);
      const flow = JSON.stringify(lower(preset));
      expect(flow).not.toContain('minecraft:clamp');
      expect(flow).not.toContain('"cell_size');
    });

    it('lays the river biome on its weirdness band, the land on either side', () => {
      const files = lower(blank());
      const preset = files.find((file) => file.path.endsWith('world_preset/moved.json'));
      if (preset === undefined) throw new Error('no world preset');
      const biomes = (
        preset.contents as {
          dimensions: Record<string, { generator: { biome_source: { biomes: Data[] } } }>;
        }
      ).dimensions['minecraft:overworld']?.generator.biome_source.biomes as Data[];
      const river = biomes.find((entry) => entry.biome === 'minecraft:river');
      expect((river?.parameters as Data | undefined)?.weirdness).toEqual([-0.04, 0.04]);
      const land = biomes.filter((entry) => entry.biome === 'minecraft:forest');
      expect(land.map((entry) => (entry.parameters as Data).weirdness)).toEqual([
        [-2, -0.04],
        [0.04, 2],
      ]);
    });

    it("lists a land kind's features in vanilla's order, its own ores after them", () => {
      const files = lower(withLand((l) => (l.ores = { gold: 'more' })));
      const biome = files.find((file) => file.path.endsWith('worldgen/biome/moved/gold.json'));
      if (biome === undefined) throw new Error('no land kind biome');
      const steps = (biome.contents as { features: string[][] }).features;
      const order = target.worldgen.vanillaFeatureOrder ?? {};
      steps.forEach((features, step) => {
        const vanilla = order[target.worldgen.featureSteps[step] as string] ?? [];
        const known = features.filter((id) => vanilla.includes(id));
        expect(known).toEqual([...known].sort((a, b) => vanilla.indexOf(a) - vanilla.indexOf(b)));
        const own = features.filter((id) => id.startsWith('demo:'));
        expect(features.slice(features.length - own.length)).toEqual(own);
      });
      expect(steps.flat()).toContain('demo:moved/gold/ore_gold');
      expect(
        files.some((file) =>
          file.path.endsWith('worldgen/placed_feature/moved/gold/ore_gold.json'),
        ),
      ).toBe(true);
    });

    it("knows every look preset's features on this target", () => {
      const known = new Set(Object.values(target.worldgen.vanillaFeatureOrder ?? {}).flat());
      expect(LOOK_FEATURES.filter((id) => !known.has(id))).toEqual([]);
    });
  },
);
