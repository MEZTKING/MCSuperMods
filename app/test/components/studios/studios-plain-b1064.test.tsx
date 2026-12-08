// @vitest-environment happy-dom
/// <reference types="node" />
/**
 * B1064 (ADR 0143 D16, D7): the six Studios the UI audit shot (Recipe, Mob, Structure,
 * Function, Rule book, Item) show no ids by default, through `ElementForm` over the library's
 * `all-kinds` example with every More options closed (the plain-words sweep, `plain-sweep.ts`);
 * the Recipe Studio's inputs and preview, the Mob Studio's Category, the Structure Studio's
 * palette and the Item Studio's Rarity are in words; the Rules Studio's chips are at least
 * 28 px.
 */
import { CommandStack, commands, type Project, type ResourceLocation } from '@msm/core';
import type { ElementKind } from '@msm/plugin-api';
import blocksItemsPlugin from '@msm/plugin-blocks-items';
import { dataPackKinds } from '@msm/plugin-datapack';
import entitiesPlugin from '@msm/plugin-entities';
import rulesPlugin from '@msm/plugin-rules';
import scriptingPlugin from '@msm/plugin-scripting';
import { structureKinds } from '@msm/plugin-structures';
import { builtInTargets } from '@msm/targets';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { useEffect, useReducer } from 'react';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { RecipeGridView } from '../../../src/renderer/src/components/recipe-grid/RecipeGridView';
import { ElementForm } from '../../../src/renderer/src/studios/ElementForm';
import { RECIPE_CATEGORY_WORDS } from '../../../src/renderer/src/studios/recipe-things';
import { chipClass } from '../../../src/renderer/src/studios/rules/parts';
import type { SchemaContextState } from '../../../src/renderer/src/studios/use-schema-context';
import { valueWords } from '../../../src/renderer/src/studios/words-select';
import { schemaIndex } from '../forms/schemas';
import { PRELOAD_TIMEOUT_MS, preloadChunks } from '../lazy-chunks';
import { exampleProject, leaksIn } from '../plain-sweep';
import { schemaState } from './blocks-items/harness';

vi.mock('../../../src/renderer/src/components/texture-editor/png-canvas', () => ({
  encodePicture: (image: { width: number; height: number }) =>
    new Uint8Array([image.width, image.height]),
  decodePicture: async () => ({ width: 1, height: 1, data: new Uint8ClampedArray(4) }),
}));

const KINDS: ElementKind[] = [
  ...[blocksItemsPlugin, entitiesPlugin, scriptingPlugin, rulesPlugin].flatMap((plugin) => [
    ...(plugin.contributes.elementKinds ?? []),
  ]),
  ...dataPackKinds,
  ...structureKinds,
];

const kindOf = (id: string): ElementKind | undefined => KINDS.find((entry) => entry.id === id);

/** The six Studios of `ui-shots.spec.ts`'s `studio-*` screens this brief owns. */
const CASES = [
  { studio: 'Recipe', id: 'msm_examples:lucky_lantern' },
  { studio: 'Mob', id: 'msm_examples:wanderer', kind: 'msm:entity' },
  { studio: 'Structure', id: 'msm_examples:stone_well' },
  { studio: 'Function', id: 'msm_examples:check_sky' },
  { studio: 'Rule book', id: 'msm_examples:lucky_block_rules' },
  { studio: 'Item', id: 'msm_examples:ruby_gem', kind: 'msm:item' },
] as const;

const bundle = builtInTargets[0] as (typeof builtInTargets)[number];
let schema: SchemaContextState;
let project: Project;

beforeAll(async () => {
  globalThis.localStorage?.clear();
  window.msmMoreOptionsOpen = false;
  schema = schemaState(bundle, await schemaIndex());
  project = exampleProject('all-kinds');
  await preloadChunks(
    () => import('../../../src/renderer/src/studios/rules/RulesSection'),
    () => import('../../../src/renderer/src/studios/rules/RuleBookStudio'),
    () => import('../../../src/renderer/src/studios/entities/TraderSection'),
  );
}, PRELOAD_TIMEOUT_MS);
afterAll(() => {
  cleanup();
  window.msmMoreOptionsOpen = true;
});

function subjectOf(id: string, kind?: string) {
  return project.namespaces
    .flatMap((namespace) => namespace.elements)
    .find((entry) => entry.id === id && (kind === undefined || entry.kind === kind));
}

