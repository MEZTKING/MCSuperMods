// @vitest-environment happy-dom
/// <reference types="node" />
/**
 * The built-in Studios split into common sections and More options (ADR 0148 D1, plan B1194):
 * Recipe, Tag, Names and translations and Pack settings, each over a real library example
 * (`examples/all-kinds`), through `ElementForm`.
 *
 * - The default view (every More options closed) is in plain words (`expectPlain`).
 * - With every More options open, no field is lost: the test ids and the labels of the form
 *   controls are those the Studio showed before the split (`BEFORE`, recorded on the base
 *   commit), but for the parts named in `REMOVED`, plus only the More options buttons, the
 *   sections' whys and the parts named in `ADDED`.
 * - Each Studio's `common` list is not empty and holds its main section.
 */
import { CommandStack, commands, type Project, type ResourceLocation } from '@msm/core';
import type { ElementKind } from '@msm/plugin-api';
import { dataPackKinds } from '@msm/plugin-datapack';
import { langKind, packMcmetaKind } from '@msm/plugin-resourcepack';
import { builtInTargets } from '@msm/targets';
import { act, cleanup, render, waitFor } from '@testing-library/react';
import { useEffect, useReducer } from 'react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { BUILT_IN_STUDIOS, ElementForm } from '../../../src/renderer/src/studios/ElementForm';
import type { SchemaContextState } from '../../../src/renderer/src/studios/use-schema-context';
import { schemaIndex } from '../forms/schemas';
import { PRELOAD_TIMEOUT_MS, preloadChunks } from '../lazy-chunks';
import { exampleProject, expectPlain } from '../plain-sweep';
import { schemaState } from './blocks-items/harness';

vi.mock('../../../src/renderer/src/components/texture-editor/png-canvas', () => ({
  encodePicture: (image: { width: number; height: number }) =>
    new Uint8Array([image.width, image.height]),
  decodePicture: async () => ({ width: 1, height: 1, data: new Uint8ClampedArray(4) }),
}));

const KINDS: readonly ElementKind[] = [...dataPackKinds, langKind, packMcmetaKind];
const kindOf = (id: string): ElementKind | undefined => KINDS.find((entry) => entry.id === id);

/** One Studio over a real example. */
interface Case {
  studio: string;
  entry: string;
  id: string;
  kind: string;
  /** The section the Studio's `common` list must hold. */
  main: string;
  /** A test id there once the Studio's lazy parts are in. */
  ready: string;
}

const CASES: readonly Case[] = [
  {
    studio: 'Recipe (shaped)',
    entry: 'msm.recipe',
    id: 'msm_examples:lucky_lantern',
    kind: 'minecraft:recipe',
    main: 'recipe-grid-section',
    ready: 'recipe-body',
  },
  {
    studio: 'Recipe (shapeless)',
    entry: 'msm.recipe',
    id: 'msm_examples:echo_call_goat_horn',
    kind: 'minecraft:recipe',
    main: 'recipe-ingredients-section',
    ready: 'recipe-body',
  },
  {
    studio: 'Tag (items)',
    entry: 'msm.tag',
    id: 'msm_examples:gems',
    kind: 'minecraft:tag/item',
    main: 'tag-studio-members',
    ready: 'tag-studio',
  },
  {
    studio: 'Tag (functions)',
    entry: 'msm.tag',
    id: 'msm_examples:every_greeting',
    kind: 'minecraft:tag/function',
    main: 'tag-studio-members',
    ready: 'tag-studio',
  },
  {
    studio: 'Names and translations',
    entry: 'msm.lang',
    id: 'msm_examples:en_us',
    kind: 'minecraft:lang',
    main: 'lang-names',
    ready: 'lang-studio',
  },
  {
    studio: 'Pack settings',
    entry: 'msm.pack-settings',
    id: 'msm_examples:pack',
    kind: 'minecraft:pack_mcmeta',
    main: 'pack-about',
    ready: 'pack-settings',
  },
];

const bundle = builtInTargets[0] as (typeof builtInTargets)[number];
let schema: SchemaContextState;
let project: Project;

beforeAll(async () => {
  schema = schemaState(bundle, await schemaIndex());
  project = exampleProject('all-kinds');
  await preloadChunks(
    () => import('../../../src/renderer/src/studios/RecipeStudioBody'),
    () => import('../../../src/renderer/src/studios/TagStudio'),
    () => import('../../../src/renderer/src/studios/LangStudio'),
    () => import('../../../src/renderer/src/studios/PackSettings'),
    () => import('../../../src/renderer/src/liveviews/data/tag/TagMembers'),
  );
}, PRELOAD_TIMEOUT_MS);
afterEach(() => {
  cleanup();
  globalThis.localStorage?.clear();
  window.msmMoreOptionsOpen = true;
});

