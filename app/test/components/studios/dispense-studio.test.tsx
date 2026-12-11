// @vitest-environment happy-dom
/// <reference types="node" />
/**
 * Dispense behaviours in the app (ADR 0149 D4; B1212): the Studio's steps in words with their
 * settings, each edit one undo step; the Item Studio's **When a dispenser uses it** on a target
 * with the facts and its words on one without; the live view following an edit in the same render
 * (its time measured); the model's choices, items and outcomes.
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
import blocksItemsPlugin from '@msm/plugin-blocks-items';
import datapackPlugin from '@msm/plugin-datapack';
import { builtInTargets, type TargetBundle } from '@msm/targets';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useEffect, useReducer } from 'react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { hasLiveView, LIVE_VIEWS } from '../../../src/renderer/src/liveviews/registry';
import DispenseLiveView from '../../../src/renderer/src/studios/dispense/DispenseLiveView';
import {
  behaviourChoices,
  dataOf,
  itemsUsing,
  outcomes,
  sampleItem,
  stepsOf,
  stepsWords,
} from '../../../src/renderer/src/studios/dispense/dispense-model';
import { ElementForm } from '../../../src/renderer/src/studios/ElementForm';
import { DISCOVERED_STUDIOS } from '../../../src/renderer/src/studios/studio-registry';
import type { SchemaContextState } from '../../../src/renderer/src/studios/use-schema-context';
import { element } from '../fixtures';
import { schemaIndexFor } from '../forms/schemas';
import { LAZY_CHUNK_TIMEOUT_MS, PRELOAD_TIMEOUT_MS, preloadChunks } from '../lazy-chunks';
import { schemaState } from './blocks-items/harness';

/** The newest target with dispense behaviours, and one without (if any). */
const withFacts = builtInTargets.find(
  (bundle) => bundle.target.items?.dispenseBehaviours !== undefined,
) as TargetBundle;
const without = builtInTargets.find(
  (bundle) => bundle.target.items?.dispenseBehaviours === undefined,
);

const KIND = 'minecraft:dispense_behavior';
const kinds: ElementKind[] = [
  ...(datapackPlugin.contributes.elementKinds ?? []),
  ...(blocksItemsPlugin.contributes.elementKinds ?? []),
];
const kindOf = (id: string): ElementKind => {
  const kind = kinds.find((entry) => entry.id === id);
  if (kind === undefined) throw new Error(`No kind ${id}.`);
  return kind;
};

const projectOf = (target: TargetBundle, ...elements: Element[]): Project => ({
  formatVersion: 1,
  name: 'Demo',
  targets: [target.target.id],
  plugins: [],
  settings: {},
  namespaces: [{ name: 'demo', elements, assets: [] }],
});

function Harness(props: { stack: CommandStack; id: ResourceLocation; schema: SchemaContextState }) {
  const { stack, id, schema } = props;
  const [, rerender] = useReducer((count: number) => count + 1, 0);
  useEffect(() => stack.subscribe(() => rerender()), [stack]);
  const subject = stack.state.namespaces[0]?.elements.find((entry) => entry.id === id);
  if (subject === undefined) return null;
  return (
    <ElementForm
      project={stack.state}
      element={subject}
      kind={kindOf(subject.kind)}
      problems={[]}
      schema={schema}
      onChange={(pointer, value, options) =>
        stack.execute(commands.setElementValue(id, pointer, value, options ?? {}))
      }
      focusPointer={null}
      onFocused={vi.fn()}
    />
  );
}

async function open(
  target: TargetBundle,
  subject: Element,
  testId: string,
  others: Element[] = [],
) {
  const stack = new CommandStack(projectOf(target, subject, ...others));
  const schema = schemaState(target, await schemaIndexFor(target));
  render(<Harness stack={stack} id={subject.id} schema={schema} />);
  await screen.findByTestId(testId, {}, { timeout: LAZY_CHUNK_TIMEOUT_MS });
  const data = (): Json =>
    stack.state.namespaces[0]?.elements.find((entry) => entry.id === subject.id)?.data ?? null;
  return { stack, data };
}

beforeAll(async () => {
  await preloadChunks(
    () => import('../../../src/renderer/src/studios/dispense/DispenseStudio'),
    () => import('../../../src/renderer/src/studios/dispense/ItemDispenseSection'),
    () => import('../../../src/renderer/src/studios/dispense/DispenseLiveView'),
  );
  // Each target's schema index is built once (`schemaIndexFor` keeps it), and both Studios are
  // opened once, so their `lazy` parts have resolved: left to the first test of each, the index's
  // build and each first reveal (held about 300 ms by React's fallback throttle) fell inside
  // those tests on a loaded machine (ADR 0150 F11).
  await Promise.all(builtInTargets.map((target) => schemaIndexFor(target)));
  await open(
    withFacts,
    behaviour('demo:warm', [{ type: 'minecraft:drop_item' }]),
    'dispense-studio',
  );
  cleanup();
  await open(withFacts, item('demo:warm'), 'item-dispense');
  cleanup();
}, PRELOAD_TIMEOUT_MS);
afterEach(() => {
  cleanup();
});