function Harness(props: { stack: CommandStack; id: ResourceLocation; kind?: string }) {
  const [, rerender] = useReducer((count: number) => count + 1, 0);
  useEffect(() => props.stack.subscribe(() => rerender()), [props.stack]);
  const subject = props.stack.state.namespaces
    .flatMap((namespace) => namespace.elements)
    .find(
      (entry) => entry.id === props.id && (props.kind === undefined || entry.kind === props.kind),
    );
  if (subject === undefined) return null;
  return (
    <ElementForm
      project={props.stack.state}
      element={subject}
      kind={kindOf(subject.kind)}
      problems={[]}
      schema={schema}
      onChange={(pointer, value, options) =>
        props.stack.execute(commands.setElementValue(subject.id, pointer, value, options ?? {}))
      }
      focusPointer={null}
      onFocused={vi.fn()}
    />
  );
}

async function renderCase(entry: { id: string; kind?: string }) {
  const subject = subjectOf(entry.id, entry.kind);
  expect(subject, `${entry.id} in examples/all-kinds`).toBeDefined();
  const view = render(
    <Harness
      stack={new CommandStack(project)}
      id={entry.id as ResourceLocation}
      {...(entry.kind === undefined ? {} : { kind: entry.kind })}
    />,
  );
  await waitFor(
    () => {
      expect(view.container.textContent).not.toMatch(/Loading the|Loading…/);
      expect(view.container.textContent?.length ?? 0).toBeGreaterThan(0);
    },
    { timeout: 4000 },
  );
  return view;
}

describe('the audited Studios show no ids by default (B1064)', () => {
  it.each(CASES)('$studio', async (entry) => {
    const view = await renderCase(entry);
    try {
      // A code editor may show ids (ADR 0143 D3, D16): the function's source is left out.
      for (const editor of view.container.querySelectorAll('textarea, .monaco-editor')) {
        editor.remove();
      }
      expect(leaksIn(view.container)).toEqual([]);
    } finally {
      view.unmount();
    }
  });

  it('names the recipe grid by its things and keeps the ids under More options', async () => {
    const view = await renderCase(CASES[0]);
    try {
      const grid = view.getByTestId('recipe-grid-plain');
      expect(grid.textContent).toContain('Gold nugget');
      expect(grid.textContent).toContain('Torch');
      expect(view.getByTestId('recipe-result-plain').textContent).toBe('Lantern');
      expect(view.queryByTestId('recipe-cell-0-1')).toBeNull();
      fireEvent.click(view.getByTestId('more-options-recipe-grid'));
      expect((view.getByTestId('recipe-cell-0-1') as HTMLInputElement).value).toBe(
        'minecraft:gold_nugget',
      );
    } finally {
      view.unmount();
    }
  });

  it("says the mob's Category and the item's Rarity in words", async () => {
    const mob = await renderCase(CASES[1]);
    const category = mob.getByTestId('entity-category') as HTMLSelectElement;
    const texts = [...category.options].map((option) => option.textContent);
    expect(texts).toContain('Animal (peaceful)');
    expect(texts).not.toContain('creature');
    expect(category.value).toBe('creature');
    mob.unmount();
    const item = await renderCase(CASES[5]);
    const rarity = item.getByTestId('item-rarity') as HTMLSelectElement;
    const words = [...rarity.options].map((option) => option.textContent);
    expect(words[0]).toBe('Common (the usual)');
    expect(words).toEqual(expect.arrayContaining(['Uncommon', 'Rare', 'Epic']));
    expect(words.join(' ')).not.toContain('default');
    item.unmount();
  });
});

describe('small parts', () => {
  it('draws the crafting preview in words, never ids', () => {
    const view = render(
      <RecipeGridView
        label="msm_examples:lucky_lantern"
        recipe={{
          type: 'minecraft:crafting_shaped',
          pattern: ['N', 'T'],
          key: { N: 'minecraft:gold_nugget', T: 'minecraft:torch' },
          result: { id: 'minecraft:lantern' },
        }}
      />,
    );
    expect(view.container.textContent).toContain('Lucky lantern (Crafting table)');
    expect(view.container.textContent).toContain('Gold nugget');
    expect(view.container.textContent).not.toMatch(/minecraft:|gold_nugget/);
    // 12 px or more, broken only between words (ADR 0143 D19).
    const slot = view.getByRole('img', { name: 'Gold nugget' });
    expect(slot.className).toContain('text-xs');
    expect(slot.className).not.toContain('overflow-wrap:anywhere');
    view.unmount();
  });

  it('says raw values in words', () => {
    expect(RECIPE_CATEGORY_WORDS.misc).toBe('Other things');
    expect(valueWords('water_creature')).toBe('Water creature');
  });

  it('makes every rule chip at least 28 px', () => {
    for (const state of [{}, { empty: true }, { invalid: true }, { muted: true }]) {
      expect(chipClass(state)).toContain('min-h-[28px]');
      expect(chipClass(state)).toContain('min-w-[28px]');
    }
  });
});
