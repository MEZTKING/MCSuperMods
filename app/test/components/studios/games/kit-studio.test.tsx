// @vitest-environment happy-dom
/// <reference types="node" />
/**
 * B732 (ADR 0132 D3): the Kit Studio through `ElementForm` over a command stack: the kit drawn as
 * a player holds it follows each edit, each section edits its part, the default view is in plain
 * words with More options closed, and with every More options open each field of the kit's schema
 * has a place (walked over the real mcdoc).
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
import { builtInTargets } from '@msm/targets';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useEffect, useReducer } from 'react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ElementForm } from '../../../../src/renderer/src/studios/ElementForm';
import type { SchemaContextState } from '../../../../src/renderer/src/studios/use-schema-context';
import { element } from '../../fixtures';
import { schemaIndex } from '../../forms/schemas';
import { LAZY_CHUNK_TIMEOUT_MS, PRELOAD_TIMEOUT_MS, preloadChunks } from '../../lazy-chunks';
import { expectPlain } from '../../plain-sweep';
import { schemaState } from '../blocks-items/harness';

const bundle = builtInTargets[0] as (typeof builtInTargets)[number];
let schema: SchemaContextState;
let kitSchema: SchemaNode;
beforeAll(async () => {
  const index = await schemaIndex();
  schema = schemaState(bundle, index);
  kitSchema = index.resolve('::msm::games::Kit');
  await preloadChunks(() => import('../../../../src/renderer/src/studios/games/KitStudio'));
}, PRELOAD_TIMEOUT_MS);
beforeEach(() => {
  window.localStorage.clear();
});
afterEach(() => {
  cleanup();
  window.msmMoreOptionsOpen = true;
});

const KIND = (gamesPlugin.contributes.elementKinds ?? []).find(
  (entry) => entry.id === 'msm:kit',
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

function renderKit(data: Json) {
  const kit = element('demo:fighter' as ResourceLocation, 'msm:kit', data);
  const stack = new CommandStack(projectOf(kit));
  render(<Harness stack={stack} id={kit.id} />);
  const read = () =>
    stack.state.namespaces[0]?.elements.find((entry) => entry.id === kit.id)?.data as {
      [key: string]: Json;
    };
  return { stack, data: read };
}

const find = (testId: string) =>
  screen.findByTestId(testId, {}, { timeout: LAZY_CHUNK_TIMEOUT_MS });

const FIGHTER = {
  name: 'Fighter',
  clear_first: true,
  items: [
    { item: 'minecraft:iron_sword', count: 1, slot: 'hotbar.0' },
    { item: 'minecraft:bread', count: 16 },
  ],
  armour: { chest: { item: 'minecraft:iron_chestplate' } },
  off_hand: { item: 'minecraft:shield' },
  effects: [{ effect: 'minecraft:speed', seconds: 30 }],
};

const FULL = {
  name: 'Everything',
  clear_first: false,
  items: [
    {
      item: 'minecraft:iron_sword',
      count: 1,
      slot: 'hotbar.0',
      components: { 'minecraft:unbreakable': {} },
    },
  ],
  armour: {
    head: { item: 'minecraft:iron_helmet', count: 1, components: {} },
    chest: { item: 'minecraft:iron_chestplate', count: 1, components: {} },
    legs: { item: 'minecraft:iron_leggings', count: 1, components: {} },
    feet: { item: 'minecraft:iron_boots', count: 1, components: {} },
  },
  off_hand: { item: 'minecraft:totem_of_undying', count: 1, components: {} },
  effects: [{ effect: 'minecraft:speed', seconds: 30, amplifier: 1, hide_particles: true }],
};

const slotItem = (testId: string) => screen.getByTestId(testId).getAttribute('data-item');

describe('the Kit Studio', () => {
  it('draws the kit on a player: hotbar, armour and off hand', async () => {
    renderKit(structuredClone(FIGHTER));
    await find('kit-studio');
    for (const section of ['kit-live', 'kit-general', 'kit-items', 'kit-armour', 'kit-effects']) {
      expect(screen.getByTestId(section)).toBeTruthy();
    }
    expect(slotItem('kit-slot-hotbar-0')).toBe('minecraft:iron_sword');
    expect(slotItem('kit-slot-hotbar-1')).toBe('minecraft:bread');
    expect(screen.getByTestId('kit-slot-hotbar-1').getAttribute('data-count')).toBe('16');
    expect(slotItem('kit-slot-chest')).toBe('minecraft:iron_chestplate');
    expect(slotItem('kit-slot-head')).toBeNull();
    expect(slotItem('kit-slot-off-hand')).toBe('minecraft:shield');
    expect(screen.getByTestId('kit-words').textContent).toBe(
      'Clears what the player has, then gives 17 items, 2 things worn or held and 1 effect.',
    );
    expect(screen.getByTestId('kit-effect-lines').textContent).toContain('Speed for 30 seconds');
  });

  it('is in plain words with More options closed', async () => {
    window.msmMoreOptionsOpen = false;
    renderKit(structuredClone(FIGHTER));
    expectPlain(await find('kit-studio'));
  });

  it('follows an edit to an item’s place and count', async () => {
    const { data, stack } = renderKit(structuredClone(FIGHTER));
    await find('kit-studio');
    fireEvent.change(screen.getByTestId('kit-item-1-slot'), { target: { value: 'hotbar.8' } });
    expect((data().items as { [key: string]: Json }[])[1]?.slot).toBe('hotbar.8');
    expect(slotItem('kit-slot-hotbar-8')).toBe('minecraft:bread');
    expect(slotItem('kit-slot-hotbar-1')).toBeNull();
    fireEvent.change(screen.getByTestId('kit-item-1-count'), { target: { value: '40' } });
    expect(screen.getByTestId('kit-slot-hotbar-8').getAttribute('data-count')).toBe('40');
    act(() => {
      stack.undo();
      stack.undo();
    });
    expect(slotItem('kit-slot-hotbar-1')).toBe('minecraft:bread');
  });

  it('adds and removes items and effects, and clears first or not', async () => {
    const { data } = renderKit(structuredClone(FIGHTER));
    await find('kit-studio');
    fireEvent.click(screen.getByTestId('kit-item-add'));
    expect((data().items as Json[]).length).toBe(3);
    // A new item is bread, which stacks onto the bread already given, as give does.
    expect(screen.getByTestId('kit-slot-hotbar-1').getAttribute('data-count')).toBe('17');
    expect(slotItem('kit-slot-hotbar-2')).toBeNull();
    fireEvent.click(screen.getByTestId('kit-item-0-remove'));
    expect((data().items as { [key: string]: Json }[])[0]?.item).toBe('minecraft:bread');
    fireEvent.click(screen.getByTestId('kit-effect-add'));
    expect((data().effects as Json[]).length).toBe(2);
    fireEvent.change(screen.getByTestId('kit-effect-1-level'), { target: { value: '3' } });
    expect((data().effects as { [key: string]: Json }[])[1]?.amplifier).toBe(2);
    fireEvent.click(screen.getByTestId('kit-effect-0-remove'));
    expect((data().effects as Json[]).length).toBe(1);
    fireEvent.click(screen.getByTestId('kit-clear-first'));
    expect(data().clear_first).toBe(false);
    expect(screen.getByTestId('kit-words').textContent).toMatch(/^Adds to what the player has: /);
  });

  it('takes an armour piece off', async () => {
    const { data } = renderKit(structuredClone(FIGHTER));
    await find('kit-studio');
    fireEvent.click(screen.getByTestId('kit-armour-chest-remove'));
    expect((data().armour as { [key: string]: Json }).chest).toBeUndefined();
    expect(slotItem('kit-slot-chest')).toBeNull();
  });

  it('with every More options open, each field of the kit schema is reachable', async () => {
    window.msmMoreOptionsOpen = true;
    renderKit(structuredClone(FULL));
    const studio = await find('kit-studio');
    const fields = new Set(
      [...studio.querySelectorAll<HTMLElement>('[data-field]')].flatMap((node) =>
        (node.dataset.field ?? '').split(' '),
      ),
    );
    const paths = schemaFieldPaths(kitSchema, '');
    expect(paths).toContain('armour.feet.components');
    const missing = paths.filter(
      (path) =>
        ![...fields].some(
          (field) => path === field || path.startsWith(`${field}.`) || path.startsWith(`${field}[`),
        ),
    );
    expect(missing).toEqual([]);
  });
});

/** The schema's field paths as the Studio's `data-field` names them (`items[].count`). */
function schemaFieldPaths(node: SchemaNode, prefix: string, depth = 0): string[] {
  if (depth > 8) return [prefix];
  if (node.kind === 'reference') {
    return node.path.includes('VanillaComponents')
      ? [prefix]
      : schemaFieldPaths(node.resolve(), prefix, depth + 1);
  }
  const join = (key: string) => (prefix === '' ? key : `${prefix}.${key}`);
  if (node.kind === 'struct') {
    return node.fields
      .filter((field) => field.key !== '*')
      .flatMap((field) => schemaFieldPaths(field.type, join(field.key), depth + 1));
  }
  if (node.kind === 'list') {
    const item = node.item.kind === 'reference' ? node.item.resolve() : node.item;
    if (item.kind === 'struct') return schemaFieldPaths(item, `${prefix}[]`, depth + 1);
  }
  return [prefix];
}
