/**
 * A story played through in Try it (B742, K30): the lowering of `msm:story` by the real games
 * plugin, granted from the player's actions (talking to a person's interaction, a kill by hand,
 * a step given by its function), each step with its own guard: in order they are granted, out of
 * order not; a hidden step is absent from the tab until done.
 */
import type { Target } from '@msm/plugin-api';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  type LocalSourceTarget,
  LocalWorldSource,
  PLAYER,
  type SimFiles,
  shownInTab,
  type TabNode,
} from '../../src/index.js';
import { element, lowerGames } from '../games/lower-games.js';
import { targetsWith, targetsWithout } from '../targets-with.js';

const STORY = element('msm:story', 'demo:tale', {
  name: 'The tale',
  tab: { title: 'The tale', description: 'A short one.', icon: 'minecraft:bell' },
  start: 'command',
  people: [
    { id: 'anna', name: 'Anna', look: 'villager', at: [4, 64, 4], lines: ['Hello.'] },
    { id: 'post', name: 'The post', look: 'none', at: [0, 64, 8], lines: ['East.'] },
  ],
  steps: [
    { id: 'talk', title: 'Talk to Anna', when: { type: 'talks_to', person: 'anna' } },
    { id: 'ring', title: 'Ring the bell', after: 'talk', hidden: true, when: { type: 'given' } },
    {
      id: 'beat',
      title: 'Beat two pillagers',
      after: 'ring',
      when: { type: 'defeats', entity_type: 'minecraft:pillager', count: 2 },
      does: [{ type: 'say', lines: ['Well done.'] }],
    },
    {
      id: 'sign',
      title: 'Read the sign',
      after: 'beat',
      when: { type: 'talks_to', person: 'post' },
    },
  ],
  repeatable: true,
});

const ROOT = 'demo:msm_games/story/tale/root';
const step = (id: string): string => `demo:msm_games/story/tale/step/${id}`;

let targets: readonly Target[] = [];
const filesByTarget = new Map<string, SimFiles>();

beforeAll(async () => {
  // B1375c: a story lowers by the target's data forms (an older target leaves them out).
  targets = await targetsWith((target) => target.dataForms);
  for (const target of targets) filesByTarget.set(target.id, await lowerGames([STORY], target));
}, 60_000);

function play(target: Target) {
  const files = filesByTarget.get(target.id) as SimFiles;
  const source = new LocalWorldSource({
    files,
    target: target as unknown as LocalSourceTarget,
    seed: 1,
    logLimit: 100_000,
  });
  source.tick();
  const state = source.functions.state;
  const advancements = source.functions.projectAdvancements();
  const done = (): Set<string> =>
    new Set(
      advancements.filter((one) => state.advancementDone('Player', one)).map((one) => one.id),
    );
  const personThing = (person: string): number => {
    const tag = `demo.story.tale.${person}`;
    for (const thing of state.games.things.values()) {
      const tags = thing.data.Tags;
      if (thing.type === 'minecraft:interaction' && Array.isArray(tags) && tags.includes(tag)) {
        return thing.id;
      }
    }
    throw new Error(`No interaction for ${person}`);
  };
  const tabNodes = (): TabNode[] => {
    const hidden = (id: string): boolean => {
      const path = `data/${id.replace(':', '/advancement/')}.json`;
      const text = files.get(path);
      const json = JSON.parse(typeof text === 'string' ? text : '{}') as {
        display?: { hidden?: boolean };
      };
      return json.display?.hidden === true;
    };
    return advancements
      .filter((one) => one.id === ROOT || one.id.startsWith('demo:msm_games/story/tale/step/'))
      .map((one) => ({ id: one.id, parent: one.parent, hidden: hidden(one.id) }));
  };
  /** Uses a person's interaction as you: the story's steps granted. */
  const talk = (thing: number): string[] => {
    const granted = source.useThing(thing);
    if (granted === false) throw new Error('No such thing');
    return granted.filter((id) => id.includes('/step/'));
  };
  return { source, done, personThing, tabNodes, talk };
}

