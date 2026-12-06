/**
 * No dead control (ADR 0139 D2; B923): every control of `msm:world_design`, moved from one end
 * of its range to the other through the kind's own `lower`, changes the lowered files, and every
 * noise the design writes keeps its id (`<ns>:<path>/noise/<name>`) at both ends, so moving a
 * control reshapes the same world. The one exception is `more.preview_seed`, which only the
 * preview reads.
 *
 * Also the parts of each recipe: the inland mask and the cell cache only for a design of its own,
 * the river biome on its weirdness band, the land kinds' features in vanilla's order, the
 * look presets' features known to both targets.
 */
import type { Element, Json, OutputFile, TargetFacts } from '@msm/plugin-api';
import { builtInTargets } from '@msm/targets';
import { describe, expect, it } from 'vitest';
import { LOOK_FEATURES } from '../src/design/lands';
import {
  ownDesignTerms,
  WORLD_DESIGN_BLANK,
  WORLD_DESIGN_KIND_ID,
  type WorldDesignData,
  worldDesignKind,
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
    group(d, 'hills_and_mountains').mountain_top = pick(e, 110, 290);
  }),
  onBlank('jagged', (d, e) => (group(d, 'hills_and_mountains').jagged = pick(e, 0.1, 3))),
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
];

/** The ids of the noises the files write. */
const noiseIds = (files: readonly OutputFile[]): string[] =>
  files
    .map((file) => /^data\/([^/]+)\/[^/]+\/noise\/(.+)\.json$/.exec(file.path))
    .filter((match): match is RegExpExecArray => match !== null)
    .map(([, namespace, path]) => `${namespace}:${path}`)
    .sort();

/** Controls that turn a term on or off rather than move it. */
const SWITCHES = new Set(['caves roof']);

/** Every noise a design may write, by name: fixed whatever the controls say. */
const NOISE_NAMES = new Set([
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
]);

describe.each(builtInTargets.map((bundle) => [bundle.target.id, bundle.target] as const))(
  'world design controls on %s',
  (_id, target: TargetFacts) => {
    const lower = (data: Data): OutputFile[] =>
      worldDesignKind.lower(element(data), target) as OutputFile[];

    it.each(CONTROLS.map(([name, low, high]) => [name, low, high] as const))(
      '%s changes the files and keeps every noise id',
      (name, low, high) => {
        const a = lower(low);
        const b = lower(high);
        expect(JSON.stringify(a)).not.toBe(JSON.stringify(b));
        for (const id of [...noiseIds(a), ...noiseIds(b)]) {
          expect(id.startsWith('demo:moved/noise/'), id).toBe(true);
          expect(NOISE_NAMES.has(id.slice('demo:moved/noise/'.length)), id).toBe(true);
        }
        // A control moved within its range writes the same noises at both ends; a switch that
        // turns a term on (the caves' open top, its hills) adds that term's noise only.
        if (low.land === high.land && !SWITCHES.has(name)) {
          expect(noiseIds(a)).toEqual(noiseIds(b));
        }
      },
    );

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