const behaviour = (id: string, data: Json): Element => element(id as ResourceLocation, KIND, data);
const item = (id: string, passthrough?: Json): Element =>
  element(id as ResourceLocation, 'msm:item', {
    format: 1,
    model: 'minecraft:item/stick',
    ...(passthrough === undefined ? {} : { components: { 'msm:components': passthrough } }),
  });

describe('the dispense model', () => {
  it('reads and writes the steps, and says them in words', () => {
    const steps = stepsOf([{ type: 'minecraft:fill_bucket' }, { type: 'drop_item' }]);
    expect(steps.map((step) => step.type)).toEqual(['fill_bucket', 'drop_item']);
    expect(dataOf(steps)).toEqual([
      { type: 'minecraft:fill_bucket' },
      { type: 'minecraft:drop_item' },
    ]);
    expect(stepsWords(steps)).toBe('Scoops up the water or lava in front, or else drops the item.');
    expect(sampleItem(steps)).toBe('minecraft:bucket');
  });

  it('offers the project behaviours first, then vanilla’s without the dropper’s', () => {
    const project = projectOf(
      withFacts,
      behaviour('demo:shoot', [{ type: 'minecraft:shoot_projectile' }]),
    );
    const choices = behaviourChoices(project, withFacts.target.items?.dispenseBehaviours);
    expect(choices[0]).toMatchObject({ id: 'demo:shoot', own: true });
    expect(choices.map((choice) => choice.id)).toContain('minecraft:filled_bucket');
    expect(choices.map((choice) => choice.id)).not.toContain('minecraft:dropper');
    expect(choices.every((choice) => !/[a-z]+_[a-z]+/.test(choice.words))).toBe(true);
  });

  it('finds the items that name a behaviour', () => {
    const project = projectOf(
      withFacts,
      item('demo:gun', { 'minecraft:dispense_behavior': 'demo:shoot' }),
      item('demo:plain'),
    );
    expect(itemsUsing(project, 'demo:shoot', 'minecraft:dispense_behavior')).toEqual(['demo:gun']);
  });

  it('works out each situation as Try it plays it', () => {
    const rows = outcomes(
      stepsOf([{ type: 'fill_bucket' }, { type: 'drop_item' }]),
      'minecraft:bucket',
    );
    const by = Object.fromEntries(rows.map((row) => [row.situation.key, row]));
    expect(by.water).toMatchObject({ step: 0, played: true });
    expect(by.air).toMatchObject({ step: 1, played: true });
    const bone = outcomes(stepsOf([{ type: 'grow_plant' }]), 'minecraft:bone_meal');
    expect(bone.every((row) => row.played === false)).toBe(true);
  });
});

describe('the dispense behaviour Studio', () => {
  it('is discovered for the kind and has a live view', () => {
    expect(DISCOVERED_STUDIOS.find((entry) => entry.kindId === KIND)?.common).toEqual([
      'dispense-steps',
      'dispense-users',
    ]);
    expect(hasLiveView(KIND)).toBe(true);
    expect(Object.hasOwn(LIVE_VIEWS, KIND)).toBe(true);
  });

  it('edits the steps in words, each change one undo step', async () => {
    const { stack, data } = await open(
      withFacts,
      behaviour('demo:bucketer', [
        { type: 'minecraft:fill_bucket' },
        { type: 'minecraft:drop_item' },
      ]),
      'dispense-studio',
      [item('demo:pail', { 'minecraft:dispense_behavior': 'demo:bucketer' })],
    );
    expect(screen.getByTestId('dispense-steps-words').textContent).toBe(
      'Scoops up the water or lava in front, or else drops the item.',
    );
    expect(screen.getByTestId('dispense-users-list').textContent).toContain('pail');
    fireEvent.click(screen.getByTestId('dispense-step-1-up'));
    expect(data()).toEqual([{ type: 'minecraft:drop_item' }, { type: 'minecraft:fill_bucket' }]);
    act(() => stack.undo());
    expect(data()).toEqual([{ type: 'minecraft:fill_bucket' }, { type: 'minecraft:drop_item' }]);
    fireEvent.change(
      screen.getByTestId('dispense-step-0-type').querySelector('select') ??
        screen.getByTestId('dispense-step-0-type'),
      {
        target: { value: 'shoot_projectile' },
      },
    );
    expect((data() as Json[])[0]).toMatchObject({ type: 'minecraft:shoot_projectile', power: 1.1 });
    expect(screen.getByTestId('dispense-step-0-power')).toBeTruthy();
    fireEvent.click(screen.getByTestId('dispense-add-step'));
    expect(data()).toHaveLength(3);
    fireEvent.click(screen.getByTestId('dispense-step-2-remove'));
    expect(data()).toHaveLength(2);
    // A step Try it does not play says so.
    fireEvent.change(
      screen.getByTestId('dispense-step-1-type').querySelector('select') ??
        screen.getByTestId('dispense-step-1-type'),
      {
        target: { value: 'grow_plant' },
      },
    );
    expect(screen.getByTestId('dispense-step-1-said').textContent).toContain('only in Minecraft');
  });

  it.skipIf(without === undefined)(
    'says in words on a target without them that it is left out',
    async () => {
      await open(
        without as TargetBundle,
        behaviour('demo:x', [{ type: 'minecraft:drop_item' }]),
        'element-form-newer-only',
      );
      expect(screen.getByTestId('element-form-newer-only').textContent).toContain(
        `Minecraft ${without?.target.mcVersion} does not have this`,
      );
      expect(screen.queryByRole('alert')).toBeNull();
    },
  );
});

