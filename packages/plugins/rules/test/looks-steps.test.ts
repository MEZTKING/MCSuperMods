/**
 * Rules for looks and block animations (ADR 0142 D12, B1008): the steps "Change how the mob
 * looks" (`set_variant`) and "Play the block's animation" (`play_block_animation`) and the
 * condition "The mob looks like" (`mob_variant`): their plain words, their format actions when
 * plain, the script otherwise, and the checks `rules.unknown-variant` and
 * `rules.no-display-model`.
 */
import type { Json, JsonObject } from '@msm/plugin-api';
import { builtInTargets } from '@msm/targets';
import { describe, expect, it } from 'vitest';
import { namesFromElements } from '../src/compile';
import { compileRuleBook } from '../src/index';
import { ruleSentence } from '../src/sentence';
import { book, PROJECT } from './support';

const [bundle] = builtInTargets;
const names = namesFromElements(PROJECT);

const compile = (rules: Json[]) => {
  if (bundle === undefined) throw new Error('no target');
  return compileRuleBook(book(rules), PROJECT, bundle.target);
};

const codes = (rules: Json[]): string[] => compile(rules).problems.map((problem) => problem.code);

const mobRule = (steps: Json[], conditions?: Json[], subject = 'demo:painted'): JsonObject => ({
  do: steps,
  key: 'looks',
  ...(conditions === undefined ? {} : { only_if: { conditions, match: 'all' } }),
  when: { subject, trigger: 'mob_used' },
});

const blockRule = (steps: Json[], subject = 'demo:grinder'): JsonObject => ({
  do: steps,
  key: 'spin',
  when: { subject, trigger: 'block_used' },
});

/** The actions of the subject's generated event, or undefined. */
function actionsOf(rules: Json[], subject: string): Json[] | undefined {
  const patch = compile(rules).patches.find(
    (entry) => entry.elementId === subject && entry.path.join('/') === 'events',
  );
  const events = patch?.value as Record<string, { actions: Json[] }> | undefined;
  return events === undefined ? undefined : Object.values(events)[0]?.actions;
}

describe('the looks steps in plain words', () => {
  it('reads each step and the condition', () => {
    expect(ruleSentence(mobRule([{ step: 'set_variant', variant: 'mossy' }]), names)).toBe(
      'When a player uses Painted Guard, change how the mob looks to the variant "mossy".',
    );
    expect(ruleSentence(mobRule([{ step: 'set_variant' }]), names)).toMatch(
      /change how the mob looks to a random variant\.$/,
    );
    expect(
      ruleSentence(
        mobRule([{ step: 'set_variant' }], [{ condition: 'mob_variant', variant: 'rusty' }]),
        names,
      ),
    ).toMatch(/if the mob looks like the variant "rusty", change how the mob looks/);
    expect(
      ruleSentence(
        mobRule(
          [{ step: 'set_variant' }],
          [{ condition: 'mob_variant', not: true, variant: 'rusty' }],
        ),
        names,
      ),
    ).toMatch(/if the mob does not look like the variant "rusty"/);
    expect(
      ruleSentence(blockRule([{ animation: 'open', step: 'play_block_animation' }]), names),
    ).toBe('When a player uses Grinder, play the block\'s animation "open" here.');
  });
});

describe('the looks steps lower', () => {
  it('to the format actions when plain', () => {
    expect(actionsOf([mobRule([{ step: 'set_variant' }])], 'demo:painted')).toEqual([
      { type: 'set_variant' },
    ]);
    expect(
      actionsOf([blockRule([{ animation: 'open', step: 'play_block_animation' }])], 'demo:grinder'),
    ).toEqual([{ animation: 'open', type: 'play_block_animation' }]);
  });

  it('to the script elsewhere', () => {
    const away = compile([
      blockRule([{ animation: 'open', step: 'play_block_animation', where: 'above_here' }]),
    ]);
    expect(away.problems).toEqual([]);
    expect(away.script?.join('\n')).toContain('world.playBlockAnimation(at, "open")');
    const later = compile([
      mobRule([
        { seconds: 1, step: 'wait' },
        { step: 'set_variant', variant: 'rusty' },
      ]),
    ]);
    expect(later.problems).toEqual([]);
    expect(later.script?.join('\n')).toContain('mob.setVariant("rusty");');
    const checked = compile([
      mobRule([{ step: 'set_variant' }], [{ condition: 'mob_variant', variant: 'mossy' }]),
    ]);
    expect(checked.script?.join('\n')).toContain('mob.variant === "mossy"');
  });
});

describe('the looks checks', () => {
  it('reports a variant the mob does not have', () => {
    expect(codes([mobRule([{ step: 'set_variant', variant: 'golden' }])])).toEqual([
      'rules.unknown-variant',
    ]);
    expect(
      codes([
        mobRule([{ step: 'set_variant' }], [{ condition: 'mob_variant', variant: 'golden' }]),
      ]),
    ).toEqual(['rules.unknown-variant']);
    const plain = compile([
      mobRule([{ step: 'set_variant', variant: 'mossy' }], undefined, 'demo:guard'),
    ]);
    expect(plain.problems.map((problem) => problem.code)).toEqual(['rules.unknown-variant']);
    expect(plain.problems[0]?.message).toContain('has no variants');
    expect(codes([mobRule([{ step: 'set_variant', variant: 'rusty' }])])).toEqual([]);
    // A random pick needs no variant id; a mob without variants then changes nothing.
    expect(codes([mobRule([{ step: 'set_variant' }], undefined, 'demo:guard')])).toEqual([]);
  });

  it('reports a block without a display model', () => {
    expect(
      codes([blockRule([{ animation: 'open', step: 'play_block_animation' }], 'demo:plain_block')]),
    ).toEqual(['rules.no-display-model']);
    // Another place is another block: the compiler cannot know it.
    expect(
      codes([
        blockRule(
          [{ animation: 'open', step: 'play_block_animation', where: 'above_here' }],
          'demo:plain_block',
        ),
      ]),
    ).toEqual([]);
    expect(
      codes([
        {
          do: [{ animation: 'open', step: 'play_block_animation' }],
          key: 'any',
          when: { trigger: 'any_block_broken' },
        },
      ]),
    ).toEqual([]);
  });

  it('needs the mob for the variant step and condition', () => {
    expect(
      codes([
        {
          do: [{ step: 'set_variant' }],
          key: 'joined',
          when: { trigger: 'player_joined' },
        },
      ]),
    ).toEqual(['rules.no-such-actor']);
  });
});
