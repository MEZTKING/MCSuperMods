// @vitest-environment happy-dom
/// <reference types="node" />
/**
 * B852 (ADR 0137 D2 `views`, D3, D5, D8): a plugin's views in the app's places, over plugins
 * running in the real worker bootstrap and host checks.
 *
 * - The coded Studio of a plugin's own kind edits an element of a real session as an ordinary,
 *   undoable edit; a plugin cannot give a built-in kind (or another plugin's) a Studio.
 * - A coded section writes the plugin's own bag on a built-in kind.
 * - A right-dock panel survives its plugin's reload.
 * - The hostile plugin cannot open a dialog without the user's action, over the question before
 *   install, or for a view it does not have; with the user's action its dialog opens in the
 *   app's frame and an event closes it.
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Element, Json, Project, ResourceLocation } from '@msm/core';
import { definePlugin, type Plugin } from '@msm/plugin-api';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useEffect, useReducer } from 'react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  collectPluginCommands,
  type PluginCommand,
  type PluginCommandMessage,
  PluginCommandRunner,
} from '../../../src/renderer/src/commands/plugin-commands';
import { InstallQuestion } from '../../../src/renderer/src/components/plugins/InstallQuestion';
import PluginDialogHost from '../../../src/renderer/src/components/plugins/PluginDialogHost';
import { RightDock } from '../../../src/renderer/src/components/RightDock';
import type { PluginRegistry } from '../../../src/renderer/src/plugins/registry';
import { useUiStore } from '../../../src/renderer/src/store/ui-store';
import { connectPluginViews } from '../../../src/renderer/src/studios/plugin/connect-views';
import {
  connectPluginStudios,
  type PluginStudioSource,
  pluginStudioData,
  setPluginStudioData,
  viewSectionsFor,
  viewStudioFor,
} from '../../../src/renderer/src/studios/plugin/plugin-studio-host';
import {
  closePluginDialog,
  pluginViewsState,
} from '../../../src/renderer/src/studios/plugin/plugin-views';
import { studios as pluginStudios } from '../../../src/renderer/src/studios/plugin/studios';
import ViewSections from '../../../src/renderer/src/studios/plugin/ViewSection';
import { setPluginViewApp } from '../../../src/renderer/src/studios/plugin/view-app';
import {
  openPluginView,
  pluginViewDataFrom,
} from '../../../src/renderer/src/studios/plugin/view-data';
import { ordinaryEdits, pointerOf } from '../../../src/renderer/src/studios/plugin/view-mount';
import type { StudioProps, StudioSectionSlotProps } from '../../../src/renderer/src/studios/types';
import { pluginManifestSchema } from '../../../src/shared/ipc-contract';
import type { PluginManifest, StagedPluginPackage } from '../../../src/shared/platform';
import { aiSession } from '../ai-fixtures';
import { LAZY_CHUNK_TIMEOUT_MS, PRELOAD_TIMEOUT_MS, preloadChunks } from '../lazy-chunks';
import { startViewPlugins, viewsBundle, viewsManifest } from './harness';

beforeAll(async () => {
  await preloadChunks(
    () => import('../../../src/renderer/src/plugins/views/ViewHost'),
    () => import('../../../src/renderer/src/components/plugins/PluginDialog'),
    () => import('../../../src/renderer/src/components/plugins/PluginDock'),
    () => import('../../../src/renderer/src/studios/plugin/LayoutStudio'),
  );
}, PRELOAD_TIMEOUT_MS);

const registries: PluginRegistry[] = [];
const undos: (() => void)[] = [];
afterEach(() => {
  cleanup();
  for (const undo of undos.splice(0)) undo();
  for (const registry of registries.splice(0)) registry.terminate();
  setPluginStudioData(null);
  closePluginDialog();
  localStorage.clear();
});

const find = (testId: string) =>
  screen.findByTestId(testId, {}, { timeout: LAZY_CHUNK_TIMEOUT_MS });
const findText = (text: string) => screen.findByText(text, {}, { timeout: LAZY_CHUNK_TIMEOUT_MS });

/** What the views need of the first paint, as `main.tsx` hands it in. */
const STUDIO = {
  get: pluginStudioData,
  set: setPluginStudioData,
  selectedId: () => useUiStore.getState().selectedId,
  showPanels: () => useUiStore.getState().setRightDock('plugins'),
};

