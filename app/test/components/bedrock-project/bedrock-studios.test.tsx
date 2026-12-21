// @vitest-environment happy-dom
/**
 * The Bedrock only section and the Bedrock file Studio (ADR 0160 D4, D8; B1438): the section is
 * shown only in a mod made for Bedrock or for both; its extras are made on the first edit, edited,
 * renamed with their thing (the real session, one undo step) and taken out; unknown component
 * names are a warning; the Bedrock file Studio edits the pack, place and text; the On Bedrock tab
 * shows the file with the extras merged and follows an edit; a Java mod's Studios and tab show
 * nothing new. Made-up mods and facts only.
 */
import {
  createMemoryFileSystem,
  type Element,
  findElement,
  type Json,
  type Project,
  type ResourceLocation,
} from '@msm/core';
import type { BedrockAddonFacts } from '@msm/plugin-api';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import MergedFilePart from '../../../src/renderer/src/components/bedrock-export/parts/MergedFilePart';
import type { PartProps } from '../../../src/renderer/src/components/bedrock-export/parts/shared';
import { BedrockFileStudio } from '../../../src/renderer/src/studios/bedrock/BedrockFileStudio';
import { BedrockOnlySection } from '../../../src/renderer/src/studios/bedrock/BedrockOnlySection';
import {
  componentsOf,
  extrasSubject,
  findExtras,
  freeExtrasId,
  shapeWords,
  startValue,
  withComponent,
} from '../../../src/renderer/src/studios/bedrock/extras-model';
import { BedrockOnly, BedrockOnlyOf } from '../../../src/renderer/src/studios/bedrock/studios';
import { type ExtrasWriter, sessionWriter } from '../../../src/renderer/src/studios/bedrock/window';
import type { StudioProps } from '../../../src/renderer/src/studios/types';
import { newSession } from '../../session-fixture';

beforeAll(() => {
  (window as { msmNoMonaco?: boolean }).msmNoMonaco = true;
});
afterEach(cleanup);

function element(id: string, kind: string, data: Json = {}): Element {
  return { formatVersion: 1, id: id as ResourceLocation, kind, data, meta: {} as Element['meta'] };
}

function mod(edition: string | undefined, elements: readonly Element[]): Project {
  return {
    formatVersion: 1,
    name: 'Ruby',
    namespaces: [{ name: 'ruby', elements: [...elements], assets: [] }],
    targets: ['mc-26.4'],
    plugins: [],
    settings: edition === undefined ? {} : { 'msm.edition': edition },
  };
}

const BLOCK = element('ruby:ruby_block', 'msm:block');
const EXTRAS = element('ruby:ruby_block_bedrock', 'msm:bedrock_extras', {
  file: 'block',
  for: 'ruby:ruby_block',
  merge: { 'minecraft:block': { components: { 'minecraft:map_color': '#ff0000' } } },
});

/** Made-up facts: two block components, one entity name. */
const FACTS = {
  components: {
    blocks: {
      map_color: { kinds: ['string'] },
      light_emission: { kinds: ['int'] },
      friction: { kinds: ['float'] },
    },
    items: {},
    entities: ['health'],
  },
} as unknown as BedrockAddonFacts;

const readFacts = () => Promise.resolve(FACTS);

function recorder(): ExtrasWriter & { calls: unknown[][] } {
  const calls: unknown[][] = [];
  return {
    calls,
    add: (...args) => calls.push(['add', ...args]),
    set: (...args) => calls.push(['set', ...args]),
    remove: (...args) => calls.push(['remove', ...args]),
  };
}

