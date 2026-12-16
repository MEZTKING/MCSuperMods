/**
 * The world design validator `msm.worldgen.world-design` (ADR 0139; B923): the checks the schema
 * cannot make, each code once with a design that has the problem and Blank without it; the
 * Nether's and the End's codes and the peaks warning (B1034) on both targets.
 */
import type { Element, Json, Problem, Target, ValidationInput } from '@msm/plugin-api';
import { builtInTargets } from '@msm/targets';
import { describe, expect, it } from 'vitest';
import { worldDesigns } from '../src/design/check';
import { lowerWorldDesign } from '../src/design/lower';
import * as plugin from '../src/index';
import { WORLD_DESIGN_BLANK, WORLD_DESIGN_KIND_ID, WORLD_DESIGN_MSM_NETHER } from '../src/index';
import { isSolidBlockId, WORLD_DESIGN_PROBLEM_CODES, worldgenValidators } from '../src/validators';
import { targetsWithout } from './targets-with';

type Data = Record<string, Json>;

const element = (kind: string, id: `${string}:${string}`, data: Json): Element => ({
  formatVersion: 1,
  id,
  kind,
  data,
  meta: { createdAt: '2026-12-06T00:00:00.000Z' },
});

const registry: ValidationInput['registry'] = { has: () => true, ids: () => [] };
const validator = worldgenValidators.find((entry) => entry.id === 'msm.worldgen.world-design');

/**
 * Every problem of the design validator over `elements` on `target`: its checks, which the
 * registered validator loads by `import()` (B1034b; the same result, below).
 */
function run(elements: Element[], target: Target): Problem[] {
  if (validator === undefined) throw new Error('no world design validator');
  return worldDesigns(elements, target);
}

const blank = (): Data => structuredClone(WORLD_DESIGN_BLANK) as Data;
const group = (data: Data, key: string): Data => {
  if (data[key] === undefined) data[key] = {};
  return data[key] as Data;
};
const design = (data: Data): Element => element(WORLD_DESIGN_KIND_ID, 'demo:world', data);
const codes = (problems: readonly Problem[]): string[] =>
  problems.map((problem) => `${problem.path} ${problem.code}`);