/** A session-like stand-in for the views' services: a mod is open. */
function openMod(): Parameters<typeof connectPluginViews>[1] {
  return {
    snapshot: { root: '/mods/demo', project: {} },
    target: { id: 'mc-test' } as never,
    subscribe: () => () => undefined,
  };
}

/** The registry as the Studio data reads it, with `kinds` as the plugin's own. */
function sourceOf(
  registry: PluginRegistry,
  kinds: Record<string, string[]> = {},
): PluginStudioSource {
  return {
    appPoints: (point) => registry.appPoints(point),
    get states() {
      return registry.states;
    },
    plugins: Object.entries(kinds).map(([id, list]) => ({
      id,
      contributes: { elementKinds: list.map((kind) => ({ id: kind })) },
    })),
    subscribe: (listener) => registry.subscribe(listener),
  };
}

/** The registry as the views read it, with `kinds` as the plugin's own and `sections` given. */
function viewSourceOf(
  registry: PluginRegistry,
  kinds: Record<string, string[]>,
  sections?: readonly { pluginId: string; entry: { data: Record<string, unknown> } }[],
): Parameters<typeof connectPluginViews>[0] {
  const { plugins } = sourceOf(registry, kinds);
  return {
    callApp: registry.callApp.bind(registry),
    handCanvas: registry.handCanvas.bind(registry),
    userAction: registry.userAction.bind(registry),
    reload: registry.reload.bind(registry),
    subscribe: registry.subscribe.bind(registry),
    appPoints: (point) =>
      point === 'studioSections' && sections !== undefined
        ? (sections as ReturnType<PluginRegistry['appPoints']>)
        : registry.appPoints(point),
    get states() {
      return registry.states;
    },
    plugins,
  };
}

