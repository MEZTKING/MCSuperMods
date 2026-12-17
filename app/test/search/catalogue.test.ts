/**
 * The catalogue's plugins in the search (ADR 0161 D9; B1453): rows from main's kept index, none
 * without one or with the catalogue not open, an installed plugin and one recalled whole left
 * out, the index read only with `refresh: 'never'` and only when search is opened (typing asks
 * nothing), a query finding the row first, and its action opening Get more at the plugin's page
 * (the row's word: `test/components/search-catalogue-row.test.tsx`).
 */

import type { SearchEntry, SearchHit } from '@msm/search';
import { describe, expect, it } from 'vitest';
import { takeGetMoreRequest } from '../../src/renderer/src/components/plugins/get-more-request';
import type { SearchActionHost } from '../../src/renderer/src/search/actions';
import { runSearchAction } from '../../src/renderer/src/search/run-action';
import { SearchFeed, type SearchFeedClient } from '../../src/renderer/src/search/sources';
import {
  bridgeCatalogue,
  CATALOGUE_LAYER,
  type CatalogueReader,
  catalogueLayer,
  cataloguePluginEntries,
  cataloguePluginEntryId,
  GET_MORE_SETTING,
} from '../../src/renderer/src/search/sources/catalogue';
import { actionOf } from '../../src/renderer/src/search/sources/shared';
import type { CatalogueIndex, CatalogueView } from '../../src/shared/platform';
import { appLists, keptCatalogueIndex, syncHost } from './fixtures';

const view = (overrides: Partial<CatalogueView> = {}): CatalogueView => ({
  open: true,
  state: 'ok',
  message: null,
  lookForUpdates: true,
  checkedAt: '2026-12-01T00:00:00.000Z',
  index: keptCatalogueIndex(),
  ...overrides,
});

/** The index with a second plugin, recalled whole, and a third with no version. */
function widerIndex(): CatalogueIndex {
  const base = keptCatalogueIndex();
  const first = base.plugins[0];
  if (first === undefined) throw new Error('no plugin');
  return {
    ...base,
    plugins: [
      ...base.plugins,
      { ...first, id: 'sample.gone', name: 'Gone' },
      { ...first, id: 'sample.empty', name: 'Empty', versions: [] },
    ],
    recalled: [{ id: 'sample.gone', version: '*', reason: 'Not safe.', date: '2026-12-02' }],
  };
}

/** A reader that records each ask. */
function recordingReader(answer: CatalogueView | null, installed: readonly string[] = []) {
  const asked: string[] = [];
  const reader: CatalogueReader = {
    keptIndex: async () => {
      asked.push('index');
      return answer;
    },
    installed: async () => {
      asked.push('installed');
      return installed;
    },
  };
  return { reader, asked };
}

describe('rows from the kept index (B1453)', () => {
  it('lists each plugin as "Get: <name>, a plugin" opening Get more at its page', () => {
    const [entry] = cataloguePluginEntries(keptCatalogueIndex());
    expect(entry).toMatchObject({
      id: cataloguePluginEntryId('sample.welcome'),
      source: 'setting',
      title: 'Get: Welcome kit, a plugin',
      sentence: 'A welcome message for every player, with a board, a Studio and a theme.',
      available: true,
    });
    expect(entry?.words).toEqual(expect.arrayContaining(['plugin', 'get']));
    expect(actionOf(entry as SearchEntry)).toEqual({
      type: 'get-plugin',
      plugin: 'sample.welcome',
    });
  });

  it('gives nothing without a kept index, or with the catalogue not open', async () => {
    expect(cataloguePluginEntries(null)).toEqual([]);
    expect(await catalogueLayer(recordingReader(null).reader)).toEqual([]);
    expect(
      await catalogueLayer(recordingReader(view({ index: null, state: 'not-checked' })).reader),
    ).toEqual([]);
    expect(
      await catalogueLayer(
        recordingReader(view({ open: false, state: 'not-open', index: keptCatalogueIndex() }))
          .reader,
      ),
    ).toEqual([]);
  });

  it('leaves out a plugin installed (registered or only in the folder), recalled whole or empty', async () => {
    expect(cataloguePluginEntries(widerIndex()).map((entry) => entry.id)).toEqual([
      cataloguePluginEntryId('sample.welcome'),
    ]);
    expect(await catalogueLayer(recordingReader(view()).reader, ['sample.welcome'])).toEqual([]);
    expect(await catalogueLayer(recordingReader(view(), ['sample.welcome']).reader)).toEqual([]);
  });

  it('reads main through the bridge with refresh "never" only', async () => {
    const refreshes: string[] = [];
    const msm = {
      plugins: {
        catalogue: async (refresh: string) => {
          refreshes.push(refresh);
          return view();
        },
        list: async () => [{ id: 'other.plugin' }],
      },
    };
    (globalThis as { msm?: unknown }).msm = msm;
    try {
      const reader = bridgeCatalogue();
      expect(reader).not.toBeNull();
      expect(await catalogueLayer(reader as CatalogueReader)).toHaveLength(1);
      expect(refreshes).toEqual(['never']);
    } finally {
      delete (globalThis as { msm?: unknown }).msm;
    }
    expect(bridgeCatalogue()).toBeNull();
  });
});