describe.each([0, 1])('a story played through in Try it (target %i)', (index) => {
  it('grants three steps in order, not out of order; the hidden step shows once done', () => {
    const target = targets[index] as Target;
    const { source, done, personThing, tabNodes, talk } = play(target);
    // Nothing before the start: no tab.
    expect(shownInTab(tabNodes(), done()).size).toBe(0);
    expect(source.chat('/function demo:msm_games/story/tale/start').result).toBe('ran');
    expect(done().has(ROOT)).toBe(true);
    // The people stand there: an interaction each, in front of Anna's villager.
    const anna = personThing('anna');
    const post = personThing('post');
    // Out of order: the sign before the guard is beaten is not granted.
    expect(talk(post)).toEqual([]);
    expect(done().has(step('sign'))).toBe(false);
    // Out of order: a kill before the bell rings counts for nothing.
    source.storyCriteria.killed(PLAYER, 'minecraft:pillager');
    expect(done().has(step('beat'))).toBe(false);
    // The hidden step is absent from the tab before it is done; its parent shows.
    expect([...shownInTab(tabNodes(), done())].sort()).toEqual([ROOT, step('talk')].sort());
    // In order: talk, ring, beat.
    expect(talk(anna)).toEqual([step('talk')]);
    expect(done().has(step('talk'))).toBe(true);
    expect(shownInTab(tabNodes(), done()).has(step('ring'))).toBe(false);
    source.chat('/execute as @a run function demo:msm_games/story/tale/step/ring/give');
    expect(done().has(step('ring'))).toBe(true);
    expect(shownInTab(tabNodes(), done()).has(step('ring'))).toBe(true);
    source.storyCriteria.killed(PLAYER, 'minecraft:pillager');
    expect(done().has(step('beat'))).toBe(false);
    source.storyCriteria.killed(PLAYER, 'minecraft:zombie');
    source.storyCriteria.killed(PLAYER, 'minecraft:pillager');
    expect(done().has(step('beat'))).toBe(true);
    expect(source.lines.map((line) => line.text)).toContain('Well done.');
    // And the last step now.
    expect(talk(post)).toEqual([step('sign')]);
    // Start again: everything revoked, then started anew.
    source.chat('/function demo:msm_games/story/tale/restart');
    expect([...done()]).toEqual([ROOT]);
  });
});

describe('each player their own story', () => {
  it('a practice player talking to Anna is granted only once their story started', () => {
    const { source, personThing } = play(targets[0] as Target);
    source.chat('/function demo:msm_games/story/tale/start');
    source.practice.add('Alex', { at: { pos: [4.5, 64, 5.5] } });
    const anna = personThing('anna');
    const granted = (): readonly string[] => {
      const out = source.useThing(anna, 'Alex');
      return out === false ? [] : out.filter((id) => id.includes('/step/'));
    };
    expect(granted()).toEqual([]);
    source.chat('/execute as Alex run function demo:msm_games/story/tale/start');
    expect(granted()).toEqual([step('talk')]);
    expect(source.useThing(999)).toBe(false);
  });
});

describe('what the advancements screen shows (K30)', () => {
  const nodes: TabNode[] = [
    { id: 'root', parent: undefined, hidden: false },
    { id: 'a', parent: 'root', hidden: false },
    { id: 'b', parent: 'a', hidden: false },
    { id: 'c', parent: 'b', hidden: true },
    { id: 'd', parent: 'c', hidden: false },
    { id: 'e', parent: 'd', hidden: false },
  ];
  it('shows a step once it, its parent or its grandparent is done; hidden ones, and what is below them, once done', () => {
    expect([...shownInTab(nodes, new Set())]).toEqual([]);
    expect([...shownInTab(nodes, new Set(['root']))]).toEqual(['root', 'a', 'b']);
    expect([...shownInTab(nodes, new Set(['root', 'a', 'b']))]).toEqual(['root', 'a', 'b']);
    expect([...shownInTab(nodes, new Set(['root', 'a', 'b', 'c']))]).toEqual([
      'root',
      'a',
      'b',
      'c',
      'd',
      'e',
    ]);
  });
});

describe('a target without data forms (B1375c)', () => {
  it('refuses to lower a story, in words', async () => {
    // Every built-in target has them since B1398, so a made-up one: the first stripped of them.
    const [first] = await targetsWith((one) => one.dataForms);
    if (first === undefined) throw new Error('No built-in target');
    const { dataForms: _dataForms, ...madeUp } = first;
    const without = [...(await targetsWithout((one) => one.dataForms)), madeUp];
    for (const target of without) {
      await expect(lowerGames([STORY], target), target.id).rejects.toThrow(/has no data form "/);
    }
  });
});
