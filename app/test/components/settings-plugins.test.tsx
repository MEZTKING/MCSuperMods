// @vitest-environment happy-dom
/**
 * Settings > Plugins (ADR 0137 D8, D9, D14; B845): a card per plugin with its state in plain
 * words, On, Off for this mod, Remove, All plugins off, Add a plugin from a file… with the
 * question before install, safe mode, and every change reaching main and the running plugins
 * at once. Ids, versions, hashes, hosts and codes only under More options.
 */

import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PluginsPage } from '../../src/renderer/src/components/plugins/PluginsPage';
import type { PluginRegistryLike } from '../../src/renderer/src/components/plugins/plugin-actions';
import { SettingsDialog } from '../../src/renderer/src/components/SettingsDialog';
import type { ExternalPluginState } from '../../src/renderer/src/plugins/external-plugins';
import type {
  InstalledPlugin,
  PluginManifest,
  PluginsOverview,
  PluginsPlatform,
  StagedPluginPackage,
} from '../../src/shared/platform';
import { expectPlain } from './plain-sweep';

const SHA = 'ab'.repeat(32);
const ROOT = '/projects/demo';

const MANIFEST: PluginManifest = {
  manifestVersion: 2,
  id: 'sample.tools',
  name: 'Tools',
  version: '1.4.2',
  apiVersion: '^1.31.0',
  main: 'main.js',
  schemas: [],
  description: 'Adds handy tools to your mod.',
  capabilities: ['elementKinds', 'elementTemplates', 'commands'],
  experimental: ['commands'],
  permissions: ['project:read', 'storage', { code: 'network', hosts: ['api.example.com'] }],
};

function installed(overrides: Partial<InstalledPlugin> = {}): InstalledPlugin {
  return {
    id: 'sample.tools',
    folder: 'sample.tools',
    manifest: MANIFEST,
    source: 'file',
    pinned: true,
    status: 'on',
    granted: ['project:read', 'storage', { code: 'network', hosts: ['api.example.com'] }],
    offForProjects: [],
    installedAt: '2026-12-01T10:00:00.000Z',
    packageSha256: SHA,
    previousVersion: null,
    problems: [],
    ...overrides,
  };
}

const running = (overrides: Partial<ExternalPluginState> = {}): ExternalPluginState => ({
  id: 'sample.tools',
  name: 'Tools',
  version: '1.4.2',
  state: 'loaded',
  problems: [],
  ...overrides,
});

const STAGED: StagedPluginPackage = {
  stageId: 'stage-1',
  fileName: 'greetings.msmplugin',
  manifest: { ...MANIFEST, id: 'sample.greetings', name: 'Greetings' },
  packageSha256: SHA,
  packedBytes: 20_000,
  unpackedBytes: 60_000,
  files: 4,
  permissions: MANIFEST.manifestVersion === 2 ? [...(MANIFEST.permissions ?? [])] : [],
  replaces: null,
  newPermissions: MANIFEST.manifestVersion === 2 ? [...(MANIFEST.permissions ?? [])] : [],
};

