// @vitest-environment happy-dom
/// <reference types="node" />
/**
 * B742 (ADR 0132 D4): the Story Studio through `ElementForm` over a command stack. The chart draws
 * each step with its sentence, an arrow for "after" and hidden steps dashed, with the step the
 * headless play-through is at lit; an edit moves the lit step; What the player sees shows the
 * tab as K30 says the screen gets it and the person's lines in the dialog view; Play from here
 * asks Try it to start the story with the steps before granted (and those lines grant them in
 * the simulation); the default view is in plain words; with every More options open each field
 * of the story's schema has a place (walked over the real mcdoc).
 */
import {
  CommandStack,
  commands,
  type Element,
  type Json,
  type Project,
  type ResourceLocation,
} from '@msm/core';
import type { ElementKind } from '@msm/plugin-api';
import gamesPlugin from '@msm/plugin-games';
import type { SchemaNode } from '@msm/schemas';
import { LocalWorldSource } from '@msm/sim';
import { builtInTargets } from '@msm/targets';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useEffect, useReducer } from 'react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ElementForm } from '../../../../../src/renderer/src/studios/ElementForm';
import { lowerRoundFiles } from '../../../../../src/renderer/src/studios/games/game-sections/round-play';
import { storyElements } from '../../../../../src/renderer/src/studios/games/story/story-play';
import type { SchemaContextState } from '../../../../../src/renderer/src/studios/use-schema-context';
import { useTryItStore } from '../../../../../src/renderer/src/tryit/tryit-store';
import { element } from '../../../fixtures';
import { schemaIndex } from '../../../forms/schemas';
import { LAZY_CHUNK_TIMEOUT_MS, PRELOAD_TIMEOUT_MS, preloadChunks } from '../../../lazy-chunks';
import { expectPlain } from '../../../plain-sweep';
import { schemaState } from '../../blocks-items/harness';

const bundle = builtInTargets[0] as (typeof builtInTargets)[number];
let schema: SchemaContextState;
let storySchema: SchemaNode;
beforeAll(async () => {
  const index = await schemaIndex();
  schema = schemaState(bundle, index);
  storySchema = index.resolve('::msm::games::Story');
  await preloadChunks(() => import('../../../../../src/renderer/src/studios/games/StoryStudio'));
}, PRELOAD_TIMEOUT_MS);
beforeEach(() => {
  window.localStorage.clear();
  useTryItStore.setState({ open: false, playRequest: null });
});
afterEach(() => {
  cleanup();
  window.msmMoreOptionsOpen = true;
});

const KIND = (gamesPlugin.contributes.elementKinds ?? []).find(
  (entry) => entry.id === 'msm:story',
) as ElementKind;
const projectOf = (...elements: Element[]): Project => ({
  formatVersion: 1,
  name: 'Demo',
  targets: [],
  plugins: [],
  settings: {},
  namespaces: [{ name: 'demo', elements, assets: [] }],
});

function Harness(props: { stack: CommandStack; id: ResourceLocation }) {
  const [, rerender] = useReducer((count: number) => count + 1, 0);
  useEffect(() => props.stack.subscribe(() => rerender()), [props.stack]);
  const subject = props.stack.state.namespaces[0]?.elements.find((entry) => entry.id === props.id);
  if (subject === undefined) return null;
  return (
    <ElementForm
      project={props.stack.state}
      element={subject}
      kind={KIND}
      problems={[]}
      schema={schema}
      onChange={(pointer, value, options) =>
        props.stack.execute(commands.setElementValue(props.id, pointer, value, options ?? {}))
      }
      focusPointer={null}
      onFocused={vi.fn()}
    />
  );
}

const STORY_ID = 'demo:lost_key' as ResourceLocation;

function renderStory(data: Json, extra: Element[] = []) {
  const story = element(STORY_ID, 'msm:story', data);
  const stack = new CommandStack(projectOf(story, ...extra));
  render(<Harness stack={stack} id={story.id} />);
  const read = () =>
    stack.state.namespaces[0]?.elements.find((entry) => entry.id === story.id)?.data as {
      [key: string]: Json;
    };
  return { stack, data: read };
}

const find = (testId: string) =>
  screen.findByTestId(testId, {}, { timeout: LAZY_CHUNK_TIMEOUT_MS });

const step = (id: string, title: string, rest: { [key: string]: Json }): Json => ({
  id,
  title,
  description: '',
  hidden: false,
  when: { type: 'given' },
  does: [],
  toast: true,
  announce: false,
  ...rest,
});