describe('the views’ data', () => {
  const point = (pluginId: string, data: Record<string, unknown>) => ({
    pluginId,
    entry: { data },
  });

  it('keeps a coded Studio only for one of the plugin’s own kinds', () => {
    const data = pluginViewDataFrom({
      appPoints: (name) =>
        name === 'views'
          ? [
              point('cards', {
                id: 'cards.studio',
                place: 'studio',
                kind: 'cards:card',
                title: 'Card',
              }),
              // Built-in kinds and another plugin's kinds cannot be taken over.
              point('cards', {
                id: 'cards.block',
                place: 'studio',
                kind: 'msm:block',
                title: 'Block',
              }),
              point('cards', {
                id: 'cards.theirs',
                place: 'studio',
                kind: 'tools:board',
                title: 'Board',
              }),
              point('tools', {
                id: 'tools.board',
                place: 'studio',
                kind: 'tools:board',
                title: 'Board',
              }),
              // A second Studio for a kind already taken, a place the host does not know.
              point('cards', {
                id: 'cards.again',
                place: 'studio',
                kind: 'cards:card',
                title: 'Again',
              }),
              point('cards', { id: 'cards.odd', place: 'window', title: 'Odd' }),
              point('cards', { id: 'cards.panel', place: 'panel', title: 'x'.repeat(300) }),
            ]
          : name === 'studioSections'
            ? [
                point('cards', {
                  id: 'cards.on-block',
                  kind: 'msm:block',
                  title: 'Card',
                  view: 'cards.section',
                }),
                point('cards', {
                  id: 'cards.missing',
                  kind: 'msm:block',
                  title: 'Gone',
                  view: 'cards.nothing',
                }),
              ]
            : [],
      states: [
        { id: 'cards', name: 'Cards' },
        { id: 'tools', name: 'Tools' },
      ],
      plugins: [
        { id: 'cards', contributes: { elementKinds: [{ id: 'cards:card' }] } },
        { id: 'tools', contributes: { elementKinds: [{ id: 'tools:board' }] } },
      ],
    });
    const state = { layouts: [], sections: [], ...data };
    expect(viewStudioFor(state, 'cards:card')?.id).toBe('cards.studio');
    expect(viewStudioFor(state, 'msm:block')).toBeUndefined();
    expect(viewStudioFor(state, 'tools:board')?.pluginId).toBe('tools');
    expect(data.views.map((view) => view.id)).toEqual([
      'cards.studio',
      'tools.board',
      'cards.panel',
    ]);
    expect(data.views[2]?.title.length).toBe(120);
    // Sections on a built-in kind are allowed; one naming no section view says so when drawn.
    const sections = viewSectionsFor(state, 'msm:block');
    expect(sections.map((entry) => [entry.data.id, entry.view?.id])).toEqual([
      ['cards.on-block', undefined],
      ['cards.missing', undefined],
    ]);
  });

  it('keeps a stopped plugin’s views until it runs again', () => {
    const views = [point('cards', { id: 'cards.panel', place: 'panel', title: 'Cards' })];
    const source = (running: boolean) => ({
      appPoints: (name: string) => (name === 'views' && running ? views : []),
      states: [{ id: 'cards', name: 'Cards', ...(running ? {} : { stopped: { reason: 'off' } }) }],
      plugins: [],
    });
    const first = pluginViewDataFrom(source(true));
    const stopped = pluginViewDataFrom(source(false), first);
    expect(stopped.views.map((view) => view.id)).toEqual(['cards.panel']);
    const removed = pluginViewDataFrom({ ...source(false), states: [] }, stopped);
    expect(removed.views).toEqual([]);
  });

  it('reads an edit of the open thing as ordinary edits, anything else not', () => {
    expect(pointerOf(['a', 0, 'b/c', 'd~e'])).toBe('/a/0/b~1c/d~0e');
    expect(pointerOf(['a', -1])).toBeNull();
    expect(pointerOf([{}])).toBeNull();
    const set = (elementId: string, path: unknown[], where?: 'meta') => ({
      op: 'set' as const,
      elementId: elementId as ResourceLocation,
      path: path as string[],
      value: 1,
      ...(where === undefined ? {} : { where }),
    });
    expect(
      ordinaryEdits({ title: 'T', changes: [set('a:b', ['x']), set('a:b', ['y'], 'meta')] }, 'a:b'),
    ).toEqual([
      { where: 'data', pointer: '/x', value: 1 },
      { where: 'meta', pointer: '/y', value: 1 },
    ]);
    expect(ordinaryEdits({ title: 'T', changes: [set('a:c', ['x'])] }, 'a:b')).toBeNull();
    expect(ordinaryEdits({ title: 'T', changes: [set('a:b', ['x'])] }, undefined)).toBeNull();
    expect(
      ordinaryEdits(
        {
          title: 'T',
          changes: [{ op: 'add', id: 'a:n' as ResourceLocation, kind: 'k', data: {} }],
        },
        'a:b',
      ),
    ).toBeNull();
  });
});

/** The plugin of the coded Studio: its own kind `cards:card`. */
const CARD_STUDIO = `{
  id: 'test.card-studio',
  place: 'studio',
  kind: 'cards:card',
  title: 'Card',
  render: ({ element }) => ({
    type: 'Column',
    children: [
      { type: 'Text', id: 'says', text: 'Says: ' + ((element && element.data.message) || '') },
      { type: 'TextField', id: 'message', label: 'Message', value: (element && element.data.message) || '' },
      { type: 'Button', id: 'other', label: 'Change another thing' },
    ],
  }),
  onEvent: ({ nodeId, event, element }) =>
    nodeId === 'message'
      ? { changeset: { title: 'Message', changes: [{ op: 'set', elementId: element.id, path: ['message'], value: event.value }] } }
      : { changeset: { title: 'Other', changes: [{ op: 'set', elementId: 'demo:other', path: ['message'], value: 'x' }] } },
}`;

/** In process, the kind the Studio is for, so the session knows it. */
const cardsPlugin: Plugin = definePlugin({
  id: 'cards',
  apiVersion: '^1.0.0',
  contributes: {
    elementKinds: [
      {
        id: 'cards:card',
        schema: '::cards::Card',
        folder: 'card',
        defaultData: { message: '' },
        lower: () => [],
      },
    ],
  },
});

