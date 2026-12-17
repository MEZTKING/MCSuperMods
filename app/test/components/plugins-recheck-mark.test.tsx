// @vitest-environment happy-dom
/**
 * The catalogue's re-check mark in Get more (ADR 0161 D9; B1455): a listed version the re-check
 * found not working with the newest MCSuperMods release says "Does not work with MCSuperMods
 * <version> yet" and is never offered; an older version that is not marked is offered instead,
 * a version marked as working is offered as before, and an index without marks reads as before.
 */

import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  catalogueCards,
  doesNotWorkWords,
  notWorkingWith,
  offeredVersion,
  updatesReady,
} from '../../src/renderer/src/components/plugins/catalogue-model';
import { GetMore } from '../../src/renderer/src/components/plugins/GetMore';
import type {
  CatalogueIndex,
  CataloguePlugin,
  CatalogueVersion,
  CatalogueView,
  InstalledPlugin,
  StagedPluginPackage,
} from '../../src/shared/platform';
import { expectPlain } from './plain-sweep';

const version = (number: string, overrides: Partial<CatalogueVersion> = {}): CatalogueVersion => ({
  version: number,
  url: `https://plugin.test/p-${number}.msmplugin`,
  sha256: 'ab'.repeat(32),
  size: 2000,
  api: '^1.31.0',
  permissions: ['storage'],
  capabilities: ['commands'],
  experimental: [],
  livePreview: true,
  changelog: `What changed in ${number}.`,
  date: '2026-12-01',
  ...overrides,
});

const plugin = (id: string, versions: CatalogueVersion[]): CataloguePlugin => ({
  id,
  name: id === 'sample.old' ? 'Old tools' : id === 'sample.fine' ? 'Fine tools' : 'Late tools',
  sentence: 'Adds handy tools to your mod.',
  author: 'Ann',
  source: 'https://example.com/tools',
  licence: 'MIT',
  pictures: [],
  versions,
});

const BROKEN = { msm: '9.9.0', works: false };

const INDEX: CatalogueIndex = {
  indexVersion: 1,
  plugins: [
    // Only version, marked: nothing offered.
    plugin('sample.late', [version('2.0.0', { checked: BROKEN })]),
    // Newest marked, an older one unmarked: the older is offered, the line still shown.
    plugin('sample.old', [version('1.1.0', { checked: BROKEN }), version('1.0.0')]),
    // Marked as working: offered as before, no line.
    plugin('sample.fine', [version('3.0.0', { checked: { msm: '9.9.0', works: true } })]),
  ],
  recalled: [],
  updated: '2026-12-02',
};

const view = (index: CatalogueIndex): CatalogueView => ({
  open: true,
  state: 'ok',
  message: null,
  lookForUpdates: true,
  checkedAt: '2026-12-03T08:00:00.000Z',
  index,
});

const staged = { stageId: 's' } as unknown as StagedPluginPackage;

afterEach(() => {
  cleanup();
  window.msmMoreOptionsOpen = true;
});

describe('the re-check mark in the catalogue model', () => {
  it('never offers a marked version, and says it in plain words', () => {
    expect(doesNotWorkWords('9.9.0')).toBe('Does not work with MCSuperMods 9.9.0 yet.');
    expect(notWorkingWith(version('1.0.0'))).toBeNull();
    expect(notWorkingWith(version('1.0.0', { checked: BROKEN }))).toBe('9.9.0');
    const cards = catalogueCards(INDEX, null);
    expect(
      cards.map((card) => [
        card.plugin.id,
        card.state,
        card.offered?.version ?? null,
        card.notWorking,
      ]),
    ).toEqual([
      ['sample.late', 'does-not-work', null, '9.9.0'],
      ['sample.old', 'add', '1.0.0', '9.9.0'],
      ['sample.fine', 'add', '3.0.0', null],
    ]);
    // An update to a marked version is not ready.
    const have: InstalledPlugin = {
      id: 'sample.old',
      folder: 'sample.old',
      manifest: {
        manifestVersion: 2,
        id: 'sample.old',
        name: 'Old tools',
        version: '1.0.0',
        apiVersion: '^1.31.0',
        main: 'main.js',
        schemas: [],
        capabilities: ['commands'],
      },
      source: 'catalogue',
      pinned: true,
      status: 'on',
      granted: [],
      offForProjects: [],
      installedAt: null,
      packageSha256: null,
      previousVersion: null,
      problems: [],
    };
    const overview = { safeMode: { on: false, reason: null }, allOff: false, plugins: [have] };
    expect(updatesReady(INDEX, overview)).toEqual([]);
    expect(catalogueCards(INDEX, overview)[1]?.state).toBe('added');
  });

  it('reads an index without marks as before', () => {
    const plain = plugin('sample.fine', [version('3.0.0'), version('2.0.0')]);
    const index: CatalogueIndex = { ...INDEX, plugins: [plain] };
    expect(offeredVersion(index, plain)?.version).toBe('3.0.0');
    expect(catalogueCards(index, null)[0]).toMatchObject({ state: 'add', notWorking: null });
  });
});

describe('Get more with the re-check mark', () => {
  it('says "Does not work with MCSuperMods 9.9.0 yet" on the card and page, and offers no install for it', async () => {
    const platform = {
      catalogue: vi.fn(async () => view(INDEX)),
      cataloguePicture: vi.fn(async () => null),
      stageFromCatalogue: vi.fn(async () => ({ ok: true as const, staged })),
    };
    render(<GetMore platform={platform} overview={null} onStaged={vi.fn()} />);
    const cards = await screen.findByTestId('get-more-cards');
    expect(within(cards).getByTestId('get-more-sample.late-not-working').textContent).toBe(
      'Does not work with MCSuperMods 9.9.0 yet.',
    );
    expect(within(cards).queryByTestId('get-more-sample.fine-not-working')).toBeNull();
    const user = userEvent.setup();
    await user.click(screen.getByTestId('get-more-sample.late-open'));
    const page = screen.getByTestId('get-more-page-sample.late');
    expect(within(page).getByTestId('get-more-not-working').textContent).toBe(
      'Does not work with MCSuperMods 9.9.0 yet.',
    );
    expect(within(page).queryByTestId('get-more-add')).toBeNull();
    window.msmMoreOptionsOpen = false;
    expectPlain(page);
    await user.click(screen.getByTestId('get-more-back'));
    // The older version that is not marked is offered; the newest's line stays.
    await user.click(screen.getByTestId('get-more-sample.old-open'));
    const old = screen.getByTestId('get-more-page-sample.old');
    expect(within(old).getByTestId('get-more-not-working')).toBeTruthy();
    expect(within(old).getByTestId('get-more-versions').textContent).toContain(
      'Does not work with MCSuperMods 9.9.0 yet.',
    );
    await user.click(within(old).getByTestId('get-more-add'));
    expect(platform.stageFromCatalogue).toHaveBeenCalledWith('sample.old', '1.0.0');
  });
});
