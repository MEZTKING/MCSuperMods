// @vitest-environment happy-dom
/// <reference types="node" />

/**
 * B1228b: the recipe's live view (ADR 0150): a shaped recipe's grid and result, a shapeless
 * one, smelting with its time and experience in words, a tag ingredient's members in turn, a
 * special recipe's sentence, every recipe type each target has, a type a version lacks, and an
 * edit followed by itself. Minecraft's tags are MSM's own made-up files (no Mojang file is read);
 * the recipe types are the targets' vendored registry lists, as the preload bridge reads them.
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Element, Json, Project } from '@msm/plugin-api';
import { builtInTargets } from '@msm/targets';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { SPECIAL_RECIPE_WORDS } from '../../../../src/renderer/src/components/recipe-grid/recipe-words';
import BundleLiveView from '../../../../src/renderer/src/liveviews/BundleLiveView';
import RecipeLiveView, {
  notInVersionWords,
  TAG_NOTE,
} from '../../../../src/renderer/src/liveviews/recipe/RecipeLiveView';
import {
  recipeThings,
  tagMembers,
} from '../../../../src/renderer/src/liveviews/recipe/recipe-things';
import {
  hasLiveView,
  LIVE_VIEWS,
  RECIPE_VIEWS,
} from '../../../../src/renderer/src/liveviews/registry';
import {
  createVanillaDataReader,
  NOT_SET_UP_VANILLA_DATA,
  type VanillaDataReader,
} from '../../../../src/renderer/src/liveviews/vanilla-data';
import { DEFAULT_PREFS } from '../../../../src/renderer/src/liveviews/view-prefs';
import { PRELOAD_TIMEOUT_MS, preloadChunks } from '../../lazy-chunks';

const TARGETS = join(__dirname, '..', '..', '..', '..', '..', 'packages', 'targets');

/** The vendored registry list of a target, as the preload bridge reads it. */
function registriesBytes(targetId: string): Uint8Array {
  return readFileSync(join(TARGETS, targetId, 'vendor', 'mcmeta', 'registries.json'));
}

function serializersOf(targetId: string): string[] {
  const json = JSON.parse(new TextDecoder().decode(registriesBytes(targetId))) as Record<
    string,
    string[]
  >;
  return json.recipe_serializer ?? [];
}

beforeAll(async () => {
  (window as unknown as { msm: unknown }).msm = {
    targets: { readVendored: async (targetId: string) => registriesBytes(targetId) },
  };
  await preloadChunks(RECIPE_VIEWS['minecraft:recipe'] as () => Promise<unknown>);
}, PRELOAD_TIMEOUT_MS);

afterEach(cleanup);

function projectOf(elements: Element[], targets: string[] = []): Project {
  return {
    formatVersion: 1,
    name: 'Demo',
    namespaces: [
      {
        name: 'demo',
        assets: [],
        elements: elements.filter((element) => element.id.startsWith('demo:')),
      },
      {
        name: 'minecraft',
        assets: [],
        elements: elements.filter((element) => element.id.startsWith('minecraft:')),
      },
    ],
    targets,
    plugins: [],
    settings: {},
  } as unknown as Project;
}

function recipe(id: string, data: Json): Element {
  return { id, kind: 'minecraft:recipe', data } as unknown as Element;
}

function reader(folders: Record<string, Record<string, Json>>): VanillaDataReader {
  return createVanillaDataReader({
    mcVersion: '9.9',
    read: async (version, asked) => ({
      version,
      folders: Object.fromEntries(asked.map((folder) => [folder, folders[folder] ?? {}])),
      fileCount: 0,
    }),
  });
}

function show(element: Element, options: { project?: Project; vanilla?: VanillaDataReader } = {}) {
  const props = {
    project: options.project ?? projectOf([element]),
    element,
    vanilla: options.vanilla ?? NOT_SET_UP_VANILLA_DATA,
    vanillaAssets: null,
    preferences: DEFAULT_PREFS,
    onPreferences: () => {},
    onSetup: vi.fn(),
  };
  const view = render(<RecipeLiveView {...props} />);
  return {
    ...view,
    edit(data: Json) {
      const next = { ...element, data } as Element;
      view.rerender(<RecipeLiveView {...props} project={projectOf([next])} element={next} />);
    },
  };
}

const slotNames = (): string[] =>
  within(screen.getByTestId('recipe-live-view'))
    .getAllByRole('img')
    .map((slot) => slot.getAttribute('aria-label') ?? '');

const lines = (): string[] =>
  screen.queryAllByTestId('recipe-line').map((line) => line.textContent ?? '');

