// @vitest-environment happy-dom
/// <reference types="node" />
/**
 * B850 (ADR 0137 D2): Studio layouts and sections from a plugin's data, through `ElementForm`
 * over a command stack, so every edit is an undo step. The sample plugin's greeting gets a
 * layout Studio with More options in plain words; a layout naming a path its schema lacks is
 * refused with the path; the three Studios of spike B840 S12 (Objective, Potion, Block) written
 * as layouts pass the real schemas, draw what the inventory says they draw and exercise the seven
 * additions; a data section on a built-in kind is headed "From <plugin>" and writes the
 * plugin's bag.
 */
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import {
  CommandStack,
  commands,
  type Element,
  type Json,
  type Project,
  type ResourceLocation,
} from '@msm/core';
import type { ElementKind, StudioLayout } from '@msm/plugin-api';
import blocksItemsPlugin from '@msm/plugin-blocks-items';
import gamesPlugin from '@msm/plugin-games';
import { createSchemaIndex, parseVanillaMcdocSymbols, type SchemaIndex } from '@msm/schemas';
import { builtInTargets, readVendoredJson } from '@msm/targets';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { useEffect, useReducer } from 'react';
import { afterEach, beforeAll, describe, expect, it, onTestFinished, vi } from 'vitest';
import { rememberMoreOptions } from '../../../../src/renderer/src/components/ui/MoreOptions';
import { mergeExternalSymbols } from '../../../../src/renderer/src/session/schema-context';
import { ElementForm } from '../../../../src/renderer/src/studios/ElementForm';
import {
  type PluginStudioData,
  setPluginStudioData,
} from '../../../../src/renderer/src/studios/plugin/plugin-studio-host';
import { studios as pluginStudios } from '../../../../src/renderer/src/studios/plugin/studios';
import { checkLayout, fieldPaths } from '../../../../src/renderer/src/studios/plugin/widgets';
import type { StudioEntry } from '../../../../src/renderer/src/studios/types';
import type { SchemaContextState } from '../../../../src/renderer/src/studios/use-schema-context';
import { element } from '../../fixtures';
import { LAZY_CHUNK_TIMEOUT_MS, PRELOAD_TIMEOUT_MS, preloadChunks } from '../../lazy-chunks';
import { expectPlain } from '../../plain-sweep';
import { schemaState } from '../blocks-items/harness';
import {
  BLOCK_LAYOUT,
  BLOCK_PARTS,
  GREETING_KIND,
  GREETING_LAYOUT,
  GREETING_SCHEMA,
  GREETING_SYMBOLS,
  layoutShare,
  OBJECTIVE_LAYOUT,
  OBJECTIVE_PARTS,
  POTION_LAYOUT,
  POTION_PARTS,
} from './layout-fixtures';

const bundle = builtInTargets[0] as (typeof builtInTargets)[number];
let index: SchemaIndex;
let schema: SchemaContextState;

/** Under happy-dom, vendored URLs read `http://localhost:<port>/@fs/<path>`. */
function toPath(url: URL): string {
  if (url.protocol === 'file:') return fileURLToPath(url.href);
  return decodeURIComponent(url.pathname.slice('/@fs'.length));
}

beforeAll(async () => {
  const raw = await readVendoredJson(bundle, 'vanillaMcdocSymbols', (url) => readFile(toPath(url)));
  index = createSchemaIndex(
    mergeExternalSymbols(parseVanillaMcdocSymbols(raw), [
      parseVanillaMcdocSymbols(GREETING_SYMBOLS),
    ]),
    { mcVersion: bundle.target.mcVersion },
  );
  schema = schemaState(bundle, index);
  await preloadChunks(
    () => import('../../../../src/renderer/src/studios/plugin/LayoutStudio'),
    () => import('../../../../src/renderer/src/studios/plugin/LayoutSection'),
  );
}, PRELOAD_TIMEOUT_MS);

afterEach(() => {
  cleanup();
  setPluginStudioData(null);
  localStorage.clear();
});

