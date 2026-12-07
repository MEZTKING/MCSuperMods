/**
 * The validators of the client batch (ADR 0142 D2 to D5, D8, D9; B1009): screens and machines
 * with more slots, recipes with several inputs and results, displays, a fluid's own fog, item
 * emitters and the portal overlay, run through every validator of the plugin as the app runs
 * them, plus the vanilla pack notes `screen-needs-jar` and `display-needs-jar`.
 */
import type { Element, Problem, TargetFacts } from '@msm/plugin-api';
import { builtInTargets, type TargetBundle } from '@msm/targets';
import { describe, expect, it } from 'vitest';
import plugin, {
  BLOCK_TYPE_PROBLEM_CODES,
  BLOCKS_ITEMS_PROBLEM_CODES,
  blockSlotCount,
  CONTAINER_PROBLEM_CODES,
  DISPLAY_NEEDS_JAR_CODE,
  DISPLAY_PROBLEM_CODES,
  displayNeedsJarProblems,
  EMITTER_PROBLEM_CODES,
  FLUID_FOG_PROBLEM_CODES,
  FLUID_MIXING_PROBLEM_CODES,
  FLUID_PROBLEM_CODES,
  lowerScreen,
  machineSlotRoles,
  PARTICLE_PROBLEM_CODES,
  PORTAL_OVERLAY_PROBLEM_CODES,
  PORTAL_PROBLEM_CODES,
  SCREEN_NEEDS_JAR_CODE,
  SCREEN_PROBLEM_CODES,
  screenKind,
  screenNeedsJarProblems,
} from '../src/index';
import { element, indexesFor } from './support';

const firstBundle = builtInTargets[0] as TargetBundle;