describe('the extras model', () => {
  it('adds, changes and takes out a component with keys sorted', () => {
    const one = withComponent({}, 'block', 'minecraft:map_color', '#ff0000');
    expect(one).toEqual({
      'minecraft:block': { components: { 'minecraft:map_color': '#ff0000' } },
    });
    const two = withComponent(one, 'block', 'minecraft:friction', 0.4);
    expect(Object.keys(componentsOf(two, 'block'))).toEqual([
      'minecraft:friction',
      'minecraft:map_color',
    ]);
    expect(withComponent(one, 'block', 'minecraft:map_color', undefined)).toEqual({});
  });

  it('finds extras by thing and file and gives a free id of their own', () => {
    const project = mod('bedrock', [BLOCK, EXTRAS]);
    expect(findExtras(project, 'ruby:ruby_block', 'block')).toBe(EXTRAS);
    expect(findExtras(project, 'ruby:ruby_block', 'item')).toBeUndefined();
    expect(extrasSubject(project, EXTRAS)).toBe(BLOCK);
    expect(freeExtrasId(project, 'ruby:ruby_block', 'block')).toBe('ruby:ruby_block_bedrock_2');
    expect(freeExtrasId(project, 'ruby:fox', 'spawn_rules')).toBe('ruby:fox_bedrock_spawn_rules');
  });

  it('says a shape in words and starts a value from it', () => {
    expect(shapeWords({ kinds: ['boolean'] })).toBe('It takes true or false.');
    expect(shapeWords({ kinds: ['object'], fields: { b: { kinds: [] }, a: { kinds: [] } } })).toBe(
      'It takes a set of fields. Its fields: a, b.',
    );
    expect(shapeWords(undefined)).toMatch(/does not name it/);
    expect(startValue({ kinds: ['int'] })).toBe(0);
    expect(startValue({ kinds: ['stringEnum'], values: ['a', 'b'] })).toBe('a');
    expect(startValue(null)).toEqual({});
  });
});

describe('Bedrock only', () => {
  it('shows nothing and loads nothing in a Java mod', () => {
    const { container } = render(
      <BedrockOnly
        {...({
          project: mod(undefined, [BLOCK]),
          element: BLOCK,
          target: { id: 'mc-26.4' },
        } as unknown as StudioProps)}
      />,
    );
    expect(container.innerHTML).toBe('');
  });

  it('is made on the first edit', async () => {
    const writer = recorder();
    render(
      <BedrockOnlySection
        project={mod('bedrock', [BLOCK])}
        element={BLOCK}
        targetId="mc-26.4"
        writer={writer}
        readFacts={readFacts}
      />,
    );
    expect(screen.getByTestId('bedrock-components-none')).toBeTruthy();
    fireEvent.change(screen.getByTestId('bedrock-component-name'), {
      target: { value: 'light_emission' },
    });
    await waitFor(() =>
      expect(screen.getByTestId('bedrock-component-name-shape').textContent).toBe(
        'It takes a whole number.',
      ),
    );
    fireEvent.click(screen.getByTestId('bedrock-component-add'));
    expect(writer.calls).toEqual([
      [
        'add',
        'ruby:ruby_block_bedrock',
        {
          file: 'block',
          for: 'ruby:ruby_block',
          merge: { 'minecraft:block': { components: { 'minecraft:light_emission': 0 } } },
        },
      ],
    ]);
  });

  it('edits and takes out the extras it has, and warns of an unknown name', async () => {
    const writer = recorder();
    const extras = element('ruby:ruby_block_bedrock', 'msm:bedrock_extras', {
      file: 'block',
      for: 'ruby:ruby_block',
      merge: {
        'minecraft:block': {
          components: { 'minecraft:glows': true, 'minecraft:map_color': '#ff0000' },
        },
      },
    });
    render(
      <BedrockOnlySection
        project={mod('both', [BLOCK, extras])}
        element={BLOCK}
        targetId="mc-26.4"
        writer={writer}
        readFacts={readFacts}
      />,
    );
    const rows = screen.getAllByTestId('bedrock-component');
    expect(rows.map((row) => row.getAttribute('data-name'))).toEqual([
      'minecraft:glows',
      'minecraft:map_color',
    ]);
    await waitFor(() =>
      expect(
        rows[0]?.querySelector('[data-testid="bedrock-component-shape"]')?.textContent,
      ).toMatch(/does not name it, so it goes as you wrote it/),
    );
    const value = rows[1]?.querySelector('textarea') as HTMLTextAreaElement;
    fireEvent.change(value, { target: { value: '"#00ff00"' } });
    expect(writer.calls[0]).toEqual([
      'set',
      'ruby:ruby_block_bedrock',
      '/merge',
      {
        'minecraft:block': {
          components: { 'minecraft:glows': true, 'minecraft:map_color': '#00ff00' },
        },
      },
      'bedrock-component:minecraft:map_color',
    ]);
    fireEvent.change(value, { target: { value: '"#00ff' } });
    expect(writer.calls).toHaveLength(1);
    fireEvent.click(screen.getByTestId('bedrock-only-remove'));
    expect(writer.calls[1]).toEqual(['remove', 'ruby:ruby_block_bedrock']);
  });

  it('lets a mob pick which of its Bedrock files', () => {
    const fox = element('ruby:fox', 'msm:entity');
    const writer = recorder();
    render(
      <BedrockOnlySection
        project={mod('bedrock', [fox])}
        element={fox}
        targetId="mc-26.4"
        writer={writer}
        readFacts={readFacts}
      />,
    );
    fireEvent.change(screen.getByTestId('bedrock-only-file'), { target: { value: 'spawn_rules' } });
    expect(screen.queryByTestId('bedrock-components')).toBeNull();
    expect(screen.getByTestId('bedrock-extras-json')).toBeTruthy();
  });

  it('is renamed with its thing and taken back by one undo', async () => {
    const { session } = newSession(createMemoryFileSystem());
    expect(await session.newProject()).toEqual({ ok: true });
    session.addElement({ id: 'demo:ruby' as ResourceLocation, kind: 'msm:block' });
    const writer = sessionWriter(session);
    writer.add('demo:ruby_bedrock' as ResourceLocation, {
      file: 'block',
      for: 'demo:ruby',
      merge: { 'minecraft:block': { components: { 'minecraft:map_color': '#ff0000' } } },
    });
    writer.set(
      'demo:ruby_bedrock' as ResourceLocation,
      '/merge',
      { 'minecraft:block': { components: { 'minecraft:map_color': '#00ff00' } } },
      'typing',
    );
    const before = session.snapshot.project;
    expect(
      session.renameElement('demo:ruby' as ResourceLocation, 'demo:gem' as ResourceLocation),
    ).toEqual({ renamed: true, references: 1 });
    const after = session.snapshot.project as Project;
    const extras = findElement(after, 'demo:ruby_bedrock' as ResourceLocation) as Element;
    expect(extras.data).toEqual({
      file: 'block',
      for: 'demo:gem',
      merge: { 'minecraft:block': { components: { 'minecraft:map_color': '#00ff00' } } },
    });
    expect(findExtras(after, 'demo:gem', 'block')?.id).toBe('demo:ruby_bedrock');
    expect(session.undo()).toBe(true);
    expect(session.snapshot.project).toEqual(before);
    writer.remove('demo:ruby_bedrock' as ResourceLocation);
    expect(
      findElement(session.snapshot.project as Project, 'demo:ruby_bedrock' as ResourceLocation),
    ).toBeUndefined();
  });
});