const GREETING: ElementKind = {
  id: GREETING_KIND,
  schema: GREETING_SCHEMA,
  folder: 'greeting',
  defaultData: { message: 'Hello!' },
  lower: () => [],
};
const KINDS: ElementKind[] = [
  GREETING,
  ...(gamesPlugin.contributes.elementKinds ?? []),
  ...(blocksItemsPlugin.contributes.elementKinds ?? []),
];
const kindOf = (id: string): ElementKind => {
  const kind = KINDS.find((entry) => entry.id === id);
  if (kind === undefined) throw new Error(`No kind ${id}.`);
  return kind;
};
const nodeOf = (kind: string) => index.resolveSchemaRef(kindOf(kind).schema);

const projectOf = (...elements: Element[]): Project => ({
  formatVersion: 1,
  name: 'Demo',
  targets: [],
  plugins: [],
  settings: {},
  namespaces: [{ name: 'demo', elements, assets: [] }],
});

function Harness(props: {
  stack: CommandStack;
  id: ResourceLocation;
  studios?: readonly StudioEntry[];
}) {
  const [, rerender] = useReducer((count: number) => count + 1, 0);
  useEffect(() => props.stack.subscribe(() => rerender()), [props.stack]);
  const subject = props.stack.state.namespaces[0]?.elements.find((entry) => entry.id === props.id);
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
      {...(props.studios === undefined ? {} : { studios: props.studios })}
    />
  );
}

/** The plugin data with `layouts` and `sections`, writing bags on `stack`. */
function publishData(
  stack: CommandStack,
  layouts: readonly { kind: string; data: StudioLayout | Record<string, unknown> }[],
  sections: readonly Record<string, unknown>[] = [],
): PluginStudioData {
  const data: PluginStudioData = {
    layouts: layouts.map((entry) => ({
      pluginId: 'sample.greetings',
      pluginName: 'Greetings',
      kind: entry.kind,
      data: entry.data as Record<string, unknown>,
    })),
    sections: sections.map((section) => ({
      pluginId: 'sample.greetings',
      pluginName: 'Greetings',
      kind: String(section.kind),
      data: section,
    })),
    setPluginValue: (elementId, pluginId, pointer, value, options) =>
      stack.execute(
        commands.setElementPluginValue(elementId, pluginId, pointer, value, options ?? {}),
      ),
  };
  setPluginStudioData(data);
  return data;
}

function renderOn(
  subject: Element,
  layouts: readonly { kind: string; data: StudioLayout | Record<string, unknown> }[],
  options: { studios?: readonly StudioEntry[]; sections?: Record<string, unknown>[] } = {},
) {
  const stack = new CommandStack(projectOf(subject));
  publishData(stack, layouts, options.sections);
  const view = render(
    <Harness
      stack={stack}
      id={subject.id}
      {...(options.studios === undefined ? {} : { studios: options.studios })}
    />,
  );
  const current = () =>
    stack.state.namespaces[0]?.elements.find((entry) => entry.id === subject.id) as Element;
  const data = () => current().data as { [key: string]: Json };
  return { stack, data, current, container: view.container };
}

const find = (testId: string) =>
  screen.findByTestId(testId, {}, { timeout: LAZY_CHUNK_TIMEOUT_MS });
const field = (pointer: string) => `layout-field${pointer.replaceAll('/', '-')}`;
const type = (input: HTMLElement, value: string) => {
  act(() => {
    fireEvent.change(input, { target: { value } });
  });
};

