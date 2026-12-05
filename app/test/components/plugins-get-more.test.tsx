// @vitest-environment happy-dom
/**
 * Get more, links, updates and recall in Settings > Plugins (ADR 0137 D8, D9, D14; B858): the
 * catalogue's cards and a plugin's page, the words when the catalogue is not open or the
 * computer is offline, a version needing a newer MCSuperMods never offered, a catalogue plugin's
 * question without "Not checked by MCSuperMods" and a link's with it, an update with a new
 * permission not installed until agreed, **Go back to the version before**, a recalled version's
 * line, and "This mod uses the plugin X. **Get it**".
 */

import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  catalogueCards,
  changesBetween,
  compareVersions,
  missingPlugins,
  updatesReady,
} from '../../src/renderer/src/components/plugins/catalogue-model';
import { GetMore } from '../../src/renderer/src/components/plugins/GetMore';
import { takeGetMoreRequest } from '../../src/renderer/src/components/plugins/get-more-request';
import { NeededPlugins } from '../../src/renderer/src/components/plugins/NeededPlugins';
import { PluginsPage } from '../../src/renderer/src/components/plugins/PluginsPage';
import type { PluginRegistryLike } from '../../src/renderer/src/components/plugins/plugin-actions';
import { stopRecalled } from '../../src/renderer/src/components/plugins/plugin-actions';
import { UpdateQuestion } from '../../src/renderer/src/components/plugins/UpdateQuestion';
import type {
  CatalogueIndex,
  CatalogueVersion,
  CatalogueView,
  InstalledPlugin,
  PluginManifest,
  PluginsOverview,
  PluginsPlatform,
  StagedPluginPackage,
} from '../../src/shared/platform';
import { expectPlain } from './plain-sweep';

const SHA = 'cd'.repeat(32);

const version = (number: string, overrides: Partial<CatalogueVersion> = {}): CatalogueVersion => ({
  version: number,
  url: `https://plugin.test/tools-${number}.msmplugin`,
  sha256: SHA,
  size: 2000,
  api: '^1.31.0',
  permissions: ['storage'],
  capabilities: ['elementKinds', 'commands'],
  experimental: [],
  livePreview: true,
  changelog: `What changed in ${number}.`,
  date: '2026-12-01',
  ...overrides,
});

const INDEX: CatalogueIndex = {
  indexVersion: 1,
  plugins: [
    {
      id: 'sample.tools',
      name: 'Tools',
      sentence: 'Adds handy tools to your mod.',
      author: 'Ann',
      source: 'https://example.com/tools',
      licence: 'MIT',
      pictures: ['sample.tools/pictures/one.png'],
      versions: [
        version('1.2.0', { permissions: ['storage', 'project:read'] }),
        version('1.1.0'),
        version('1.0.0'),
      ],
    },
    {
      id: 'sample.weather',
      name: 'Weather',
      sentence: 'Makes rain and snow to order.',
      author: 'Bo',
      source: 'https://example.com/weather',
      licence: 'MIT',
      pictures: [],
      versions: [version('2.0.0', { api: '^9.0.0' })],
    },
    {
      id: 'sample.broken',
      name: 'Broken',
      sentence: 'Was not safe.',
      author: 'Cy',
      source: 'https://example.com/broken',
      licence: 'MIT',
      pictures: [],
      versions: [version('0.1.0')],
    },
  ],
  recalled: [
    { id: 'sample.broken', version: '*', reason: 'It sent mods away.', date: '2026-12-02' },
  ],
  updated: '2026-12-02',
};

const MANIFEST: PluginManifest = {
  manifestVersion: 2,
  id: 'sample.tools',
  name: 'Tools',
  version: '1.0.0',
  apiVersion: '^1.31.0',
  main: 'main.js',
  schemas: [],
  capabilities: ['elementKinds', 'commands'],
  permissions: ['storage'],
};