describe('When a dispenser uses it', () => {
  it('names a behaviour through msm:components', async () => {
    const { data } = await open(withFacts, item('demo:gun'), 'item-dispense', [
      behaviour('demo:shoot', [{ type: 'minecraft:shoot_projectile' }]),
    ]);
    const select =
      screen.getByTestId('item-dispense-behaviour').querySelector('select') ??
      screen.getByTestId('item-dispense-behaviour');
    fireEvent.change(select, { target: { value: 'demo:shoot' } });
    expect((data() as { components: Json }).components).toEqual({
      'msm:components': { 'minecraft:dispense_behavior': 'demo:shoot' },
    });
    fireEvent.change(select, { target: { value: '' } });
    expect((data() as { components?: Json }).components).toEqual({});
  });

  it.skipIf(without === undefined)('is only words on a target without them', async () => {
    await open(
      without as TargetBundle,
      item('demo:gun', { 'minecraft:dispense_behavior': 'minecraft:boat' }),
      'item-dispense',
    );
    expect(screen.getByTestId('item-dispense-not-in-version').textContent).toContain(
      'has no dispense behaviours',
    );
    expect(screen.queryByTestId('item-dispense-behaviour')).toBeNull();
    expect(screen.getByTestId('item-dispense-remove')).toBeTruthy();
  });
});

describe('the live view', () => {
  const props = (subject: Element, project: Project) => ({
    project,
    element: subject,
    vanilla: { read: vi.fn() } as never,
    vanillaAssets: null,
    preferences: {} as never,
    onPreferences: vi.fn(),
    onSetup: vi.fn(),
  });

  it('follows an edit in the same render, and measures how long it takes', () => {
    const first = behaviour('demo:b', [
      { type: 'minecraft:fill_bucket' },
      { type: 'minecraft:drop_item' },
    ]);
    const project = projectOf(withFacts, first);
    const view = render(<DispenseLiveView {...props(first, project)} />);
    expect(screen.getByTestId('dispense-live-water').textContent).toContain('Scoops up');
    const next = { ...first, data: [{ type: 'minecraft:ignite' }] };
    // The fastest of three edits, as processor time (`process.cpuUsage`): the edit's work. Its
    // wall time also counts waiting for a free processor on a loaded machine (ADR 0150 F11), which
    // is the machine's and not the view's; it is reported beside it.
    const work: number[] = [];
    const wall: number[] = [];
    for (let run = 0; run < 3; run += 1) {
      if (run > 0) view.rerender(<DispenseLiveView {...props(first, project)} />);
      const started = performance.now();
      const used = process.cpuUsage();
      view.rerender(<DispenseLiveView {...props(next, projectOf(withFacts, next))} />);
      const spent = process.cpuUsage(used);
      wall.push(performance.now() - started);
      work.push((spent.user + spent.system) / 1000);
    }
    const took = Math.min(...work);
    expect(screen.getByTestId('dispense-live-air').textContent).toContain('Sets fire');
    expect(screen.getByTestId('dispense-live-tnt').textContent).toContain('Sets fire');
    // One frame at 60 Hz; the measured times go into the report.
    console.info(
      `dispense live view rerender: ${took.toFixed(2)} ms of processor time (wall ${Math.min(...wall).toFixed(2)} ms)`,
    );
    expect(took).toBeLessThan(16.7);
  });
});
