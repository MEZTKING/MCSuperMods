// @vitest-environment happy-dom
/**
 * Plugins' Settings pages in Settings' page list (ADR 0143 D18, F10; B1499): each running
 * plugin's page listed by its name after Plugins, opening the same page that is under the
 * plugin's card in Settings > Plugins; none listed without plugins or pages, a refused page not
 * listed, and a name two pages share told apart by the plugin's name.
 */

import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PluginRegistryLike } from '../../src/renderer/src/components/plugins/plugin-actions';
import {
  pluginPageEntries,
  SettingsDialog,
} from '../../src/renderer/src/components/SettingsDialog';
import type { ExternalPluginState } from '../../src/renderer/src/plugins/external-plugins';
import { memoryStorageBackend } from '../../src/renderer/src/plugins/host-services/storage';
import {
  createPluginSettingsStore,
  setPluginSettingsStore,
} from '../../src/renderer/src/plugins/settings-values';
import type { PluginWords } from '../../src/renderer/src/plugins/text';

const NOTES_PAGE = {
  id: 'notes.settings',
  title: 'Notes',
  sentence: 'How your notes look.',
  fields: [{ key: 'loud', label: 'Say it in bold', type: 'boolean', default: false }],
};

const TOOLS_PAGES = [
  {
    id: 'tools.main',
    title: 'Tool belt',
    fields: [{ key: 'slots', label: 'Slots', type: 'number', default: 3, min: 1, max: 9 }],
  },
  // The same name as the notes board's page.
  {
    id: 'tools.notes',
    title: 'Notes',
    fields: [{ key: 'pin', label: 'Pin notes', type: 'boolean', default: true }],
  },
  // Refused by the host: no title.
  { id: 'tools.bad', fields: [] },
];

type Points = Record<string, Record<string, unknown>[]>;

function registry(points: Points, words: Record<string, PluginWords> = {}): PluginRegistryLike {
  return {
    load: vi.fn(async () => undefined),
    unload: vi.fn(async () => undefined),
    reload: vi.fn(async () => undefined),
    loadAll: vi.fn(async () => undefined),
    setProject: vi.fn(async () => undefined),
    permissionLog: vi.fn(() => ({ recent: [] })),
    appPoints: () =>
      Object.entries(points).flatMap(([pluginId, pages]) =>
        pages.map((data) => ({ pluginId, entry: { data } })),
      ),
    words: (pluginId: string) => words[pluginId] ?? {},
  };
}

const state = (id: string, name: string): ExternalPluginState => ({
  id,
  name,
  version: '1.0.0',
  state: 'loaded',
  problems: [],
});

const STATES = [state('notes.board', 'Notes board'), state('tools.belt', 'Tool belt kit')];

describe('pluginPageEntries', () => {
  it('lists nothing with no plugins, or with plugins that have no pages', () => {
    expect(pluginPageEntries(undefined, [], 'en')).toEqual([]);
    expect(pluginPageEntries(registry({}), STATES, 'en')).toEqual([]);
  });

  it('lists one plugin’s page by its name, in the plugin’s words', () => {
    const entries = pluginPageEntries(
      registry(
        { 'notes.board': [NOTES_PAGE] },
        { 'notes.board': { de: { Notes: 'Notizen', 'Notes board': 'Notiztafel' } } },
      ),
      STATES,
      'de',
    );
    expect(entries.map(({ slug, label, pluginName }) => ({ slug, label, pluginName }))).toEqual([
      { slug: 'plugin:notes.board:notes.settings', label: 'Notizen', pluginName: 'Notiztafel' },
    ]);
  });

  it('lists two plugins’ pages, leaves a refused one out and tells a shared name apart', () => {
    const entries = pluginPageEntries(
      registry({ 'notes.board': [NOTES_PAGE], 'tools.belt': TOOLS_PAGES }),
      STATES,
      'en',
    );
    expect(entries.map((entry) => entry.label)).toEqual([
      'Notes (Notes board)',
      'Tool belt',
      'Notes (Tool belt kit)',
    ]);
  });

  it('tells a page named like one of Settings’ own pages apart', () => {
    const entries = pluginPageEntries(
      registry({ 'notes.board': [{ ...NOTES_PAGE, title: 'Looks' }] }),
      STATES,
      'en',
    );
    expect(entries.map((entry) => entry.label)).toEqual(['Looks (Notes board)']);
  });
});

describe('Settings’ page list with plugins’ pages', () => {
  // The page's lazy chunk read once before the tests, so its first transform is not timed here.
  beforeAll(async () => {
    await import('../../src/renderer/src/components/plugins/PluginSettingsPage');
  });
  beforeEach(() => {
    setPluginSettingsStore(createPluginSettingsStore(memoryStorageBackend()));
  });
  afterEach(() => {
    cleanup();
    setPluginSettingsStore(null);
  });

  const dialog = (plugins: Points) => (
    <SettingsDialog
      mcVersion="1.0-test"
      status={null}
      progress={null}
      load={async () => ({
        minecraftDir: null,
        updates: { autoCheck: true },
        detectedMinecraftDir: null,
      })}
      save={async () => undefined}
      browse={async () => null}
      extract={async () => null}
      onClose={vi.fn()}
      plugins={STATES}
      pluginRegistry={registry(plugins)}
    />
  );

  const listed = () =>
    within(screen.getByTestId('settings-pages'))
      .getAllByRole('tab')
      .map((tab) => tab.textContent);

  it('lists no plugin page when no plugin has one', () => {
    render(dialog({}));
    const tabs = listed();
    expect(tabs.indexOf('Plugins')).toBeGreaterThan(-1);
    expect(tabs.some((label) => label?.includes('Notes'))).toBe(false);
  });

  it('lists each page after Plugins and opens the page that is under the card', async () => {
    render(dialog({ 'notes.board': [NOTES_PAGE], 'tools.belt': TOOLS_PAGES }));
    const tabs = listed();
    const plugins = tabs.indexOf('Plugins');
    expect(tabs.slice(plugins, plugins + 4)).toEqual([
      'Plugins',
      'Notes (Notes board)',
      'Tool belt',
      'Notes (Tool belt kit)',
    ]);
    // Not drawn until it is picked, so its controls are never twice in the window.
    expect(screen.queryByTestId('plugin-setting-notes.board-loud')).toBeNull();
    const user = userEvent.setup();
    await user.click(screen.getByTestId('settings-page-plugin:notes.board:notes.settings'));
    const page = document.querySelector<HTMLElement>(
      '[data-settings-page="plugin:notes.board:notes.settings"]',
    );
    if (page === null) throw new Error('The plugin page is not shown.');
    expect(
      within(page).getByRole('heading', { name: 'Notes (Notes board)', level: 3 }),
    ).toBeTruthy();
    expect(page.textContent).toContain('From the plugin Notes board.');
    await waitFor(() =>
      expect(within(page).getByTestId('plugin-setting-notes.board-loud')).toBeTruthy(),
    );
    // The narrow window's select lists it too.
    const select = screen.getByTestId('settings-page-select') as HTMLSelectElement;
    expect(select.value).toBe('plugin:notes.board:notes.settings');
    // The arrow keys walk into and out of plugins' pages.
    await user.keyboard('{ArrowDown}');
    expect(
      screen
        .getByTestId('settings-page-plugin:tools.belt:tools.main')
        .getAttribute('aria-selected'),
    ).toBe('true');
  });
});