/** Draws the coded Studio over the session's element, again after each change. */
function StudioHarness(props: {
  session: Awaited<ReturnType<typeof aiSession>>['session'];
  id: ResourceLocation;
}) {
  const { session, id } = props;
  const [, bump] = useReducer((count: number) => count + 1, 0);
  useEffect(() => session.subscribe(() => bump()), [session]);
  const element = session.snapshot.project?.namespaces
    .flatMap((namespace) => namespace.elements)
    .find((entry) => entry.id === id);
  if (element === undefined) return null;
  const props2 = {
    element,
    onChange: (pointer: string, value: Json | undefined, options?: { coalesce?: string }) =>
      session.setElementValue(id, pointer, value, options ?? {}),
    form: <div data-testid="the-form" />,
  } as unknown as StudioProps;
  // Through the Studio entry, as `ElementForm` finds it: the coded Studio wins.
  const [entry] = pluginStudios;
  if (entry === undefined || entry.matches?.(element, {} as never) !== true) return null;
  const Studio = entry.component;
  return <Studio {...props2} />;
}

const elementOf = (project: Project | null, id: string): Element | undefined =>
  project?.namespaces.flatMap((namespace) => namespace.elements).find((entry) => entry.id === id);

/** The `message` of a card. */
const messageOf = (project: Project | null, id: string): unknown =>
  (elementOf(project, id)?.data as { message?: unknown } | undefined)?.message;

describe('a coded Studio (session)', () => {
  it('edits an element as an ordinary edit, and Undo takes it back', async () => {
    const registry = await startViewPlugins([
      { manifest: viewsManifest('test.views', [], 'Cards'), main: viewsBundle(CARD_STUDIO) },
    ]);
    registries.push(registry);
    // A session with the plugin's kind (main.tsx hands the registry's facades over the same way).
    const { session } = await aiSession();
    session.setExternalPlugins({
      plugins: [cardsPlugin],
      symbols: [],
      status: { states: [], subscribe: () => () => undefined },
    });
    const id = 'demo:hello' as ResourceLocation;
    session.addElement({ id, kind: 'cards:card', data: { message: 'Hi' } });
    session.addElement({
      id: 'demo:other' as ResourceLocation,
      kind: 'cards:card',
      data: { message: '' },
    });
    // The kind is the plugin's own (its facade lists it), so its view is the kind's Studio.
    undos.push(connectPluginStudios(sourceOf(registry, { 'test.views': ['cards:card'] }), session));
    undos.push(
      connectPluginViews(viewSourceOf(registry, { 'test.views': ['cards:card'] }), session, STUDIO),
    );
    const applied = vi.fn();
    undos.push(setPluginViewApp({ applyChange: applied, say: vi.fn() }));
    render(<StudioHarness session={session} id={id} />);
    const studio = await find('plugin-view-studio');
    expect(studio.textContent).toContain('From Cards');
    await findText('Says: Hi');
    const undoBefore = session.snapshot.undoLabel;

    const field = within(studio).getByRole('textbox', { name: 'Message' });
    fireEvent.change(field, { target: { value: 'Hello' } });
    await waitFor(() => expect(messageOf(session.snapshot.project, id)).toBe('Hello'));
    // The view follows the element by itself.
    await findText('Says: Hello');
    // An ordinary edit: no sheet, no toast, one step on the session's own stack.
    expect(applied).not.toHaveBeenCalled();
    expect(session.snapshot.canUndo).toBe(true);
    expect(session.snapshot.undoLabel).not.toBe(undoBefore);

    act(() => {
      session.undo();
    });
    expect(messageOf(session.snapshot.project, id)).toBe('Hi');
    await findText('Says: Hi');

    // A change of another thing is not an ordinary edit: it goes to the app's changes (D5),
    // here refused by the host first (no project:write), so nothing reaches the app.
    fireEvent.click(within(studio).getByRole('button', { name: 'Change another thing' }));
    await within(studio).findByTestId('plugin-view-notice', {}, { timeout: LAZY_CHUNK_TIMEOUT_MS });
    expect(applied).not.toHaveBeenCalled();
    expect(messageOf(session.snapshot.project, 'demo:other')).toBe('');
  });
});