/** Talk to Anna, then ring the bell (hidden), then beat two zombies. */
const LOST_KEY = {
  name: 'The lost key',
  tab: {
    title: 'The lost key',
    description: 'Anna lost her key.',
    icon: 'minecraft:tripwire_hook',
  },
  start: 'command',
  people: [
    {
      id: 'anna',
      name: 'Anna',
      look: 'villager',
      at: [4, 64, 4],
      lines: ['I lost my key.', 'Can you find it?'],
    },
  ],
  steps: [
    step('talk', 'Talk to Anna', {
      when: { type: 'talks_to', person: 'anna' },
      does: [{ type: 'say', lines: ['Anna points east.'] }],
    }),
    step('ring', 'Ring the bell', { after: 'talk', hidden: true }),
    step('beat', 'Beat the zombies', {
      after: 'ring',
      when: { type: 'defeats', entity_type: 'minecraft:zombie', count: 2 },
    }),
  ],
  repeatable: false,
};

/** Every field of the schema somewhere: every when and every does. */
const FULL = {
  name: 'Everything',
  tab: {
    title: 'Everything',
    description: 'All of it.',
    icon: 'minecraft:bell',
    background: 'minecraft:gui/advancements/backgrounds/stone',
  },
  start: 'command',
  people: [
    { id: 'anna', name: 'Anna', look: 'villager', at: [0, 64, 0], lines: ['Hi.'] },
    {
      id: 'guard',
      name: 'Guard',
      look: 'mob',
      mob: 'minecraft:pillager',
      at: [2, 64, 0],
      lines: ['Halt.'],
    },
  ],
  steps: [
    step('a', 'Talk', {
      when: { type: 'talks_to', person: 'anna' },
      does: [
        { type: 'say', lines: ['One.'] },
        { type: 'dialog', dialog: 'demo:thanks' },
        { type: 'give', kit: 'demo:kit' },
        { type: 'give', item: 'minecraft:bread', count: 2 },
      ],
    }),
    step('b', 'Go', {
      after: 'a',
      when: { type: 'enters_area', area: 'demo:tower' },
      does: [
        { type: 'teleport', at: [1, 70, 1] },
        { type: 'start_timer', timer: 'demo:clock' },
        { type: 'place_building', structure: 'demo:hut', at: [5, 64, 5] },
      ],
    }),
    step('c', 'Find', {
      after: 'b',
      when: { type: 'has_item', item: 'minecraft:emerald', custom_data: '{k:1b}' },
      does: [
        { type: 'run_function', function: 'demo:end' },
        { type: 'experience', amount: 5 },
        { type: 'loot', loot_table: 'minecraft:chests/simple_dungeon' },
      ],
    }),
    step('d', 'Beat', {
      after: 'c',
      when: { type: 'defeats', entity_type: 'minecraft:zombie', count: 3 },
    }),
    step('e', 'Wait', { after: 'd', when: { type: 'finishes_step', step: 'c' } }),
    step('f', 'Given', { after: 'e' }),
  ],
  repeatable: true,
};

const stepMark = (id: string) =>
  screen
    .getAllByTestId('story-chart-step')
    .find((node) => node.dataset.step === id)
    ?.getAttribute('data-mark');

/** Waits until the play-through has lit a step. */
async function litStep(): Promise<string | undefined> {
  let lit: string | undefined;
  await waitFor(
    () => {
      lit = screen.getAllByTestId('story-chart-step').find((node) => node.dataset.mark === 'lit')
        ?.dataset.step;
      expect(lit).toBeDefined();
    },
    { timeout: LAZY_CHUNK_TIMEOUT_MS },
  );
  return lit;
}