function installed(overrides: Partial<InstalledPlugin> = {}): InstalledPlugin {
  return {
    id: 'sample.tools',
    folder: 'sample.tools',
    manifest: MANIFEST,
    source: 'catalogue',
    pinned: true,
    status: 'on',
    granted: ['storage'],
    offForProjects: [],
    installedAt: '2026-12-01T10:00:00.000Z',
    packageSha256: SHA,
    previousVersion: null,
    problems: [],
    ...overrides,
  };
}

const overviewOf = (plugins: InstalledPlugin[]): PluginsOverview => ({
  safeMode: { on: false, reason: null },
  allOff: false,
  plugins,
});

const staged = (overrides: Partial<StagedPluginPackage> = {}): StagedPluginPackage => ({
  stageId: 'stage-1',
  fileName: 'tools-1.2.0.msmplugin',
  manifest: { ...MANIFEST, version: '1.2.0', permissions: ['storage', 'project:read'] },
  packageSha256: SHA,
  packedBytes: 2000,
  unpackedBytes: 6000,
  files: 3,
  permissions: ['storage', 'project:read'],
  replaces: { version: '1.0.0', granted: ['storage'] },
  newPermissions: ['project:read'],
  source: 'catalogue',
  ...overrides,
});

const view = (overrides: Partial<CatalogueView> = {}): CatalogueView => ({
  open: true,
  state: 'ok',
  message: null,
  lookForUpdates: true,
  checkedAt: '2026-12-03T08:00:00.000Z',
  index: INDEX,
  ...overrides,
});

/** Main's plugin service with the catalogue (B858). */
function fakeService(plugins: InstalledPlugin[], catalogue: CatalogueView = view()) {
  let overview = overviewOf(plugins);
  let lookForUpdates = catalogue.lookForUpdates;
  const platform = {
    list: vi.fn(async () => []),
    read: vi.fn(async () => {
      throw new Error('not here');
    }),
    openFolder: vi.fn(async () => undefined),
    state: vi.fn(async () => overview),
    safeMode: vi.fn(async () => overview.safeMode),
    leaveSafeMode: vi.fn(async () => overview.safeMode),
    pickPackage: vi.fn(async () => null),
    stagePackage: vi.fn(async () => ({ ok: true as const, staged: staged() })),
    discardStaged: vi.fn(async () => undefined),
    install: vi.fn(async () => {
      overview = overviewOf(
        overview.plugins.map((plugin) =>
          plugin.id === 'sample.tools'
            ? { ...plugin, manifest: { ...MANIFEST, version: '1.2.0' }, previousVersion: '1.0.0' }
            : plugin,
        ),
      );
      return { ok: true as const, id: 'sample.tools', version: '1.2.0' };
    }),
    remove: vi.fn(async (id: string) => ({ ok: true as const, id, version: null })),
    restorePrevious: vi.fn(async (id: string) => {
      overview = overviewOf(
        overview.plugins.map((plugin) =>
          plugin.id === id ? { ...plugin, manifest: MANIFEST, previousVersion: null } : plugin,
        ),
      );
      return { ok: true as const, id, version: '1.0.0' };
    }),
    setEnabled: vi.fn(async () => overview),
    setAllOff: vi.fn(async () => overview),
    setOffForProject: vi.fn(async () => overview),
    catalogue: vi.fn(async () => ({ ...catalogue, lookForUpdates })),
    cataloguePicture: vi.fn(async () => 'iVBORw0KGgo='),
    stageFromCatalogue: vi.fn(async (id: string, number: string) => ({
      ok: true as const,
      staged:
        id === 'sample.tools' && number === '1.2.0'
          ? staged()
          : staged({
              manifest: { ...MANIFEST, id, version: number },
              replaces: null,
              newPermissions: ['storage'],
              permissions: ['storage'],
            }),
    })),
    stageFromLink: vi.fn(async () => ({
      ok: true as const,
      staged: staged({ replaces: null, newPermissions: ['storage'], source: 'link' }),
    })),
    setLookForUpdates: vi.fn(async (on: boolean) => {
      lookForUpdates = on;
    }),
  } satisfies PluginsPlatform;
  return platform;
}

