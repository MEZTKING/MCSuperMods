/**
 * A plugin's Settings pages and own words (ADR 0137 D2 `settingsPages` and `text`, D10; B849):
 * the host checks the pages, keeps the values in the plugin's store on this computer and hands
 * them to the plugin as `context.settings` with the language of its words; the values survive a
 * restart and an update, and go on Remove with "also forget what it remembered".
 */

import { describe, expect, it } from 'vitest';
import { builtInPlugins } from '../src/renderer/src/plugins/built-in';
import { memoryStorageBackend } from '../src/renderer/src/plugins/host-services/storage';
import { PluginRegistry } from '../src/renderer/src/plugins/registry';
import {
  checkSettingsPages,
  connectPluginSettings,
  createPluginSettingsStore,
  SETTINGS_RECORD_SUFFIX,
  settingsValues,
} from '../src/renderer/src/plugins/settings-values';
import { joinWords, pluginLanguage, translate } from '../src/renderer/src/plugins/text';
import type { PluginManifest } from '../src/shared/platform';
import { stubPluginsPlatform, vmWorkers } from './helpers/plugins-fixtures';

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

const manifest = (version: string): PluginManifest =>
  ({
    manifestVersion: 2,
    id: 'notes.board',
    name: 'Notes board',
    version,
    apiVersion: '^1.31.0',
    main: 'main.js',
    schemas: [],
    capabilities: ['commands', 'settingsPages', 'text'],
    experimental: ['commands', 'settingsPages', 'text'],
    permissions: [],
    locales: ['locales/de.json'],
    data: 'data.json',
  }) as unknown as PluginManifest;

const BUNDLE = `
defineMsmPlugin({
  id: 'notes.board',
  apiVersion: '^1.31.0',
  contributes: {
    commands: [
      { id: 'notes.show', title: 'Show', run(ctx) {
        // Copied: the test's workers clone messages in the host's realm (a real worker does not).
        const settings = JSON.parse(JSON.stringify(ctx.settings));
        return { settings, language: ctx.language, word: ctx.text('Say it in bold') };
      } },
    ],
  },
});
`;

/** The plugin at `version`, its data file holding `page`. */
function platformWith(version: string, page: Record<string, unknown> = PAGE) {
  return stubPluginsPlatform([
    {
      manifest: manifest(version),
      main: BUNDLE,
      schemas: [],
      locales: { 'locales/de.json': JSON.stringify({ 'Say it in bold': 'Fett sagen' }) },
      data: JSON.stringify({ settingsPages: [page] }),
    },
  ]).platform;
}

async function start(
  platform: ReturnType<typeof platformWith>,
  store: ReturnType<typeof createPluginSettingsStore>,
) {
  const registry = new PluginRegistry(platform, {
    builtIns: builtInPlugins,
    spawn: vmWorkers().spawn,
    heartbeat: false,
    appStorage: memoryStorageBackend(),
  });
  await registry.loadAll();
  expect(registry.states[0]?.state).toBe('loaded');
  connectPluginSettings(registry, { store, language: () => 'de-DE' });
  const show = async () =>
    (await registry.callApp('notes.board', 'command', [
      'notes.show',
      { target: undefined, settings: {}, language: 'en-GB' } as never,
    ])) as { settings: Record<string, unknown>; language: string; word: string };
  return { registry, show };
}

describe('Settings pages: what the host accepts', () => {
  it('keeps a good page and refuses the others with a plain reason', () => {
    const checked = checkSettingsPages('notes.board', [
      PAGE,
      { id: 'other.page', title: 'Theirs', fields: [] },
      { id: 'notes.both', title: 'Both', fields: [], schema: '::notes::Settings' },
      {
        id: 'notes.twice',
        title: 'Twice',
        fields: [{ key: 'loud', label: 'Loud', type: 'boolean', default: true }],
      },
      { id: 'notes.fifth', title: 'Fifth', fields: [] },
    ]);
    expect(checked.map((entry) => (entry.ok ? 'ok' : entry.reason))).toEqual([
      'ok',
      "Its id is not in the plugin's own namespace.",
      'It must have either a list of settings or a schema, not both or neither.',
      'Two settings have the key loud.',
      'A plugin may have at most 4 pages of settings.',
    ]);
    const more = checkSettingsPages('notes.board', [
      {
        id: 'notes.bad',
        title: 'Bad',
        fields: [{ key: 'x', label: 'X', type: 'choice', default: 'z', choices: [] }],
      },
      { id: 'notes.schema', title: 'More', schema: '::notes::Settings', defaults: { a: 1 } },
      {
        id: 'notes.ink',
        title: 'Ink',
        fields: [{ key: 'i', label: 'Ink', type: 'colour', default: 'red' }],
      },
      {
        id: 'notes.kind',
        title: 'Odd',
        fields: [{ key: 'k', label: 'Odd', type: 'file', default: '' }],
      },
    ]);
    expect(more.map((entry) => (entry.ok ? 'ok' : entry.reason))).toEqual([
      'X: there are no choices.',
      'ok',
      'Ink: the default is not a colour like #33aa66.',
      'Odd: "file" is not a kind of setting.',
    ]);
  });

  it('gives each field its stored value when it still fits, else its default', () => {
    const [entry] = checkSettingsPages('notes.board', [PAGE]);
    if (entry === undefined || !entry.ok) throw new Error('refused');
    expect(
      settingsValues([entry.page], { loud: true, size: 42, mood: 'busy', ink: 'red', old: 1 }),
    ).toEqual({ loud: true, size: 3, mood: 'busy', ink: '#336699' });
  });
});

