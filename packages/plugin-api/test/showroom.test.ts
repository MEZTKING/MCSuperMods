import { describe, expect, expectTypeOf, it } from 'vitest';
import {
  type BundleContext,
  type ContentBundle,
  definePlugin,
  type ExampleProject,
  type GameRuleFacts,
  type RedstoneFacts,
  type RedstonePartFamily,
  type RedstonePhaseName,
  type ShowroomEntry,
  type ShowroomGroupName,
  type ShowroomStep,
  type TargetFacts,
} from '../src/index';

/**
 * Plugin API 1.35.0 (ADR 0138; plan brief B901): `ExampleProject.showroom` (a contraption of the
 * Redstone showroom), `TargetFacts.redstone` and `GameRuleFacts.defaults`. Additive: an example
 * or target written for 1.34.0 still fits.
 */

const lamp = (context: BundleContext): ContentBundle => ({
  elements: [
    {
      id: `${context.namespace}:lever_and_lamp`,
      kind: 'minecraft:structure_template',
      data: {
        size: [2, 1, 1],
        palette: [
          { Name: 'minecraft:lever', Properties: { face: 'floor', facing: 'north' } },
          { Name: 'minecraft:redstone_lamp' },
        ],
        blocks: [
          { pos: [0, 0, 0], state: 0 },
          { pos: [1, 0, 0], state: 1 },
        ],
      },
    },
  ],
  assets: [],
});

const showroom: ShowroomEntry = {
  group: 'basics',
  sentence: 'A lever is on or off; the lamp beside it lights at once and goes out a moment later.',
  parts: [
    {
      pos: [0, 0, 0],
      name: 'Lever',
      explanation: 'This lever gives a signal of 15 while it is on.',
    },
    {
      pos: [1, 0, 0],
      name: 'Lamp',
      explanation: 'This lamp goes out 4 ticks after the signal goes.',
    },
  ],
  steps: [
    { do: 'use', pos: [0, 0, 0] },
    { do: 'wait', ticks: 20 },
    { do: 'use', pos: [0, 0, 0] },
  ],
  expect: [
    { tick: 0, pos: [1, 0, 0], state: { lit: 'true' } },
    { tick: 23, pos: [1, 0, 0], state: { lit: 'false' } },
  ],
  startsAt: { eye: [0.5, 2.5, -3], yaw: 0, pitch: 30 },
};

describe('the Redstone showroom field (1.35.0)', () => {
  it('makes an example a contraption, and leaves other examples as they were', () => {
    const contraption: ExampleProject = {
      id: 'redstone_lever_and_lamp',
      title: 'Lever and lamp',
      description: 'A lever lights a lamp.',
      kind: 'minecraft:structure_template',
      category: 'Redstone',
      requiresKinds: ['minecraft:structure_template'],
      build: lamp,
      showroom,
    };
    const plain: ExampleProject = {
      id: 'plain',
      title: 'Plain',
      description: 'No showroom.',
      kind: 'minecraft:structure_template',
      category: 'Structures',
      requiresKinds: ['minecraft:structure_template'],
      build: lamp,
    };
    const plugin = definePlugin({
      id: 'test.showroom',
      apiVersion: '^1.0.0',
      contributes: { examples: [contraption, plain] },
    });
    expect(plugin.contributes.examples?.map((example) => example.showroom?.group)).toEqual([
      'basics',
      undefined,
    ]);
    expectTypeOf<ExampleProject['showroom']>().toEqualTypeOf<ShowroomEntry | undefined>();
    // Plain data: an entry survives a structured clone (the plugin worker's hand-over).
    expect(structuredClone(showroom)).toEqual(showroom);
  });

  it('names the seven groups and the step kinds', () => {
    const groups: ShowroomGroupName[] = [
      'basics',
      'timing',
      'logic',
      'movement',
      'items',
      'sound_light',
      'map_parts',
    ];
    expect(groups).toHaveLength(7);
    const steps: ShowroomStep[] = [
      { do: 'use', pos: [0, 0, 0] },
      { do: 'step_on', pos: [0, 0, 0] },
      { do: 'step_off' },
      { do: 'wait', ticks: 10 },
      { do: 'set_time', time: 18000 },
    ];
    expect(steps.map((step) => step.do)).toEqual([
      'use',
      'step_on',
      'step_off',
      'wait',
      'set_time',
    ]);
    // @ts-expect-error: a wait needs its ticks.
    const wrong: ShowroomStep = { do: 'wait' };
    expect(wrong).toBeDefined();
    // @ts-expect-error: groups are the seven names only.
    const group: ShowroomGroupName = 'redstone';
    expect(group).toBeDefined();
    // `expect` and `startsAt` are optional.
    const bare: ShowroomEntry = { group: 'timing', sentence: 'A clock.', parts: [], steps: [] };
    expect(bare.expect).toBeUndefined();
  });
});

describe('redstone facts and game rule defaults (1.35.0)', () => {
  it('are optional on a target', () => {
    expectTypeOf<TargetFacts['redstone']>().toEqualTypeOf<RedstoneFacts | undefined>();
    expectTypeOf<GameRuleFacts['defaults']>().toEqualTypeOf<
      Readonly<Record<string, boolean | number>> | undefined
    >();
    const rules: GameRuleFacts = {
      kinds: ['boolean', 'integer'],
      categories: ['misc'],
      vanillaNames: ['pvp', 'random_tick_speed'],
      defaults: { pvp: true, random_tick_speed: 3 },
    };
    expect(rules.defaults?.random_tick_speed).toBe(3);
  });

  it('name the tick phases and part families', () => {
    const phases: RedstonePhaseName[] = [
      'player_actions',
      'server_functions_tick',
      'world_time',
      'scheduled_block_ticks',
      'fluid_ticks',
      'random_ticks_and_chunks',
      'spawners',
      'block_events',
      'entities',
      'block_entities',
      'network',
    ];
    expect(phases).toHaveLength(11);
    const families: RedstonePartFamily[] = [
      'dust',
      'repeater',
      'comparator',
      'copper_golem_statue',
    ];
    expect(families).toHaveLength(4);
    // @ts-expect-error: phases are the eleven names only.
    const phase: RedstonePhaseName = 'redstone';
    expect(phase).toBeDefined();
    expectTypeOf<RedstoneFacts['timing']['repeater'][1]>().toEqualTypeOf<number>();
    expectTypeOf<RedstoneFacts['parts']['dust']['properties']>().toEqualTypeOf<
      Readonly<Record<string, readonly string[]>>
    >();
  });
});