describe('the Story Studio', () => {
  it('draws the chart: sentences, arrows for after, hidden steps dashed, the first step lit', async () => {
    renderStory(structuredClone(LOST_KEY));
    await find('story-studio');
    for (const section of [
      'story-chart',
      'story-player-view',
      'story-start',
      'story-people',
      'story-steps',
    ]) {
      expect(screen.getByTestId(section)).toBeTruthy();
    }
    const boxes = screen.getAllByTestId('story-chart-step');
    expect(boxes.map((node) => node.dataset.step)).toEqual(['talk', 'ring', 'beat']);
    expect(boxes.map((node) => node.textContent)).toEqual([
      'Talk to AnnaTalk to Anna',
      'Ring the bell (hidden until done)Given by a function, a Rules step or a button',
      'Beat the zombiesDefeat 2 zombies',
    ]);
    expect(boxes.map((node) => node.dataset.hidden)).toEqual(['false', 'true', 'false']);
    expect(boxes[1]?.className).toContain('border-dashed');
    expect(
      screen
        .getAllByTestId('story-chart-arrow')
        .map((node) => `${node.dataset.from}>${node.dataset.to}`),
    ).toEqual(['talk>ring', 'ring>beat']);
    expect(await litStep()).toBe('talk');
    expect(screen.getByTestId('story-play-status').textContent).toBe(
      'Playing “Talk to Anna”: done.',
    );
  });

  it('shows what the player sees: the tab by K30 and Anna’s lines in the dialog view', async () => {
    renderStory(structuredClone(LOST_KEY));
    await find('story-studio');
    await litStep();
    const shown = () =>
      screen
        .getAllByTestId('story-tab-step')
        .map((node) => `${node.textContent}:${node.dataset.done}`);
    // After talking: the root and Talk done; the hidden bell not shown, nor the step below it.
    expect(shown()).toEqual(['The lost key:true', 'Talk to Anna:true']);
    expect((await find('story-lines-dialog')).textContent).toContain('I lost my key.');
    expect(screen.getByTestId('story-lines-chat').textContent).toContain('Anna points east.');
    // The next picture: the bell rung, shown now that it is done, and the step after it.
    fireEvent.click(screen.getByTestId('story-play-next'));
    expect(stepMark('ring')).toBe('lit');
    expect(stepMark('talk')).toBe('done');
    expect(shown()).toEqual([
      'The lost key:true',
      'Talk to Anna:true',
      'Ring the bell:true',
      'Beat the zombies:false',
    ]);
    fireEvent.click(screen.getByTestId('story-play-next'));
    expect(stepMark('beat')).toBe('lit');
  });

  it('follows an edit: the lit step moves when another step becomes the first', async () => {
    const { stack } = renderStory(structuredClone(LOST_KEY));
    await find('story-studio');
    expect(await litStep()).toBe('talk');
    // Ring the bell first, then talk to Anna.
    fireEvent.change(screen.getByTestId('story-step-1-after'), { target: { value: '' } });
    fireEvent.change(screen.getByTestId('story-step-0-after'), { target: { value: 'ring' } });
    await waitFor(() => expect(stepMark('ring')).toBe('lit'), { timeout: LAZY_CHUNK_TIMEOUT_MS });
    expect(screen.getAllByTestId('story-chart-step').map((node) => node.dataset.step)).toEqual([
      'ring',
      'talk',
      'beat',
    ]);
    act(() => {
      stack.undo();
      stack.undo();
    });
    await waitFor(() => expect(stepMark('talk')).toBe('lit'), { timeout: LAZY_CHUNK_TIMEOUT_MS });
  });

  it('marks a step that cannot be finished here, and a ring of steps', async () => {
    const data = structuredClone(LOST_KEY);
    (data.steps[0] as { [key: string]: Json }).when = { type: 'talks_to', person: 'nobody' };
    (data.steps[2] as { [key: string]: Json }).after = 'beat';
    renderStory(data);
    await find('story-studio');
    await waitFor(() => expect(stepMark('talk')).toBe('stuck'), { timeout: LAZY_CHUNK_TIMEOUT_MS });
    expect(screen.getByTestId('story-play-status').textContent).toBe(
      'Stops at “Talk to Anna”: The person to talk to is not there.',
    );
    expect(screen.getByTestId('story-chart-cycle').textContent).toContain('“Beat the zombies”');
  });

  it('edits people and steps in plain words', async () => {
    const { data } = renderStory(structuredClone(LOST_KEY));
    await find('story-studio');
    fireEvent.change(screen.getByTestId('story-person-0-lines'), {
      target: { value: 'Hello.\nBye.' },
    });
    expect((data().people as { [key: string]: Json }[])[0]?.lines).toEqual(['Hello.', 'Bye.']);
    fireEvent.click(screen.getByTestId('story-person-add'));
    expect((data().people as { [key: string]: Json }[])[1]?.id).toBe('person');
    fireEvent.change(screen.getByTestId('story-step-2-when'), { target: { value: 'has_item' } });
    expect((data().steps as { [key: string]: Json }[])[2]?.when).toEqual({
      type: 'has_item',
      item: 'minecraft:emerald',
    });
    expect(screen.getByTestId('story-step-2-sentence').textContent).toBe('Have an emerald');
    fireEvent.click(screen.getByTestId('story-step-1-does-add'));
    expect((data().steps as { [key: string]: Json }[])[1]?.does).toEqual([
      { type: 'say', lines: ['Well done!'] },
    ]);
    fireEvent.click(screen.getByTestId('story-step-add'));
    const steps = data().steps as { [key: string]: Json }[];
    expect(steps.length).toBe(4);
    expect(steps[3]?.after).toBe('beat');
    fireEvent.click(screen.getByTestId('story-step-1-hidden'));
    expect(steps[1]?.hidden).toBe(true);
    expect((data().steps as { [key: string]: Json }[])[1]?.hidden).toBe(false);
  });

  it('Play from here opens Try it with the steps before granted', async () => {
    const story = element(STORY_ID, 'msm:story', structuredClone(LOST_KEY) as Json);
    renderStory(structuredClone(LOST_KEY));
    await find('story-studio');
    fireEvent.click(screen.getByTestId('story-step-2-play'));
    const state = useTryItStore.getState();
    expect(state.open).toBe(true);
    expect(state.playRequest).toEqual({
      kind: 'story',
      lines: [
        'function demo:msm_games/story/lost_key/start',
        'advancement grant @s only demo:msm_games/story/lost_key/step/talk',
        'advancement grant @s only demo:msm_games/story/lost_key/step/ring',
      ],
    });
    // The lines grant those steps in the simulation, and not the one played from.
    const target = bundle.target;
    const files = await lowerRoundFiles(storyElements(projectOf(story), story), target);
    const sim = new Map(
      files.map((file) => [
        file.path,
        file.contents instanceof Uint8Array ? file.contents : JSON.stringify(file.contents),
      ]),
    );
    const source = new LocalWorldSource({
      files: sim,
      target: target as never,
      seed: 1,
      logLimit: 1000,
    });
    source.tick();
    for (const line of state.playRequest?.kind === 'story' ? state.playRequest.lines : []) {
      expect(source.functions.runLine(line, { quiet: true }).result).toBe('ran');
    }
    const done = source.functions
      .projectAdvancements()
      .filter((one) => source.functions.state.advancementDone('Player', one))
      .map((one) => one.id.slice(one.id.lastIndexOf('/') + 1));
    expect(done.sort()).toEqual(['ring', 'root', 'talk']);
    source.dispose();
  });

  it('is in plain words with More options closed', async () => {
    window.msmMoreOptionsOpen = false;
    renderStory(structuredClone(LOST_KEY));
    await find('story-studio');
    await litStep();
    expectPlain(screen.getByTestId('story-studio'));
  });

  it('with every More options open, each field of the story schema is reachable', async () => {
    window.msmMoreOptionsOpen = true;
    renderStory(structuredClone(FULL));
    const studio = await find('story-studio');
    const fields = new Set(
      [...studio.querySelectorAll<HTMLElement>('[data-field]')].flatMap((node) =>
        (node.dataset.field ?? '').split(' '),
      ),
    );
    const paths = schemaFieldPaths(storySchema, '');
    expect(paths).toContain('steps[].when.custom_data');
    expect(paths).toContain('steps[].does[].loot_table');
    const missing = paths.filter(
      (path) =>
        ![...fields].some(
          (field) => path === field || path.startsWith(`${field}.`) || path.startsWith(`${field}[`),
        ),
    );
    expect(missing).toEqual([]);
  });
});