/** Main's plugin service over one overview that the switches change. */
function fakeService(plugins: InstalledPlugin[], extra: Partial<PluginsOverview> = {}) {
  let overview: PluginsOverview = {
    safeMode: { on: false, reason: null },
    allOff: false,
    plugins,
    ...extra,
  };
  const set = (id: string, change: (plugin: InstalledPlugin) => InstalledPlugin) => {
    overview = {
      ...overview,
      plugins: overview.plugins.map((plugin) => (plugin.id === id ? change(plugin) : plugin)),
    };
    return overview;
  };
  const platform = {
    list: vi.fn(async () => []),
    read: vi.fn(async () => {
      throw new Error('not here');
    }),
    openFolder: vi.fn(async () => undefined),
    state: vi.fn(async () => overview),
    safeMode: vi.fn(async () => overview.safeMode),
    leaveSafeMode: vi.fn(async () => {
      overview = { ...overview, safeMode: { on: false, reason: null } };
      return overview.safeMode;
    }),
    pickPackage: vi.fn(async () => ({ ok: true as const, staged: STAGED })),
    stagePackage: vi.fn(async () => ({ ok: true as const, staged: STAGED })),
    discardStaged: vi.fn(async () => undefined),
    install: vi.fn(async () => {
      overview = {
        ...overview,
        plugins: [
          ...overview.plugins,
          installed({ id: 'sample.greetings', manifest: STAGED.manifest }),
        ],
      };
      return { ok: true as const, id: 'sample.greetings', version: '1.4.2' };
    }),
    remove: vi.fn(async (id: string) => {
      overview = { ...overview, plugins: overview.plugins.filter((plugin) => plugin.id !== id) };
      return { ok: true as const, id, version: '1.4.2' };
    }),
    setEnabled: vi.fn(async (id: string, on: boolean) =>
      set(id, (plugin) => ({ ...plugin, status: on ? 'on' : 'off' })),
    ),
    setAllOff: vi.fn(async (off: boolean) => {
      overview = {
        ...overview,
        allOff: off,
        plugins: overview.plugins.map((plugin) => ({ ...plugin, status: off ? 'all-off' : 'on' })),
      };
      return overview;
    }),
    setOffForProject: vi.fn(async (id: string, root: string, off: boolean) =>
      set(id, (plugin) => ({ ...plugin, offForProjects: off ? [root] : [] })),
    ),
  } satisfies PluginsPlatform;
  return platform;
}

function fakeRegistry(denied: { name: string; code: string; at: number }[] = []) {
  return {
    load: vi.fn(async () => undefined),
    unload: vi.fn(async () => undefined),
    reload: vi.fn(async () => undefined),
    loadAll: vi.fn(async () => undefined),
    setProject: vi.fn(async () => undefined),
    permissionLog: vi.fn(() => ({ recent: denied as never })),
  } satisfies PluginRegistryLike;
}

function renderPage(
  platform: PluginsPlatform | undefined,
  options: {
    states?: ExternalPluginState[];
    registry?: PluginRegistryLike;
    root?: string | null;
    forget?: (id: string) => Promise<void>;
  } = {},
) {
  return render(
    <PluginsPage
      platform={platform}
      registry={options.registry}
      states={options.states ?? []}
      projectRoot={options.root === undefined ? ROOT : options.root}
      onOpenFolder={async () => undefined}
      {...(options.forget === undefined ? {} : { forget: options.forget })}
    />,
  );
}

/** Waits for the card of `id` with main's state read. */
async function card(id = 'sample.tools'): Promise<HTMLElement> {
  await waitFor(() => expect(screen.getByTestId(`plugin-${id}-on`)).toBeTruthy());
  await waitFor(() =>
    expect((screen.getByTestId(`plugin-${id}-on`) as HTMLInputElement).disabled).toBe(false),
  );
  return screen.getByTestId(`plugin-${id}`);
}

afterEach(() => {
  cleanup();
  window.msmMoreOptionsOpen = true;
});

