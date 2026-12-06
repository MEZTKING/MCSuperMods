/**
 * The world design validator `msm.worldgen.world-design` (ADR 0139; B923): the checks the schema
 * cannot make, each code once with a design that has the problem and Blank without it.
 */
import type { Element, Json, Problem, Target, ValidationInput } from '@msm/plugin-api';
import { builtInTargets } from '@msm/targets';
import { describe, expect, it } from 'vitest';
import { WORLD_DESIGN_BLANK, WORLD_DESIGN_KIND_ID } from '../src/index';
import { WORLD_DESIGN_PROBLEM_CODES, worldgenValidators } from '../src/validators';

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

/** Every problem of the design validator over `elements` on `target`. */
function run(elements: Element[], target: Target): Problem[] {
  if (validator === undefined) throw new Error('no world design validator');
  const problems = validator.validate({ elements, target, registry });
  if (problems instanceof Promise) throw new Error('validates asynchronously');
  return problems;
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
    const check = (change: (data: Data) => void): string[] => {
      const data = blank();
      change(data);
      return codes(run([design(data)], target));
    };

    it('reads world designs and biomes, and finds nothing wrong with Blank', () => {
      expect(validator?.kinds).toEqual([WORLD_DESIGN_KIND_ID, 'minecraft:worldgen/biome']);
      expect(run([design(blank())], target)).toEqual([]);
      expect(WORLD_DESIGN_PROBLEM_CODES).toHaveLength(12);
    });

    it('says the target offers no World designer', () => {
      const without = {
        ...target,
        worldgen: { ...target.worldgen, designer: undefined },
      } as unknown as Target;
      expect(codes(run([design(blank())], without))).toEqual([' worldgen.design-no-designer']);
    });

    it('says a design has no biome (Like Minecraft needs none)', () => {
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

    it('says a biome names both, neither, or a land kind the design lacks', () => {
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
    });

    it('notes shares that do not add up to 100 %', () => {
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

    it('checks land kind ids and their structures', () => {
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

    it('says when the spawn range holds almost no land', () => {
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

    it("checks the height against the target's range and the sea level against the floor", () => {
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
    });

    it('warns of mountains whose top is not above the base', () => {
      expect(check((d) => (group(d, 'hills_and_mountains').mountain_top = 60))).toEqual([
        '/hills_and_mountains/mountain_top worldgen.design-mountain-top',
      ]);
    });

    it("says Minecraft's land does not honour a control set by hand", () => {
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

    it('reports a feature order cycle between a land kind of my own and a project biome', () => {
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
    });
  },
);