describe('a thing removed with its Bedrock extras (FX11)', () => {
  const id = (text: string) => text as ResourceLocation;
  const ids = (project: Project | null) =>
    (project?.namespaces.flatMap((namespace) => namespace.elements) ?? [])
      .map((one) => `${one.kind} ${one.id}`)
      .sort();

  it('takes its extras in the same undo step, and one undo brings both back', async () => {
    const { session } = newSession(createMemoryFileSystem());
    expect(await session.newProject()).toEqual({ ok: true });
    session.addElement({ id: id('demo:boar'), kind: 'msm:entity' });
    session.addElement({ id: id('demo:ruby'), kind: 'msm:block' });
    const writer = sessionWriter(session);
    const merge = { 'minecraft:entity': { components: {} } };
    writer.add(id('demo:boar_bedrock'), { file: 'entity', for: 'demo:boar', merge });
    writer.add(id('demo:boar_bedrock_spawn_rules'), {
      file: 'spawn_rules',
      for: 'demo:boar',
      merge,
    });
    // Another thing's extras stay.
    writer.add(id('demo:ruby_bedrock'), { file: 'block', for: 'demo:ruby', merge });
    const before = session.snapshot.project;
    session.removeElement(id('demo:boar'));
    expect(ids(session.snapshot.project).filter((one) => one.includes('boar'))).toEqual([]);
    expect(ids(session.snapshot.project)).toContain('msm:bedrock_extras demo:ruby_bedrock');
    expect(session.undo()).toBe(true);
    expect(session.snapshot.project).toEqual(before);
    expect(session.redo()).toBe(true);
    expect(ids(session.snapshot.project).filter((one) => one.includes('boar'))).toEqual([]);
  });

  it('takes them though a Bedrock file of your own has that id (its own id space)', async () => {
    const { session } = newSession(createMemoryFileSystem());
    expect(await session.newProject()).toEqual({ ok: true });
    session.addElement({ id: id('demo:ruby'), kind: 'msm:block' });
    session.addElement({
      id: id('demo:ruby'),
      kind: 'msm:bedrock_file',
      data: { pack: 'behaviour', path: 'trading/demo/ruby.json', text: '{}' },
    });
    sessionWriter(session).add(id('demo:ruby_bedrock'), {
      file: 'block',
      for: 'demo:ruby',
      merge: {},
    });
    session.removeElement(id('demo:ruby'), { kind: 'msm:block' });
    expect(ids(session.snapshot.project).filter((one) => one.includes('ruby'))).toEqual([
      'msm:bedrock_file demo:ruby',
    ]);
  });

  it('removes a thing without extras, and extras alone, as before', async () => {
    const { session } = newSession(createMemoryFileSystem());
    expect(await session.newProject()).toEqual({ ok: true });
    session.addElement({ id: id('demo:ruby'), kind: 'msm:block' });
    const writer = sessionWriter(session);
    writer.add(id('demo:ruby_bedrock'), { file: 'block', for: 'demo:ruby', merge: {} });
    session.removeElement(id('demo:ruby_bedrock'), { kind: 'msm:bedrock_extras' });
    expect(ids(session.snapshot.project)).toContain('msm:block demo:ruby');
    session.removeElement(id('demo:ruby'));
    expect(ids(session.snapshot.project).filter((one) => one.includes('ruby'))).toEqual([]);
  });
});