describe('Settings > Plugins: the cards in plain words', () => {
  beforeEach(() => {
    window.msmMoreOptionsOpen = false;
  });

  /** Every state a card can show: main's status, the running plugin, the badge and the line. */
  const STATES: {
    name: string;
    installed: Partial<InstalledPlugin>;
    running?: Partial<ExternalPluginState> | null;
    badge: string;
    line: string | null;
    extra?: Partial<PluginsOverview>;
  }[] = [
    { name: 'on and running', installed: {}, running: {}, badge: 'Loaded', line: null },
    { name: 'starting', installed: {}, running: null, badge: 'Starting', line: null },
    {
      name: 'turned off',
      installed: {
        status: 'off',
        problems: [
          { severity: 'error', code: 'plugin.off', message: 'You turned this plugin off.' },
        ],
      },
      running: { state: 'failed', stopped: { reason: 'off', message: 'x' } },
      badge: 'Off',
      line: 'Off. Turn it on to use it.',
    },
    {
      name: 'all off',
      installed: { status: 'all-off' },
      badge: 'Off',
      line: 'Off: all plugins are off.',
      extra: { allOff: true },
    },
    {
      name: 'safe mode by the flag',
      installed: { status: 'safe-mode' },
      badge: 'Off',
      line: 'Off: MCSuperMods was started with plugins off.',
      extra: { safeMode: { on: true, reason: 'flag' } },
    },
    {
      name: 'safe mode after failed starts',
      installed: { status: 'safe-mode' },
      badge: 'Off',
      line: 'Off: MCSuperMods could not start twice in a row with plugins on.',
      extra: { safeMode: { on: true, reason: 'failed-starts' } },
    },
    {
      name: 'off for this run',
      installed: { status: 'off-for-this-run' },
      badge: 'Off',
      line: 'Off for now: MCSuperMods had to start its window again. It comes back on the next time you start MCSuperMods.',
    },
    {
      name: 'changed since install',
      installed: {
        status: 'changed',
        problems: [
          {
            severity: 'error',
            code: 'plugin.changed-since-install',
            message: 'This plugin changed since you installed it (main.js), so it stays off.',
          },
        ],
      },
      badge: 'Refused',
      line: 'This plugin changed since you added it, so it stays off. Add it again from its file to use it.',
    },
    {
      name: 'invalid',
      installed: {
        status: 'invalid',
        manifest: null,
        folder: 'Tools',
        problems: [{ severity: 'error', code: 'plugin.manifest-invalid', message: 'bad.' }],
      },
      badge: 'Refused',
      line: 'Something in this plugin is not right, so it cannot start. More options says what.',
    },
    {
      name: 'missing',
      installed: { status: 'missing', manifest: null, folder: 'Tools' },
      badge: 'Refused',
      line: 'Its files are gone. Remove it, or add it again from its file.',
    },
    {
      name: 'needs a newer MCSuperMods',
      installed: {},
      running: {
        state: 'refused',
        problems: [
          {
            severity: 'error',
            code: 'plugin.api-incompatible',
            message: 'sample.tools needs plugin API ^9.0.0.',
          },
        ],
      },
      badge: 'Refused',
      line: 'This plugin needs a newer MCSuperMods.',
    },
    {
      name: 'refused',
      installed: {},
      running: {
        state: 'refused',
        problems: [{ severity: 'error', code: 'plugin.refused', message: 'Its id clashes.' }],
      },
      badge: 'Refused',
      line: 'MCSuperMods did not start this plugin. More options says why.',
    },
    {
      name: 'crashed',
      installed: {},
      running: { state: 'failed', stopped: { reason: 'crashed', message: 'boom' } },
      badge: 'Failed',
      line: 'This plugin stopped working, so it is off for now.',
    },
    {
      name: 'too slow',
      installed: {},
      running: { state: 'failed', stopped: { reason: 'timeout', message: 'late' } },
      badge: 'Failed',
      line: 'This plugin took too long to answer, so it is off for now.',
    },
    {
      name: 'busy',
      installed: {},
      running: { state: 'failed', stopped: { reason: 'busy', message: 'This plugin is busy' } },
      badge: 'Failed',
      line: 'This plugin was busy for too long, so it is off for now.',
    },
    {
      name: 'off for this mod',
      installed: { offForProjects: [ROOT] },
      running: { state: 'failed', stopped: { reason: 'off', message: 'off' } },
      badge: 'Off',
      line: 'Off for this mod.',
    },
  ];

  it.each(STATES)(
    '$name: badge $badge and its line, with nothing but plain words',
    async (entry) => {
      const platform = fakeService([installed(entry.installed)], entry.extra);
      renderPage(platform, {
        states:
          entry.running === null || entry.running === undefined ? [] : [running(entry.running)],
        registry: fakeRegistry(),
      });
      await waitFor(() => expect(platform.state).toHaveBeenCalled());
      const row = await waitFor(() => screen.getByTestId('plugin-sample.tools'));
      await waitFor(() =>
        expect(screen.getByTestId('plugin-sample.tools-state').textContent).toBe(entry.badge),
      );
      const line = screen.queryByTestId('plugin-sample.tools-line');
      expect(line?.textContent ?? null).toBe(entry.line);
      // One mode (ADR 0130, ADR 0137 D14): no id, version, hash, host or code outside More options.
      const page = screen.getByTestId('plugins-page');
      expectPlain(page);
      const text = page.textContent ?? '';
      expect(text).not.toContain('sample.tools');
      expect(text).not.toContain('1.4.2');
      expect(text).not.toContain(SHA);
      expect(text).not.toContain('api.example.com');
      expect(text).not.toMatch(/plugin\.[a-z-]+/);
      expect(text).not.toMatch(/project:read|network|storage\b/);
      expect(row.querySelectorAll('li')).toHaveLength(0);
    },
  );

  it('shows what it adds, what it may do and the line about sending the mod', async () => {
    const platform = fakeService([installed()]);
    renderPage(platform, { states: [running()], registry: fakeRegistry() });
    const row = await card();
    expect(within(row).getByTestId('plugin-sample.tools-adds').textContent).toBe(
      'What it addsNew kinds of things to make, Things to add to your mod, Commands.',
    );
    expect(
      [...within(row).getByTestId('plugin-sample.tools-may').querySelectorAll('p')].map(
        (line) => line.textContent,
      ),
    ).toEqual([
      'See everything in the mod you have open',
      'Send and get things from example.com',
      'Remember its own settings',
      'It can send what is in your mod to example.com.',
    ]);
    expect(row.textContent).toContain('Adds handy tools to your mod.');
  });

  it('says a hand-copied plugin gets nothing more than adding things', async () => {
    const platform = fakeService([
      installed({ source: 'folder', granted: [], packageSha256: null }),
    ]);
    renderPage(platform, { states: [running()], registry: fakeRegistry() });
    const row = await card();
    const may = within(row).getByTestId('plugin-sample.tools-may');
    expect(may.textContent).toContain('Nothing more than adding things to your mods.');
    expect(may.textContent).toContain('Add it from its file to agree to what it asks.');
  });

  it('counts the calls it made without its permission, and lists them under More options', async () => {
    const platform = fakeService([installed()]);
    const registry = fakeRegistry([
      { name: 'assets.read', code: 'plugin.permission-denied', at: 1 },
      { name: 'files.pick', code: 'plugin.permission-denied', at: 2 },
    ]);
    renderPage(platform, { states: [running()], registry });
    const row = await card();
    expect(within(row).getByTestId('plugin-sample.tools-denied').textContent).toBe(
      'It tried 2 times to do something it may not do. It was stopped each time.',
    );
    expectPlain(screen.getByTestId('plugins-page'));
    await userEvent.setup().click(within(row).getByTestId('more-options-plugin-sample.tools'));
    expect(within(row).getByTestId('plugin-sample.tools-denied-calls').textContent).toContain(
      'assets.read: plugin.permission-denied',
    );
  });
});