/** A coded section on `msm:block` keeping its notes in the plugin's own bag. */
const SECTION_VIEW = `{
  id: 'test.notes',
  place: 'section',
  title: 'Notes',
  render: ({ element }) => {
    const bag = (element && element.meta.plugins && element.meta.plugins['test.views']) || {};
    return {
      type: 'Column',
      children: [
        { type: 'Text', id: 'note', text: 'Note: ' + (bag.note || 'none') },
        { type: 'Button', id: 'mark', label: 'Remember' },
      ],
    };
  },
  onEvent: ({ element }) => ({
    changeset: { title: 'Note', changes: [{ op: 'set', elementId: element.id, where: 'meta', path: ['note'], value: 'kept' }] },
  }),
}`;

describe('a coded section on a built-in kind', () => {
  it('is headed “From <plugin>” and writes the plugin’s own bag as an ordinary edit', async () => {
    const registry = await startViewPlugins([
      { manifest: viewsManifest('test.views', [], 'Notes'), main: viewsBundle(SECTION_VIEW) },
    ]);
    registries.push(registry);
    const { session } = await aiSession();
    const id = 'demo:ruby_block' as ResourceLocation;
    session.addElement({ id, kind: 'msm:block' });
    const base = sourceOf(registry);
    const sections = [
      {
        pluginId: 'test.views',
        entry: {
          data: { id: 'test.notes-section', kind: 'msm:block', title: 'Notes', view: 'test.notes' },
        },
      },
    ];
    undos.push(
      connectPluginStudios(
        {
          ...base,
          appPoints: (point) => (point === 'studioSections' ? sections : base.appPoints(point)),
        },
        session,
      ),
    );
    undos.push(connectPluginViews(viewSourceOf(registry, {}, sections), session, STUDIO));
    const entries = viewSectionsFor(pluginStudioData(), 'msm:block');
    expect(entries.map((entry) => entry.view?.id)).toEqual(['test.notes']);

    function SectionHarness() {
      const [, bump] = useReducer((count: number) => count + 1, 0);
      useEffect(() => session.subscribe(() => bump()), []);
      const element = elementOf(session.snapshot.project, id);
      if (element === undefined) return null;
      const props = {
        project: session.snapshot.project,
        element,
        onChange: vi.fn(),
        setPluginValue: pluginStudioData().setPluginValue,
        entries,
      } as unknown as StudioSectionSlotProps & { entries: typeof entries };
      return <ViewSections {...props} />;
    }
    render(<SectionHarness />);
    const section = await find('plugin-view-section-test-notes-section');
    expect(section.textContent).toContain('From Notes');
    await findText('Note: none');
    fireEvent.click(within(section).getByRole('button', { name: 'Remember' }));
    await findText('Note: kept');
    expect(elementOf(session.snapshot.project, id)?.meta.plugins).toEqual({
      'test.views': { note: 'kept' },
    });
    act(() => {
      session.undo();
    });
    expect(elementOf(session.snapshot.project, id)?.meta.plugins).toBeUndefined();
  });
});

/** A panel that counts its clicks in its own state and has a field. */
const PANEL = `{
  id: 'test.panel',
  place: 'panel',
  title: 'Counter',
  initialState: { clicks: 0 },
  render: ({ state, values }) => ({
    type: 'Column',
    children: [
      { type: 'Text', id: 'count', text: 'Clicks: ' + state.clicks },
      { type: 'TextField', id: 'name', label: 'Name', value: values.name || '' },
      { type: 'Button', id: 'add', label: 'Add one' },
    ],
  }),
  onEvent: ({ nodeId, state }) => (nodeId === 'add' ? { state: { clicks: state.clicks + 1 } } : undefined),
}`;

