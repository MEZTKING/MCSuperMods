/**
 * The catalogue's templates in the search (ADR 0161 D9; B1461): rows from main's kept templates
 * index beside the plugins' ("Get: Ruby tiles, a template"), none with the catalogue not open, a
 * template in My templates and one recalled whole left out, the index read only with
 * `refresh: 'never'` (typing asks nothing), a query finding the row first, and its action
 * opening Get more's Templates at the template's page.
 */

import type { TemplateIndex } from '@msm/core/template';
import type { SearchEntry, SearchHit } from '@msm/search';
import { describe, expect, it } from 'vitest';
import {
  takeGetMoreRequest,
  takeGetMoreTemplatesRequest,
} from '../../src/renderer/src/components/plugins/get-more-request';
import type { SearchActionHost } from '../../src/renderer/src/search/actions';
import { runSearchAction } from '../../src/renderer/src/search/run-action';
import {
  bridgeCatalogue,
  CATALOGUE_LAYER,
  type CatalogueReader,
  catalogueLayer,
  catalogueTemplateEntries,
  catalogueTemplateEntryId,
  GET_MORE_SETTING,
} from '../../src/renderer/src/search/sources/catalogue';
import { actionOf } from '../../src/renderer/src/search/sources/shared';
import type { CatalogueView } from '../../src/shared/platform';
import type { TemplateCatalogueView } from '../../src/shared/templates';
import { syncHost } from './fixtures';

const version = {
  version: '1.0.0',
  file: 'ann.ruby-tiles/1.0.0.msmtemplate',
  sha256: 'ab'.repeat(32),
  size: 2000,
  date: '2026-12-12',
  madeWith: '9.9.0',
  targets: ['mc-26.4'],
  editions: ['java' as const],
  plugins: {},
  elements: { 'msm:block': 1 },
  hasScripts: false,
  licence: 'CC-BY-4.0' as const,
  changelog: 'The first one.',
  picture: 'ab'.repeat(32),
};

const INDEX: TemplateIndex = {
  indexVersion: 1,
  templates: [
    {
      id: 'ann.ruby-tiles',
      title: 'Ruby tiles',
      description: 'A block of tiles with its model and picture.',
      category: 'Blocks',
      author: 'Ann',
      versions: [version],
    },
    {
      id: 'bo.gone',
      title: 'Gone',
      description: 'Was not safe.',
      category: 'Items',
      author: 'Bo',
      versions: [{ ...version, file: 'bo.gone/1.0.0.msmtemplate' }],
    },
    {
      id: 'cy.empty',
      title: 'Empty',
      description: 'No version.',
      category: 'Items',
      author: 'Cy',
      versions: [],
    },
  ],
  recalled: [{ id: 'bo.gone', version: '*', reason: 'Not safe.', date: '2026-12-13' }],
  updated: '2026-12-13',
};

const templatesView = (overrides: Partial<TemplateCatalogueView> = {}): TemplateCatalogueView => ({
  open: true,
  state: 'ok',
  message: null,
  checkedAt: '2026-12-13T00:00:00.000Z',
  index: INDEX,
  updates: [],
  ...overrides,
});

const notOpenPlugins: CatalogueView = {
  open: true,
  state: 'not-checked',
  message: null,
  lookForUpdates: true,
  checkedAt: null,
  index: null,
};

function reader(
  templates: TemplateCatalogueView | null,
  mine: readonly string[] = [],
): CatalogueReader {
  return {
    keptIndex: async () => notOpenPlugins,
    installed: async () => [],
    keptTemplates: async () => templates,
    myTemplates: async () => mine,
  };
}

describe('template rows from the kept index (B1461)', () => {
  it('lists each template as "Get: <title>, a template" opening Get more’s Templates', () => {
    const entries = catalogueTemplateEntries(INDEX);
    expect(entries.map((entry) => entry.id)).toEqual([catalogueTemplateEntryId('ann.ruby-tiles')]);
    expect(entries[0]).toMatchObject({
      source: 'setting',
      title: 'Get: Ruby tiles, a template',
      sentence: 'A block of tiles with its model and picture.',
      available: true,
    });
    expect(entries[0]?.words).toEqual(expect.arrayContaining(['template', 'get', 'Blocks']));
    expect(actionOf(entries[0] as SearchEntry)).toEqual({
      type: 'get-template',
      template: 'ann.ruby-tiles',
    });
  });

  it('gives nothing with the catalogue not open or nothing kept, and leaves My templates out', async () => {
    expect(await catalogueLayer(reader(null))).toEqual([]);
    expect(
      await catalogueLayer(reader(templatesView({ open: false, state: 'not-open', index: INDEX }))),
    ).toEqual([]);
    expect(await catalogueLayer(reader(templatesView({ index: null })))).toEqual([]);
    expect(await catalogueLayer(reader(templatesView(), ['ann.ruby-tiles']))).toEqual([]);
    expect((await catalogueLayer(reader(templatesView()))).map((entry) => entry.id)).toEqual([
      catalogueTemplateEntryId('ann.ruby-tiles'),
    ]);
  });

  it('reads main through the bridge with refresh "never" only', async () => {
    const refreshes: unknown[] = [];
    (globalThis as { msm?: unknown }).msm = {
      plugins: { catalogue: async () => notOpenPlugins, list: async () => [] },
      templates: {
        catalogue: async (request: unknown) => {
          refreshes.push(request);
          return templatesView();
        },
        list: async () => [],
      },
    };
    try {
      const made = bridgeCatalogue();
      expect(await catalogueLayer(made as CatalogueReader)).toHaveLength(1);
      expect(refreshes).toEqual([{ refresh: 'never' }]);
    } finally {
      delete (globalThis as { msm?: unknown }).msm;
    }
  });

  it('typing asks nothing and finds the row first', () => {
    const asked: string[] = [];
    const counted: CatalogueReader = {
      ...reader(templatesView()),
      keptTemplates: async () => {
        asked.push('templates');
        return templatesView();
      },
    };
    const run = syncHost();
    run.send({ type: 'layer', layer: CATALOGUE_LAYER, entries: catalogueTemplateEntries(INDEX) });
    for (const text of ['r', 'ruby tiles', 'ruby tiles template']) {
      run.send({ type: 'query', token: text.length, request: { text, mode: 'easy' } });
    }
    const answers = run.out.filter((message) => message.type === 'answer');
    const last = answers[answers.length - 1];
    expect(
      last?.type === 'answer'
        ? [...last.answer.best, ...last.answer.sections.flatMap((section) => section.hits)][0]?.id
        : null,
    ).toBe(catalogueTemplateEntryId('ann.ruby-tiles'));
    expect(asked).toEqual([]);
    expect(counted).toBeDefined();
  });

  it('opens Settings at Get more on the Templates tab at the template’s page', async () => {
    const settings: string[] = [];
    const host = {
      rememberChoice: () => undefined,
      openSettings: (setting: string) => settings.push(setting),
      notify: () => undefined,
    } as unknown as SearchActionHost;
    const entry = catalogueTemplateEntries(INDEX)[0] as SearchEntry;
    const hit: SearchHit = { entry, score: 1, why: [] };
    await runSearchAction(host, hit, 'open');
    expect(settings).toEqual([GET_MORE_SETTING]);
    expect(takeGetMoreTemplatesRequest()).toEqual({ id: 'ann.ruby-tiles' });
    expect(takeGetMoreRequest()).toBeNull();
  });
});