describe('Settings > Plugins: More options', () => {
  it('holds the id, version, fingerprint, codes and hosts in full', async () => {
    const platform = fakeService([
      installed({
        problems: [{ severity: 'warning', code: 'plugin.capability-unsupported', message: 'x.' }],
      }),
    ]);
    renderPage(platform, { states: [running()], registry: fakeRegistry() });
    const row = await card();
    const more = within(row).getByTestId('more-options-plugin-sample.tools-content');
    expect(more.textContent).toContain('sample.tools');
    expect(more.textContent).toContain('1.4.2');
    expect(more.textContent).toContain('^1.31.0');
    expect(more.textContent).toContain(SHA);
    expect(within(row).getByTestId('plugin-sample.tools-granted').textContent).toBe(
      'project:read; storage; network: api.example.com',
    );
    expect(more.textContent).toContain('plugin.capability-unsupported: x.');
  });
});

describe('Settings > Plugins: changes take effect at once', () => {
  it('turns a plugin off and on: main keeps the switch, the registry stops and starts it', async () => {
    const platform = fakeService([installed()]);
    const registry = fakeRegistry();
    renderPage(platform, { states: [running()], registry });
    await card();
    const user = userEvent.setup();
    await user.click(screen.getByTestId('plugin-sample.tools-on'));
    await waitFor(() => expect(platform.setEnabled).toHaveBeenCalledWith('sample.tools', false));
    expect(registry.unload).toHaveBeenCalledWith('sample.tools');
    await waitFor(() =>
      expect(screen.getByTestId('plugin-sample.tools-state').textContent).toBe('Off'),
    );
    await waitFor(() =>
      expect((screen.getByTestId('plugin-sample.tools-on') as HTMLInputElement).disabled).toBe(
        false,
      ),
    );
    await user.click(screen.getByTestId('plugin-sample.tools-on'));
    await waitFor(() => expect(platform.setEnabled).toHaveBeenCalledWith('sample.tools', true));
    expect(registry.load).toHaveBeenCalledWith('sample.tools');
  });

  it('turns a plugin off for the open mod only, and the registry follows the mod again', async () => {
    const platform = fakeService([installed()]);
    const registry = fakeRegistry();
    renderPage(platform, { states: [running()], registry });
    await card();
    await userEvent.setup().click(screen.getByTestId('plugin-sample.tools-off-for-mod'));
    await waitFor(() =>
      expect(platform.setOffForProject).toHaveBeenCalledWith('sample.tools', ROOT, true),
    );
    expect(registry.setProject).toHaveBeenCalledWith(ROOT, true);
    await waitFor(() =>
      expect(
        (screen.getByTestId('plugin-sample.tools-off-for-mod') as HTMLInputElement).checked,
      ).toBe(true),
    );
  });

  it('has no Off for this mod with no mod open', async () => {
    renderPage(fakeService([installed()]), { states: [running()], root: null });
    await card();
    expect(screen.queryByTestId('plugin-sample.tools-off-for-mod')).toBeNull();
  });

  it('turns all plugins off and back on', async () => {
    const platform = fakeService([installed()]);
    const registry = fakeRegistry();
    renderPage(platform, { states: [running()], registry });
    await card();
    const user = userEvent.setup();
    const allOff = screen.getByTestId('plugins-all-off') as HTMLInputElement;
    await user.click(allOff);
    await waitFor(() => expect(platform.setAllOff).toHaveBeenCalledWith(true));
    expect(registry.unload).toHaveBeenCalledWith('sample.tools');
    await waitFor(() => expect(allOff.checked).toBe(true));
    await waitFor(() => expect(allOff.disabled).toBe(false));
    expect(screen.getByTestId('plugin-sample.tools-line').textContent).toBe(
      'Off: all plugins are off.',
    );
    await user.click(allOff);
    await waitFor(() => expect(platform.setAllOff).toHaveBeenCalledWith(false));
    expect(registry.loadAll).toHaveBeenCalled();
  });

  it('starts a plugin that stopped by itself again', async () => {
    const registry = fakeRegistry();
    renderPage(fakeService([installed()]), {
      states: [running({ state: 'failed', stopped: { reason: 'crashed', message: 'x' } })],
      registry,
    });
    await card();
    await userEvent.setup().click(screen.getByTestId('plugin-sample.tools-again'));
    await waitFor(() => expect(registry.reload).toHaveBeenCalledWith('sample.tools'));
  });

  it('removes a plugin after a second question, and forgets its settings when asked', async () => {
    const platform = fakeService([installed()]);
    const registry = fakeRegistry();
    const forget = vi.fn(async () => undefined);
    renderPage(platform, { states: [running()], registry, forget });
    await card();
    const user = userEvent.setup();
    await user.click(screen.getByTestId('plugin-sample.tools-remove'));
    const question = screen.getByTestId('plugin-sample.tools-remove-question');
    expect(question.textContent).toContain(
      'Remove Tools? What you made with it stays in your mods, but cannot be used until you add it again.',
    );
    expectPlain(question);
    await user.click(within(question).getByTestId('plugin-sample.tools-remove-no'));
    expect(platform.remove).not.toHaveBeenCalled();
    await user.click(screen.getByTestId('plugin-sample.tools-remove'));
    await user.click(screen.getByTestId('plugin-sample.tools-forget'));
    await user.click(screen.getByTestId('plugin-sample.tools-remove-yes'));
    await waitFor(() => expect(platform.remove).toHaveBeenCalledWith('sample.tools'));
    expect(registry.unload).toHaveBeenCalledWith('sample.tools');
    expect(forget).toHaveBeenCalledWith('sample.tools');
    await waitFor(() =>
      expect(screen.getByTestId('plugins-notice').textContent).toBe('Tools is removed.'),
    );
    expect(screen.queryByTestId('plugin-sample.tools')).toBeNull();
  });

  it('keeps what it stored when Remove is not asked to forget', async () => {
    const platform = fakeService([installed()]);
    const forget = vi.fn(async () => undefined);
    renderPage(platform, { states: [running()], registry: fakeRegistry(), forget });
    await card();
    const user = userEvent.setup();
    await user.click(screen.getByTestId('plugin-sample.tools-remove'));
    await user.click(screen.getByTestId('plugin-sample.tools-remove-yes'));
    await waitFor(() => expect(platform.remove).toHaveBeenCalled());
    expect(forget).not.toHaveBeenCalled();
  });
});