describe('the sample plugin greeting with a layout Studio', () => {
  const greeting = () =>
    element('demo:hello' as ResourceLocation, GREETING_KIND, { message: 'Hi', colour: 'gold' });

  it('draws the layout with More options in plain words and edits as undoable steps', async () => {
    // The default view: More options start closed (the test setup opens them).
    const host = window as { msmMoreOptionsOpen?: boolean };
    host.msmMoreOptionsOpen = false;
    onTestFinished(() => {
      host.msmMoreOptionsOpen = true;
    });
    const { data, stack, container } = renderOn(greeting(), [
      { kind: GREETING_KIND, data: GREETING_LAYOUT },
    ]);
    const studio = await find('plugin-layout-studio');
    expect(within(studio).getByText('What it says')).toBeTruthy();
    expect(within(studio).getByText('Every player sees this when the world loads.')).toBeTruthy();
    expect(screen.getByTestId('layout-note').textContent).toBe(
      'Players see "Hi" when the world loads.',
    );
    // The colour by name is under the section's More options, closed at first.
    expect(screen.queryByText('Colour by name')).toBeNull();
    expect(screen.getByTestId('every-setting')).toBeTruthy();
    expectPlain(container);
    const more = await find('more-options-plugin-layout-words');
    act(() => {
      more.click();
    });
    expect(await screen.findByText('Colour by name')).toBeTruthy();
    expectPlain(container);

    type(screen.getByTestId(field('/message')), 'Hello there');
    expect(data().message).toBe('Hello there');
    expect(screen.getByTestId('layout-note').textContent).toBe(
      'Players see "Hello there" when the world loads.',
    );
    stack.undo();
    expect(data().message).toBe('Hi');
  });

  it('is chosen only for a kind of the plugin with a layout', () => {
    const [entry] = pluginStudios;
    expect(entry?.matches?.(greeting(), GREETING)).toBe(false);
    setPluginStudioData({
      layouts: [{ pluginId: 'p', pluginName: 'P', kind: GREETING_KIND, data: {} }],
      sections: [],
    });
    expect(entry?.matches?.(greeting(), GREETING)).toBe(true);
  });

  it('refuses a layout that names a path the schema lacks, with the path', async () => {
    const broken = {
      ...GREETING_LAYOUT,
      sections: [
        {
          id: 'words',
          title: 'What it says',
          items: [{ type: 'field', path: '/nope/deeper', label: 'Nope', widget: 'text' }],
        },
      ],
    };
    renderOn(greeting(), [{ kind: GREETING_KIND, data: broken }]);
    await find('plugin-layout-refused');
    expect(screen.getByRole('alert').textContent).toContain('/nope/deeper');
    expect(screen.getByRole('alert').textContent).toContain('Greetings');
    expect(screen.getAllByTestId('schema-form').length).toBeGreaterThan(0);
  });

  it('refuses a layout that is not well formed, saying where', async () => {
    const broken = {
      kind: GREETING_KIND,
      sections: [
        {
          id: 'a',
          title: 'A',
          items: [{ type: 'field', path: '/message', label: 'M', widget: 'html' }],
        },
      ],
    };
    renderOn(greeting(), [{ kind: GREETING_KIND, data: broken }]);
    await find('plugin-layout-refused');
    expect(screen.getByRole('alert').textContent).toContain('sections[0].items[0].widget');
  });
});

