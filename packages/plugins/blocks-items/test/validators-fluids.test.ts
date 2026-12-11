/**
 * The fluid validators (ADR 0099 D1, D4; B477): `blocks-items.generated-item-clash`,
 * `fluid-flow-range`, `fluid-texture-missing`, the one-fluid target's `fluid-no-fog` and
 * `fluid-unknown-event` (B485), and the bottle and mixing checks of ADR 0108 (B531), run
 * through every validator of the plugin as the app does, on both built-in targets.
 */
import type { Element, Problem, TargetFacts } from '@msm/plugin-api';
import { builtInTargets, type TargetBundle } from '@msm/targets';
import { describe, expect, it } from 'vitest';
import plugin, {
  BLOCK_TYPE_PROBLEM_CODES,
  BLOCKS_ITEMS_PROBLEM_CODES,
  CONTAINER_PROBLEM_CODES,
  FLUID_MIXING_PROBLEM_CODES,
  FLUID_PROBLEM_CODES,
  FURNITURE_PROBLEM_CODES,
  fluidKind,
  PARTICLE_PROBLEM_CODES,
  PORTAL_PROBLEM_CODES,
} from '../src/index';
import { element, indexesFor } from './support';

const bundleWith = (model: 'two_fluids' | 'one_fluid'): TargetBundle => {
  const found = builtInTargets.find((bundle) => bundle.target.blocks?.fluidModel === model);
  if (found === undefined) throw new Error(`no target with ${model}`);
  return found;
};
const TWO = bundleWith('two_fluids');
const ONE = bundleWith('one_fluid');

/** Runs every validator of the plugin, as the app does. */
async function validate(elements: Element[], bundle: TargetBundle = TWO): Promise<Problem[]> {
  const { registries } = await indexesFor(bundle);
  const target: TargetFacts = bundle.target;
  const results = await Promise.all(
    (plugin.contributes.validators ?? []).map((validator) =>
      validator.validate({ elements, target, registry: registries }),
    ),
  );
  return results.flat();
}

const withCode = (problems: Problem[], code: string): [string, string | undefined, string][] =>
  problems
    .filter((problem) => problem.code === `blocks-items.${code}`)
    .map((problem) => [problem.elementId as string, problem.path, problem.severity]);

type Id = `${string}:${string}`;
const TEXTURES = {
  still: 'minecraft:block/water_still',
  flowing: 'minecraft:block/water_flow',
  bucket: 'minecraft:item/water_bucket',
};
const fluid = (id: Id, data: Record<string, unknown> = {}): Element =>
  element('msm:fluid', id, { format: 1, textures: TEXTURES, ...data } as never);
const block = (id: Id, data: Record<string, unknown> = {}): Element =>
  element('msm:block', id, { format: 1, model: 'minecraft:block/stone', ...data } as never);
const item = (id: Id): Element =>
  element('msm:item', id, { format: 1, model: 'minecraft:item/stick' } as never);