/** Runs every validator of the plugin, as the app does. */
async function validate(
  elements: Element[],
  options: { bundle?: TargetBundle; target?: TargetFacts } = {},
): Promise<Problem[]> {
  const bundle = options.bundle ?? firstBundle;
  const { registries } = await indexesFor(bundle);
  const target = options.target ?? bundle.target;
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
const block = (id: Id, data: Record<string, unknown> = {}): Element =>
  element('msm:block', id, { format: 1, model: 'minecraft:block/barrel', ...data } as never);
const container = (id: Id, fields: Record<string, unknown> = {}, data = {}): Element =>
  block(id, { components: { 'msm:container': fields }, ...data });
const machine = (id: Id, fields: Record<string, unknown> = {}, data = {}): Element =>
  block(id, { components: { 'msm:machine': fields }, ...data });
const screen = (id: Id, data: Record<string, unknown> = {}): Element =>
  element('msm:screen', id, {
    ...structuredClone(screenKind.defaultData as Record<string, unknown>),
    ...data,
  } as never);
const slot = (role: string, index: number, x: number, y: number) => ({ role, index, x, y });
/** A machine screen: inputs at 0 and 1 (two inputs), fuel at 2, outputs at 3 and 4. */
const machineScreen = (id: Id, extra: Record<string, unknown> = {}): Element =>
  screen(id, {
    slots: [
      slot('input', 0, 38, 17),
      slot('input', 1, 56, 17),
      slot('fuel', 2, 47, 53),
      slot('output', 3, 116, 35),
      slot('output', 4, 134, 35),
    ],
    ...extra,
  });
const twoByTwo = { slots: { inputs: 2, outputs: 2 } };
const codes = (problems: Problem[]): string[] =>
  [...new Set(problems.map((problem) => problem.code))].sort();

describe('client batch validators', () => {
  it('keeps its codes apart from every other list of the plugin', () => {
    const all = [
      ...SCREEN_PROBLEM_CODES,
      ...DISPLAY_PROBLEM_CODES,
      ...FLUID_FOG_PROBLEM_CODES,
      ...EMITTER_PROBLEM_CODES,
      ...PORTAL_OVERLAY_PROBLEM_CODES,
      ...BLOCKS_ITEMS_PROBLEM_CODES,
      ...BLOCK_TYPE_PROBLEM_CODES,
      ...CONTAINER_PROBLEM_CODES,
      ...FLUID_PROBLEM_CODES,
      ...FLUID_MIXING_PROBLEM_CODES,
      ...PARTICLE_PROBLEM_CODES,
      ...PORTAL_PROBLEM_CODES,
    ];
    expect(new Set(all).size).toBe(all.length);
    expect(SCREEN_PROBLEM_CODES).toHaveLength(13);
    expect(DISPLAY_PROBLEM_CODES).toHaveLength(9);
  });

  it('reports nothing for the default screen on a chest and a two-by-two machine', async () => {
    const problems = await validate([
      screen('demo:crate'),
      container('demo:crate_block', { rows: 3, screen: 'demo:crate' }),
      machineScreen('demo:press', {
        bars: [
          {
            source: 'progress',
            x: 79,
            y: 34,
            picture: 'minecraft:gui/sprites/container/furnace/burn_progress',
          },
          {
            source: 'fuel',
            x: 48,
            y: 37,
            picture: 'minecraft:gui/sprites/container/furnace/lit_progress',
          },
        ],
        labels: [{ text: 'Press', x: 8, y: 72 }],
      }),
      machine(
        'demo:press_block',
        { ...twoByTwo, screen: 'demo:press' },
        {
          recipes: [
            {
              ingredients: [
                { ingredient: 'minecraft:iron_ingot', count: 2 },
                { ingredient: 'minecraft:coal' },
              ],
              results: [{ item: 'minecraft:iron_block' }, { item: 'minecraft:flint', chance: 0.5 }],
            },
          ],
        },
      ),
    ]);
    expect(problems.filter((problem) => problem.severity !== 'info')).toEqual([]);
  });

  describe('screens (ADR 0142 D2, D3)', () => {
    it('screen-unknown and screen-on-holder on the block', async () => {
      const problems = await validate([
        container('demo:a', { rows: 3, screen: 'demo:missing' }),
        container('demo:b', { layout: 'none', size: 4, screen: 'demo:crate' }),
        screen('demo:crate'),
        container('demo:c', { screen: 'demo:crate' }),
      ]);
      expect(withCode(problems, 'screen-unknown')).toEqual([
        ['demo:a', '/components/msm:container/screen', 'error'],
      ]);
      expect(withCode(problems, 'screen-on-holder')).toEqual([
        ['demo:b', '/components/msm:container/screen', 'error'],
      ]);
    });

    it('machine-slots-need-screen: more than one input or output without a screen', async () => {
      const problems = await validate([
        machine('demo:a', { slots: { inputs: 2, outputs: 1 } }),
        machine('demo:b', { slots: { inputs: 1, outputs: 1 } }),
        machine('demo:c', { ...twoByTwo, screen: 'demo:press' }),
        machineScreen('demo:press'),
      ]);
      expect(withCode(problems, 'machine-slots-need-screen')).toEqual([
        ['demo:a', '/components/msm:machine/slots', 'error'],
      ]);
    });

    it('screen-outside: slots, bars, labels, the title and the inventory past the picture', async () => {
      const problems = await validate([
        screen('demo:small', {
          size: { width: 176, height: 100 },
          slots: [slot('storage', 0, 8, 18), slot('storage', 1, 170, 18)],
          bars: [{ source: 'progress', x: 180, y: 10, picture: 'minecraft:block/stone' }],
          labels: [{ text: 'Hi', x: 8, y: 120 }],
          title: { x: 200, y: 6 },
        }),
        container('demo:box', { rows: 1, screen: 'demo:small' }),
      ]);
      expect(withCode(problems, 'screen-outside')).toEqual([
        ['demo:small', '/slots/1', 'warning'],
        ['demo:small', '/bars/0', 'warning'],
        ['demo:small', '/labels/0', 'warning'],
        ['demo:small', '/title', 'warning'],
      ]);
      // The default inventory sits 82 above the bottom, so it fits any height; a placed one may not.
      const placed = await validate([
        screen('demo:placed', { player_inventory: { x: 30, y: 84 } }),
        screen('demo:hidden', {
          player_inventory: false,
          size: { width: 100, height: 100 },
          slots: [slot('storage', 0, 8, 8)],
        }),
        container('demo:a', { screen: 'demo:placed' }),
        container('demo:b', { screen: 'demo:hidden' }),
      ]);
      expect(withCode(placed, 'screen-outside')).toEqual([
        ['demo:placed', '/player_inventory', 'warning'],
      ]);
    });

    it('screen-outside skips the inventory without client facts', async () => {
      const { client: _client, ...target } = firstBundle.target;
      const problems = await validate(
        [
          screen('demo:placed', { player_inventory: { x: 30, y: 84 } }),
          container('demo:a', { screen: 'demo:placed' }),
        ],
        { target },
      );
      expect(withCode(problems, 'screen-outside')).toEqual([]);
    });

    it('screen-slot-duplicate: two slots on one index', async () => {
      const problems = await validate([
        screen('demo:twice', { slots: [slot('storage', 0, 8, 18), slot('storage', 0, 26, 18)] }),
        container('demo:a', { screen: 'demo:twice' }),
      ]);
      expect(withCode(problems, 'screen-slot-duplicate')).toEqual([
        ['demo:twice', '/slots/1/index', 'error'],
      ]);
    });

    it('screen-slot-past-block: once for each block it is past, none for a block it fits', async () => {
      const problems = await validate([
        screen('demo:wide', { slots: [slot('storage', 0, 8, 18), slot('storage', 5, 26, 18)] }),
        container('demo:hopper', { layout: 'hopper', screen: 'demo:wide' }),
        container('demo:hopper_2', { layout: 'hopper', screen: 'demo:wide' }),
        container('demo:chest', { rows: 1, screen: 'demo:wide' }),
      ]);
      const past = problems.filter((p) => p.code === 'blocks-items.screen-slot-past-block');
      expect(withCode(past, 'screen-slot-past-block')).toEqual([
        ['demo:wide', '/slots/1/index', 'error'],
        ['demo:wide', '/slots/1/index', 'error'],
      ]);
      expect(past.map((p) => p.message.includes('demo:hopper_2'))).toEqual([false, true]);
      expect(blockSlotCount({ components: { 'msm:container': { rows: 2, double: true } } })).toBe(
        36,
      );
    });

    it('screen-fuel-without-fuel: a fuel slot on a container and a fuel bar on an electric machine', async () => {
      const problems = await validate([
        screen('demo:crate', { slots: [slot('fuel', 0, 8, 18)] }),
        container('demo:a', { screen: 'demo:crate' }),
        screen('demo:electric', {
          slots: [slot('input', 0, 56, 17), slot('output', 1, 116, 35)],
          bars: [{ source: 'fuel', x: 56, y: 37, picture: 'minecraft:block/stone' }],
        }),
        machine('demo:b', {
          power: 'redstone',
          slots: { inputs: 1, outputs: 1 },
          screen: 'demo:electric',
        }),
      ]);
      expect(withCode(problems, 'screen-fuel-without-fuel')).toEqual([
        ['demo:crate', '/slots/0/role', 'error'],
        ['demo:electric', '/bars/0/source', 'error'],
      ]);
    });

    it('screen-output-on-container and screen-bar-on-container', async () => {
      const problems = await validate([
        screen('demo:crate', {
          slots: [slot('storage', 0, 8, 18), slot('output', 1, 26, 18)],
          bars: [{ source: 'progress', x: 79, y: 34, picture: 'minecraft:block/stone' }],
        }),
        container('demo:a', { screen: 'demo:crate' }),
      ]);
      expect(withCode(problems, 'screen-output-on-container')).toEqual([
        ['demo:crate', '/slots/1/role', 'error'],
      ]);
      expect(withCode(problems, 'screen-bar-on-container')).toEqual([
        ['demo:crate', '/bars/0', 'warning'],
      ]);
    });

    it('screen-slot-role-mismatch: roles by index, inputs then fuel then outputs', async () => {
      expect(machineSlotRoles({})).toEqual(['input', 'fuel', 'output']);
      expect(machineSlotRoles({ power: 'redstone', slots: { inputs: 2, outputs: 3 } })).toEqual([
        'input',
        'input',
        'output',
        'output',
        'output',
      ]);
      const problems = await validate([
        screen('demo:mixed', {
          slots: [slot('input', 0, 56, 17), slot('output', 1, 56, 53), slot('fuel', 2, 116, 35)],
        }),
        machine('demo:a', { screen: 'demo:mixed' }),
      ]);
      expect(withCode(problems, 'screen-slot-role-mismatch')).toEqual([
        ['demo:mixed', '/slots/1/role', 'warning'],
        ['demo:mixed', '/slots/2/role', 'warning'],
      ]);
    });

    it('screen-unused: a screen no block names', async () => {
      const problems = await validate([screen('demo:lonely')]);
      expect(withCode(problems, 'screen-unused')).toEqual([['demo:lonely', undefined, 'warning']]);
    });

    it('machine recipes against the slots: too many inputs, more results than outputs', async () => {
      const problems = await validate([
        machine(
          'demo:mill',
          {},
          {
            recipes: [
              {
                ingredients: [{ ingredient: 'minecraft:gravel' }, { ingredient: 'minecraft:sand' }],
                result: 'minecraft:flint',
              },
              {
                ingredient: 'minecraft:gravel',
                results: [{ item: 'minecraft:flint' }, { item: 'minecraft:sand', chance: 0.25 }],
              },
            ],
          },
        ),
      ]);
      expect(withCode(problems, 'machine-recipe-too-many-inputs')).toEqual([
        ['demo:mill', '/recipes/0/ingredients', 'error'],
      ]);
      expect(withCode(problems, 'machine-recipe-more-results-than-outputs')).toEqual([
        ['demo:mill', '/recipes/1/results', 'info'],
      ]);
    });

    it('checks the items of several inputs and results (machine-recipe-unknown-item)', async () => {
      const problems = await validate([
        machine('demo:mill', twoByTwo, {
          recipes: [
            {
              ingredients: [{ ingredient: 'demo:nothing' }, { ingredient: 'minecraft:sand' }],
              results: [{ item: 'minecraft:flint' }, { item: 'demo:nowhere' }],
            },
          ],
        }),
      ]);
      const unknown = problems.filter((problem) => problem.message.includes('demo:no'));
      expect(unknown.map((problem) => problem.path)).toEqual(
        expect.arrayContaining([
          expect.stringContaining('/recipes/0/ingredients/0'),
          expect.stringContaining('/recipes/0/results/1'),
        ]),
      );
    });

    it('lowers a screen to msm/ only, with its format', () => {
      const files = lowerScreen(screen('demo:gui/crate'));
      expect(files.map((file) => [file.path, file.layer])).toEqual([
        ['msm/demo/screen/gui/crate.json', 'msm'],
      ]);
      const contents = files[0]?.contents as { format: number; slots: unknown[] };
      expect(contents.format).toBe(1);
      expect(contents.slots).toHaveLength(27);
    });

    it('screen-needs-jar: one info per screen for the vanilla packs', () => {
      const notes = screenNeedsJarProblems([screen('demo:a'), block('demo:b'), screen('demo:c')]);
      expect(notes.map((note) => [note.code, note.elementId, note.severity])).toEqual([
        [SCREEN_NEEDS_JAR_CODE, 'demo:a', 'info'],
        [SCREEN_NEEDS_JAR_CODE, 'demo:c', 'info'],
      ]);
    });
  });

  describe('displays (ADR 0142 D4)', () => {
    const shelf = (id: Id, display: Record<string, unknown>, data: Record<string, unknown> = {}) =>
      block(id, {
        ...data,
        components: {
          'msm:container': { rows: 1 },
          ...(data.components as object | undefined),
          'msm:display': display,
        },
      });
    const geo = element('msm:geo_model', 'demo:jar', {} as never);
    const anims = element('msm:animation', 'demo:jar_anims', {
      animations: { 'animation.jar.open': {}, 'animation.jar.idle': {} },
    } as never);

    it('reports nothing for items of a container and a model with its animations', async () => {
      const problems = await validate([
        geo,
        anims,
        shelf('demo:shelf', {
          items: [{ slot: 0 }, { slot: 8 }],
          model: {
            geometry: 'demo:jar',
            animations: 'demo:jar_anims',
            play: { idle: 'animation.jar.idle', open: 'animation.jar.open' },
          },
        }),
      ]);
      expect(problems.filter((problem) => problem.code.includes('display'))).toEqual([]);
    });

    it('display-not-for-type: only the shaped block types', async () => {
      const problems = await validate([
        block('demo:slab', {
          type: 'slab',
          model: undefined,
          textures: { all: 'minecraft:block/stone' },
          components: { 'msm:display': { model: { geometry: 'demo:jar' } } },
        }),
        geo,
      ]);
      expect(withCode(problems, 'display-not-for-type')).toEqual([
        ['demo:slab', '/components/msm:display', 'error'],
      ]);
    });

    it('display-empty and display-items-need-slots', async () => {
      const problems = await validate([
        block('demo:empty', { components: { 'msm:display': {} } }),
        block('demo:bare', { components: { 'msm:display': { items: [{ slot: 0 }] } } }),
      ]);
      expect(withCode(problems, 'display-empty')).toEqual([
        ['demo:empty', '/components/msm:display', 'error'],
      ]);
      expect(withCode(problems, 'display-items-need-slots')).toEqual([
        ['demo:bare', '/components/msm:display/items', 'error'],
      ]);
    });

    it('display-slot-past-block and display-too-many-items', async () => {
      const ten = Array.from({ length: 10 }, (_unused, slot) => ({ slot }));
      const problems = await validate([
        shelf('demo:shelf', { items: [{ slot: 0 }, { slot: 9 }] }),
        shelf('demo:crowded', { items: ten }, { components: { 'msm:container': { rows: 2 } } }),
      ]);
      expect(withCode(problems, 'display-slot-past-block')).toEqual([
        ['demo:shelf', '/components/msm:display/items/1/slot', 'error'],
      ]);
      expect(withCode(problems, 'display-too-many-items')).toEqual([
        ['demo:crowded', '/components/msm:display/items', 'error'],
      ]);
    });

    it('display-unknown-model, display-unknown-animations and display-unknown-animation-name', async () => {
      const problems = await validate([
        anims,
        shelf('demo:a', { model: { geometry: 'demo:missing', animations: 'demo:gone' } }),
        shelf('demo:b', {
          model: {
            geometry: 'demo:missing',
            animations: 'demo:jar_anims',
            play: { idle: 'animation.jar.spin' },
          },
        }),
        shelf('demo:c', {
          model: { geometry: 'demo:missing', play: { idle: 'animation.jar.idle' } },
        }),
      ]);
      expect(withCode(problems, 'display-unknown-model')).toEqual([
        ['demo:a', '/components/msm:display/model/geometry', 'error'],
        ['demo:b', '/components/msm:display/model/geometry', 'error'],
        ['demo:c', '/components/msm:display/model/geometry', 'error'],
      ]);
      expect(withCode(problems, 'display-unknown-animations')).toEqual([
        ['demo:a', '/components/msm:display/model/animations', 'error'],
      ]);
      expect(withCode(problems, 'display-unknown-animation-name')).toEqual([
        ['demo:b', '/components/msm:display/model/play/idle', 'warning'],
        ['demo:c', '/components/msm:display/model/play/idle', 'warning'],
      ]);
    });

    it('display-state-unused: open without a container, lit without a machine', async () => {
      const problems = await validate([
        geo,
        anims,
        shelf('demo:shelf', {
          model: {
            geometry: 'demo:jar',
            animations: 'demo:jar_anims',
            play: { lit: 'animation.jar.idle' },
          },
        }),
        block('demo:statue', {
          components: {
            'msm:display': {
              model: {
                geometry: 'demo:jar',
                animations: 'demo:jar_anims',
                play: { open: 'animation.jar.open' },
              },
            },
          },
        }),
      ]);
      expect(withCode(problems, 'display-state-unused')).toEqual([
        ['demo:shelf', '/components/msm:display/model/play/lit', 'info'],
        ['demo:statue', '/components/msm:display/model/play/open', 'info'],
      ]);
    });

    it('display-needs-jar: one info per block with a display', () => {
      const notes = displayNeedsJarProblems([
        shelf('demo:shelf', { items: [{ slot: 0 }] }),
        block('demo:plain'),
      ]);
      expect(notes.map((note) => [note.code, note.elementId, note.severity])).toEqual([
        [DISPLAY_NEEDS_JAR_CODE, 'demo:shelf', 'info'],
      ]);
    });
  });

  describe('fluid fog (ADR 0142 D5)', () => {
    const fluid = (id: Id, data: Record<string, unknown> = {}): Element =>
      element('msm:fluid', id, {
        format: 1,
        textures: {
          still: 'minecraft:block/water_still',
          flowing: 'minecraft:block/water_flow',
          bucket: 'minecraft:item/water_bucket',
        },
        ...data,
      } as never);
    const oneFluid = builtInTargets.find(
      (bundle) => bundle.target.blocks?.fluidModel === 'one_fluid',
    ) as TargetBundle;

    it('fluid-fog-range: the start at or past the end', async () => {
      const problems = await validate([
        fluid('demo:murk', { fog: { colour: 3355443, start: 8, end: 4 } }),
        fluid('demo:clear', { fog: { colour: 3355443, start: 0, end: 24 } }),
      ]);
      expect(withCode(problems, 'fluid-fog-range')).toEqual([
        ['demo:murk', '/fog/start', 'warning'],
      ]);
    });

    it('a fog of its own quiets fluid-no-fog on a one-fluid target', async () => {
      const problems = await validate(
        [
          fluid('demo:plain', { behaves_like: 'none' }),
          fluid('demo:fogged', { behaves_like: 'none', fog: { colour: 0, start: 0, end: 8 } }),
        ],
        { bundle: oneFluid },
      );
      expect(withCode(problems, 'fluid-no-fog')).toEqual([
        ['demo:plain', '/behaves_like', 'warning'],
      ]);
    });
  });

  describe('item emitters (ADR 0142 D8)', () => {
    const item = (id: Id, components: Record<string, unknown>): Element =>
      element('msm:item', id, { format: 1, model: 'minecraft:item/stick', components } as never);

    it('emitter-when-ignored: a when on held particles and on a trail', async () => {
      const problems = await validate([
        item('demo:torch', {
          'msm:held_particles': {
            emitters: [
              { particle: 'minecraft:flame', rate: 1 },
              { particle: 'minecraft:smoke', rate: 0.5, when: 'moving' },
            ],
          },
        }),
        item('demo:dart', {
          'msm:throwable': { trail: { particle: 'minecraft:crit', rate: 2, when: 'always' } },
        }),
        item('demo:bomb', {
          'msm:throwable': { trail: { particle: 'minecraft:smoke', rate: 2, when: 'attacking' } },
        }),
      ]);
      expect(withCode(problems, 'emitter-when-ignored')).toEqual([
        ['demo:torch', '/components/msm:held_particles/emitters/1/when', 'info'],
        ['demo:bomb', '/components/msm:throwable/trail/when', 'info'],
      ]);
    });

    it('checks the particles of item emitters as spawn_particle', async () => {
      const problems = await validate([
        item('demo:wand', {
          'msm:held_particles': { emitters: [{ particle: 'minecraft:dust', rate: 1 }] },
        }),
      ]);
      expect(withCode(problems, 'particle-needs-options')).toEqual([
        ['demo:wand', '/components/msm:held_particles/emitters/0/particle', 'error'],
      ]);
    });
  });

  describe('portal overlay (ADR 0142 D9)', () => {
    const portal = (id: Id, overlay: unknown): Element =>
      element('msm:block', id, {
        format: 1,
        type: 'portal',
        frame: 'minecraft:crying_obsidian',
        destination: 'minecraft:the_nether',
        travel: { overlay },
      } as never);

    it('portal-overlay-empty: an object that shows nothing', async () => {
      const problems = await validate([
        portal('demo:a', {}),
        portal('demo:b', { wobble: false }),
        portal('demo:c', { tint: 16711680 }),
        portal('demo:d', { wobble: true }),
        portal('demo:e', false),
      ]);
      expect(withCode(problems, 'portal-overlay-empty')).toEqual([
        ['demo:a', '/travel/overlay', 'info'],
        ['demo:b', '/travel/overlay', 'info'],
      ]);
      expect(codes(problems).filter((code) => code.includes('overlay'))).toEqual([
        'blocks-items.portal-overlay-empty',
      ]);
    });
  });
});