describe('the feed (B1453)', () => {
  /** A client double that keeps the layers it is handed. */
  function fakeClient() {
    const layers = new Map<string, Map<string, SearchEntry>>();
    const sent: { layer: string; kind: 'set' | 'patch' }[] = [];
    const client: SearchFeedClient = {
      setStatic: () => undefined,
      setLayer: (layer, entries) => {
        sent.push({ layer, kind: 'set' });
        layers.set(layer, new Map(entries.map((entry) => [entry.id, entry])));
      },
      patchLayer: (layer, upserts, removes) => {
        sent.push({ layer, kind: 'patch' });
        const held = layers.get(layer) ?? new Map<string, SearchEntry>();
        for (const id of removes) held.delete(id);
        for (const entry of upserts) held.set(entry.id, entry);
        layers.set(layer, held);
      },
      setContext: () => undefined,
      layerEntries: (layer) => layers.get(layer) ?? new Map(),
    };
    return { client, layers, sent };
  }

  it('reads the kept index when search opens, again at the next opening, and never otherwise', async () => {
    let answer: CatalogueView = view();
    const asked: string[] = [];
    const reader: CatalogueReader = {
      keptIndex: async () => {
        asked.push('index');
        return answer;
      },
      installed: async () => [],
    };
    const { client, layers, sent } = fakeClient();
    const feed = new SearchFeed({
      client,
      plugins: () => [],
      lists: await appLists(),
      defaultTargetId: 'none',
      targetFacts: () => undefined,
      readRegistries: async () => ({}),
      readNames: async () => null,
      minecraftFiles: () => null,
      readGuide: async () => null,
      catalogue: () => reader,
    });
    await feed.start();
    expect(asked).toEqual([]);
    await feed.prepare();
    await until(() => layers.has(CATALOGUE_LAYER));
    expect(asked).toEqual(['index']);
    expect([...(layers.get(CATALOGUE_LAYER)?.keys() ?? [])]).toEqual([
      cataloguePluginEntryId('sample.welcome'),
    ]);
    // Get more refreshed the index: the next opening shows it; nothing changed sends nothing.
    await feed.prepare();
    await until(() => asked.length === 2);
    await Promise.resolve();
    expect(sent.filter((call) => call.layer === CATALOGUE_LAYER)).toHaveLength(1);
    answer = view({ index: null });
    await feed.prepare();
    await until(() => layers.get(CATALOGUE_LAYER)?.size === 0);
    expect(asked).toEqual(['index', 'index', 'index']);
    feed.dispose();
  });

  it('sends no layer while nothing is kept', async () => {
    const { reader, asked } = recordingReader(view({ index: null, state: 'not-checked' }));
    const { client, sent } = fakeClient();
    const feed = new SearchFeed({
      client,
      plugins: () => [],
      lists: await appLists(),
      defaultTargetId: 'none',
      targetFacts: () => undefined,
      readRegistries: async () => ({}),
      readNames: async () => null,
      minecraftFiles: () => null,
      readGuide: async () => null,
      catalogue: () => reader,
    });
    await feed.prepare();
    await until(() => asked.includes('index'));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(sent.filter((call) => call.layer === CATALOGUE_LAYER)).toEqual([]);
    feed.dispose();
  });

  it('typing asks nothing: a query is answered from the layer held', () => {
    const { reader, asked } = recordingReader(view());
    const run = syncHost();
    run.send({
      type: 'layer',
      layer: CATALOGUE_LAYER,
      entries: cataloguePluginEntries(keptCatalogueIndex()),
    });
    for (const text of ['w', 'welcome', 'welcome kit plugin']) {
      run.send({ type: 'query', token: text.length, request: { text, mode: 'easy' } });
    }
    const answers = run.out.filter((message) => message.type === 'answer');
    expect(answers).toHaveLength(3);
    const last = answers[2];
    expect(
      last?.type === 'answer'
        ? [...last.answer.best, ...last.answer.sections.flatMap((section) => section.hits)][0]?.id
        : null,
    ).toBe(cataloguePluginEntryId('sample.welcome'));
    expect(asked).toEqual([]);
    expect(reader).toBeDefined();
  });
});

describe('the action (B1453)', () => {
  const hit = (): SearchHit => {
    const entry = cataloguePluginEntries(keptCatalogueIndex())[0] as SearchEntry;
    return { entry, score: 1, why: [] };
  };

  it("opens Settings at Get more on the plugin's page, writing nothing", async () => {
    const settings: string[] = [];
    const remembered: string[] = [];
    const host = {
      rememberChoice: (id: string) => remembered.push(id),
      openSettings: (setting: string) => settings.push(setting),
      notify: () => undefined,
    } as unknown as SearchActionHost;
    const outcome = await runSearchAction(host, hit(), 'open');
    expect(outcome).toEqual({ status: 'opened' });
    expect(settings).toEqual([GET_MORE_SETTING]);
    expect(remembered).toEqual([cataloguePluginEntryId('sample.welcome')]);
    expect(takeGetMoreRequest()).toBe('sample.welcome');
  });
});

/** Waits for the feed's own work (a few turns of the event loop at most). */
async function until(seen: () => boolean): Promise<void> {
  for (let turn = 0; turn < 50 && !seen(); turn += 1) {
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  expect(seen()).toBe(true);
}