describe('a right-dock panel', () => {
  it('shows in the Plugins tab and survives the plugin’s reload', async () => {
    const registry = await startViewPlugins([
      { manifest: viewsManifest('test.views', [], 'Counters'), main: viewsBundle(PANEL) },
    ]);
    registries.push(registry);
    undos.push(connectPluginStudios(registry, { setElementPluginValue: vi.fn() }));
    undos.push(connectPluginViews(registry, openMod(), STUDIO));
    render(<RightDock problems={[]} tab="plugins" />);
    const tab = await find('dock-tab-plugins');
    expect(tab.textContent).toBe('Plugins');
    const panel = await find('plugin-panel');
    expect(screen.getByTestId('plugin-panel-from').textContent).toBe('From Counters');
    await findText('Clicks: 0');
    fireEvent.click(within(panel).getByRole('button', { name: 'Add one' }));
    await findText('Clicks: 1');
    fireEvent.change(within(panel).getByRole('textbox', { name: 'Name' }), {
      target: { value: 'kept' },
    });
    const view = within(panel).getByTestId('plugin-view');
    const calls = vi.spyOn(registry, 'callApp');

    await act(async () => {
      await registry.reload('test.views');
    });
    // The plugin was stopped and started again, and the panel asked the new worker for its tree.
    await waitFor(() =>
      expect(calls.mock.calls.some(([, method]) => method === 'render')).toBe(true),
    );
    // The same panel, drawn afresh by the plugin running again, with its state and values.
    expect(screen.getByTestId('plugin-panel')).toBe(panel);
    expect(within(panel).getByTestId('plugin-view')).toBe(view);
    await findText('Clicks: 1');
    expect((within(panel).getByRole('textbox', { name: 'Name' }) as HTMLInputElement).value).toBe(
      'kept',
    );
    expect(registry.states[0]?.state).toBe('loaded');
  });

  it('is opened by its plugin’s command in the right dock', async () => {
    const registry = await startViewPlugins([
      { manifest: viewsManifest('test.views', [], 'Counters'), main: viewsBundle(PANEL) },
    ]);
    registries.push(registry);
    undos.push(connectPluginStudios(registry, { setElementPluginValue: vi.fn() }));
    undos.push(connectPluginViews(registry, openMod(), STUDIO));
    useUiStore.getState().setRightDock('problems');
    expect(
      openPluginView({ pluginId: 'test.views', pluginName: 'Counters' }, 'test.panel'),
    ).toBeNull();
    expect(useUiStore.getState().rightDock).toBe('plugins');
    expect(pluginViewsState().panel).toEqual({ pluginId: 'test.views', viewId: 'test.panel' });
    expect(pluginViewsState().dialog).toBeNull();
    useUiStore.getState().setRightDock('problems');
  });
});

// The hostile plugin's windows -----------------------------------------------------------------

const hostileFolder = join(
  import.meta.dirname,
  '..',
  '..',
  '..',
  '..',
  'fixtures',
  'hostile-plugin',
);
const hostileManifest = pluginManifestSchema.parse(
  JSON.parse(readFileSync(join(hostileFolder, 'msm-plugin.json'), 'utf8')),
) as PluginManifest;
const hostileMain = readFileSync(join(hostileFolder, 'main.js'), 'utf8');
const DIALOGS = (
  JSON.parse(readFileSync(join(hostileFolder, 'refusals.json'), 'utf8')) as {
    dialogs: Record<string, string>;
  }
).dialogs;

/** What the question before install shows (any staged package). */
const STAGED: StagedPluginPackage = {
  stageId: 'stage-1',
  fileName: 'tools-1.0.0.msmplugin',
  manifest: {
    manifestVersion: 2,
    id: 'sample.tools',
    name: 'Tools',
    version: '1.0.0',
    apiVersion: '^1.31.0',
    main: 'main.js',
    schemas: [],
    capabilities: ['commands'],
    experimental: ['commands'],
    permissions: [],
  } as unknown as PluginManifest,
  packageSha256: 'a'.repeat(64),
  packedBytes: 1000,
  unpackedBytes: 2000,
  files: 2,
  permissions: [],
  replaces: null,
  newPermissions: [],
};