describe('Settings > Plugins: adding a plugin from a file', () => {
  it('asks first: nothing of the plugin runs before Add it', async () => {
    const platform = fakeService([]);
    const registry = fakeRegistry();
    renderPage(platform, { registry });
    await waitFor(() => expect(screen.getByTestId('settings-plugins-empty')).toBeTruthy());
    const user = userEvent.setup();
    await user.click(screen.getByTestId('plugins-add-file'));
    const question = await screen.findByTestId('plugin-install-question');
    expect(within(question).getByTestId('plugin-install-unchecked').textContent).toBe(
      'Not checked by MCSuperMods',
    );
    expect(registry.load).not.toHaveBeenCalled();
    expect(registry.reload).not.toHaveBeenCalled();
    expect(platform.install).not.toHaveBeenCalled();
    await user.click(within(question).getByTestId('plugin-install-add'));
    await waitFor(() => expect(platform.install).toHaveBeenCalledWith('stage-1'));
    expect(registry.load).toHaveBeenCalledWith('sample.greetings');
    await waitFor(() => expect(screen.queryByTestId('plugin-install-question')).toBeNull());
    expect(screen.getByTestId('plugins-notice').textContent).toBe('Greetings is added and on.');
    await waitFor(() => expect(screen.getByTestId('plugin-sample.greetings')).toBeTruthy());
  });

  it('forgets the checked file on Not now', async () => {
    const platform = fakeService([]);
    const registry = fakeRegistry();
    renderPage(platform, { registry });
    await waitFor(() =>
      expect((screen.getByTestId('plugins-add-file') as HTMLButtonElement).disabled).toBe(false),
    );
    const user = userEvent.setup();
    await user.click(screen.getByTestId('plugins-add-file'));
    await user.click(await screen.findByTestId('plugin-install-not-now'));
    expect(platform.discardStaged).toHaveBeenCalledWith('stage-1');
    expect(platform.install).not.toHaveBeenCalled();
    expect(registry.load).not.toHaveBeenCalled();
    expect(screen.queryByTestId('plugin-install-question')).toBeNull();
  });

  it('says so when the file is not a plugin', async () => {
    const platform = fakeService([]);
    platform.pickPackage.mockResolvedValueOnce({
      ok: false,
      code: 'plugin.package-invalid',
      message: 'It has no msm-plugin.json at its root.',
    } as never);
    renderPage(platform);
    await waitFor(() =>
      expect((screen.getByTestId('plugins-add-file') as HTMLButtonElement).disabled).toBe(false),
    );
    await userEvent.setup().click(screen.getByTestId('plugins-add-file'));
    await waitFor(() =>
      expect(screen.getByTestId('plugins-error').textContent).toBe(
        'This file cannot be added as a plugin. It has no msm-plugin.json at its root.',
      ),
    );
  });
});