describe('Settings values: handed to the plugin, kept through a restart and an update', () => {
  it('reach the plugin as context.settings with its language, and a change at its next request', async () => {
    const backend = memoryStorageBackend();
    const store = createPluginSettingsStore(backend);
    const { registry, show } = await start(platformWith('1.0.0'), store);
    expect(await show()).toEqual({
      settings: { loud: false, size: 3, mood: 'calm', ink: '#336699' },
      language: 'de-DE',
      word: 'Fett sagen',
    });
    await store.set('notes.board', 'loud', true);
    await store.set('notes.board', 'size', 7);
    expect((await show()).settings).toMatchObject({ loud: true, size: 7 });
    // Kept beside the plugin's own store, out of its reach.
    expect([...backend.records.keys()]).toEqual([`notes.board${SETTINGS_RECORD_SUFFIX}`]);
    registry.terminate();
  });

  it('survives a restart of the app', async () => {
    const backend = memoryStorageBackend();
    const first = await start(platformWith('1.0.0'), createPluginSettingsStore(backend));
    await createPluginSettingsStore(backend).set('notes.board', 'mood', 'busy');
    first.registry.terminate();
    // A new run: a new store over what this computer kept, a new registry.
    const again = await start(platformWith('1.0.0'), createPluginSettingsStore(backend));
    expect((await again.show()).settings).toMatchObject({ mood: 'busy' });
    again.registry.terminate();
  });

  it('survives an update of the plugin, a value the new page no longer allows falling back', async () => {
    const backend = memoryStorageBackend();
    const store = createPluginSettingsStore(backend);
    const before = await start(platformWith('1.0.0'), store);
    await store.set('notes.board', 'loud', true);
    await store.set('notes.board', 'size', 8);
    before.registry.terminate();
    const updated = {
      ...PAGE,
      fields: PAGE.fields.map((field) =>
        field.key === 'size' ? { ...field, max: 5, default: 2 } : field,
      ),
    };
    const after = await start(platformWith('1.1.0', updated), createPluginSettingsStore(backend));
    expect((await after.show()).settings).toEqual({
      loud: true,
      size: 2,
      mood: 'calm',
      ink: '#336699',
    });
    after.registry.terminate();
  });

  it('goes when the plugin is removed with "also forget what it remembered"', async () => {
    const backend = memoryStorageBackend();
    const store = createPluginSettingsStore(backend);
    const { registry, show } = await start(platformWith('1.0.0'), store);
    await store.set('notes.board', 'loud', true);
    await store.forget('notes.board');
    expect(backend.records.size).toBe(0);
    expect((await show()).settings).toMatchObject({ loud: false });
    registry.terminate();
  });
});

describe("A plugin's own words", () => {
  const words = joinWords({ de: { Notes: 'Notizen', '{n} notes': '{n} Notizen' } }, [
    { data: { language: 'de', strings: { Notes: 'Notes from code', Size: 'Größe' } } },
    { data: { language: 'fr', strings: { Notes: 'Notes' } } },
  ]);

  it('uses the exact language, then its base, then the plugin’s own words', () => {
    expect(translate(words, 'de-CH', 'Notes')).toBe('Notizen');
    expect(translate(words, 'de', 'Size')).toBe('Größe');
    expect(translate(words, 'it', 'Notes')).toBe('Notes');
    expect(translate(words, 'de', 'Mood')).toBe('Mood');
    expect(translate(words, 'de', '{n} notes', { n: 3 })).toBe('3 Notizen');
  });

  it("takes the app's language setting first, else the system's, else English", () => {
    expect(pluginLanguage('fr', ['de-DE'])).toBe('fr');
    expect(pluginLanguage(undefined, ['de-DE', 'en'])).toBe('de-DE');
    expect(pluginLanguage(null, [])).toBe('en');
  });
});
