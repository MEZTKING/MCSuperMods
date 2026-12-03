// @vitest-environment happy-dom
/**
 * A plugin's Settings pages under its card in Settings > Plugins (ADR 0137 D2 `settingsPages`,
 * D10, D14; B849): drawn by the host from data, in the user's language, the values kept by the
 * host, More options for the rarer ones, a schema page with the schema form, a refused page in
 * one line, and Remove offering to forget the values.
 */

import type { SchemaNode } from '@msm/schemas';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { setPluginAiToolSource } from '../../src/renderer/src/ai/plugin-tool-source';
import { setPluginHomeRows } from '../../src/renderer/src/components/home/plugin-rows-store';
import { PluginSettingsPage } from '../../src/renderer/src/components/plugins/PluginSettingsPage';
import { PluginsPage } from '../../src/renderer/src/components/plugins/PluginsPage';
import type { PluginRegistryLike } from '../../src/renderer/src/components/plugins/plugin-actions';
import { memoryStorageBackend } from '../../src/renderer/src/plugins/host-services/storage';
import {
  checkSettingsPages,
  createPluginSettingsStore,
} from '../../src/renderer/src/plugins/settings-values';
import type {
  InstalledPlugin,
  PluginManifest,
  PluginsOverview,
  PluginsPlatform,
} from '../../src/shared/platform';
import { expectPlain } from './plain-sweep';

afterEach(() => {
  cleanup();
  setPluginHomeRows(null);
  window.msmMoreOptionsOpen = true;
});

const PAGE = {
  id: 'notes.settings',
  title: 'Notes',
  sentence: 'How your notes look.',
  fields: [
    { key: 'loud', label: 'Say it in bold', type: 'boolean', default: false },
    { key: 'size', label: 'Size', type: 'number', default: 3, min: 1, max: 9 },
    {
      key: 'mood',
      label: 'Mood',
      help: 'How the board feels.',
      type: 'choice',
      default: 'calm',
      choices: [
        { value: 'calm', label: 'Calm' },
        { value: 'busy', label: 'Busy' },
      ],
    },
    { key: 'ink', label: 'Ink', type: 'colour', default: '#336699', moreOptions: true },
  ],
};

const WORDS = {
  de: {
    Notes: 'Notizen',
    'How your notes look.': 'Wie deine Notizen aussehen.',
    'Say it in bold': 'Fett sagen',
    Mood: 'Stimmung',
    Busy: 'Beschäftigt',
  },
};

const MANIFEST = {
  manifestVersion: 2,
  id: 'notes.board',
  name: 'Notes board',
  version: '1.0.0',
  apiVersion: '^1.31.0',
  main: 'main.js',
  schemas: [],
  capabilities: ['settingsPages', 'text'],
  experimental: ['settingsPages', 'text'],
  permissions: [],
} as unknown as PluginManifest;

function installed(): InstalledPlugin {
  return {
    id: 'notes.board',
    folder: 'notes.board',
    manifest: MANIFEST,
    source: 'file',
    pinned: true,
    status: 'on',
    granted: [],
    offForProjects: [],
    installedAt: '2026-12-01T10:00:00.000Z',
    packageSha256: 'ab'.repeat(32),
    previousVersion: null,
    problems: [],
  };
}

function fakeService() {
  let overview: PluginsOverview = {
    safeMode: { on: false, reason: null },
    allOff: false,
    plugins: [installed()],
  };
  return {
    list: vi.fn(async () => []),
    read: vi.fn(async () => {
      throw new Error('not here');
    }),
    openFolder: vi.fn(async () => undefined),
    state: vi.fn(async () => overview),
    safeMode: vi.fn(async () => overview.safeMode),
    leaveSafeMode: vi.fn(async () => overview.safeMode),
    pickPackage: vi.fn(async () => null),
    stagePackage: vi.fn(async () => ({ ok: false as const, code: 'x', message: 'x' })),
    discardStaged: vi.fn(async () => undefined),
    install: vi.fn(async () => ({ ok: false as const, code: 'x', message: 'x' })),
    remove: vi.fn(async (id: string) => {
      overview = { ...overview, plugins: [] };
      return { ok: true as const, id, version: '1.0.0' };
    }),
    setEnabled: vi.fn(async () => overview),
    setAllOff: vi.fn(async () => overview),
    setOffForProject: vi.fn(async () => overview),
  } satisfies PluginsPlatform;
}