function Harness(props: { stack: CommandStack; id: ResourceLocation; kind: string }) {
  const [, rerender] = useReducer((count: number) => count + 1, 0);
  useEffect(() => props.stack.subscribe(() => rerender()), [props.stack]);
  const subject = props.stack.state.namespaces
    .flatMap((namespace) => namespace.elements)
    .find((entry) => entry.id === props.id && entry.kind === props.kind);
  if (subject === undefined) return null;
  return (
    <ElementForm
      project={props.stack.state}
      element={subject}
      kind={kindOf(subject.kind)}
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

/** Renders the case's Studio and waits until its lazy parts are in. */
async function show(entry: Case): Promise<HTMLElement> {
  const subject = project.namespaces
    .flatMap((namespace) => namespace.elements)
    .find((element) => element.id === entry.id && element.kind === entry.kind);
  expect(subject, `${entry.id} in examples/all-kinds`).toBeDefined();
  const stack = new CommandStack(project);
  const { container } = render(
    <Harness stack={stack} id={entry.id as ResourceLocation} kind={entry.kind} />,
  );
  await waitFor(
    () => {
      expect(container.textContent).not.toMatch(/Loading the|Loading…|Loading view/);
      expect(container.querySelector(`[data-testid="${entry.ready}"]`)).not.toBeNull();
    },
    { timeout: 10_000 },
  );
  // Settle: parts sent to a More options arrive a render after their section (a portal).
  let before = '';
  for (let round = 0; round < 20; round += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 30));
    });
    const now = container.innerHTML;
    if (now === before) break;
    before = now;
  }
  return container;
}

/** The label of a form control: its aria-label, its `<label for>` or the label around it. */
function controlLabel(control: globalThis.Element): string | null {
  const own = control.getAttribute('aria-label');
  if (own !== null) return own;
  const id = control.getAttribute('id');
  if (id !== null) {
    const label = control.ownerDocument.querySelector(`label[for="${CSS.escape(id)}"]`);
    if (label !== null) return label.textContent?.trim() ?? '';
  }
  const around = control.closest('label');
  return around === null ? null : (around.textContent?.trim() ?? '');
}

/** Every test id and every form control's label, sorted. */
function fieldsOf(root: HTMLElement): string[] {
  const out = new Set<string>();
  for (const node of root.querySelectorAll('[data-testid]')) {
    out.add(`id:${node.getAttribute('data-testid')}`);
  }
  for (const node of root.querySelectorAll('input, select, textarea')) {
    const label = controlLabel(node);
    if (label !== null) out.add(`label:${label}`);
  }
  return [...out].sort();
}

/** What a split may add: More options buttons and contents, and the sections' whys. */
const STRUCTURE = /^id:(more-options-.*|.*-why)$/;