describe('three Studios of spike B840 S12 written as layouts', () => {
  it.each([
    ['msm:objective', OBJECTIVE_LAYOUT, OBJECTIVE_PARTS, 92.3],
    ['msm:potion', POTION_LAYOUT, POTION_PARTS, 81.5],
    ['msm:block', BLOCK_LAYOUT, BLOCK_PARTS, 74.5],
  ] as const)('%s passes its schema and draws %#', (kind, layout, parts, share) => {
    const checked = checkLayout(layout, nodeOf(kind));
    expect(checked.ok ? 'ok' : checked.message).toBe('ok');
    expect(layoutShare(parts)).toBe(share);
    expect(fieldPaths(layout.sections.flatMap((section) => section.items)).length).toBeGreaterThan(
      0,
    );
  });

  it('Objective: choices from the facts, an optional part, one of several shapes, shown when, text with values', async () => {
    const subject = element(
      'demo:points' as ResourceLocation,
      'msm:objective',
      structuredClone(kindOf('msm:objective').defaultData as Json),
    );
    const { data, container } = renderOn(
      subject,
      [{ kind: 'msm:objective', data: OBJECTIVE_LAYOUT }],
      {
        studios: pluginStudios,
      },
    );
    await find('plugin-layout-studio');
    // More options start open in component tests: the choice and the text as the game writes it.
    const criterion = screen
      .getAllByTestId(field('/criterion'))
      .find((node) => node instanceof HTMLSelectElement) as HTMLSelectElement;
    expect([...criterion.options].map((option) => option.textContent)).toContain(
      'Only what your rules do',
    );
    expect(screen.queryByTestId('layout-one-of')).toBeNull();
    act(() => {
      screen.getByTestId('layout-optional-number_format').click();
    });
    expect(data().number_format).toEqual({ type: 'blank' });
    const shape = screen.getByTestId('layout-one-of-number_format') as HTMLSelectElement;
    act(() => {
      fireEvent.change(shape, { target: { value: '1' } });
    });
    expect(data().number_format).toEqual({ type: 'fixed', text: '' });
    type(screen.getByTestId(field('/number_format/text')), 'Win');
    expect(data().number_format).toEqual({ type: 'fixed', text: 'Win' });
    act(() => {
      fireEvent.change(shape, { target: { value: '2' } });
    });
    expect(screen.queryByTestId(field('/number_format/text'))).toBeNull();
    act(() => {
      (screen.getByTestId(field('/number_format/bold')) as HTMLInputElement).click();
    });
    expect(data().number_format).toEqual({ type: 'styled', bold: true });
    act(() => {
      (screen.getByTestId(field('/number_format/bold')) as HTMLInputElement).click();
    });
    expect(data().number_format).toEqual({ type: 'styled' });
    expect(container.textContent).toContain('/scoreboard players add @s demo.points 1');
  });

  it('Potion: a list, shown differently from stored, shown when and an empty field that removes its object', async () => {
    const subject = element(
      'demo:speedy' as ResourceLocation,
      'msm:potion',
      structuredClone(kindOf('msm:potion').defaultData as Json),
    );
    const { data } = renderOn(subject, [{ kind: 'msm:potion', data: POTION_LAYOUT }], {
      studios: pluginStudios,
    });
    await find('plugin-layout-studio');
    const effects = () => data().effects as { [key: string]: Json }[];
    const rows = () => screen.getAllByTestId('layout-list-row');
    expect(rows().length).toBe(effects().length);
    const remove = within(rows()[0] as HTMLElement).getByRole('button', { name: /Remove/ });
    expect((remove as HTMLButtonElement).disabled).toBe(effects().length <= 1);
    act(() => {
      screen.getByTestId('layout-list-add-effects').click();
    });
    expect(effects().at(-1)).toEqual({ id: 'minecraft:speed', duration_ticks: 3600 });
    const last = effects().length - 1;
    // Ticks shown in seconds; a level shown as the amplifier plus one.
    const time = screen.getByTestId(field(`/effects/${last}/duration_ticks`)) as HTMLInputElement;
    expect(time.value).toBe('180');
    type(time, '90');
    expect(effects()[last]?.duration_ticks).toBe(1800);
    type(screen.getByTestId(field(`/effects/${last}/amplifier`)), '3');
    expect(effects()[last]?.amplifier).toBe(2);
    // A toggle that leaves its default out.
    const particles = screen.getByTestId(
      field(`/effects/${last}/show_particles`),
    ) as HTMLInputElement;
    expect(particles.checked).toBe(true);
    act(() => particles.click());
    expect(effects()[last]?.show_particles).toBe(false);
    act(() => particles.click());
    expect('show_particles' in (effects()[last] as object)).toBe(false);
    // An emptied ingredient removes the brewing object; the note shows while it is not brewed.
    expect(screen.queryByText(/Not brewed/)).toBeNull();
    const reagent = await find(`${field('/brewing/reagent')}-raw`);
    type(reagent, '');
    expect('brewing' in data()).toBe(false);
    expect(screen.getByText(/Not brewed/)).toBeTruthy();
    expect(screen.queryByTestId(field('/brewing/base'))).toBeNull();
    type(screen.getByTestId(`${field('/brewing/reagent')}-raw`), 'minecraft:sugar');
    expect(data().brewing).toEqual({ reagent: 'minecraft:sugar' });
    expect(screen.queryByText(/Not brewed/)).toBeNull();
  });

  it('Block: shown when by type, choices from the data, and the optional shape', async () => {
    const subject = element('demo:ruby_block' as ResourceLocation, 'msm:block', {
      ...(structuredClone(kindOf('msm:block').defaultData as Json) as object),
      events: { 'demo:glow': { actions: [] } },
    } as Json);
    const { data } = renderOn(subject, [{ kind: 'msm:block', data: BLOCK_LAYOUT }], {
      studios: pluginStudios,
    });
    await find('plugin-layout-studio');
    expect(screen.queryByText('Crop')).toBeNull();
    const interact = screen.getByTestId(
      field('/components/msm:on_interact/event'),
    ) as HTMLSelectElement;
    expect([...interact.options].map((option) => option.textContent)).toContain('Glow');
    act(() => {
      fireEvent.change(interact, { target: { value: '0' } });
    });
    expect((data().components as { [key: string]: Json })['msm:on_interact']).toEqual({
      event: 'demo:glow',
    });
    act(() => {
      screen.getByTestId('layout-optional-components-msm:shape').click();
    });
    expect((data().components as { [key: string]: Json })['msm:shape']).toEqual({
      preset: 'slab_bottom',
    });
    expect(screen.queryByTestId('layout-list-components-msm:shape-boxes')).toBeNull();
  });
});