function fakeRegistry() {
  return {
    load: vi.fn(async () => undefined),
    unload: vi.fn(async () => undefined),
    reload: vi.fn(async () => undefined),
    loadAll: vi.fn(async () => undefined),
    setProject: vi.fn(async () => undefined),
    permissionLog: vi.fn(() => ({ recent: [] })),
  } satisfies PluginRegistryLike;
}

afterEach(() => {
  cleanup();
  takeGetMoreRequest();
  window.msmMoreOptionsOpen = true;
});

describe('the catalogue model', () => {
  it('compares versions, offers only what works with this MCSuperMods and lists the updates', () => {
    expect(compareVersions('1.10.0', '1.9.9')).toBeGreaterThan(0);
    expect(compareVersions('1.0.0-beta.1', '1.0.0')).toBeLessThan(0);
    const cards = catalogueCards(INDEX, overviewOf([installed()]));
    expect(
      cards.map((card) => [card.plugin.id, card.state, card.offered?.version ?? null]),
    ).toEqual([
      ['sample.tools', 'update', '1.2.0'],
      ['sample.weather', 'needs-newer', null],
      ['sample.broken', 'recalled', null],
    ]);
    const updates = updatesReady(INDEX, overviewOf([installed()]));
    expect(updates.map((update) => [update.id, update.from, update.to.version])).toEqual([
      ['sample.tools', '1.0.0', '1.2.0'],
    ]);
    expect(
      changesBetween(INDEX.plugins[0] as never, '1.0.0', '1.2.0').map((entry) => entry.version),
    ).toEqual(['1.2.0', '1.1.0']);
    // The third-party plugins a mod names that are not installed (never the app's own).
    expect(
      missingPlugins(
        [
          'msm.datapack',
          'minecraft',
          'sample.tools@^1.0.0',
          'gone.plugin@^3.0.0',
          'sample.weather',
        ],
        overviewOf([installed()]),
        INDEX,
      ),
    ).toEqual([
      { id: 'gone.plugin', name: 'gone.plugin', listed: false },
      { id: 'sample.weather', name: 'Weather', listed: true },
    ]);
    // A folder copied by hand is never offered an update.
    expect(updatesReady(INDEX, overviewOf([installed({ source: 'folder' })]))).toEqual([]);
  });
});