describe('the recipe live view (B1228b)', () => {
  it('is the registry’s view of a recipe, in its own index', () => {
    expect(hasLiveView('minecraft:recipe')).toBe(true);
    expect(Object.keys(RECIPE_VIEWS)).toEqual(['minecraft:recipe']);
    expect(LIVE_VIEWS['minecraft:recipe']).toBe(RECIPE_VIEWS['minecraft:recipe']);
  });

  it('draws a shaped recipe’s grid and its result with the count', () => {
    show(
      recipe('demo:lantern', {
        type: 'minecraft:crafting_shaped',
        pattern: ['N', 'T'],
        key: { N: 'minecraft:gold_nugget', T: 'minecraft:torch' },
        result: { id: 'minecraft:lantern', count: 2 },
      }),
    );
    const names = slotNames();
    expect(names).toHaveLength(10);
    expect(names.slice(0, 9)).toEqual([
      'Gold nugget',
      'Empty slot',
      'Empty slot',
      'Torch',
      'Empty slot',
      'Empty slot',
      'Empty slot',
      'Empty slot',
      'Empty slot',
    ]);
    const result = screen.getByTestId('recipe-result');
    expect(within(result).getByRole('img').getAttribute('aria-label')).toBe('Lantern');
    expect(result.textContent).toContain('2');
    expect(screen.getByTestId('live-view').textContent).toContain('Lantern (Crafting table)');
    expect(screen.getByTestId('live-view-fidelity').getAttribute('data-fidelity')).toBe(
      'about_right',
    );
  });

  it('draws a shapeless recipe’s things in any order', () => {
    show(
      recipe('demo:mix', {
        type: 'minecraft:crafting_shapeless',
        ingredients: ['minecraft:sugar', 'minecraft:egg'],
        result: { id: 'minecraft:cake' },
      }),
    );
    expect(slotNames().slice(0, 2)).toEqual(['Sugar', 'Egg']);
    expect(lines()).toContain('Put in any order.');
  });

  it('says a smelting recipe’s time and experience in words', () => {
    const view = show(
      recipe('demo:glass', {
        type: 'minecraft:smelting',
        ingredient: 'minecraft:sand',
        result: { id: 'minecraft:glass' },
        cookingtime: 200,
        experience: 0.1,
      }),
    );
    expect(slotNames()).toEqual(['Sand', 'Glass']);
    expect(screen.getByTestId('live-view').textContent).toContain('(Furnace)');
    expect(lines()).toContain(
      'Takes 10 seconds (200 ticks) in the furnace and gives 0.1 experience when taken out.',
    );
    // Written without a time, a cooking type of the target still says so.
    view.edit({ type: 'minecraft:blasting', ingredient: 'minecraft:iron_ore', result: 'x:y' });
    expect(lines()).toContain('Takes the blast furnace’s usual time and gives no experience.');
  });

  it('shows a tag ingredient as its members in turn, from the project’s tag over Minecraft’s', async () => {
    const element = recipe('demo:sticks', {
      type: 'minecraft:crafting_shaped',
      pattern: ['P', 'P'],
      key: { P: '#minecraft:planks' },
      result: { id: 'minecraft:stick', count: 4 },
    });
    const own = {
      id: 'minecraft:planks',
      kind: 'minecraft:tag/item',
      data: { values: ['demo:ruby_planks'] },
    } as unknown as Element;
    show(element, {
      project: projectOf([element, own]),
      vanilla: reader({
        'tags/item': {
          'minecraft:planks': { values: ['minecraft:oak_planks', '#minecraft:pale'] },
          'minecraft:pale': { values: ['minecraft:birch_planks'] },
        },
      }),
    });
    await waitFor(() => expect(slotNames()[0]).toBe('Planks (a group), such as Oak planks'));
    expect(screen.getByTestId('live-view-notes').textContent).toContain(TAG_NOTE);
    await waitFor(() => expect(slotNames()[0]).toBe('Planks (a group), such as Birch planks'), {
      timeout: 3000,
    });
    expect(screen.queryByTestId('live-view-set-up')).toBeNull();
  });

  it('names a tag without its members, and offers the set-up, when Minecraft’s cannot be read', async () => {
    show(
      recipe('demo:sticks', {
        type: 'minecraft:crafting_shapeless',
        ingredients: ['#minecraft:planks'],
        result: 'minecraft:stick',
      }),
    );
    await waitFor(() => expect(screen.getByTestId('live-view-set-up')).toBeTruthy());
    expect(slotNames()[0]).toBe('Planks (a group)');
  });

  it('says plainly that a special recipe is made in the game’s code and has no grid', () => {
    show(recipe('minecraft:repair_item', { type: 'minecraft:crafting_special_repairitem' }));
    expect(lines()).toContain(SPECIAL_RECIPE_WORDS);
    expect(screen.queryByTestId('recipe-result')).toBeNull();
    expect(screen.getByTestId('live-view-fidelity').getAttribute('data-fidelity')).toBe(
      'only_in_game',
    );
  });

  it('follows an edit by itself', () => {
    const view = show(
      recipe('demo:lantern', {
        type: 'minecraft:crafting_shaped',
        pattern: ['T'],
        key: { T: 'minecraft:torch' },
        result: { id: 'minecraft:lantern' },
      }),
    );
    expect(slotNames()[0]).toBe('Torch');
    view.edit({
      type: 'minecraft:crafting_shaped',
      pattern: ['C'],
      key: { C: 'minecraft:coal' },
      result: { id: 'minecraft:lantern', count: 3 },
    });
    expect(slotNames()[0]).toBe('Coal');
    expect(screen.getByTestId('recipe-result').textContent).toContain('3');
  });

  for (const bundle of builtInTargets) {
    const targetId = bundle.target.id;
    it(`draws every recipe type ${targetId} has, and says which it lacks`, async () => {
      const types = serializersOf(targetId);
      expect(types.length).toBeGreaterThan(10);
      for (const type of types) {
        const element = recipe('demo:thing', {
          type: `minecraft:${type}`,
          ingredient: 'minecraft:sand',
          input: 'minecraft:stone',
          material: 'minecraft:gold_ingot',
          result: { id: 'minecraft:glass' },
        });
        const view = render(
          <RecipeLiveView
            project={projectOf([element], [targetId])}
            element={element}
            vanilla={NOT_SET_UP_VANILLA_DATA}
            vanillaAssets={null}
            preferences={DEFAULT_PREFS}
            onPreferences={() => {}}
            onSetup={vi.fn()}
          />,
        );
        const live = screen.getByTestId('recipe-live-view');
        expect(live.getAttribute('data-recipe-type'), type).toBe(type);
        // A thing put in and the result, or the special sentence.
        if (type.startsWith('crafting_special_')) expect(lines()).toContain(SPECIAL_RECIPE_WORDS);
        else expect(within(live).getAllByRole('img').length, type).toBeGreaterThan(1);
        expect(live.textContent, type).not.toMatch(/minecraft:/);
        view.unmount();
      }
      const lacking = recipe('demo:odd', {
        type: 'minecraft:crafting_wishful',
        ingredient: 'minecraft:sand',
        result: 'minecraft:glass',
      });
      render(
        <RecipeLiveView
          project={projectOf([lacking], [targetId])}
          element={lacking}
          vanilla={NOT_SET_UP_VANILLA_DATA}
          vanillaAssets={null}
          preferences={DEFAULT_PREFS}
          onPreferences={() => {}}
          onSetup={vi.fn()}
        />,
      );
      await waitFor(() =>
        expect(screen.getByTestId('live-view-notes').textContent).toContain(
          notInVersionWords(bundle.target.mcVersion, 'crafting_wishful'),
        ),
      );
    });
  }

  it('is drawn by BundleLiveView in place of “no live view yet”', async () => {
    const element = recipe('minecraft:stone_bricks', {
      type: 'minecraft:crafting_shapeless',
      ingredients: ['minecraft:stone'],
      result: { id: 'minecraft:stone_bricks' },
    });
    render(<BundleLiveView project={projectOf([element])} element={element} onSetup={vi.fn()} />);
    expect(await screen.findByTestId('recipe-live-view')).toBeTruthy();
    expect(screen.queryByTestId('live-view-none')).toBeNull();
  });

  it('lists the things a recipe names and a tag’s first members', () => {
    expect(
      recipeThings({
        type: 'minecraft:crafting_shaped',
        pattern: ['AB'],
        key: { A: '#minecraft:logs', B: ['minecraft:stick', 'minecraft:bone'] },
        result: { id: 'demo:wand' },
      }),
    ).toEqual(['#minecraft:logs', 'minecraft:stick', 'minecraft:bone', 'demo:wand']);
    const replaced = {
      id: 'minecraft:logs',
      kind: 'minecraft:tag/item',
      data: { replace: true, values: ['demo:ruby_log'] },
    } as unknown as Element;
    expect(
      tagMembers('minecraft:logs', projectOf([replaced]), {
        'minecraft:logs': { values: ['minecraft:oak_log'] },
      }),
    ).toEqual(['demo:ruby_log']);
  });
});
