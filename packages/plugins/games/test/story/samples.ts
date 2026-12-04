/**
 * Three hand-written stories (B742) and the pieces they name: "The lost key" (talk, go, find,
 * beat, come back; every kind of `when` and `does`, a hidden step), "The bell" (a story started at
 * the first join, a mob that is a person, a step waiting for another) and "The match" (a story
 * started by the game's round, repeatable, a branch of two first steps).
 */
import type { Element, Json } from '@msm/plugin-api';
import { element } from '../pieces-support';

export interface StorySample {
  readonly name: string;
  readonly element: Element;
}

const step = (id: string, data: Record<string, Json>): Json => ({
  id,
  title: id.replaceAll('_', ' '),
  description: `Do ${id}.`,
  hidden: false,
  toast: true,
  announce: false,
  does: [],
  ...data,
});

/** The lost key: every `when` and `does`. */
export const LOST_KEY = element('msm:story', 'demo:lost_key', {
  name: 'The lost key',
  tab: {
    title: 'The lost key',
    description: 'Anna has lost her key.',
    icon: 'minecraft:tripwire_hook',
    background: 'minecraft:gui/advancements/backgrounds/stone',
  },
  start: 'command',
  people: [
    {
      id: 'anna',
      name: 'Anna',
      look: 'villager',
      at: [4, 64, 4],
      lines: ['I lost my key in the tower.', 'Can you find it?'],
    },
    { id: 'post', name: 'The signpost', look: 'none', at: [0, 64, 8], lines: ['Tower: east'] },
  ],
  steps: [
    step('talk_to_anna', {
      when: { type: 'talks_to', person: 'anna' },
      does: [{ type: 'say', lines: ['Anna points to the tower.'] }],
    }),
    step('climb_the_tower', {
      after: 'talk_to_anna',
      when: { type: 'enters_area', area: 'demo:tower' },
      does: [
        { type: 'teleport', at: [10, 80, 10] },
        { type: 'start_timer', timer: 'demo:clock' },
      ],
    }),
    step('find_the_key', {
      after: 'climb_the_tower',
      hidden: true,
      when: { type: 'has_item', item: 'minecraft:tripwire_hook', custom_data: '{lost_key:1b}' },
      does: [{ type: 'give', kit: 'demo:guard_kit' }],
    }),
    step('beat_the_guard', {
      after: 'find_the_key',
      when: { type: 'defeats', entity_type: 'minecraft:pillager', count: 3 },
      does: [
        { type: 'experience', amount: 50 },
        { type: 'loot', loot_table: 'minecraft:chests/simple_dungeon' },
        { type: 'place_building', structure: 'minecraft:igloo/top', at: [20, 64, 20] },
      ],
    }),
    step('back_to_anna', {
      after: 'beat_the_guard',
      when: { type: 'talks_to', person: 'anna' },
      does: [
        { type: 'dialog', dialog: 'demo:thanks' },
        { type: 'give', item: 'minecraft:emerald', count: 3 },
        { type: 'run_function', function: 'demo:story_end' },
      ],
    }),
    step('read_the_sign', {
      after: 'talk_to_anna',
      when: { type: 'talks_to', person: 'post' },
    }),
  ],
  repeatable: false,
});

/** The bell: started at the first join, a mob person, a step waiting for another. */
export const BELL = element('msm:story', 'demo:quests/bell', {
  name: 'The bell',
  tab: { title: 'The bell', description: 'Ring the bell.', icon: 'minecraft:bell' },
  start: 'first_join',
  people: [
    {
      id: 'ringer',
      name: 'The ringer',
      look: 'mob',
      mob: 'minecraft:pillager',
      at: [-3, 70, 2],
      lines: ['Ring it twice.'],
    },
  ],
  steps: [
    step('welcome', { when: { type: 'given' }, does: [{ type: 'say', lines: ['Welcome!'] }] }),
    step('meet_the_ringer', { after: 'welcome', when: { type: 'talks_to', person: 'ringer' } }),
    step('ring', { after: 'meet_the_ringer', when: { type: 'given' } }),
    step('done', {
      after: 'meet_the_ringer',
      when: { type: 'finishes_step', step: 'ring' },
      announce: true,
      does: [{ type: 'experience', amount: 10 }],
    }),
  ],
  repeatable: false,
});

/** The match: started by the game's round, repeatable, two first steps. */
export const MATCH = element('msm:story', 'demo:match', {
  name: 'The match',
  tab: { title: 'The match', description: 'Win the match.', icon: 'minecraft:iron_sword' },
  start: 'game_start',
  steps: [
    step('first_blood', { when: { type: 'defeats', entity_type: 'minecraft:zombie' } }),
    step('reach_the_hill', { when: { type: 'enters_area', area: 'demo:hill' } }),
    step('champion', {
      after: 'first_blood',
      when: { type: 'has_item', item: 'minecraft:golden_apple' },
      does: [{ type: 'give', item: 'minecraft:diamond' }],
    }),
  ],
  repeatable: true,
});

export const STORY_SAMPLES: readonly StorySample[] = [
  { name: 'lost_key', element: LOST_KEY },
  { name: 'bell', element: BELL },
  { name: 'match', element: MATCH },
];

/** The pieces the stories name. */
export const STORY_PIECES: readonly Element[] = [
  element('msm:area', 'demo:tower', { from: [8, 70, 8], to: [12, 90, 12] }),
  element('msm:area', 'demo:hill', { from: [-5, 60, -5], to: [5, 70, 5] }),
  element('msm:timer', 'demo:clock', { name: 'Clock', seconds: 60, show: 'boss_bar' }),
  element('msm:kit', 'demo:guard_kit', {
    name: 'Guard kit',
    items: [{ item: 'minecraft:iron_sword', count: 1 }],
  }),
  element('msm:game', 'demo:arena', {
    type: 'custom',
    name: 'Arena',
    players: { min: 1, max: 8 },
    mechanics: [],
  }),
];

/** Ids the stories name that the samples do not lower (the checker's `projectIds`). */
export const STORY_EXTRA_IDS: Readonly<Record<string, readonly string[]>> = {
  function: ['demo:story_end'],
  dialog: ['demo:thanks'],
};