describe('Get more', () => {
  const platformOf = (answer: CatalogueView) => ({
    catalogue: vi.fn(async () => answer),
    cataloguePicture: vi.fn(async () => 'iVBORw0KGgo='),
    stageFromCatalogue: vi.fn(async () => ({ ok: true as const, staged: staged() })),
  });

  it('says in plain words that the catalogue is not open yet', async () => {
    const platform = platformOf(
      view({
        open: false,
        state: 'not-open',
        message:
          'The catalogue of plugins is not open yet. You can still add a plugin from a file.',
        index: null,
      }),
    );
    render(<GetMore platform={platform} overview={null} onStaged={vi.fn()} />);
    expect((await screen.findByTestId('get-more-not-open')).textContent).toContain('not open yet');
    expect(screen.queryByTestId('get-more-cards')).toBeNull();
    expect(platform.stageFromCatalogue).not.toHaveBeenCalled();
  });

  it('says "You are offline", and your own plugins are not touched', async () => {
    const platform = platformOf(
      view({
        state: 'offline',
        message: 'You are offline. Get more needs the internet; your own plugins work as before.',
        index: null,
      }),
    );
    render(<GetMore platform={platform} overview={overviewOf([installed()])} onStaged={vi.fn()} />);
    expect((await screen.findByTestId('get-more-offline')).textContent).toContain(
      'You are offline',
    );
    expect(platform.catalogue).toHaveBeenCalledWith('open');
  });

  it('shows cards, filters them with the one matcher, and a page with what it adds and may do', async () => {
    const platform = platformOf(view());
    const onStaged = vi.fn();
    render(<GetMore platform={platform} overview={null} onStaged={onStaged} />);
    const cards = await screen.findByTestId('get-more-cards');
    expect(within(cards).getByTestId('get-more-sample.weather').textContent).toContain(
      'Needs a newer MCSuperMods',
    );
    expect(within(cards).getByTestId('get-more-sample.broken').textContent).toContain(
      'Turned off by MCSuperMods',
    );
    const user = userEvent.setup();
    // "snow" is in Weather's sentence only; a misspelling still finds it.
    await user.type(screen.getByTestId('get-more-filter'), 'snwo');
    await waitFor(() => expect(screen.queryByTestId('get-more-sample.tools')).toBeNull());
    expect(screen.getByTestId('get-more-sample.weather')).toBeTruthy();
    await user.clear(screen.getByTestId('get-more-filter'));

    await user.click(screen.getByTestId('get-more-sample.weather-open'));
    expect(screen.getByTestId('get-more-needs-newer').textContent).toContain(
      'needs a newer MCSuperMods',
    );
    expect(screen.queryByTestId('get-more-add')).toBeNull();
    await user.click(screen.getByTestId('get-more-back'));

    await user.click(screen.getByTestId('get-more-sample.tools-open'));
    const page = screen.getByTestId('get-more-page-sample.tools');
    expect(within(page).getByTestId('get-more-adds').textContent).toContain(
      'New kinds of things to make',
    );
    expect(within(page).getByTestId('get-more-may').textContent).toContain(
      'See everything in the mod you have open',
    );
    expect(within(page).getByTestId('get-more-versions').textContent).toContain(
      'What changed in 1.1.0.',
    );
    await waitFor(() => expect(within(page).getByTestId('get-more-pictures')).toBeTruthy());
    expect(platform.cataloguePicture).toHaveBeenCalledWith(
      'sample.tools',
      'sample.tools/pictures/one.png',
    );
    window.msmMoreOptionsOpen = false;
    expectPlain(page);
    await user.click(within(page).getByTestId('get-more-add'));
    expect(platform.stageFromCatalogue).toHaveBeenCalledWith('sample.tools', '1.2.0');
    expect(onStaged).toHaveBeenCalledTimes(1);
  });
});

describe('the question before an update', () => {
  it('stays uninstalled until the new permission is agreed', async () => {
    const update = updatesReady(INDEX, overviewOf([installed()]))[0];
    if (update === undefined) throw new Error('no update');
    const onUpdate = vi.fn(async () => ({
      ok: true as const,
      id: 'sample.tools',
      version: '1.2.0',
    }));
    const onNotNow = vi.fn();
    render(
      <UpdateQuestion
        update={update}
        staged={staged()}
        onUpdate={onUpdate}
        onNotNow={onNotNow}
        onUpdated={vi.fn()}
      />,
    );
    const dialog = screen.getByTestId('plugin-update-question');
    expect(within(dialog).getByTestId('plugin-update-changes').textContent).toContain(
      'What changed in 1.2.0.',
    );
    expect(within(dialog).getByTestId('plugin-update-may').textContent).toContain(
      'See everything in the mod you have open',
    );
    expect(within(dialog).getByTestId('plugin-update-yes').textContent).toBe('Agree and update');
    const user = userEvent.setup();
    await user.click(within(dialog).getByTestId('plugin-update-not-now'));
    expect(onNotNow).toHaveBeenCalledTimes(1);
    expect(onUpdate).not.toHaveBeenCalled();
  });
});