describe('the Bedrock file Studio', () => {
  const file = element('ruby:trades', 'msm:bedrock_file', {
    pack: 'behaviour',
    path: 'trading/ruby/trades.json',
    text: '{\n  "tiers": []\n}\n',
  });

  function studio(onChange: StudioProps['onChange'], data: Element = file) {
    const props = {
      project: mod('bedrock', [data]),
      element: data,
      problems: [],
      target: { id: 'mc-26.4' },
      onChange,
    } as unknown as StudioProps;
    return <BedrockFileStudio {...props} readFacts={readFacts} />;
  }

  it('edits the pack, the place and the text', () => {
    const onChange = vi.fn();
    render(studio(onChange));
    fireEvent.change(screen.getByTestId('bedrock-file-pack'), { target: { value: 'resources' } });
    expect(onChange).toHaveBeenLastCalledWith('/pack', 'resources');
    const editor = screen.getByTestId('bedrock-file-text').querySelector('textarea');
    fireEvent.change(editor as HTMLTextAreaElement, { target: { value: '{"tiers": [1]}' } });
    expect(onChange).toHaveBeenLastCalledWith('/text', '{"tiers": [1]}', {
      coalesce: 'bedrock-file-text',
    });
  });

  it('keeps a text file as plain text', () => {
    const onChange = vi.fn();
    render(
      studio(
        onChange,
        element('ruby:notes', 'msm:bedrock_file', {
          pack: 'behaviour',
          path: 'dialogue/a.txt',
          text: 'hi',
        }),
      ),
    );
    const editor = screen.getByTestId('bedrock-file-text') as HTMLTextAreaElement;
    expect(editor.tagName).toBe('TEXTAREA');
    fireEvent.change(editor, { target: { value: 'hello' } });
    expect(onChange).toHaveBeenLastCalledWith('/text', 'hello', { coalesce: 'bedrock-file-text' });
  });
});