describe.each(builtInTargets.map((bundle) => [bundle.target.id, bundle.target] as const))(
  'msm.worldgen.world-design on %s',
  (_id, target: Target) => {
    // The World designer is a fact of the target (`worldgen.designer`; ADR 0158 D9).
    const hasDesigner = target.worldgen.designer !== undefined;
    const check = (change: (data: Data) => void): string[] => {
      const data = blank();
      change(data);
      return codes(run([design(data)], target));
    };

    it('loads its checks only for a project with a world design, with the same result (B1034b)', async () => {
      const biome = element('minecraft:worldgen/biome', 'demo:b', {});
      expect(validator?.validate({ elements: [biome], target, registry })).toEqual([]);
      const data = blank();
      group(data, 'height').min_y = 3;
      const elements = [design(data)];
      const found = validator?.validate({ elements, target, registry });
      expect(found).toBeInstanceOf(Promise);
      expect(await found).toEqual(run(elements, target));
      expect(run(elements, target)).not.toEqual([]);
    });

    it.runIf(hasDesigner)(
      'reads world designs and biomes, and finds nothing wrong with Blank',
      () => {
        expect(validator?.kinds).toEqual([WORLD_DESIGN_KIND_ID, 'minecraft:worldgen/biome']);
        expect(run([design(blank())], target)).toEqual([]);
        expect(WORLD_DESIGN_PROBLEM_CODES).toHaveLength(21);
        // Exported from the plugin's index (ADR 0139 D24, F10).
        expect(plugin.WORLD_DESIGN_PROBLEM_CODES).toBe(WORLD_DESIGN_PROBLEM_CODES);
      },
    );

    it('says the target offers no World designer', () => {
      const without = {
        ...target,
        worldgen: { ...target.worldgen, designer: undefined },
      } as unknown as Target;
      expect(codes(run([design(blank())], without))).toEqual([' worldgen.design-no-designer']);
    });

    it.runIf(hasDesigner)('says a design has no biome (Like Minecraft needs none)', () => {
      expect(check((d) => (group(d, 'biomes').list = []))).toEqual([
        '/biomes/list worldgen.design-no-biome',
      ]);
      const like: Data = {
        display_name: 'Like',
        land: 'minecraft',
        minecraft: { family: 'normal', like_minecraft: true },
        biomes: { layout: 'mix', list: [] },
      };
      expect(run([design(like)], target)).toEqual([]);
    });

    it.runIf(hasDesigner)(
      'says a biome names both, neither, or a land kind the design lacks',
      () => {
        expect(
          check((d) => {
            const list = group(d, 'biomes').list as Data[];
            (list[0] as Data).land = 'gold';
            (list[1] as Data).biome = undefined as unknown as Json;
            delete (list[1] as Data).biome;
            list.push({ land: 'nowhere', share: 1 });
          }),
        ).toEqual([
          '/biomes/list/0 worldgen.design-biome-entry',
          '/biomes/list/1 worldgen.design-biome-entry',
          '/biomes/list/4/land worldgen.design-biome-entry',
          '/biomes/list worldgen.design-shares',
        ]);
      },
    );

    it.runIf(hasDesigner)('notes shares that do not add up to 100 %', () => {
      const problems = run(
        [
          design(
            (() => {
              const d = blank();
              ((group(d, 'biomes').list as Data[])[0] as Data).share = 50;
              return d;
            })(),
          ),
        ],
        target,
      );
      expect(codes(problems)).toEqual(['/biomes/list worldgen.design-shares']);
      expect(problems[0]?.severity).toBe('info');
      expect(problems[0]?.message).toContain('125 %');
      // Bands do not read shares.
      expect(
        check((d) => {
          group(d, 'biomes').layout = 'bands';
          ((group(d, 'biomes').list as Data[])[0] as Data).share = 50;
        }),
      ).toEqual([]);
    });

    it.runIf(hasDesigner)('checks land kind ids and their structures', () => {
      expect(
        check((d) => {
          d.lands = [
            { id: 'Gold Hills', name: 'Gold', look: 'badlands', carvers: true },
            { id: 'pine', name: 'Pine', look: 'taiga', carvers: true },
            {
              id: 'pine',
              name: 'Pine 2',
              look: 'taiga',
              carvers: true,
              structures: ['minecraft:village_taiga', 'minecraft:fortress'],
            },
          ];
        }),
      ).toEqual([
        '/lands/0/id worldgen.design-land-id',
        '/lands/2/id worldgen.design-land-id',
        '/lands/2/structures/1 worldgen.design-structure',
      ]);
    });

    it.runIf(hasDesigner)('says when the spawn range holds almost no land', () => {
      expect(
        check((d) => {
          group(group(d, 'land_and_sea'), 'continents').how_much_land = -1.2;
        }),
      ).toEqual(['/land_and_sea/continents/how_much_land worldgen.design-spawn-no-land']);
      expect(
        check((d) => {
          group(group(d, 'land_and_sea'), 'continents').how_much_land = -0.35;
        }),
      ).toEqual([]);
    });

    it.runIf(hasDesigner)(
      "checks the height against the target's range and the sea level against the floor",
      () => {
        expect(check((d) => (d.height = { min_y: -72, height: 384 }))).toEqual([
          '/height worldgen.design-height',
        ]);
        expect(check((d) => (d.height = { min_y: -64, height: 2112 }))).toEqual([
          '/height worldgen.design-height',
        ]);
        expect(check((d) => (d.height = { min_y: -128, height: 512 }))).toEqual([]);
        expect(check((d) => (group(d, 'land_and_sea').sea_level = -64))).toEqual([
          '/land_and_sea/sea_level worldgen.design-sea-level',
        ]);
        expect(
          check((d) => {
            d.height = { min_y: 0, height: 256 };
            group(d, 'land_and_sea').sea_level = 0;
            group(d, 'underground').deepslate = 8;
          }),
        ).toEqual(['/land_and_sea/sea_level worldgen.design-sea-level']);
      },
    );

    it.runIf(hasDesigner)('warns of mountains whose top is not above the base', () => {
      expect(check((d) => (group(d, 'hills_and_mountains').mountain_top = 60))).toEqual([
        '/hills_and_mountains/mountain_top worldgen.design-mountain-top',
      ]);
    });

    it.runIf(hasDesigner)("says Minecraft's land does not honour a control set by hand", () => {
      const problems = run(
        [
          design(
            (() => {
              const d = blank();
              d.land = 'minecraft';
              d.minecraft = { family: 'normal' };
              delete d.more;
              return d;
            })(),
          ),
        ],
        target,
      );
      expect(codes(problems)).toEqual([
        '/land_and_sea/continents worldgen.design-control-ignored',
        '/land_and_sea/coastline worldgen.design-control-ignored',
        '/hills_and_mountains worldgen.design-control-ignored',
        '/biomes/size worldgen.design-control-ignored',
        '/biomes/sea_biomes worldgen.design-control-ignored',
        '/underground worldgen.design-control-ignored',
        '/surface worldgen.design-control-ignored',
      ]);
      expect(problems[0]?.message).toBe(
        "Minecraft's land does not honour How much land and How big are the continents; it is left out of the World Type.",
      );
      expect(problems.every((problem) => problem.severity === 'warning')).toBe(true);
    });

    it.runIf(hasDesigner)(
      'warns that the peaks may reach the build limit with much land and tall mountains',
      () => {
        const peaks = (land: number, top: number, height?: Data): string[] =>
          check((d) => {
            group(group(d, 'land_and_sea'), 'continents').how_much_land = land;
            group(d, 'hills_and_mountains').mountain_top = top;
            if (height !== undefined) d.height = height;
          });
        expect(peaks(0.35, 290)).toEqual([
          '/hills_and_mountains/mountain_top worldgen.design-peaks-limit',
        ]);
        expect(peaks(0.25, 201)).toEqual([
          '/hills_and_mountains/mountain_top worldgen.design-peaks-limit',
        ]);
        // B1030 S28: Blank's land (0) at 290 and a mountain world at 200 stay under the limit.
        expect(peaks(0, 290)).toEqual([]);
        expect(peaks(0.35, 200)).toEqual([]);
        // A taller world has the room.
        expect(peaks(0.35, 290, { min_y: -64, height: 512 })).toEqual([]);
        const problems = run(
          [
            design(
              (() => {
                const d = blank();
                group(group(d, 'land_and_sea'), 'continents').how_much_land = 0.35;
                group(d, 'hills_and_mountains').mountain_top = 290;
                return d;
              })(),
            ),
          ],
          target,
        );
        expect(problems[0]?.severity).toBe('warning');
      },
    );

    it.runIf(hasDesigner)(
      "checks a Nether of the design's own against the target's five biomes",
      () => {
        const nether = (value: Json): string[] => check((d) => (d.nether = value));
        expect(nether(structuredClone(WORLD_DESIGN_MSM_NETHER) as unknown as Json)).toEqual([]);
        expect(nether({ kind: 'minecraft' })).toEqual([]);
        expect(
          nether({
            kind: 'minecraft_biomes',
            biomes: {
              layout: 'mix',
              list: [
                { biome: 'minecraft:nether_wastes', share: 50 },
                { biome: 'minecraft:plains', share: 25 },
                { biome: 'minecraft:nether_wastes', share: 25 },
                { biome: 'minecraft:warped_forest', share: 25 },
              ],
            },
          }),
        ).toEqual([
          '/nether/biomes/list/1/biome worldgen.design-nether-biome',
          '/nether/biomes/list/2/biome worldgen.design-nether-biome',
          '/nether/biomes/list worldgen.design-shares',
        ]);
        expect(nether({ kind: 'msm' })).toEqual(['/nether/biomes worldgen.design-nether-no-biome']);
        expect(
          nether({
            kind: 'minecraft_biomes',
            biomes: { layout: 'fixed', list: [{ biome: 'minecraft:the_end', share: 1 }] },
          }),
        ).toEqual([
          '/nether/biomes/list/0/biome worldgen.design-nether-biome',
          '/nether/biomes worldgen.design-nether-no-biome',
        ]);
      },
    );

    it.runIf(hasDesigner)("checks MCSuperMods Nether's roof and rock", () => {
      const msm = (change: (nether: Data) => void): string[] =>
        check((d) => {
          const nether = structuredClone(WORLD_DESIGN_MSM_NETHER) as unknown as Data;
          change(nether);
          d.nether = nether;
        });
      expect(msm((n) => (n.roof = 200))).toEqual(['/nether/roof worldgen.design-nether-roof']);
      expect(msm((n) => (n.roof = 320))).toEqual([]);
      expect(msm((n) => (n.rock = 'minecraft:blackstone_slab'))).toEqual([
        '/nether/rock worldgen.design-nether-rock',
      ]);
      expect(msm((n) => (n.rock = 'minecraft:lava'))).toEqual([
        '/nether/rock worldgen.design-nether-rock',
      ]);
      expect(msm((n) => (n.rock = 'minecraft:basalt'))).toEqual([]);
      // Fields the kind does not read are ignored, with a warning.
      expect(
        check(
          (d) =>
            (d.nether = {
              kind: 'minecraft_biomes',
              roof: 192,
              biomes: structuredClone(WORLD_DESIGN_MSM_NETHER.biomes) as unknown as Json,
            }),
        ),
      ).toEqual(['/nether/roof worldgen.design-control-ignored']);
      expect(check((d) => (d.nether = { kind: 'minecraft', open: 0.1 }))).toEqual([
        '/nether/open worldgen.design-control-ignored',
      ]);
    });

    it('tells solid blocks from others by their ids', () => {
      for (const id of [
        'minecraft:netherrack',
        'minecraft:blackstone',
        'minecraft:basalt',
        'minecraft:magma_block',
        'minecraft:soul_sand',
        'minecraft:end_stone',
        'minecraft:grass_block',
        'minecraft:snow_block',
        'demo:ash',
      ]) {
        expect(isSolidBlockId(id), id).toBe(true);
      }
      for (const id of [
        'minecraft:air',
        'minecraft:cave_air',
        'minecraft:water',
        'minecraft:lava',
        'minecraft:stone_slab',
        'minecraft:blackstone_stairs',
        'minecraft:nether_brick_fence',
        'minecraft:glass_pane',
        'minecraft:torch',
        'minecraft:short_grass',
        'minecraft:powder_snow',
      ]) {
        expect(isSolidBlockId(id), id).toBe(false);
      }
    });

    it.runIf(hasDesigner)(
      'checks an End of my own against the four outer biomes and keeps the middle',
      () => {
        const end = (value: Json): string[] => check((d) => (d.end = value));
        expect(end({ kind: 'own', outer_islands: 0 })).toEqual([]);
        expect(
          end({
            kind: 'own',
            outer_biomes: {
              layout: 'mix',
              list: [
                { biome: 'minecraft:end_highlands', share: 60 },
                { biome: 'minecraft:the_end', share: 10 },
                { biome: 'minecraft:nether_wastes', share: 10 },
                { biome: 'minecraft:end_highlands', share: 10 },
                { biome: 'minecraft:end_barrens', share: 40 },
              ],
            },
          }),
        ).toEqual([
          '/end/outer_biomes/list/1/biome worldgen.design-end-middle',
          '/end/outer_biomes/list/2/biome worldgen.design-end-biome',
          '/end/outer_biomes/list/3/biome worldgen.design-end-biome',
          '/end/outer_biomes/list worldgen.design-shares',
        ]);
        expect(end({ kind: 'minecraft', outer_islands: 0.1 })).toEqual([
          '/end/outer_islands worldgen.design-control-ignored',
        ]);
      },
    );

    it.runIf(hasDesigner)("says the target offers no Nether or End of a design's own", () => {
      const designer = target.worldgen.designer;
      if (designer === undefined) throw new Error('no designer');
      const { nether: _n, end: _e, ...rest } = designer;
      const without = {
        ...target,
        worldgen: { ...target.worldgen, designer: rest },
      } as unknown as Target;
      const data = blank();
      data.nether = structuredClone(WORLD_DESIGN_MSM_NETHER) as unknown as Json;
      data.end = { kind: 'own' };
      expect(codes(run([design(data)], without))).toEqual([
        '/nether/kind worldgen.design-no-nether',
        '/end/kind worldgen.design-no-end',
      ]);
      // Minecraft's Nether and End need no facts.
      const plain = blank();
      plain.nether = { kind: 'minecraft' };
      plain.end = { kind: 'minecraft' };
      expect(run([design(plain)], without)).toEqual([]);
    });

    it.runIf(hasDesigner)(
      'reports a feature order cycle between a land kind of my own and a project biome',
      () => {
        const steps = target.worldgen.featureSteps;
        const ores = steps.indexOf('underground_ores');
        const order = target.worldgen.vanillaFeatureOrder?.underground_ores ?? [];
        const first = order.indexOf('minecraft:ore_dirt');
        const second = order.indexOf('minecraft:ore_gravel');
        expect(first).toBeGreaterThanOrEqual(0);
        expect(second).toBeGreaterThan(first);
        const features: string[][] = steps.map(() => []);
        features[ores] = ['minecraft:ore_gravel', 'minecraft:ore_dirt'];
        const biome = element('minecraft:worldgen/biome', 'demo:backwards', {
          has_precipitation: true,
          temperature: 0.5,
          downfall: 0.5,
          effects: { water_color: 4159204 },
          carvers: [],
          features,
        });
        const data = blank();
        data.lands = [{ id: 'meadow', name: 'Meadow', look: 'plains', carvers: false }];
        (group(data, 'biomes').list as Json[]).push({ land: 'meadow', share: 20 });
        const problems = run([biome, design(data)], target).filter(
          (problem) => problem.code === 'worldgen.design-feature-order',
        );
        expect(problems.map((problem) => [problem.path, problem.severity])).toContainEqual([
          '/lands/0',
          'error',
        ]);
        expect(problems[0]?.elementId).toBe('demo:world');
        // Without the backwards biome, the land kind alone is in vanilla's order.
        expect(
          run([design(data)], target).filter((p) => p.code === 'worldgen.design-feature-order'),
        ).toEqual([]);
      },
    );
  },
);

describe.each(
  targetsWithout((target) => target.worldgen.designer).map(
    (bundle) => [bundle.target.id, bundle.target] as const,
  ),
)('a world design on %s, which offers no World designer (ADR 0158 D9)', (_id, target: Target) => {
  it('is refused in words by the validator, and its lowering throws', () => {
    expect(codes(run([design(blank())], target))).toEqual([' worldgen.design-no-designer']);
    expect(() => lowerWorldDesign(design(blank()), target)).toThrow(/offers no World designer/);
  });
});
