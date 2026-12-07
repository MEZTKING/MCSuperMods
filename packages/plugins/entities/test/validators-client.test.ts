/**
 * The client validators of ADR 0142 D6 to D8 (`validators-client.ts`; B1009): a case per code,
 * run through every validator of the plugin as the app runs them, and the vanilla pack note
 * `entities.client-needs-jar`.
 */
import type { Element, Problem, ResourceLocation, TargetFacts } from '@msm/plugin-api';
import { builtInTargets, type TargetBundle } from '@msm/targets';
import { describe, expect, it } from 'vitest';
import plugin, {
  ENTITIES_CLIENT_NEEDS_JAR_CODE,
  ENTITIES_CLIENT_PROBLEM_CODES,
  ENTITIES_MOB_PROBLEM_CODES,
  ENTITIES_PROBLEM_CODES,
  entitiesClientValidators,
  entityClientNeedsJarProblems,
} from '../src/index';
import { element, indexesFor } from './support';

const firstBundle = builtInTargets[0] as TargetBundle;

async function validate(elements: Element[], target?: TargetFacts): Promise<Problem[]> {
  const { registries } = await indexesFor(firstBundle);
  return (
    await Promise.all(
      (plugin.contributes.validators ?? []).map((validator) =>
        validator.validate({
          elements,
          target: target ?? firstBundle.target,
          registry: registries,
        }),
      ),
    )
  ).flat();
}

const withCode = (problems: Problem[], code: string): [string, string | undefined, string][] =>
  problems
    .filter((problem) => problem.code === `entities.${code}`)
    .map((problem) => [problem.elementId as string, problem.path, problem.severity]);

const MODEL = 'example:entity/knight';
const SMALL_MODEL = 'example:entity/squire';
const ANIMATIONS = 'example:entity/knight_animations';
const SMALL_ANIMATIONS = 'example:entity/squire_animations';
const TEXTURE = 'example:entity/knight';

const geo = (id: string, bones: string[]): Element =>
  element(
    'msm:geo_model',
    id as ResourceLocation,
    {
      format_version: '1.12.0',
      'minecraft:geometry': [
        {
          description: { identifier: 'geometry.x', texture_width: 64, texture_height: 64 },
          bones: bones.map((name) => ({ name })),
        },
      ],
    } as never,
  );
const animationSet = (id: string, animations: Record<string, unknown>): Element =>
  element(
    'msm:animation',
    id as ResourceLocation,
    {
      format_version: '1.8.0',
      animations,
    } as never,
  );

const REFS: Element[] = [
  geo(MODEL, ['body', 'head', 'right_arm', 'left_arm']),
  geo(SMALL_MODEL, ['body', 'head']),
  animationSet(ANIMATIONS, {
    idle: { loop: true, bones: { body: { rotation: [0, 0, 0] } } },
    walk: { loop: true, bones: { right_arm: { rotation: [10, 0, 0] } } },
  }),
  animationSet(SMALL_ANIMATIONS, {
    idle: { loop: true, bones: { body: { rotation: [0, 0, 0] } } },
  }),
];

/** A mob; `animated` merges into `msm:animated_model`, `components` into its components. */
function mob(
  id: string,
  components: Record<string, unknown> = {},
  animated: Record<string, unknown> = {},
): Element {
  return element(
    'msm:entity',
    id as ResourceLocation,
    {
      format: 1,
      category: 'monster',
      size: { width: 0.6, height: 1.9 },
      spawn_egg: false,
      components: {
        'msm:animated_model': {
          model: MODEL,
          animations: ANIMATIONS,
          texture: TEXTURE,
          idle: 'idle',
          walk: 'walk',
          ...animated,
        },
        ...components,
      },
    } as never,
  );
}

const variants = (...list: Record<string, unknown>[]) => ({
  'msm:variants': { variants: list.map((entry) => ({ texture: TEXTURE, ...entry })) },
});