describe('Settings > Plugins with the catalogue (B858)', () => {
  it('counts the updates ready and updates only after the click', async () => {
    const platform = fakeService([installed()]);
    const registry = fakeRegistry();
    render(<PluginsPage platform={platform} registry={registry} states={[]} projectRoot={null} />);
    expect((await screen.findByTestId('plugins-updates-count')).textContent).toContain(
      '1 update is ready',
    );
    expect(platform.catalogue).toHaveBeenCalledWith('never');
    const user = userEvent.setup();
    await user.click(await screen.findByTestId('plugin-sample.tools-update'));
    const dialog = await screen.findByTestId('plugin-update-question');
    expect(platform.stageFromCatalogue).toHaveBeenCalledWith('sample.tools', '1.2.0');
    expect(platform.install).not.toHaveBeenCalled();
    await user.click(within(dialog).getByTestId('plugin-update-yes'));
    await waitFor(() => expect(platform.install).toHaveBeenCalledWith('stage-1'));
    expect(registry.reload).toHaveBeenCalledWith('sample.tools');
    await waitFor(() => expect(screen.queryByTestId('plugins-updates-count')).toBeNull());
  });

  it('goes back to the version before', async () => {
    const platform = fakeService([installed({ previousVersion: '0.9.0' })]);
    const registry = fakeRegistry();
    render(<PluginsPage platform={platform} registry={registry} states={[]} projectRoot={null} />);
    const user = userEvent.setup();
    await user.click(await screen.findByTestId('plugin-sample.tools-go-back'));
    await waitFor(() => expect(platform.restorePrevious).toHaveBeenCalledWith('sample.tools'));
    expect(registry.unload).toHaveBeenCalledWith('sample.tools');
    expect(registry.load).toHaveBeenCalledWith('sample.tools');
    expect((await screen.findByTestId('plugins-notice')).textContent).toContain(
      'back to version 0.9.0',
    );
  });

  it('shows why a recalled version was turned off, with the note, and keeps it', async () => {
    const platform = fakeService([
      installed({
        status: 'recalled',
        recall: {
          reason: 'It sent mods away.',
          note: 'https://example.com/note',
          date: '2026-12-02',
        },
      }),
    ]);
    render(<PluginsPage platform={platform} states={[]} projectRoot={null} />);
    const line = await screen.findByTestId('plugin-sample.tools-line');
    expect(line.textContent).toContain('MCSuperMods turned this version off: It sent mods away.');
    expect(line.textContent).toContain('Nothing was removed.');
    const link = within(screen.getByTestId('plugin-sample.tools-recall-note')).getByRole('link');
    expect(link.getAttribute('href')).toBe('https://example.com/note');
    expect(screen.getByTestId('plugin-sample.tools').getAttribute('data-badge')).toBe('Off');
    expect(platform.remove).not.toHaveBeenCalled();
  });

  it('hides Get more while the catalogue has no key, and keeps adding from a file (B754)', async () => {
    const platform = fakeService(
      [],
      view({ open: false, state: 'not-open', message: 'Not open yet.', index: null }),
    );
    render(<PluginsPage platform={platform} states={[]} projectRoot={null} />);
    await screen.findByTestId('plugins-page');
    await waitFor(() => expect(platform.catalogue).toHaveBeenCalled());
    expect(screen.queryByTestId('plugins-get-more')).toBeNull();
    expect(screen.queryByText(/Get more/)).toBeNull();
    expect(screen.getByTestId('plugins-add-file')).toBeTruthy();
  });

  it('asks a catalogue plugin without "Not checked by MCSuperMods", a link with it', async () => {
    const platform = fakeService([]);
    render(<PluginsPage platform={platform} states={[]} projectRoot={null} />);
    const user = userEvent.setup();
    await user.click(await screen.findByTestId('plugins-get-more'));
    await user.click(await screen.findByTestId('get-more-sample.tools-open'));
    await user.click(screen.getByTestId('get-more-add'));
    const question = await screen.findByTestId('plugin-install-question');
    expect(within(question).queryByTestId('plugin-install-unchecked')).toBeNull();
    await user.click(within(question).getByTestId('plugin-install-not-now'));
    expect(platform.discardStaged).toHaveBeenCalledWith('stage-1');

    await user.click(screen.getByTestId('plugins-add-link'));
    await user.type(screen.getByTestId('plugins-link'), 'https://plugin.test/tools.msmplugin');
    await user.click(screen.getByTestId('plugins-link-get'));
    expect(platform.stageFromLink).toHaveBeenCalledWith('https://plugin.test/tools.msmplugin');
    const linked = await screen.findByTestId('plugin-install-question');
    expect(within(linked).getByTestId('plugin-install-unchecked').textContent).toBe(
      'Not checked by MCSuperMods',
    );
    expect(platform.install).not.toHaveBeenCalled();
  });

  it('turns the daily look for updates off and on', async () => {
    const platform = fakeService([]);
    render(<PluginsPage platform={platform} states={[]} projectRoot={null} />);
    const box = (await screen.findByRole('checkbox', {
      name: 'Look for plugin updates',
    })) as HTMLInputElement;
    await waitFor(() => expect(box.disabled).toBe(false));
    expect(box.checked).toBe(true);
    const user = userEvent.setup();
    await user.click(box);
    expect(platform.setLookForUpdates).toHaveBeenCalledWith(false);
    expect(box.checked).toBe(false);
  });
});