/** The fields each case showed before the split, every More options open (the base commit). */
const BEFORE: Readonly<Record<string, readonly string[]>> = {
  'Recipe (shaped)': [
    'id:more-options-recipe-category',
    'id:more-options-recipe-category-content',
    'id:more-options-recipe-grid',
    'id:more-options-recipe-grid-content',
    'id:more-options-recipe-result',
    'id:more-options-recipe-result-content',
    'id:recipe-advanced-toggle',
    'id:recipe-body',
    'id:recipe-category',
    'id:recipe-cell-0-0',
    'id:recipe-cell-0-1',
    'id:recipe-cell-0-2',
    'id:recipe-cell-1-0',
    'id:recipe-cell-1-1',
    'id:recipe-cell-1-2',
    'id:recipe-cell-2-0',
    'id:recipe-cell-2-1',
    'id:recipe-cell-2-2',
    'id:recipe-cell-plain-0-0',
    'id:recipe-cell-plain-0-1',
    'id:recipe-cell-plain-0-2',
    'id:recipe-cell-plain-1-0',
    'id:recipe-cell-plain-1-1',
    'id:recipe-cell-plain-1-2',
    'id:recipe-cell-plain-2-0',
    'id:recipe-cell-plain-2-1',
    'id:recipe-cell-plain-2-2',
    'id:recipe-grid-plain',
    'id:recipe-result',
    'id:recipe-result-plain',
    'id:recipe-studio',
    'label:Category',
    'label:Category id',
    'label:Count',
    'label:Every setting',
    'label:Grid row 1 column 1',
    'label:Grid row 1 column 2',
    'label:Grid row 1 column 3',
    'label:Grid row 2 column 1',
    'label:Grid row 2 column 2',
    'label:Grid row 2 column 3',
    'label:Grid row 3 column 1',
    'label:Grid row 3 column 2',
    'label:Grid row 3 column 3',
    'label:Group',
    'label:Result item',
  ],
  'Recipe (shapeless)': [
    'id:more-options-recipe-category',
    'id:more-options-recipe-category-content',
    'id:more-options-recipe-ingredients',
    'id:more-options-recipe-ingredients-content',
    'id:more-options-recipe-result',
    'id:more-options-recipe-result-content',
    'id:recipe-advanced-toggle',
    'id:recipe-body',
    'id:recipe-category',
    'id:recipe-ingredient-0',
    'id:recipe-ingredient-1',
    'id:recipe-ingredient-add',
    'id:recipe-ingredient-new',
    'id:recipe-ingredient-plain-0',
    'id:recipe-ingredient-plain-1',
    'id:recipe-ingredients-plain',
    'id:recipe-result',
    'id:recipe-result-plain',
    'id:recipe-studio',
    'label:Category',
    'label:Category id',
    'label:Count',
    'label:Every setting',
    'label:Group',
    'label:Ingredient 1',
    'label:Ingredient 2',
    'label:New ingredient',
    'label:Result item',
  ],
  'Tag (items)': [
    'id:live-view',
    'id:live-view-fidelity',
    'id:live-view-notes',
    'id:live-view-tag',
    'id:tag-add',
    'id:tag-entry-0',
    'id:tag-entry-1',
    'id:tag-entry-2',
    'id:tag-new-entry',
    'id:tag-replace',
    'id:tag-studio',
    'id:tag-studio-live',
    'label:Entry 1',
    'label:Entry 1 optional',
    'label:Entry 2',
    'label:Entry 2 optional',
    'label:Entry 3',
    'label:Entry 3 optional',
    'label:New entry',
    'label:Replace entries from lower-priority packs',
  ],
  'Tag (functions)': [
    'id:live-view',
    'id:live-view-fidelity',
    'id:live-view-notes',
    'id:live-view-tag',
    'id:tag-add',
    'id:tag-entry-0',
    'id:tag-entry-1',
    'id:tag-new-entry',
    'id:tag-replace',
    'id:tag-studio',
    'id:tag-studio-live',
    'label:Entry 1',
    'label:Entry 1 optional',
    'label:Entry 2',
    'label:Entry 2 optional',
    'label:New entry',
    'label:Replace entries from lower-priority packs',
  ],
  'Names and translations': [
    'id:lang-add-key',
    'id:lang-search',
    'id:schema-form',
    'label:Key block.msm_examples.ruby_block in msm_examples:en_us',
    'label:Key item.minecraft.emerald in msm_examples:en_us',
    'label:Key item.msm_examples.ruby in msm_examples:en_us',
    'label:Key msm_examples.message.welcome in msm_examples:en_us',
    'label:New key in msm_examples:en_us',
    'label:Search or new key',
    'label:block.msm_examples.ruby_block',
    'label:item.minecraft.emerald',
    'label:item.msm_examples.ruby',
    'label:msm_examples.message.welcome',
  ],
  'Pack settings': [
    'id:pack-target',
    'id:schema-form',
    'label:description',
    'label:description variant',
  ],
};

/** The Recipe Studio's own Every setting switch, gone for the shared one (ADR 0148 D1). */
const RECIPE_SWITCH = ['id:recipe-advanced-toggle', 'label:Every setting'];

/** The parts each Studio lost on purpose. */
const REMOVED: Readonly<Record<string, readonly string[]>> = {
  'Recipe (shaped)': RECIPE_SWITCH,
  'Recipe (shapeless)': RECIPE_SWITCH,
};

/**
 * The parts each Studio gained on purpose (beyond {@link STRUCTURE}): the sections, the shared
 * Every setting, the members, names and pack fields in words. A member without a host shows its
 * sort's generic picture (`thing-generic`).
 */
const ADDED: Readonly<Record<string, readonly string[]>> = {
  'Recipe (shaped)': [
    'id:every-setting',
    'id:recipe-book-section',
    'id:recipe-grid-section',
    'id:recipe-result-section',
  ],
  'Recipe (shapeless)': [
    'id:every-setting',
    'id:recipe-book-section',
    'id:recipe-ingredients-section',
    'id:recipe-result-section',
  ],
  'Tag (items)': [
    'id:tag-studio-member-0',
    'id:tag-studio-member-1',
    'id:tag-studio-member-2',
    'id:tag-studio-member-add',
    'id:tag-studio-members',
    'id:thing-generic',
  ],
  'Tag (functions)': ['id:tag-studio-member-0', 'id:tag-studio-member-1', 'id:tag-studio-members'],
  'Names and translations': [
    'id:lang-code',
    'id:lang-name-0',
    'id:lang-name-1',
    'id:lang-name-2',
    'id:lang-name-3',
    'id:lang-names',
    'id:lang-studio',
    'label:Emerald, an item',
    'label:Message welcome',
    'label:Ruby block, a block',
    'label:Ruby, an item',
  ],
  'Pack settings': [
    'id:pack-about',
    'id:pack-description',
    'id:pack-made-for',
    'id:pack-name',
    'id:pack-picture',
    'id:pack-settings',
    'id:pack-version',
    'label:Description',
    // B1407 (ADR 0159 D6): Which mod loader is it for? in Made for.
    'id:loader-choice',
    'id:loader-choice-both',
    'id:loader-choice-fabric',
    'id:loader-choice-neoforge',
    // A version on NeoForge's test build says so (ADR 0159 D-f).
    ...(builtInTargets[0]?.target.neoforge === 'beta' ? ['id:loader-choice-test-build'] : []),
    'id:pack-loaders',
    // B1427 (ADR 0160 D2): Which Minecraft is it for? in Made for.
    'id:edition-choice',
    'id:edition-choice-bedrock',
    'id:edition-choice-both',
    'id:edition-choice-java',
    'id:pack-edition',
    'label:Bedrock: phones, tablets, consoles and Windows',
    'label:Both: a mod for Java and an add-on for Bedrock',
    'label:Java: Windows, Mac and Linux computers, with mods',
    'label:Both: one jar for Fabric and one for NeoForge',
    'label:Fabric: lighter, most mods for new versions',
    'label:NeoForge: the big modpacks',
  ],
};