describe('fluid validators', () => {
  it('lists codes not used by the other blocks-items validators', () => {
    const others = new Set([
      ...BLOCKS_ITEMS_PROBLEM_CODES,
      ...BLOCK_TYPE_PROBLEM_CODES,
      ...CONTAINER_PROBLEM_CODES,
      ...PORTAL_PROBLEM_CODES,
      ...PARTICLE_PROBLEM_CODES,
      ...FURNITURE_PROBLEM_CODES,
    ]);
    expect(FLUID_PROBLEM_CODES.filter((code) => others.has(code))).toEqual([]);
    expect(FLUID_PROBLEM_CODES).toEqual([
      'blocks-items.generated-item-clash',
      'blocks-items.fluid-flow-range',
      'blocks-items.fluid-texture-missing',
      'blocks-items.fluid-no-fog',
      'blocks-items.fluid-unknown-event',
    ]);
    expect(FLUID_MIXING_PROBLEM_CODES.filter((code) => others.has(code))).toEqual([]);
    expect(FLUID_MIXING_PROBLEM_CODES).toEqual([
      'blocks-items.fluid-mixing-empty',
      'blocks-items.fluid-mixing-self',
      'blocks-items.fluid-mixing-duplicate',
      'blocks-items.fluid-mixing-liquid-result',
    ]);
  });

  it.each([
    ['two-fluid', TWO],
    ['one-fluid', ONE],
  ] as const)('reports nothing for the kind default on the %s target', async (_, bundle) => {
    const created = element(
      'msm:fluid',
      'demo:goo',
      structuredClone(fluidKind.defaultData) as never,
    );
    expect(await validate([created], bundle)).toEqual([]);
  });

  describe('generated-item-clash', () => {
    it('reports a bucket id taken by an element, a block item or another bucket', async () => {
      const problems = await validate([
        fluid('demo:oil'),
        item('demo:oil_bucket'),
        fluid('demo:tar'),
        block('demo:tar_block', { item: { id: 'demo:tar_bucket' } }),
        fluid('demo:a/goo'),
        fluid('demo:goo'),
        fluid('demo:fine'),
      ]);
      expect(withCode(problems, 'generated-item-clash')).toEqual([
        ['demo:oil', undefined, 'error'],
        ['demo:tar', undefined, 'error'],
      ]);
      const twice = await validate([fluid('demo:slime'), fluid('demo:x/slime')]);
      expect(withCode(twice, 'generated-item-clash')).toEqual([]);
    });

    it('reports a bucket id taken by an item, not by a fluid or a recipe (ADR 0156 D9)', async () => {
      // `demo:goo_bucket` is both an item and `demo:goo`'s bucket: one item id, two items.
      const problems = await validate([fluid('demo:goo'), item('demo:goo_bucket')]);
      expect(withCode(problems, 'generated-item-clash')).toEqual([
        ['demo:goo', undefined, 'error'],
      ]);
      // A fluid `demo:mud_bucket` is a fluid and a liquid block, never an item, and a recipe
      // `demo:mud_bucket` is a recipe: neither takes the bucket's item id.
      const apart = await validate([
        fluid('demo:mud'),
        fluid('demo:mud_bucket'),
        element('minecraft:recipe', 'demo:mud_bucket', {
          type: 'minecraft:crafting_shapeless',
          ingredients: ['minecraft:mud'],
          result: { id: 'demo:mud_bucket' },
        } as never),
      ]);
      expect(withCode(apart, 'generated-item-clash')).toEqual([]);
    });

    it('reports a bottle id taken by an element or another fluid, only with bottle', async () => {
      const problems = await validate([
        fluid('demo:tea', { bottle: {} }),
        item('demo:tea_bottle'),
        fluid('demo:milk', { bottle: {} }),
        fluid('demo:x/milk', { bottle: {} }),
        fluid('demo:juice'),
        item('demo:juice_bottle'),
      ]);
      expect(withCode(problems, 'generated-item-clash')).toEqual([
        ['demo:tea', '/bottle', 'error'],
      ]);
      const bottleIsFluid = await validate([
        fluid('demo:a', { bottle: {} }),
        fluid('demo:a_bottle'),
      ]);
      // `demo:a_bottle` is a fluid, never an item (ADR 0156 D9), and its own bucket
      // `demo:a_bottle_bucket` is free: the bottle's item id is free too.
      expect(withCode(bottleIsFluid, 'generated-item-clash')).toEqual([]);
    });

    it('stays quiet without fluids, even when a block item ends in _bucket', async () => {
      const problems = await validate([block('demo:pail', { item: { id: 'demo:pail_bucket' } })]);
      expect(withCode(problems, 'generated-item-clash')).toEqual([]);
    });
  });

  describe('fluid-flow-range', () => {
    it('reports a slope distance beyond how far the fluid spreads', async () => {
      const problems = await validate([
        fluid('demo:short', { flow: { drop_off: 4, slope_distance: 2 } }),
        fluid('demo:lava_far', { behaves_like: 'lava', flow: { slope_distance: 4 } }),
        fluid('demo:steep', { flow: { drop_off: 3 } }),
        fluid('demo:water'),
        fluid('demo:lava', { behaves_like: 'lava' }),
        fluid('demo:edge', { flow: { drop_off: 2, slope_distance: 3 } }),
      ]);
      expect(withCode(problems, 'fluid-flow-range')).toEqual([
        ['demo:short', '/flow/slope_distance', 'warning'],
        ['demo:lava_far', '/flow/slope_distance', 'warning'],
        ['demo:steep', '/flow/drop_off', 'warning'],
      ]);
      const message = problems.find((problem) => problem.elementId === 'demo:short')?.message;
      expect(message).toContain('only spreads 1 block');
    });
  });

  describe('fluid-texture-missing', () => {
    it('reports each missing still, flowing and bucket picture, never the overlay', async () => {
      const problems = await validate([
        element('msm:fluid', 'demo:bare', { format: 1 } as never),
        fluid('demo:half', { textures: { still: 'minecraft:block/water_still' } }),
        element('msm:fluid', 'demo:molten', {
          format: 1,
          behaves_like: 'lava',
          textures: { still: 'minecraft:block/lava_still', flowing: 'minecraft:block/lava_flow' },
        } as never),
        fluid('demo:full'),
      ]);
      expect(withCode(problems, 'fluid-texture-missing')).toEqual([
        ['demo:bare', '/textures/still', 'warning'],
        ['demo:bare', '/textures/flowing', 'warning'],
        ['demo:bare', '/textures/bucket', 'warning'],
        ['demo:half', '/textures/flowing', 'warning'],
        ['demo:half', '/textures/bucket', 'warning'],
        ['demo:molten', '/textures/bucket', 'warning'],
      ]);
      const molten = problems.find(
        (problem) =>
          problem.elementId === 'demo:molten' && problem.code.endsWith('fluid-texture-missing'),
      );
      expect(molten?.message).toContain("vanilla lava's");
    });
  });

  describe('fluid-no-fog', () => {
    it('warns about a fluid that behaves like nothing on the one-fluid target only', async () => {
      const elements = [
        fluid('demo:mist', { behaves_like: 'none' }),
        fluid('demo:water', { behaves_like: 'water' }),
        fluid('demo:plain'),
        fluid('demo:lava', { behaves_like: 'lava' }),
      ];
      expect(withCode(await validate(elements, ONE), 'fluid-no-fog')).toEqual([
        ['demo:mist', '/behaves_like', 'warning'],
      ]);
      expect(withCode(await validate(elements, TWO), 'fluid-no-fog')).toEqual([]);
      const { registries } = await indexesFor(ONE);
      const { blocks: _blocks, ...withoutFacts } = ONE.target;
      const results = await Promise.all(
        (plugin.contributes.validators ?? []).map((validator) =>
          validator.validate({
            elements,
            target: withoutFacts as TargetFacts,
            registry: registries,
          }),
        ),
      );
      expect(withCode(results.flat(), 'fluid-no-fog')).toEqual([]);
    });
  });

  describe('fluid-unknown-event', () => {
    const glow = { actions: [{ type: 'apply_effect', effect: 'minecraft:glowing', duration: 40 }] };
    it('reports on_entity_inside and trigger_event naming an event the fluid does not declare', async () => {
      const elements = [
        fluid('demo:good', { on_entity_inside: 'glow', events: { glow } }),
        fluid('demo:missing', { on_entity_inside: 'glow' }),
        fluid('demo:other', { on_entity_inside: 'glow', events: { shine: glow } }),
        fluid('demo:chain', {
          on_entity_inside: 'start',
          events: { start: { actions: [{ type: 'trigger_event', event: 'gone' }] } },
        }),
        fluid('demo:plain'),
      ];
      for (const bundle of [TWO, ONE]) {
        expect(withCode(await validate(elements, bundle), 'fluid-unknown-event')).toEqual([
          ['demo:missing', '/on_entity_inside', 'error'],
          ['demo:other', '/on_entity_inside', 'error'],
          ['demo:chain', '/events/start/actions/0/event', 'error'],
        ]);
      }
    });

    it("reports a bottle's on_drink naming an event the fluid does not declare", async () => {
      const problems = await validate([
        fluid('demo:good', { bottle: { on_drink: 'glow' }, events: { glow } }),
        fluid('demo:bad', { bottle: { on_drink: 'glow' } }),
      ]);
      expect(withCode(problems, 'fluid-unknown-event')).toEqual([
        ['demo:bad', '/bottle/on_drink', 'error'],
      ]);
    });

    it('leaves blocks to the shared unknown-event check', async () => {
      const problems = await validate([
        block('demo:lamp', { components: { 'msm:on_step': { event: 'nope' } } }),
      ]);
      expect(withCode(problems, 'fluid-unknown-event')).toEqual([]);
      expect(withCode(problems, 'unknown-event')).toEqual([
        ['demo:lamp', '/components/msm:on_step/event', 'error'],
      ]);
    });
  });

  describe('mixing', () => {
    it('reports empty, self, repeated and liquid-making rules', async () => {
      const elements = [
        fluid('demo:acid', {
          mixing: [
            { with: 'lava', source: 'minecraft:obsidian' },
            { with: 'water' },
            { with: 'demo:acid', flowing: 'minecraft:stone' },
            { with: 'lava', flowing: 'minecraft:cobblestone' },
            { with: 'demo:slime', source: 'water', flowing: 'demo:slime' },
          ],
        }),
        fluid('demo:slime'),
        fluid('demo:magma', {
          behaves_like: 'lava',
          mixing: [
            { with: 'water', source: 'minecraft:obsidian', flowing: 'minecraft:cobblestone' },
            { with: 'demo:slime', source: 'minecraft:slime_block' },
          ],
        }),
      ];
      for (const bundle of [TWO, ONE]) {
        const problems = await validate(elements, bundle);
        expect(withCode(problems, 'fluid-mixing-empty')).toEqual([
          ['demo:acid', '/mixing/1', 'error'],
        ]);
        expect(withCode(problems, 'fluid-mixing-self')).toEqual([
          ['demo:acid', '/mixing/2/with', 'error'],
        ]);
        expect(withCode(problems, 'fluid-mixing-duplicate')).toEqual([
          ['demo:acid', '/mixing/3/with', 'warning'],
        ]);
        expect(withCode(problems, 'fluid-mixing-liquid-result')).toEqual([
          ['demo:acid', '/mixing/4/source', 'warning'],
          ['demo:acid', '/mixing/4/flowing', 'warning'],
        ]);
      }
    });

    it('treats the flowing id as the fluid itself on the two-fluid target only', async () => {
      const elements = [
        fluid('demo:goo', { mixing: [{ with: 'demo:flowing_goo', source: 'minecraft:stone' }] }),
      ];
      expect(withCode(await validate(elements, TWO), 'fluid-mixing-self')).toEqual([
        ['demo:goo', '/mixing/0/with', 'error'],
      ]);
      expect(withCode(await validate(elements, ONE), 'fluid-mixing-self')).toEqual([]);
    });
  });
});