function fakeRegistry(pages: Record<string, unknown>[] = [PAGE]) {
  return {
    load: vi.fn(async () => undefined),
    unload: vi.fn(async () => undefined),
    reload: vi.fn(async () => undefined),
    loadAll: vi.fn(async () => undefined),
    setProject: vi.fn(async () => undefined),
    permissionLog: vi.fn(() => ({ recent: [] })),
    appPoints: () => pages.map((data) => ({ pluginId: 'notes.board', entry: { data } })),
    words: () => WORDS,
  } satisfies PluginRegistryLike;
}

const running = {
  id: 'notes.board',
  name: 'Notes board',
  version: '1.0.0',
  state: 'loaded' as const,
  problems: [],
};

describe('Settings > Plugins: a plugin’s own settings', () => {
  it('draws its page under its card in plain words, More options holding the rarer ones', async () => {
    window.msmMoreOptionsOpen = false;
    const store = createPluginSettingsStore(memoryStorageBackend());
    render(
      <PluginsPage
        platform={fakeService()}
        registry={fakeRegistry()}
        states={[running]}
        projectRoot={null}
        settingsStore={store}
        language="en-GB"
      />,
    );
    const page = await screen.findByTestId('plugin-settings-page-notes.settings');
    expect(within(page).getByRole('heading', { name: 'Notes' })).toBeTruthy();
    expect(within(page).getByLabelText('Say it in bold')).toBeTruthy();
    expect(within(page).getByLabelText('Mood')).toBeTruthy();
    expect(page.textContent).toContain('How the board feels.');
    // The colour is under More options, closed by default.
    expect(within(page).queryByLabelText('Ink')).toBeNull();
    expectPlain(page);
  });

  it('keeps a change in the store, and shows it again after a restart', async () => {
    const backend = memoryStorageBackend();
    const store = createPluginSettingsStore(backend);
    const pages = checkSettingsPages('notes.board', [PAGE]);
    const view = render(
      <PluginSettingsPage
        pluginId="notes.board"
        pluginName="Notes board"
        pages={pages}
        store={store}
        language="en"
      />,
    );
    const user = userEvent.setup();
    await user.click(await screen.findByTestId('plugin-setting-notes.board-loud'));
    await user.selectOptions(screen.getByTestId('plugin-setting-notes.board-mood'), 'busy');
    await waitFor(async () =>
      expect(await store.stored('notes.board')).toEqual({ loud: true, mood: 'busy' }),
    );
    view.unmount();
    // A new run: what this computer kept.
    render(
      <PluginSettingsPage
        pluginId="notes.board"
        pluginName="Notes board"
        pages={pages}
        store={createPluginSettingsStore(backend)}
        language="en"
      />,
    );
    await waitFor(() =>
      expect(
        (screen.getByTestId('plugin-setting-notes.board-loud') as HTMLInputElement).checked,
      ).toBe(true),
    );
    expect((screen.getByTestId('plugin-setting-notes.board-mood') as HTMLSelectElement).value).toBe(
      'busy',
    );
  });

  it('shows its labels in a second language', async () => {
    const pages = checkSettingsPages('notes.board', [PAGE]);
    render(
      <PluginSettingsPage
        pluginId="notes.board"
        pluginName="Notizbrett"
        pages={pages}
        words={WORDS}
        language="de-DE"
        store={createPluginSettingsStore(memoryStorageBackend())}
      />,
    );
    const page = await screen.findByTestId('plugin-settings-page-notes.settings');
    expect(within(page).getByRole('heading', { name: 'Notizen' })).toBeTruthy();
    expect(page.textContent).toContain('Wie deine Notizen aussehen.');
    expect(await within(page).findByLabelText('Fett sagen')).toBeTruthy();
    expect(within(page).getByLabelText('Stimmung')).toBeTruthy();
    expect(within(page).getByRole('option', { name: 'Beschäftigt' })).toBeTruthy();
    // A word it has no translation for stays as the plugin wrote it.
    expect(within(page).getByLabelText('Size')).toBeTruthy();
  });

  it('says in one line why a page cannot be shown', async () => {
    const pages = checkSettingsPages('notes.board', [
      { id: 'other.page', title: 'Theirs', fields: [] },
    ]);
    render(
      <PluginSettingsPage
        pluginId="notes.board"
        pluginName="Notes board"
        pages={pages}
        store={createPluginSettingsStore(memoryStorageBackend())}
      />,
    );
    expect(screen.getByTestId('plugin-settings-notes.board-refused').textContent).toBe(
      "Theirs cannot be shown: Its id is not in the plugin's own namespace.",
    );
  });

  it('draws a schema page with the schema form, its labelled fields first', async () => {
    const node: SchemaNode = {
      kind: 'struct',
      spreads: [],
      fields: [
        { key: 'loud', optional: true, type: { kind: 'boolean' } },
        { key: 'motto', optional: true, type: { kind: 'string' } },
      ],
    };
    const store = createPluginSettingsStore(memoryStorageBackend());
    const pages = checkSettingsPages('notes.board', [
      {
        id: 'notes.schema',
        title: 'Board',
        schema: '::notes::Settings',
        labels: { '/loud': 'Say it in bold' },
        defaults: { loud: false, motto: 'Hi' },
      },
    ]);
    render(
      <PluginSettingsPage
        pluginId="notes.board"
        pluginName="Notes board"
        pages={pages}
        store={store}
        language="en"
        schemas={async () => ({ schemaIndex: { resolveSchemaRef: () => node } })}
      />,
    );
    const user = userEvent.setup();
    await user.click(await screen.findByTestId('plugin-setting-notes.board-loud'));
    await waitFor(async () => expect(await store.stored('notes.board')).toEqual({ loud: true }));
    // Every setting, keys and all, under More options.
    expect(screen.getByText('Every setting')).toBeTruthy();
  });

  it('offers to forget its settings on Remove, and forgets them when asked', async () => {
    const backend = memoryStorageBackend();
    const store = createPluginSettingsStore(backend);
    await store.set('notes.board', 'loud', true);
    const platform = fakeService();
    const forget = vi.fn(async () => undefined);
    render(
      <PluginsPage
        platform={platform}
        registry={fakeRegistry()}
        states={[running]}
        projectRoot={null}
        settingsStore={store}
        forget={forget}
        language="en"
      />,
    );
    await waitFor(() =>
      expect((screen.getByTestId('plugin-notes.board-on') as HTMLInputElement).disabled).toBe(
        false,
      ),
    );
    const user = userEvent.setup();
    await user.click(screen.getByTestId('plugin-notes.board-remove'));
    // It asked for no storage, but it has settings the app keeps for it.
    await user.click(screen.getByTestId('plugin-notes.board-forget'));
    await user.click(screen.getByTestId('plugin-notes.board-remove-yes'));
    await waitFor(() => expect(platform.remove).toHaveBeenCalledWith('notes.board'));
    await waitFor(() => expect(backend.records.size).toBe(0));
    expect(forget).toHaveBeenCalledWith('notes.board');
  });

  it('keeps its settings on a plain Remove, for when it comes back', async () => {
    const backend = memoryStorageBackend();
    const store = createPluginSettingsStore(backend);
    await store.set('notes.board', 'loud', true);
    const platform = fakeService();
    render(
      <PluginsPage
        platform={platform}
        registry={fakeRegistry()}
        states={[running]}
        projectRoot={null}
        settingsStore={store}
        language="en"
      />,
    );
    await waitFor(() =>
      expect((screen.getByTestId('plugin-notes.board-on') as HTMLInputElement).disabled).toBe(
        false,
      ),
    );
    const user = userEvent.setup();
    await user.click(screen.getByTestId('plugin-notes.board-remove'));
    await user.click(screen.getByTestId('plugin-notes.board-remove-yes'));
    await waitFor(() => expect(platform.remove).toHaveBeenCalled());
    expect(await store.stored('notes.board')).toEqual({ loud: true });
  });

  it('lists what was left out of its Home row on its card', async () => {
    setPluginHomeRows(
      [],
      [{ pluginId: 'notes.board', text: 'A card without a title is left out.' }],
    );
    render(
      <PluginsPage
        platform={fakeService()}
        registry={fakeRegistry([])}
        states={[running]}
        projectRoot={null}
        settingsStore={createPluginSettingsStore(memoryStorageBackend())}
        language="en"
      />,
    );
    expect((await screen.findByTestId('plugin-notes.board-home-notes')).textContent).toContain(
      'A card without a title is left out.',
    );
  });

  it('lists the skills left out of the AI helper on its card (B854)', async () => {
    setPluginAiToolSource(null, [
      {
        pluginId: 'notes.board',
        pluginName: 'Notes board',
        tool: 'count_notes',
        reason: 'Not given to the AI helper: its name is not one the helper can use.',
      },
    ]);
    try {
      render(
        <PluginsPage
          platform={fakeService()}
          registry={fakeRegistry([])}
          states={[running]}
          projectRoot={null}
          settingsStore={createPluginSettingsStore(memoryStorageBackend())}
          language="en"
        />,
      );
      const notes = await screen.findByTestId('plugin-notes.board-ai-notes');
      expect(notes.textContent).toContain('For the AI helper');
      expect(notes.textContent).toContain(
        '“count notes”: Not given to the AI helper: its name is not one the helper can use.',
      );
      expectPlain(notes);
    } finally {
      setPluginAiToolSource(null);
    }
  });
});
