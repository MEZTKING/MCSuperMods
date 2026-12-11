// @vitest-environment happy-dom
/**
 * **Compare with Minecraft's** for data (ADR 0150 D7, B1228): two crafting pictures for a recipe,
 * Roll it and The odds on both loot tables, two advancement trees and the two lists of a tag, each
 * view with two subjects (Minecraft's file and the user's change), found by the compare registry
 * by id. The kinds' own live views are stood in for (each has tests of its own); the stand-in shows
 * which element and project it was given. MSM's own stand-in files only.
 */

import { type Element, type Project, type ResourceLocation, utf8 } from '@msm/core';
import { act, cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  type CompareSubject,
  compareViewsFor,
} from '../../../src/renderer/src/components/minecraft-files/compare';
import { resultWords } from '../../../src/renderer/src/components/minecraft-files/compare/data-recipe.compare';
import { tagSides } from '../../../src/renderer/src/components/minecraft-files/compare/data-tag.compare';
import type { SessionSnapshot } from '../../../src/renderer/src/session/project-session';
import { useUiStore } from '../../../src/renderer/src/store/ui-store';
import { element } from '../fixtures';

vi.mock('../../../src/renderer/src/liveviews/BundleLiveView', () => ({
  default: (props: { project: Project; element: Element }) => {
    const inProject = props.project.namespaces
      .flatMap((namespace) => namespace.elements)
      .find((each) => each.id === props.element.id && each.kind === props.element.kind);
    return (
      <p data-testid="stub-live-view">
        {props.element.kind} {JSON.stringify(props.element.data)} in project{' '}
        {JSON.stringify(inProject?.data)}
      </p>
    );
  },
}));

afterEach(() => {
  cleanup();
  act(() => useUiStore.setState({ snapshot: null }));
});

const json = (value: unknown) => utf8.encode(JSON.stringify(value));

const RECIPE = {
  type: 'minecraft:crafting_shapeless',
  ingredients: ['minecraft:stone'],
  result: { id: 'minecraft:stone_bricks', count: 1 },
};
const MY_RECIPE = { ...RECIPE, result: { id: 'minecraft:stone_bricks', count: 4 } };
const TABLE = {
  pools: [{ rolls: 1, entries: [{ type: 'minecraft:item', name: 'minecraft:dirt' }] }],
};
const MY_TABLE = { pools: [] };
const ADVANCEMENT = { parent: 'minecraft:story/root', criteria: {} };
const MY_ADVANCEMENT = { ...ADVANCEMENT, display: { title: 'Mine!' } };
const TAG = { values: ['minecraft:oak_log', 'minecraft:birch_log'] };

const CHANGES: Element[] = [
  element('minecraft:stone_bricks' as ResourceLocation, 'minecraft:recipe', MY_RECIPE),
  element('minecraft:blocks/dirt' as ResourceLocation, 'minecraft:loot_table', MY_TABLE),
  element(
    'minecraft:story/mine_stone' as ResourceLocation,
    'minecraft:advancement',
    MY_ADVANCEMENT,
  ),
  element('minecraft:logs' as ResourceLocation, 'minecraft:tag/item', {
    replace: true,
    values: ['minecraft:oak_log', 'demo:ruby_log'],
  }),
  // A block tag of the same name: the compare finds the change by its kind too (ADR 0156).
  element('minecraft:logs' as ResourceLocation, 'minecraft:tag/block', { values: [] }),
];

function setUp() {
  const project: Project = {
    formatVersion: 1,
    name: 'Demo',
    targets: [],
    plugins: [],
    settings: {},
    namespaces: [{ name: 'minecraft', elements: CHANGES, assets: [] }],
  };
  const snapshot = {
    root: '/p',
    project,
    dirty: false,
    canUndo: false,
    canRedo: false,
    undoLabel: undefined,
    redoLabel: undefined,
    problems: [],
  } as SessionSnapshot;
  act(() => useUiStore.setState({ snapshot }));
}

function subject(
  kindId: string,
  packPath: string,
  minecraft: unknown,
  yours: unknown,
): CompareSubject {
  return { packPath, kindId, minecraft: json(minecraft), yours: json(yours) };
}