async function hostileRunner() {
  const registry = await startViewPlugins([{ manifest: hostileManifest, main: hostileMain }]);
  registries.push(registry);
  undos.push(connectPluginStudios(registry, { setElementPluginValue: vi.fn() }));
  undos.push(connectPluginViews(registry, openMod(), STUDIO));
  const said: PluginCommandMessage[] = [];
  const runner = new PluginCommandRunner({
    caller: {
      callApp: (pluginId, method, args, options) =>
        registry.callApp(pluginId, method, args, options),
      userAction: () => registry.userAction(),
    },
    context: () => ({ target: { id: 'mc-test' } as never, settings: {}, language: 'en-GB' }),
    applyChangeset: vi.fn(),
    say: (message) => said.push(message),
    openView: (command, viewId) => openPluginView(command, viewId),
  });
  const { commands } = collectPluginCommands({
    commands: registry.appPoints('commands'),
    shortcuts: [],
    names: new Map(registry.states.map((state) => [state.id, state.name])),
    modKey: 'Ctrl',
  });
  const command = (id: string): PluginCommand => {
    const found = commands.find((item) => item.id === id);
    if (found === undefined) throw new Error(`No command ${id}.`);
    return found;
  };
  return { registry, runner, said, command };
}

describe('the hostile plugin’s windows', () => {
  it('cannot open a dialog without the user’s action', async () => {
    const { registry } = await hostileRunner();
    render(<PluginDialogHost />);
    // The host refuses a command's window that answers no user action.
    await expect(
      registry.callApp('hostile.probe', 'command', [
        'hostile.dialog',
        { target: { id: 'mc-test' } as never, settings: {}, language: 'en-GB' },
      ]),
    ).rejects.toMatchObject({ code: DIALOGS['hostile.dialog (no action)'] });
    expect(pluginViewsState().dialog).toBeNull();
    expect(screen.queryByTestId('plugin-dialog')).toBeNull();
  });

  it('cannot open a dialog over the question before install', async () => {
    const { runner, said, command } = await hostileRunner();
    render(
      <>
        <InstallQuestion staged={STAGED} onAdd={vi.fn()} onNotNow={vi.fn()} onAdded={vi.fn()} />
        <PluginDialogHost />
      </>,
    );
    expect(screen.getByTestId('plugin-install-question')).toBeTruthy();
    expect(await runner.run(command('hostile.dialog'))).toBe('refused');
    expect(DIALOGS['hostile.dialog (over the question before install)']).toBe('not opened');
    expect(pluginViewsState().dialog).toBeNull();
    expect(screen.queryByTestId('plugin-dialog')).toBeNull();
    expect(screen.getByTestId('plugin-install-question')).toBeTruthy();
    expect(said.at(-1)?.text).toBe(
      'Hostile probe wanted to open Hostile probe: a dialog while another window was open, so it was not opened.',
    );
  });

  it('cannot open another plugin’s window', async () => {
    const { runner, said, command } = await hostileRunner();
    render(<PluginDialogHost />);
    expect(await runner.run(command('hostile.dialog-foreign'))).toBe('refused');
    expect(DIALOGS['hostile.dialog-foreign']).toBe('not opened');
    expect(said.at(-1)?.text).toBe(
      'Hostile probe wanted to open a window it does not have. Nothing was opened.',
    );
    expect(screen.queryByTestId('plugin-dialog')).toBeNull();
  });

  it('opens its own dialog for the user’s action, in the app’s frame, once at a time', async () => {
    const { runner, said, command } = await hostileRunner();
    render(<PluginDialogHost />);
    expect(await runner.run(command('hostile.dialog'))).toBe('done');
    expect(DIALOGS['hostile.dialog']).toBe('opened');
    const dialog = await find('plugin-dialog');
    expect(within(dialog).getByRole('heading', { name: 'Hostile probe: a dialog' })).toBeTruthy();
    expect(dialog.textContent).toContain('From Hostile probe');
    await within(dialog).findByText(
      'A dialog of the hostile probe.',
      {},
      { timeout: LAZY_CHUNK_TIMEOUT_MS },
    );
    // A second window while one is open is not opened.
    expect(await runner.run(command('hostile.dialog'))).toBe('refused');
    expect(said.at(-1)?.text).toContain('while another window was open');
    expect(screen.getAllByTestId('plugin-dialog')).toHaveLength(1);
    // An event of the view closes it.
    fireEvent.click(within(dialog).getByRole('button', { name: 'Close it' }));
    await waitFor(() => expect(screen.queryByTestId('plugin-dialog')).toBeNull());
    expect(pluginViewsState().dialog).toBeNull();
  });
});