describe('a recalled version stops at the next check', () => {
  it('unloads only the running plugins main marks recalled, removing nothing', async () => {
    const platform = fakeService([
      installed({ status: 'recalled' }),
      installed({ id: 'sample.other', folder: 'sample.other' }),
    ]);
    const registry = fakeRegistry();
    const stopped = await stopRecalled(platform, registry, [
      { id: 'sample.tools', state: 'loaded' },
      { id: 'sample.other', state: 'loaded' },
    ]);
    expect(platform.catalogue).toHaveBeenCalledWith('auto');
    expect(stopped).toEqual(['sample.tools']);
    expect(registry.unload).toHaveBeenCalledTimes(1);
    expect(platform.remove).not.toHaveBeenCalled();
  });
});

describe('This mod uses the plugin X', () => {
  it('offers a missing plugin with Get it, and says nothing for one installed', async () => {
    const platform = fakeService([installed()]);
    const onGetIt = vi.fn();
    render(
      <NeededPlugins
        list={['msm.datapack', 'sample.tools@^1.0.0', 'sample.weather@^2.0.0']}
        platform={platform}
        onGetIt={onGetIt}
      />,
    );
    const bar = await screen.findByTestId('needed-plugins');
    expect(bar.textContent).toContain('This mod uses the plugin Weather.');
    expect(within(bar).queryByTestId('needed-plugin-sample.tools')).toBeNull();
    const user = userEvent.setup();
    await user.click(within(bar).getByTestId('needed-plugin-sample.weather-get'));
    expect(onGetIt).toHaveBeenCalledTimes(1);
    expect(takeGetMoreRequest()).toBe('sample.weather');
  });

  it('offers no Get it while the catalogue has no key (B754)', async () => {
    const platform = fakeService(
      [],
      view({ open: false, state: 'not-open', message: 'Not open yet.', index: null }),
    );
    render(
      <NeededPlugins list={['sample.weather@^2.0.0']} platform={platform} onGetIt={vi.fn()} />,
    );
    const bar = await screen.findByTestId('needed-plugins');
    expect(bar.textContent).toContain('This mod uses the plugin');
    expect(within(bar).queryByTestId('needed-plugin-sample.weather-get')).toBeNull();
  });

  it('opens Get more at the plugin asked for', async () => {
    const platform = fakeService([]);
    const user = userEvent.setup();
    render(
      <NeededPlugins list={['sample.weather@^2.0.0']} platform={platform} onGetIt={vi.fn()} />,
    );
    await user.click(await screen.findByTestId('needed-plugin-sample.weather-get'));
    cleanup();
    render(<PluginsPage platform={platform} states={[]} projectRoot={null} />);
    expect(await screen.findByTestId('get-more-page-sample.weather')).toBeTruthy();
  });
});