describe('entities client validators (ADR 0142 D6 to D8)', () => {
  it('keeps its codes apart from the other lists and registers three validators', () => {
    const all = [
      ...ENTITIES_CLIENT_PROBLEM_CODES,
      ...ENTITIES_PROBLEM_CODES,
      ...ENTITIES_MOB_PROBLEM_CODES,
    ];
    expect(new Set(ENTITIES_CLIENT_PROBLEM_CODES).size).toBe(9);
    for (const code of ENTITIES_CLIENT_PROBLEM_CODES) {
      expect(ENTITIES_PROBLEM_CODES).not.toContain(code);
    }
    expect(all.length).toBeGreaterThan(9);
    expect(entitiesClientValidators.map((validator) => validator.id)).toEqual([
      'msm.entities.hands',
      'msm.entities.variant-models',
      'msm.entities.particles',
    ]);
  });

  it('reports nothing for a mob with hands, held items, particles and a variant of its own', async () => {
    const problems = await validate([
      ...REFS,
      mob(
        'example:knight',
        {
          'msm:held_items': { main_hand: { id: 'minecraft:iron_sword' }, drop_chance: 0.1 },
          'msm:particles': {
            emitters: [{ particle: 'minecraft:flame', rate: 0.5, when: 'moving' }],
            bone: 'head',
          },
          ...variants(
            { id: 'plain' },
            { id: 'big', scale: 1.5 },
            { id: 'twin', geometry: MODEL, animations: ANIMATIONS },
          ),
        },
        { hands: { right: 'right_arm', left: 'left_arm' } },
      ),
    ]);
    const client = problems.filter((problem) =>
      (ENTITIES_CLIENT_PROBLEM_CODES as readonly string[]).includes(problem.code),
    );
    expect(client).toEqual([]);
  });

  it('hand-bone-unknown: a hand bone missing from the model or a variant geometry', async () => {
    const problems = await validate([
      ...REFS,
      mob('example:a', {}, { hands: { right: 'right_claw' } }),
      mob(
        'example:b',
        variants({ id: 'small', geometry: SMALL_MODEL, animations: SMALL_ANIMATIONS }),
        {
          hands: { left: 'left_arm' },
        },
      ),
    ]);
    expect(withCode(problems, 'hand-bone-unknown')).toEqual([
      ['example:a', '/components/msm:animated_model/hands/right', 'warning'],
      ['example:b', '/components/msm:animated_model/hands/left', 'warning'],
    ]);
  });

  it('held-items-without-hands: items held with no hand bones', async () => {
    const problems = await validate([
      ...REFS,
      mob('example:a', { 'msm:held_items': { main_hand: { id: 'minecraft:bow' } } }),
      mob(
        'example:b',
        { 'msm:held_items': { main_hand: { id: 'minecraft:bow' } } },
        { hands: { right: 'right_arm' } },
      ),
    ]);
    expect(withCode(problems, 'held-items-without-hands')).toEqual([
      ['example:a', '/components/msm:held_items', 'warning'],
    ]);
  });

  it('variant-unknown-model and variant-unknown-animations', async () => {
    const problems = await validate([
      ...REFS,
      mob(
        'example:a',
        variants({
          id: 'ghost',
          geometry: 'example:entity/gone',
          animations: 'example:entity/none',
        }),
      ),
    ]);
    expect(withCode(problems, 'variant-unknown-model')).toEqual([
      ['example:a', '/components/msm:variants/variants/0/geometry', 'error'],
    ]);
    expect(withCode(problems, 'variant-unknown-animations')).toEqual([
      ['example:a', '/components/msm:variants/variants/0/animations', 'error'],
    ]);
  });

  it('variant-animation-missing: a named animation the variant set lacks, play_animation too', async () => {
    const knight = mob(
      'example:a',
      variants({ id: 'small', geometry: SMALL_MODEL, animations: SMALL_ANIMATIONS }),
    );
    const problems = await validate([
      ...REFS,
      knight,
      element(
        'msm:entity',
        'example:b' as ResourceLocation,
        {
          ...(mob('example:b', variants({ id: 'small', animations: ANIMATIONS })).data as object),
          events: { 'example:hi': { actions: [{ type: 'play_animation', animation: 'wave' }] } },
        } as never,
      ),
    ]);
    expect(withCode(problems, 'variant-animation-missing')).toEqual([
      ['example:a', '/components/msm:variants/variants/0/animations', 'warning'],
      ['example:b', '/components/msm:variants/variants/0/animations', 'warning'],
    ]);
    const message =
      problems.find(
        (problem) =>
          problem.elementId === 'example:a' &&
          problem.code === 'entities.variant-animation-missing',
      )?.message ?? '';
    expect(message).toContain('"walk"');
  });

  it('variant-bone-missing: bones the animations move that the variant geometry lacks', async () => {
    const problems = await validate([
      ...REFS,
      mob('example:a', variants({ id: 'small', geometry: SMALL_MODEL })),
    ]);
    expect(withCode(problems, 'variant-bone-missing')).toEqual([
      ['example:a', '/components/msm:variants/variants/0/geometry', 'warning'],
    ]);
    expect(withCode(problems, 'variant-animation-missing')).toEqual([]);
  });

  it('particles-bone-unknown: a particles bone missing from the model', async () => {
    const problems = await validate([
      ...REFS,
      mob('example:a', {
        'msm:particles': { emitters: [{ particle: 'minecraft:smoke', rate: 1 }], bone: 'tail' },
      }),
    ]);
    expect(withCode(problems, 'particles-bone-unknown')).toEqual([
      ['example:a', '/components/msm:particles/bone', 'warning'],
    ]);
  });

  it('emitter-needs-options and emitter-unknown-particle, skipped without particle facts', async () => {
    const elements = [
      ...REFS,
      element('msm:particle', 'example:spark' as ResourceLocation, {} as never),
      mob('example:a', {
        'msm:particles': {
          emitters: [
            { particle: 'minecraft:dust', rate: 1 },
            { particle: { type: 'example:nothing' }, rate: 1 },
            { particle: { type: 'example:spark' }, rate: 1 },
            { particle: { type: 'minecraft:dust', color: [1, 0, 0], scale: 1 }, rate: 1 },
          ],
        },
      }),
    ];
    const problems = await validate(elements);
    expect(withCode(problems, 'emitter-needs-options')).toEqual([
      ['example:a', '/components/msm:particles/emitters/0/particle', 'error'],
    ]);
    expect(withCode(problems, 'emitter-unknown-particle')).toEqual([
      ['example:a', '/components/msm:particles/emitters/1/particle/type', 'error'],
    ]);
    const { particles: _particles, ...bareTarget } = firstBundle.target;
    const bare = await validate(elements, bareTarget);
    expect(withCode(bare, 'emitter-needs-options')).toEqual([]);
    expect(withCode(bare, 'emitter-unknown-particle')).toEqual([]);
  });

  it('client-needs-jar: one info per mob with a client feature', () => {
    const notes = entityClientNeedsJarProblems([
      ...REFS,
      mob('example:plain'),
      mob('example:hands', {}, { hands: { right: 'right_arm' } }),
      mob('example:held', { 'msm:held_items': { main_hand: { id: 'minecraft:bow' } } }),
      mob('example:smoke', {
        'msm:particles': { emitters: [{ particle: 'minecraft:smoke', rate: 1 }] },
      }),
      mob('example:big', variants({ id: 'big', scale: 2 })),
      mob('example:coloured', variants({ id: 'red' })),
    ]);
    expect(notes.map((note) => [note.code, note.elementId, note.severity])).toEqual([
      [ENTITIES_CLIENT_NEEDS_JAR_CODE, 'example:hands', 'info'],
      [ENTITIES_CLIENT_NEEDS_JAR_CODE, 'example:held', 'info'],
      [ENTITIES_CLIENT_NEEDS_JAR_CODE, 'example:smoke', 'info'],
      [ENTITIES_CLIENT_NEEDS_JAR_CODE, 'example:big', 'info'],
    ]);
  });
});