/*
 * Everything in it (`liveviews/data/tag/TagMembers.tsx`, not this brief's file) resolves the tag in
 * a Web Worker, which happy-dom does not run, so the sweep sees it still working out the members.
 * In the app it names each member's id under its name (B1194's report: a follow-up).
 */
describe('B1194: the default view is plain', () => {
  it.each(CASES)('$studio', async (entry) => {
    window.msmMoreOptionsOpen = false;
    const container = await show(entry);
    expectPlain(container);
  });
});

describe('B1194: no field lost with every More options open', () => {
  it.each(CASES)('$studio', async (entry) => {
    window.msmMoreOptionsOpen = true;
    const container = await show(entry);
    const now = fieldsOf(container);
    if (process.env.B1194_DUMP_FILE !== undefined) {
      const { appendFileSync } = await import('node:fs');
      appendFileSync(process.env.B1194_DUMP_FILE, `${JSON.stringify({ [entry.studio]: now })}\n`);
      return;
    }
    const before = BEFORE[entry.studio] ?? [];
    const removed = REMOVED[entry.studio] ?? [];
    expect(before.length).toBeGreaterThan(0);
    expect(before.filter((field) => !now.includes(field) && !removed.includes(field))).toEqual([]);
    const extra = now.filter((field) => !before.includes(field) && !STRUCTURE.test(field));
    expect(extra).toEqual([...(ADDED[entry.studio] ?? [])].sort());
  });
});

describe('B1194: each Studio has its common sections', () => {
  it.each(CASES)('$studio', (entry) => {
    const studio = BUILT_IN_STUDIOS.find((candidate) => candidate.id === entry.entry);
    expect(studio?.common?.length ?? 0).toBeGreaterThan(0);
    expect(studio?.common).toContain(entry.main);
  });
});

describe('B1194: the words of the main area', () => {
  const at = (container: HTMLElement, testId: string): HTMLElement =>
    container.querySelector(`[data-testid="${testId}"]`) as HTMLElement;

  it('lists a tag’s members by name', async () => {
    window.msmMoreOptionsOpen = false;
    const container = await show(CASES[2] as Case);
    const names = [0, 1, 2].map((index) => at(container, `tag-studio-member-${index}`).textContent);
    expect(names).toEqual(['Emerald', 'Diamond', 'Amethyst shard']);
    expect(at(container, 'tag-replace')).toBeNull();
    expect(at(container, 'tag-studio-live')).not.toBeNull();
  });

  it('names each line of a language file by its thing, and edits its text', async () => {
    window.msmMoreOptionsOpen = false;
    const container = await show(CASES[4] as Case);
    expect(at(container, 'lang-names').querySelector('h3')?.textContent).toBe(
      'Names in English (US)',
    );
    expect(at(container, 'lang-code')).toBeNull();
    const input = at(container, 'lang-name-0').querySelector('input') as HTMLInputElement;
    expect(input.value).toBe('Block of Ruby');
    await act(async () => {
      const { fireEvent } = await import('@testing-library/react');
      fireEvent.change(input, { target: { value: 'Ruby block' } });
    });
    expect(input.value).toBe('Ruby block');
  });

  it('says what the pack is made for in words, the target id under More options', async () => {
    window.msmMoreOptionsOpen = false;
    const container = await show(CASES[5] as Case);
    expect(at(container, 'pack-made-for').textContent).toBe(
      `Made for Minecraft ${bundle.target.mcVersion}.`,
    );
    expect(at(container, 'pack-target')).toBeNull();
    expect((at(container, 'pack-description') as HTMLTextAreaElement).value).toBe(
      'MSM Examples: made with MCSuperMods',
    );
  });
});