describe('the merged file on the On Bedrock tab', () => {
  function part(project: Project, color: string): PartProps {
    return {
      project,
      element: BLOCK,
      answer: {
        ok: true,
        element: null,
        leftOut: [],
        files: [
          {
            pack: 'behaviour',
            path: 'blocks/ruby_block.json',
            text: JSON.stringify({
              format_version: '1.90.0',
              'minecraft:block': { components: { 'minecraft:map_color': color } },
            }),
          },
        ],
      },
      lowering: undefined,
      readProjectAsset: () => Promise.resolve(null),
      folders: {} as PartProps['folders'],
      webgl: false,
    };
  }

  it('shows the file with the extras and follows an edit', () => {
    const project = mod('bedrock', [BLOCK, EXTRAS]);
    const view = render(<MergedFilePart {...part(project, '#ff0000')} />);
    expect(screen.getByTestId('on-bedrock-merged-text').textContent).toContain('#ff0000');
    act(() => view.rerender(<MergedFilePart {...part(project, '#00ff00')} />));
    expect(screen.getByTestId('on-bedrock-merged-text').textContent).toContain('#00ff00');
  });

  it('shows nothing for a thing without extras, as in a Java mod', () => {
    const { container } = render(<MergedFilePart {...part(mod(undefined, [BLOCK]), '#ff0000')} />);
    expect(container.innerHTML).toBe('');
  });
});