/**
 * The schema's field paths as the Studio's `data-field` names them (`steps[].when.area`): a
 * struct's fields, a list's items, and a spread's dispatched structs (each `when` and `does`).
 */
function schemaFieldPaths(node: SchemaNode, prefix: string, depth = 0): string[] {
  if (depth > 10) return [prefix];
  if (node.kind === 'reference') return schemaFieldPaths(node.resolve(), prefix, depth + 1);
  const join = (key: string) => (prefix === '' ? key : `${prefix}.${key}`);
  if (node.kind === 'struct') {
    const out = node.fields
      .filter((field) => field.key !== '*')
      .flatMap((field) => schemaFieldPaths(field.type, join(field.key), depth + 1));
    for (const spread of node.spreads) {
      const inner = spread.kind === 'reference' ? spread.resolve() : spread;
      if (inner.kind === 'dispatcher') {
        for (const key of inner.keys()) {
          const member = inner.dispatch(key);
          if (member !== undefined) out.push(...schemaFieldPaths(member, prefix, depth + 1));
        }
      } else out.push(...schemaFieldPaths(inner, prefix, depth + 1));
    }
    return [...new Set(out)];
  }
  if (node.kind === 'list') {
    const item = node.item.kind === 'reference' ? node.item.resolve() : node.item;
    if (item.kind === 'struct') return schemaFieldPaths(item, `${prefix}[]`, depth + 1);
  }
  return [prefix];
}