function show(of: CompareSubject) {
  const { sideBySide, text } = compareViewsFor(of);
  if (sideBySide === null) throw new Error(`No view for ${of.kindId}`);
  const View = sideBySide.component;
  render(<View subject={of} />);
  return { id: sideBySide.id, text: text.map((view) => view.id) };
}

describe('data compare views (ADR 0150 D7)', () => {
  it('draws two crafting pictures, with each result in words', () => {
    setUp();
    const found = show(
      subject('minecraft:recipe', 'data/minecraft/recipe/stone_bricks.json', RECIPE, MY_RECIPE),
    );
    expect(found).toEqual({ id: 'recipe', text: ['text'] });
    const minecraft = screen.getByTestId('compare-data-minecraft');
    const yours = screen.getByTestId('compare-data-yours');
    expect(within(minecraft).getByRole('figure', { name: 'minecraft:stone_bricks' })).toBeTruthy();
    expect(within(yours).getByRole('figure', { name: 'minecraft:stone_bricks' })).toBeTruthy();
    expect(minecraft.textContent).toContain('Makes stone bricks.');
    expect(yours.textContent).toContain('Makes 4 stone bricks.');
    expect(resultWords({ result: 'minecraft:stick' })).toBe('stick');
  });

  it('rolls both loot tables: Minecraft’s file in place of the change, and the change', async () => {
    setUp();
    expect(
      show(
        subject(
          'minecraft:loot_table',
          'data/minecraft/loot_table/blocks/dirt.json',
          TABLE,
          MY_TABLE,
        ),
      ).id,
    ).toBe('loot-table');
    const [minecraft, yours] = await screen.findAllByTestId('stub-live-view');
    // Minecraft's side: its table, in the project too, so the view draws it without the cache.
    expect(minecraft?.textContent).toBe(
      `minecraft:loot_table ${JSON.stringify(TABLE)} in project ${JSON.stringify(TABLE)}`,
    );
    expect(yours?.textContent).toBe(
      `minecraft:loot_table ${JSON.stringify(MY_TABLE)} in project ${JSON.stringify(MY_TABLE)}`,
    );
  });

  it('draws two advancement trees', async () => {
    setUp();
    expect(
      show(
        subject(
          'minecraft:advancement',
          'data/minecraft/advancement/story/mine_stone.json',
          ADVANCEMENT,
          MY_ADVANCEMENT,
        ),
      ).id,
    ).toBe('advancement');
    const views = (await screen.findAllByTestId('stub-live-view')).map((view) => view.textContent);
    expect(views[0]).toContain(`minecraft:advancement ${JSON.stringify(ADVANCEMENT)}`);
    expect(views[1]).toContain('Mine!');
  });

  it('lists both tags’ members, taken out and added marked, the item tag by its kind', () => {
    setUp();
    expect(
      show(subject('minecraft:tag/item', 'data/minecraft/tags/item/logs.json', TAG, {})).id,
    ).toBe('tag');
    const minecraft = screen.getAllByTestId('compare-tag-minecraft-member');
    expect(minecraft.map((member) => member.getAttribute('data-out'))).toEqual(['false', 'true']);
    const yours = screen.getAllByTestId('compare-tag-yours-member');
    expect(yours.map((member) => member.getAttribute('data-added'))).toEqual(['false', 'true']);
    expect(screen.getByTestId('compare-tag-line').textContent).toContain('other mods');
    expect(tagSides(TAG, { values: ['demo:x'] }).yours.map((member) => member.id)).toEqual([
      'minecraft:oak_log',
      'minecraft:birch_log',
      'demo:x',
    ]);
  });

  it('says so when Minecraft’s file cannot be read', () => {
    setUp();
    const { sideBySide } = compareViewsFor({
      packPath: 'data/minecraft/recipe/stone_bricks.json',
      kindId: 'minecraft:recipe',
      minecraft: null,
      yours: null,
    });
    const View = sideBySide?.component;
    if (View === undefined) throw new Error('No recipe view');
    render(
      <View
        subject={{
          packPath: 'data/minecraft/recipe/stone_bricks.json',
          kindId: 'minecraft:recipe',
          minecraft: null,
          yours: null,
        }}
      />,
    );
    expect(screen.getByTestId('compare-data-no-minecraft')).toBeTruthy();
  });
});