describe('Bedrock only for a recipe, a loot table, spawn rules and a function (B1446)', () => {
  const RECIPE = element('ruby:ruby_block', 'minecraft:recipe', {
    type: 'minecraft:crafting_shaped',
  });
  const LOOT = element('ruby:blocks/lamp', 'minecraft:loot_table', { pools: [] });
  const GREET = element('ruby:greet', 'minecraft:function', { lines: ['say hi'] });
  const FULL = {
    ...FACTS,
    recipes: {
      types: {
        'minecraft:crafting_shaped': {
          definition: 'minecraft:recipe_shaped',
          tags: ['crafting_table'],
        },
        'minecraft:stonecutting': {
          definition: 'minecraft:recipe_shapeless',
          tags: ['stonecutter'],
        },
      },
      ingredientTags: [],
      unlockContexts: ['AlwaysUnlocked'],
    },
    spawnRules: {
      populations: {},
      conditions: {
        biomeFilter: 'minecraft:biome_filter',
        brightnessFilter: 'minecraft:brightness_filter',
        spawnsOnSurface: 'minecraft:spawns_on_surface',
        spawnsUnderground: 'minecraft:spawns_underground',
        weight: 'minecraft:weight',
        herd: 'minecraft:herd',
        densityLimit: 'minecraft:density_limit',
        heightFilter: 'minecraft:height_filter',
        difficultyFilter: 'minecraft:difficulty_filter',
      },
      biomeTest: 'has_biome_tag',
    },
  } as unknown as BedrockAddonFacts;
  const readFull = () => Promise.resolve(FULL);

  it("ticks a recipe's stations and sets its priority under its own Bedrock type", async () => {
    const writer = recorder();
    render(
      <BedrockOnlySection
        project={mod('bedrock', [RECIPE])}
        element={RECIPE}
        targetId="mc-26.4"
        writer={writer}
        readFacts={readFull}
      />,
    );
    expect(screen.getByTestId('bedrock-only-why').textContent).toBe(
      'Bedrock settings added to its Bedrock recipe, such as where it is made. Java ignores them.',
    );
    await waitFor(() =>
      expect(
        screen
          .getAllByTestId('bedrock-recipe-station')
          .map((box) => [box.getAttribute('data-station'), (box as HTMLInputElement).checked]),
      ).toEqual([
        ['crafting_table', true],
        ['stonecutter', false],
      ]),
    );
    fireEvent.click(
      screen
        .getAllByTestId('bedrock-recipe-station')
        .find((box) => box.getAttribute('data-station') === 'stonecutter') as HTMLElement,
    );
    expect(writer.calls).toEqual([
      [
        'add',
        'ruby:ruby_block_bedrock',
        {
          file: 'recipe',
          for: 'ruby:ruby_block',
          merge: { 'minecraft:recipe_shaped': { tags: ['crafting_table', 'stonecutter'] } },
        },
      ],
    ]);
  });

  it('edits the priority and a table of your own on recipe extras it has', async () => {
    const writer = recorder();
    const extras = element('ruby:ruby_block_bedrock', 'msm:bedrock_extras', {
      file: 'recipe',
      for: 'ruby:ruby_block',
      merge: { 'minecraft:recipe_shaped': { tags: ['stonecutter'] } },
    });
    render(
      <BedrockOnlySection
        project={mod('both', [RECIPE, extras])}
        element={RECIPE}
        targetId="mc-26.4"
        writer={writer}
        readFacts={readFull}
      />,
    );
    await waitFor(() => expect(screen.getAllByTestId('bedrock-recipe-station')).toHaveLength(2));
    fireEvent.change(screen.getByTestId('bedrock-recipe-priority'), { target: { value: '3' } });
    fireEvent.change(screen.getByTestId('bedrock-recipe-own-station'), {
      target: { value: 'ruby_bench' },
    });
    fireEvent.keyDown(screen.getByTestId('bedrock-recipe-own-station'), { key: 'Enter' });
    expect(writer.calls).toEqual([
      [
        'set',
        'ruby:ruby_block_bedrock',
        '/merge',
        { 'minecraft:recipe_shaped': { priority: 3, tags: ['stonecutter'] } },
        'bedrock-recipe-priority',
      ],
      [
        'set',
        'ruby:ruby_block_bedrock',
        '/merge',
        { 'minecraft:recipe_shaped': { tags: ['stonecutter', 'ruby_bench'] } },
        undefined,
      ],
    ]);
  });

  it("adds a spawn condition to a mob's first condition, an unknown one a warning", async () => {
    const fox = element('ruby:fox', 'msm:entity');
    const writer = recorder();
    const extras = element('ruby:fox_bedrock_spawn_rules', 'msm:bedrock_extras', {
      file: 'spawn_rules',
      for: 'ruby:fox',
      merge: {
        'minecraft:spawn_rules': { conditions: [{ 'minecraft:made_up_filter': {} }] },
      },
    });
    render(
      <BedrockOnlySection
        project={mod('bedrock', [fox, extras])}
        element={fox}
        targetId="mc-26.4"
        writer={writer}
        readFacts={readFull}
      />,
    );
    expect(screen.getByText('Conditions')).toBeTruthy();
    await waitFor(() =>
      expect(screen.getByTestId('bedrock-component-shape').textContent).toBe(
        "Bedrock's list of spawn conditions does not name it, so it goes as you wrote it.",
      ),
    );
    fireEvent.change(screen.getByTestId('bedrock-component-name'), {
      target: { value: 'brightness_filter' },
    });
    expect(screen.getByTestId('bedrock-component-name-shape').textContent).toBe(
      'Bedrock names it; write its value as Bedrock reads it.',
    );
    fireEvent.click(screen.getByTestId('bedrock-component-add'));
    expect(writer.calls).toEqual([
      [
        'set',
        'ruby:fox_bedrock_spawn_rules',
        '/merge',
        {
          'minecraft:spawn_rules': {
            conditions: [{ 'minecraft:brightness_filter': {}, 'minecraft:made_up_filter': {} }],
          },
        },
        undefined,
      ],
    ]);
  });

  it("takes a function's lines and makes its extras on the first line", async () => {
    const writer = recorder();
    render(
      <BedrockOnlySection
        project={mod('bedrock', [GREET])}
        element={GREET}
        targetId="mc-26.4"
        writer={writer}
        readFacts={readFull}
      />,
    );
    expect(screen.queryByTestId('bedrock-extras-json')).toBeNull();
    fireEvent.change(screen.getByTestId('bedrock-function-lines-text'), {
      target: { value: 'say one\n\nsay two  ' },
    });
    expect(writer.calls).toEqual([
      [
        'add',
        'ruby:greet_bedrock',
        { append: ['say one', 'say two'], file: 'function', for: 'ruby:greet', merge: {} },
      ],
    ]);
  });

  it('edits the lines of function extras it has', () => {
    const writer = recorder();
    const extras = element('ruby:greet_bedrock', 'msm:bedrock_extras', {
      append: ['say one'],
      file: 'function',
      for: 'ruby:greet',
      merge: {},
    });
    render(
      <BedrockOnlySection
        project={mod('bedrock', [GREET, extras])}
        element={GREET}
        targetId="mc-26.4"
        writer={writer}
        readFacts={readFull}
      />,
    );
    const text = screen.getByTestId('bedrock-function-lines-text') as HTMLTextAreaElement;
    expect(text.value).toBe('say one');
    fireEvent.change(text, { target: { value: 'say one\nsay three' } });
    expect(writer.calls).toEqual([
      ['set', 'ruby:greet_bedrock', '/append', ['say one', 'say three'], 'bedrock-function-lines'],
    ]);
  });

  it('says how a loot table is laid out and edits it as JSON', () => {
    render(
      <BedrockOnlySection
        project={mod('bedrock', [LOOT])}
        element={LOOT}
        targetId="mc-26.4"
        writer={recorder()}
        readFacts={readFull}
      />,
    );
    expect(screen.getByTestId('bedrock-loot-words').textContent).toContain('item by item');
    expect(screen.getByTestId('bedrock-extras-json')).toBeTruthy();
    expect(screen.queryByTestId('bedrock-components')).toBeNull();
  });

  it('shows nothing in a Java mod', () => {
    const { container } = render(
      <BedrockOnlyOf project={mod(undefined, [GREET])} element={GREET} targetId="mc-26.4" />,
    );
    expect(container.innerHTML).toBe('');
  });

  it("renames a recipe's extras with it, and removes them with it but not with a block of its id", async () => {
    const id = (text: string) => text as ResourceLocation;
    const { session } = newSession(createMemoryFileSystem());
    expect(await session.newProject()).toEqual({ ok: true });
    session.addElement({ id: id('demo:ruby'), kind: 'msm:block' });
    session.addElement({
      id: id('demo:ruby'),
      kind: 'minecraft:recipe',
      data: {
        type: 'minecraft:crafting_shapeless',
        ingredients: ['minecraft:apple'],
        result: { id: 'minecraft:apple' },
      },
    });
    const writer = sessionWriter(session);
    writer.add(id('demo:ruby_recipe_bedrock'), {
      file: 'recipe',
      for: 'demo:ruby',
      merge: { 'minecraft:recipe_shapeless': { tags: ['stonecutter'] } },
    });
    writer.add(id('demo:ruby_bedrock'), { file: 'block', for: 'demo:ruby', merge: {} });
    const kinds = () =>
      (session.snapshot.project?.namespaces.flatMap((namespace) => namespace.elements) ?? [])
        .filter((one) => one.kind !== 'minecraft:pack_mcmeta')
        .map((one) => `${one.kind} ${one.id}`)
        .sort();
    session.removeElement(id('demo:ruby'), { kind: 'msm:block' });
    expect(kinds()).toEqual([
      'minecraft:recipe demo:ruby',
      'msm:bedrock_extras demo:ruby_recipe_bedrock',
    ]);
    expect(session.undo()).toBe(true);
    session.removeElement(id('demo:ruby'), { kind: 'minecraft:recipe' });
    expect(kinds()).toEqual(['msm:bedrock_extras demo:ruby_bedrock', 'msm:block demo:ruby']);
    expect(session.undo()).toBe(true);
    session.addElement({ id: id('demo:greet'), kind: 'minecraft:function', data: { lines: [] } });
    writer.add(id('demo:greet_bedrock'), {
      append: ['say hi'],
      file: 'function',
      for: 'demo:greet',
      merge: {},
    });
    expect(
      session.renameElement(id('demo:greet'), id('demo:hello'), { kind: 'minecraft:function' }),
    ).toMatchObject({ renamed: true });
    const renamed = findElement(
      session.snapshot.project as Project,
      id('demo:greet_bedrock'),
    ) as Element;
    expect((renamed.data as { for: string }).for).toBe('demo:hello');
    session.removeElement(id('demo:hello'));
    expect(kinds().filter((one) => one.includes('greet') || one.includes('hello'))).toEqual([]);
  });

  it('shows a function with its lines added on the On Bedrock tab', () => {
    const extras = element('ruby:greet_bedrock', 'msm:bedrock_extras', {
      append: ['say Bedrock'],
      file: 'function',
      for: 'ruby:greet',
      merge: {},
    });
    render(
      <MergedFilePart
        {...({
          project: mod('bedrock', [GREET, extras]),
          element: GREET,
          answer: {
            ok: true,
            element: null,
            leftOut: [],
            files: [
              {
                pack: 'behaviour',
                path: 'functions/ruby/greet.mcfunction',
                text: 'say hi\nsay Bedrock\n',
              },
            ],
          },
          lowering: undefined,
          readProjectAsset: () => Promise.resolve(null),
          folders: {},
          webgl: false,
        } as unknown as PartProps)}
      />,
    );
    expect(screen.getByTestId('on-bedrock-merged-text').textContent).toBe('say hi\nsay Bedrock\n');
  });
});
