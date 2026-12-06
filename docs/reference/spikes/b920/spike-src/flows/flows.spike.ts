/**
 * B920 spike S7 and S8: every answer of the five Make a world flows, mapped onto a design (the presets of
 * ADR 0139 D8), lowered by the prototype recipe and compared with the flow's own elements; then the recogniser's
 * cost. Run: pnpm --filter @msm/plugin-library exec vitest run --config <this folder>/vitest.config.ts
 * Writes ../../results/flows.json.
 */
import { writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { targetFacts } from '../../../../../../packages/targets/all/src/index.ts';
import {
  WORLD_CAVES_PARAMETERS,
  WORLD_EMPTY_SKY_PARAMETERS,
  WORLD_ISLANDS_PARAMETERS,
  WORLD_MOUNTAINS_PARAMETERS,
  WORLD_ONE_BIOME_PARAMETERS,
  worldCavesBundle,
  worldEmptySkyBundle,
  worldIslandsBundle,
  worldMountainsBundle,
  worldOneBiomeBundle,
} from '../../../../../../packages/plugins/library/src/starters/custom-world.ts';
import { ownDimensionType } from '../../../../../../packages/plugins/library/src/starters/dimension.ts';
import { nameForms } from '../../../../../../packages/plugins/library/src/content/parameters.ts';
import { type Design, type Element, lowerDesign } from './recipe.ts';

type Values = Record<string, unknown>;
type Param = { id: string; type: string; choices?: { value: string }[]; default?: unknown };

/** Every answer combination of a flow's parameters (the name stays its default). */
function combinations(params: readonly Param[]): Values[] {
  let out: Values[] = [{}];
  for (const p of params) {
    let options: unknown[];
    if (p.type === 'choice') options = (p.choices ?? []).map((c) => c.value);
    else if (p.type === 'set') {
      const values = (p.choices ?? []).map((c) => c.value);
      options = [];
      for (let mask = 1; mask < 1 << values.length; mask++)
        options.push(values.filter((_, i) => mask & (1 << i)));
    } else options = [p.default];
    out = out.flatMap((v) => options.map((o) => ({ ...v, [p.id]: o })));
  }
  return out;
}

// The flows' answer tables, read from the parameters (labels aside): what each answer means as design values.
const ISLAND_SIZE: Record<string, number> = { small: -7, medium: -8, large: -9 };
const SEA_SHORE: Record<string, number> = { little: -0.2, some: 0.05, lots: 0.25 };
const ISLAND_BIOMES: Record<string, [string, string]> = {
  grass: ['minecraft:plains', 'minecraft:forest'],
  flowers: ['minecraft:sunflower_plains', 'minecraft:flower_forest'],
  cherry: ['minecraft:meadow', 'minecraft:cherry_grove'],
  jungle: ['minecraft:sparse_jungle', 'minecraft:jungle'],
  dry: ['minecraft:desert', 'minecraft:savanna'],
  snowy: ['minecraft:snowy_plains', 'minecraft:snowy_taiga'],
  mushroom: ['minecraft:mushroom_fields', 'minecraft:mushroom_fields'],
};
const ISLAND_ORDER = Object.keys(ISLAND_BIOMES);
const TOPS: Record<string, number> = { tall: 180, taller: 240, tallest: 290 };
const JAGGED: Record<string, [number, number]> = { smooth: [0, 0], rugged: [0.6, 0.12], jagged: [1.2, 0.25] };
const SNOW: Record<string, number | null> = { low: 110, middle: 150, high: 200, none: null };
const MOUNTAIN_BIOMES: Record<string, string> = {
  meadow: 'minecraft:meadow',
  cherry: 'minecraft:cherry_grove',
  pine: 'minecraft:taiga',
  snowy_pine: 'minecraft:grove',
  stony: 'minecraft:stony_peaks',
  windswept: 'minecraft:windswept_hills',
};

const name = (v: Values) => {
  const n = nameForms(String(v.world_name));
  return { display: n.display, id: n.id };
};

/** The presets: flow answers to design values (B924's mapping). */
const PRESETS: Record<string, (v: Values) => Design> = {
  'world-islands': (v) => {
    const octave = ISLAND_SIZE[String(v.island_size)] as number;
    const many = v.trees !== 'few';
    const chosen = ISLAND_ORDER.filter((k) => (v.biomes as string[]).includes(k));
    const list = [...new Set(chosen.map((k) => (ISLAND_BIOMES[k] as [string, string])[many ? 1 : 0]))];
    return {
      name: name(v),
      land: {
        kind: 'msm',
        minY: -64,
        height: 384,
        seaLevel: 63,
        base: 63,
        scale: 24,
        continents: { noise: { octave, amplitudes: [1, 0.6, 0.3, 0.15] }, shore: SEA_SHORE[String(v.sea)] as number, rise: 48 },
        hills: null,
        mountains: null,
        ridges: null,
        detail: { noise: { octave: -5, amplitudes: [1, 0.5] }, weight: 0.15 },
      },
      biomes: { layout: 'bands', list, seaBiomes: true, climate: { octave: octave - 1, amplitudes: [1, 0.5] } },
      snowLine: null,
    };
  },
  'world-mountains': (v) => {
    const [ridges, detail] = JAGGED[String(v.jagged)] as [number, number];
    const list = Object.keys(MOUNTAIN_BIOMES)
      .filter((k) => (v.biomes as string[]).includes(k))
      .map((k) => MOUNTAIN_BIOMES[k] as string);
    return {
      name: name(v),
      land: {
        kind: 'msm',
        minY: -64,
        height: 384,
        seaLevel: 63,
        base: 80,
        scale: 64,
        continents: null,
        hills: null,
        mountains: { noise: { octave: -8, amplitudes: [1, 0.5, 0.25] }, top: TOPS[String(v.height)] as number, valleyDepth: 40 },
        ridges: ridges > 0 ? { noise: { octave: -6, amplitudes: [1, 0.5] }, weight: ridges } : null,
        detail: ridges > 0 ? { noise: { octave: -5, amplitudes: [1, 0.5] }, weight: detail } : null,
      },
      biomes: { layout: 'bands', list, seaBiomes: false, climate: { octave: -9, amplitudes: [1, 0.5] } },
      snowLine: SNOW[String(v.snow_line)] ?? null,
    };
  },
  'world-one-biome': (v) => {
    const shape = String(v.shape);
    const biomes = { layout: 'fixed' as const, list: [String(v.biome)], seaBiomes: false, climate: null };
    if (shape === 'overworld') return { name: name(v), land: { kind: 'minecraft' }, biomes, snowLine: null };
    const hills = shape === 'hills';
    return {
      name: name(v),
      land: {
        kind: 'msm',
        minY: -64,
        height: 384,
        seaLevel: 63,
        base: hills ? 72 : 64,
        scale: 32,
        continents: null,
        hills: hills ? { noise: { octave: -7, amplitudes: [1, 0.5, 0.25] }, weight: 0.6 } : null,
        mountains: null,
        ridges: null,
        detail: hills ? { noise: { octave: -4, amplitudes: [1] }, weight: 0.08 } : null,
      },
      biomes,
      snowLine: null,
    };
  },
  'world-caves': (v) => ({
    name: name(v),
    land: {
      kind: 'caves',
      roof: v.top !== 'open',
      rock: String(v.rock),
      lakes: String(v.lakes) as 'water' | 'lava' | 'none',
      glow: ({ glowstone: 'minecraft:glowstone', shroomlight: 'minecraft:shroomlight', none: null } as Record<string, string | null>)[
        String(v.glow)
      ] as string | null,
    },
    biomes: { layout: 'fixed', list: ['minecraft:dripstone_caves'], seaBiomes: false, climate: null },
    snowLine: null,
  }),
  'world-empty-sky': (v) => ({
    name: name(v),
    land: { kind: 'empty' },
    biomes: { layout: 'fixed', list: [String(v.biome)], seaBiomes: false, climate: null },
    snowLine: null,
  }),
};

const FLOWS = [
  ['world-islands', WORLD_ISLANDS_PARAMETERS, worldIslandsBundle],
  ['world-mountains', WORLD_MOUNTAINS_PARAMETERS, worldMountainsBundle],
  ['world-one-biome', WORLD_ONE_BIOME_PARAMETERS, worldOneBiomeBundle],
  ['world-caves', WORLD_CAVES_PARAMETERS, worldCavesBundle],
  ['world-empty-sky', WORLD_EMPTY_SKY_PARAMETERS, worldEmptySkyBundle],
] as const;

/** Stable JSON: sorted keys (as project files and lowered files are written). */
function stable(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`;
  if (value !== null && typeof value === 'object')
    return `{${Object.keys(value as object)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stable((value as Record<string, unknown>)[k])}`)
      .join(',')}}`;
  return JSON.stringify(value);
}

function bySet(elements: readonly { id: string; kind: string; data: unknown }[]): Map<string, string> {
  return new Map(elements.map((e) => [`${e.kind} ${e.id}`, stable(e.data)]));
}

describe('B920 S7 and S8', () => {
  it('maps every flow answer to a design that lowers to the same elements', () => {
    const results: Record<string, unknown> = {};
    for (const targetId of ['mc-26.3', 'mc-26.4']) {
      const facts = targetFacts(targetId);
      if (!facts) throw new Error(targetId);
      const target = {
        defaultBlock: facts.worldgen.noiseSettingsDefaultBlock !== false,
        cavesType: (roof: boolean, minY: number, height: number) => {
          const t = ownDimensionType(
            { sky: 'caves', skyColour: '#000000', fogColour: '#16161c', time: 'as_sky', beds: 'as_sky' },
            facts,
          );
          t.has_ceiling = roof;
          t.has_skylight = !roof;
          t.min_y = minY;
          t.height = height;
          t.logical_height = height;
          return t;
        },
      };
      const perFlow: Record<string, unknown> = {};
      const fingerprints = new Map<string, string>();
      let enumerateMs = 0;
      for (const [flow, params, bundle] of FLOWS) {
        const combos = combinations(params as readonly Param[]);
        let same = 0;
        const differences: string[] = [];
        const distinct = new Set<string>();
        const t0 = performance.now();
        for (const values of combos) {
          const ctx = { namespace: 'demo', projectName: 'Demo', target: facts, values: values as never };
          const want = bySet(bundle(ctx).elements.filter((e) => e.kind !== 'minecraft:pack_mcmeta'));
          const design = (PRESETS[flow] as (v: Values) => Design)(values);
          const got = bySet(lowerDesign('demo', design, target) as Element[]);
          const fp = createHash('sha256')
            .update([...want.entries()].sort().map(([k, v]) => `${k}=${v}`).join('\n'))
            .digest('hex');
          distinct.add(fp);
          fingerprints.set(fp, `${flow} ${stable(values)}`);
          const keys = new Set([...want.keys(), ...got.keys()]);
          const diff = [...keys].filter((k) => want.get(k) !== got.get(k));
          if (diff.length === 0) same++;
          else if (differences.length < 5) differences.push(`${stable(values)}: ${diff.join(', ')}`);
        }
        enumerateMs += performance.now() - t0;
        perFlow[flow] = { answers: combos.length, distinctOutputs: distinct.size, sameElements: same, differences };
      }
      // S8: the recogniser. (a) A fingerprint table of every answer's output (built once, ids written with the
      // name "World Name"; a project's files are renamed to that name before hashing); (b) one lookup.
      const t1 = performance.now();
      const probe = worldMountainsBundle({
        namespace: 'demo',
        projectName: 'Demo',
        target: facts,
        values: { world_name: 'Sunny Isles', height: 'tallest', jagged: 'jagged', snow_line: 'low', biomes: ['meadow', 'stony'] } as never,
      });
      const renamed = probe.elements
        .filter((e) => e.kind !== 'minecraft:pack_mcmeta')
        .map((e) => JSON.parse(JSON.stringify(e).replaceAll('sunny_isles', 'high_peaks').replaceAll('Sunny Isles', 'High Peaks')));
      const fp = createHash('sha256')
        .update([...bySet(renamed).entries()].sort().map(([k, v]) => `${k}=${v}`).join('\n'))
        .digest('hex');
      const found = fingerprints.get(fp);
      const lookupMs = performance.now() - t1;
      results[targetId] = { perFlow, enumerateAllMs: Math.round(enumerateMs), fingerprints: fingerprints.size, lookupMs, found };
      expect(found).toBeDefined();
    }
    writeFileSync(new URL('../../results/flows.json', import.meta.url), `${JSON.stringify(results, null, 2)}\n`);
  }, 600_000);
});
