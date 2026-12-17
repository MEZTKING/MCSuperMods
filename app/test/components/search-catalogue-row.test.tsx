// @vitest-environment happy-dom
/**
 * A plugin the kept catalogue index lists says **Plugin** in its search row (ADR 0161 D9; B1453).
 */

import type { SearchEntry } from '@msm/search';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ResultRow } from '../../src/renderer/src/search/ResultRow';
import {
  cataloguePluginEntries,
  cataloguePluginEntryId,
} from '../../src/renderer/src/search/sources/catalogue';
import type { CatalogueIndex } from '../../src/shared/platform';

afterEach(cleanup);

const INDEX: CatalogueIndex = {
  indexVersion: 1,
  plugins: [
    {
      id: 'sample.welcome',
      name: 'Welcome kit',
      sentence: 'A welcome message for every player.',
      author: 'MCSuperMods',
      source: 'https://example.com/welcome-kit',
      licence: 'MIT',
      pictures: [],
      versions: [
        {
          version: '1.0.0',
          url: 'https://example.com/welcome-kit-1.0.0.msmplugin',
          sha256: 'ab'.repeat(32),
          size: 2000,
          api: '^1.32.0',
          permissions: [],
          capabilities: ['themes'],
          experimental: [],
          livePreview: true,
          changelog: 'The first version.',
          date: '2026-12-01',
        },
      ],
    },
  ],
  recalled: [],
  updated: '2026-12-01',
};

describe('a listed plugin in the search (B1453)', () => {
  it('says Plugin beside its title', () => {
    const entry = cataloguePluginEntries(INDEX)[0] as SearchEntry;
    render(
      <ResultRow
        hit={{ entry, score: 1, why: [] }}
        understood={{ chips: [] }}
        mode="easy"
        id="row"
        active={false}
        motion={false}
        onPick={() => undefined}
        onHover={() => undefined}
      />,
    );
    const row = screen.getByTestId(`search-row-${cataloguePluginEntryId('sample.welcome')}`);
    expect(row.textContent).toContain('Plugin');
    expect(row.textContent).not.toContain('Setting');
    expect(row.textContent).toContain('Get: Welcome kit, a plugin');
  });
});