describe('a data section on a built-in kind', () => {
  const SECTION = {
    id: 'sample.greetings:notes',
    kind: 'msm:potion',
    title: 'Greeting when drunk',
    help: 'What a player is told when they drink it.',
    where: 'meta',
    items: [{ type: 'field', path: '/said', label: 'Words', widget: 'text' }],
  };
  const DATA_SECTION = {
    id: 'sample.greetings:name',
    kind: 'msm:potion',
    title: 'Name',
    items: [{ type: 'field', path: '/display_name', label: 'Shown name', widget: 'text' }],
  };

  it('is headed "From <plugin>", sits above Every setting and writes the bag or the data', async () => {
    const subject = element(
      'demo:speedy' as ResourceLocation,
      'msm:potion',
      structuredClone(kindOf('msm:potion').defaultData as Json),
    );
    rememberMoreOptions('every-setting', false);
    const { current, stack, container } = renderOn(subject, [], {
      studios: [],
      sections: [SECTION, DATA_SECTION],
    });
    const section = await find('plugin-section-sample-greetings-notes');
    expect(within(section).getByText('From Greetings')).toBeTruthy();
    expect(within(section).getByText('Greeting when drunk')).toBeTruthy();
    const order = [...container.querySelectorAll('[data-testid]')].map((node) =>
      node.getAttribute('data-testid'),
    );
    expect(order.indexOf('plugin-sections')).toBeGreaterThan(order.indexOf('schema-form'));
    type(within(section).getByTestId(field('/said')), 'Cheers');
    expect(current().meta.plugins).toEqual({ 'sample.greetings': { said: 'Cheers' } });
    expect((current().data as { display_name?: string }).display_name).toBeUndefined();
    type(screen.getByTestId(field('/display_name')), 'Speedy');
    expect((current().data as { display_name?: string }).display_name).toBe('Speedy');
    stack.undo();
    stack.undo();
    expect('plugins' in current().meta).toBe(false);
    expectPlain(section);
  });

  it('refuses a data section that names a path the kind lacks', async () => {
    const subject = element(
      'demo:speedy' as ResourceLocation,
      'msm:potion',
      structuredClone(kindOf('msm:potion').defaultData as Json),
    );
    renderOn(subject, [], {
      studios: [],
      sections: [
        {
          ...DATA_SECTION,
          items: [{ type: 'field', path: '/colour_of_glass', label: 'X', widget: 'text' }],
        },
      ],
    });
    const section = await find('plugin-section-sample-greetings-name');
    expect(within(section).getByRole('alert').textContent).toContain('/colour_of_glass');
  });
});
