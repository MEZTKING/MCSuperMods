/**
 * `games.story.*` (B742): each check on a hand-written story, and the three samples with the
 * pieces they name reporting only what they mean to.
 */
import type { Element, Json, Problem, TargetFacts } from '@msm/plugin-api';
import { describe, expect, it } from 'vitest';
import { STORY_PROBLEM_CODES, storyValidator } from '../../src/index';
import { readStory } from '../../src/lowering/story/model';
import { stepsInCycles } from '../../src/validators-story';
import { element } from '../pieces-support';
import { BELL, LOST_KEY, MATCH, STORY_PIECES } from './samples';

const run = async (...elements: Element[]): Promise<Problem[]> =>
  storyValidator.validate({
    elements,
    target: {} as TargetFacts,
    registry: { has: () => true, ids: () => [] },
  });

const codes = (problems: readonly Problem[]): string[] =>
  problems.map((problem) => `${problem.code} ${problem.path}`);

const story = (data: Record<string, Json>): Element =>
  element('msm:story', 'demo:s', {
    name: 'S',
    tab: { title: 'S', description: '', icon: 'minecraft:book' },
    start: 'command',
    repeatable: false,
    ...data,
  });

const step = (id: string, data: Record<string, Json>): Json => ({
  id,
  title: id,
  description: '',
  hidden: false,
  toast: true,
  announce: false,
  does: [],
  ...data,
});

describe('the story checks', () => {
  it('reports nothing for the three samples with their pieces but the branch and the signpost', async () => {
    const problems = await run(LOST_KEY, BELL, MATCH, ...STORY_PIECES);
    expect(codes(problems)).toEqual(['games.story.two-first-steps /steps']);
    expect(problems.every((problem) => problem.elementId === MATCH.id)).toBe(true);
  });

  it('reports areas, kits and timers the project lacks', async () => {
    const problems = await run(LOST_KEY);
    expect(codes(problems)).toEqual([
      'games.story.unknown-reference /steps/1/when/area',
      'games.story.unknown-reference /steps/1/does/1/timer',
      'games.story.unknown-reference /steps/2/does/0/kit',
    ]);
  });

  it('reports a step after a missing step, a ring, a missing person and duplicates', async () => {
    const problems = await run(
      story({
        people: [
          { id: 'a', name: 'A', look: 'mob', at: [0, 0, 0], lines: [] },
          { id: 'a', name: 'A2', look: 'none', at: [0, 0, 0], lines: [] },
        ],
        steps: [
          step('one', { when: { type: 'talks_to', person: 'b' } }),
          step('two', { after: 'nowhere', when: { type: 'given' } }),
          step('x', { after: 'y', when: { type: 'given' } }),
          step('y', { after: 'x', when: { type: 'finishes_step', step: 'zzz' } }),
          step('one', { after: 'one', when: { type: 'talks_to', person: 'a' } }),
        ],
      }),
    );
    expect(codes(problems)).toEqual([
      'games.story.mob-without-type /people/0/mob',
      'games.story.duplicate-id /people/1/id',
      'games.story.duplicate-id /steps/4/id',
      'games.story.unknown-person /steps/0/when/person',
      'games.story.unknown-step /steps/1/after',
      'games.story.cycle /steps/2/after',
      'games.story.cycle /steps/3/after',
      'games.story.unknown-step /steps/3/when/step',
    ]);
  });

  it('warns of a chat line in a game that keeps roles secret, and of a gift of nothing', async () => {
    const secret = element('msm:game', 'demo:murder', {
      type: 'custom',
      name: 'Murder',
      players: { min: 1, max: 8 },
      mechanics: [{ type: 'secret_roles' }],
    });
    const problems = await run(
      secret,
      story({
        steps: [step('one', { when: { type: 'given' }, announce: true, does: [{ type: 'give' }] })],
      }),
    );
    expect(codes(problems)).toEqual([
      'games.story.give-nothing /steps/0/does/0',
      'games.story.announce-in-secret /steps/0/announce',
    ]);
  });

  it('finds each ring of steps', () => {
    const model = readStory(
      story({
        steps: [
          step('a', { after: 'b', when: { type: 'given' } }),
          step('b', { after: 'a', when: { type: 'given' } }),
          step('c', { after: 'a', when: { type: 'given' } }),
          step('d', { after: 'd', when: { type: 'given' } }),
        ],
      }).data,
    );
    expect([...stepsInCycles(model)].sort()).toEqual(['a', 'b', 'd']);
  });

  it('lists every code it reports', () => {
    expect(STORY_PROBLEM_CODES).toHaveLength(10);
  });
});