describe('Settings > Plugins: safe mode', () => {
  it('says plugins are off for this start and turns them back on', async () => {
    const platform = fakeService([installed({ status: 'safe-mode' })], {
      safeMode: { on: true, reason: 'failed-starts' },
    });
    const registry = fakeRegistry();
    renderPage(platform, { registry });
    const line = await screen.findByTestId('plugins-safe-mode');
    expect(line.textContent).toContain(
      'Plugins are off for this start. MCSuperMods could not start twice in a row with them on.',
    );
    await userEvent.setup().click(screen.getByTestId('plugins-safe-mode-turn-on'));
    await waitFor(() => expect(platform.leaveSafeMode).toHaveBeenCalled());
    expect(registry.loadAll).toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByTestId('plugins-safe-mode')).toBeNull());
  });
});

describe('Settings > Plugins without main (older doubles)', () => {
  it('lists the running plugins with their states and opens the folder', async () => {
    const open = vi.fn(async () => {
      throw new Error('The plugins folder could not be opened: no shell');
    });
    render(
      <PluginsPage
        platform={undefined}
        states={[
          running({ id: 'sample.greetings', name: 'Greetings' }),
          running({
            id: 'slow.plugin',
            name: 'Slow',
            state: 'failed',
            problems: [{ severity: 'error', code: 'plugin.timeout', message: 'Did not start.' }],
          }),
          running({
            id: 'other.words',
            name: 'Other words',
            search: { state: 'included', lines: 3 },
          }),
        ]}
        projectRoot={null}
        onOpenFolder={open}
      />,
    );
    expect(screen.getByTestId('plugin-sample.greetings-state').textContent).toBe('Loaded');
    expect(screen.getByTestId('plugin-slow.plugin-state').textContent).toBe('Failed');
    expect(screen.getByTestId('plugin-slow.plugin').textContent).toContain(
      'plugin.timeout: Did not start.',
    );
    expect(screen.getByTestId('plugin-other.words-search').textContent).toBe(
      'Search finds it by its own words (3 lines).',
    );
    expect((screen.getByTestId('plugins-add-file') as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByTestId('plugin-sample.greetings-on') as HTMLInputElement).disabled).toBe(
      true,
    );
    await userEvent.setup().click(screen.getByRole('button', { name: 'Open plugins folder' }));
    expect(open).toHaveBeenCalledOnce();
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('no shell'));
  });

  it('is part of the Settings dialog, loaded when it opens', async () => {
    render(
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
        plugins={[running({ id: 'sample.greetings', name: 'Greetings' })]}
        pluginsPlatform={fakeService([installed({ id: 'sample.greetings' })])}
        pluginRegistry={fakeRegistry()}
        projectRoot={ROOT}
      />,
    );
    const section = screen.getByTestId('settings-plugins');
    expect(within(section).getByRole('heading', { name: 'Plugins', level: 3 })).toBeTruthy();
    await waitFor(() => expect(screen.getByTestId('plugin-sample.greetings')).toBeTruthy());
    await waitFor(() =>
      expect(screen.getByTestId('plugin-sample.greetings-state').textContent).toBe('Loaded'),
    );
    expect(
      (screen.getByRole('button', { name: 'Open plugins folder' }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });
});
