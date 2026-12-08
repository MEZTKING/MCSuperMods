// @vitest-environment happy-dom
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { InstallTargetOption } from '../../src/renderer/src/components/install-target';
import {
  minecraftSummary,
  overrideInstance,
  pathKey,
  SETTINGS_CSS,
  SETTINGS_PAGES,
  SettingsDialog,
  type SettingsDialogProps,
  startPage,
} from '../../src/renderer/src/components/SettingsDialog';
import { SETTINGS_CATALOGUE } from '../../src/renderer/src/components/settings-catalogue';
import type { AppSettingsPatch, AppSettingsView } from '../../src/shared/platform';

afterEach(cleanup);

function renderDialog(view: AppSettingsView, save = vi.fn(async (_patch: AppSettingsPatch) => {})) {
  render(
    <SettingsDialog
      mcVersion="1.0-test"
      status={null}
      progress={null}
      load={async () => view}
      save={save}
      browse={async () => null}
      extract={async () => null}
      onClose={vi.fn()}
    />,
  );
  return save;
}

const toggle = () =>
  screen.getByRole('checkbox', { name: 'Check for updates automatically' }) as HTMLInputElement;

describe('SettingsDialog updates toggle', () => {
  it('reflects the stored setting and saves only the updates field', async () => {
    const save = renderDialog({
      minecraftDir: '/games/mc',
      updates: { autoCheck: true },
      detectedMinecraftDir: null,
    });
    await waitFor(() => expect(toggle().disabled).toBe(false));
    expect(toggle().checked).toBe(true);
    await userEvent.setup().click(toggle());
    expect(save).toHaveBeenCalledWith({ updates: { autoCheck: false } });
    expect(toggle().checked).toBe(false);
  });

  it('starts unchecked when turned off, and reverts when saving fails', async () => {
    const save = vi.fn(async () => {
      throw new Error('Disk full');
    });
    renderDialog(
      { minecraftDir: null, updates: { autoCheck: false }, detectedMinecraftDir: null },
      save,
    );
    await waitFor(() => expect(toggle().disabled).toBe(false));
    expect(toggle().checked).toBe(false);
    await userEvent.setup().click(toggle());
    expect(save).toHaveBeenCalledWith({ updates: { autoCheck: true } });
    expect(await screen.findByRole('alert')).toHaveProperty('textContent', 'Disk full');
    expect(toggle().checked).toBe(false);
  });

  it('saves the Minecraft folder without touching the updates setting', async () => {
    const save = renderDialog({
      minecraftDir: null,
      updates: { autoCheck: true },
      detectedMinecraftDir: null,
    });
    await waitFor(() => expect(toggle().disabled).toBe(false));
    const user = userEvent.setup();
    await user.type(screen.getByTestId('settings-minecraft-folder'), '/games/mc');
    await user.click(screen.getByTestId('settings-save'));
    expect(save).toHaveBeenCalledWith({ minecraftDir: '/games/mc' });
  });
});

const VIEW: AppSettingsView = {
  minecraftDir: null,
  updates: { autoCheck: true },
  detectedMinecraftDir: '/home/me/.minecraft',
};

const LOCATIONS: InstallTargetOption[] = [
  {
    id: 'official:default',
    launcher: 'official',
    displayName: 'Official launcher',
    mcVersion: null,
    loader: null,
    gameDir: '/home/me/.minecraft',
    warnings: [],
    problems: [],
    installable: true,
  },
  {
    id: 'prism:Fabric-Pack',
    launcher: 'prism',
    displayName: 'Fabric Pack',
    mcVersion: '9.9-msm-test',
    loader: { kind: 'fabric', version: '0.1.2' },
    gameDir: '/home/me/.local/share/PrismLauncher/instances/Fabric-Pack/minecraft',
    warnings: ['This instance runs Minecraft 9.9-msm-test; the project targets 1.0-test.'],
    problems: [],
    installable: true,
  },
  {
    id: 'curseforge:Broken',
    launcher: 'curseforge',
    displayName: 'Broken',
    mcVersion: null,
    loader: null,
    gameDir: '/home/me/curseforge/minecraft/Instances/Broken',
    warnings: [],
    problems: ['Start the instance once so its game folder exists.'],
    installable: false,
  },
];

function renderLocations(overrides: Partial<SettingsDialogProps> = {}) {
  const props: SettingsDialogProps = {
    mcVersion: '1.0-test',
    status: null,
    progress: null,
    load: async () => VIEW,
    save: vi.fn(async () => {}),
    browse: async () => null,
    extract: async () => null,
    onClose: vi.fn(),
    locations: LOCATIONS,
    selectedId: 'official:default',
    onSelectTarget: vi.fn(),
    onAddLauncherRoot: vi.fn(async () => {}),
    manualRoots: [
      { kind: 'multimc', path: '/opt/multimc', found: 0 },
      { kind: 'prism', path: '/data/prism', found: 2 },
    ],
    onRemoveLauncherRoot: vi.fn(),
    ...overrides,
  };
  render(<SettingsDialog {...props} />);
  return props;
}

describe('SettingsDialog game locations', () => {
  it('lists locations with launcher, version and loader badges and problems', () => {
    renderLocations();
    expect(screen.getByTestId('settings-locations')).toBeTruthy();
    expect(screen.getByTestId('location-launcher-prism:Fabric-Pack').textContent).toBe(
      'Prism Launcher',
    );
    expect(screen.getByTestId('location-version-prism:Fabric-Pack').textContent).toBe(
      'MC 9.9-msm-test',
    );
    expect(screen.getByTestId('location-loader-prism:Fabric-Pack').textContent).toBe(
      'Fabric 0.1.2',
    );
    expect(screen.queryByTestId('location-version-official:default')).toBeNull();
    expect(screen.getByTestId('location-row-curseforge:Broken').textContent).toContain(
      'Start the instance once so its game folder exists.',
    );
    expect(screen.getByTestId('location-row-prism:Fabric-Pack').textContent).toContain(
      'the project targets 1.0-test',
    );
    const checked = screen.getByTestId('location-select-official:default') as HTMLInputElement;
    expect(checked.checked).toBe(true);
  });

  it('labels every radio', () => {
    renderLocations();
    for (const radio of screen.getAllByRole('radio')) {
      expect(radio.getAttribute('aria-label')).toBeTruthy();
    }
    expect(
      screen.getByRole('radio', { name: 'Prism Launcher — Fabric Pack (MC 9.9-msm-test)' }),
    ).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Official launcher' })).toBeTruthy();
  });

  it('selects a location', async () => {
    const props = renderLocations();
    await userEvent.setup().click(screen.getByTestId('location-select-prism:Fabric-Pack'));
    expect(props.onSelectTarget).toHaveBeenCalledExactlyOnceWith('prism:Fabric-Pack');
  });

  it('adds and removes launcher folders', async () => {
    const props = renderLocations();
    const user = userEvent.setup();
    for (const kind of ['prism', 'multimc', 'curseforge'] as const) {
      await user.click(screen.getByTestId(`settings-add-${kind}`));
      expect(props.onAddLauncherRoot).toHaveBeenLastCalledWith(kind);
    }
    expect(screen.getByTestId('settings-root-0').textContent).toContain(
      'No instances found in this folder.',
    );
    expect(screen.getByTestId('settings-root-1').textContent).not.toContain('No instances');
    await user.click(screen.getByTestId('settings-remove-root-1'));
    expect(props.onRemoveLauncherRoot).toHaveBeenCalledExactlyOnceWith('prism', '/data/prism');
    expect(props.save).not.toHaveBeenCalled();
  });

  it('reports a failure to add a folder', async () => {
    renderLocations({
      onAddLauncherRoot: vi.fn(async () => {
        throw new Error('Not a Prism Launcher folder');
      }),
    });
    await userEvent.setup().click(screen.getByTestId('settings-add-prism'));
    expect(await screen.findByRole('alert')).toHaveProperty(
      'textContent',
      'Not a Prism Launcher folder',
    );
  });

  it('says when nothing was found, and when the chosen target is missing', () => {
    renderLocations({ locations: [], manualRoots: [], targetMissing: true });
    expect(screen.getByTestId('settings-locations-empty').textContent).toMatch(
      /No game locations found/,
    );
    expect(screen.getByTestId('settings-target-missing').textContent).toMatch(
      /chosen instance was not found/,
    );
  });

  it('keeps the official folder override without the new props', async () => {
    renderDialog(VIEW);
    expect(screen.queryByTestId('settings-locations')).toBeNull();
    expect(screen.queryByTestId('settings-add-prism')).toBeNull();
    expect(screen.getByTestId('settings-minecraft-folder')).toBeTruthy();
    await waitFor(() => expect(toggle().disabled).toBe(false));
  });
});

describe('minecraftSummary', () => {
  const status = { minecraftDir: null, installed: [], chosen: null, cache: null };

  it('names the jar source, even without an official folder', () => {
    expect(minecraftSummary('1.0-test', status)).toBe('No Minecraft folder found.');
    expect(minecraftSummary('1.0-test', status, 'Prism Launcher — 1.0-test')).toBe(
      'Minecraft 1.0-test is installed; its vanilla assets are not extracted yet. Client jar: Prism Launcher — 1.0-test.',
    );
  });

  it('enables Extract when only a launcher jar is known', async () => {
    renderLocations({ status, jarSource: 'CurseForge — 1.0-test' });
    expect(screen.getByTestId('settings-status').textContent).toContain(
      'Client jar: CurseForge — 1.0-test.',
    );
    await waitFor(() =>
      expect((screen.getByTestId('settings-extract') as HTMLButtonElement).disabled).toBe(false),
    );
  });
});

const LONG_PATH = `C:\\Users\\someone\\AppData\\Roaming\\PrismLauncher\\instances\\${'Very-Long-Instance-Name-'.repeat(4)}\\minecraft`;

function prismInstance(index: number, gameDir: string): InstallTargetOption {
  return {
    id: `prism:Instance-${index}`,
    launcher: 'prism',
    displayName: `Instance ${index}`,
    mcVersion: '1.0-test',
    loader: null,
    gameDir,
    warnings: [],
    problems: [],
    installable: true,
  };
}

describe('SettingsDialog layout', () => {
  it('renders every row inside a list that grows instead of clipping', () => {
    const many = [
      ...LOCATIONS,
      ...Array.from({ length: 6 }, (_, index) =>
        prismInstance(index, `/home/me/prism/instances/Instance-${index}/minecraft`),
      ),
    ];
    renderLocations({ locations: many });
    const list = screen.getByTestId('settings-locations');
    for (const location of many) {
      expect(list.contains(screen.getByTestId(`location-row-${location.id}`))).toBe(true);
    }
    // Either no height limit at all, or one that scrolls; never a limit that lets rows spill.
    const classes = list.className.split(/\s+/);
    const limited = classes.some((name) => /^(max-)?h-/.test(name));
    expect(!limited || classes.includes('overflow-y-auto')).toBe(true);
    expect(classes).toContain('min-w-0');
    expect(screen.getByTestId('settings-dialog').className).toContain('overflow-x-hidden');
  });

  it('wraps long paths rather than widening the dialog', () => {
    renderLocations({ locations: [...LOCATIONS, prismInstance(1, LONG_PATH)] });
    const path = screen.getByTestId('location-path-prism:Instance-1');
    expect(path.textContent).toBe(LONG_PATH);
    expect(path.getAttribute('title')).toBe(LONG_PATH);
    expect(path.className).toContain('break-all');
    expect(path.className).toContain('[overflow-wrap:anywhere]');
    expect(path.className).not.toContain('truncate');
    expect(path.className).toContain('text-sm');
    const input = screen.getByTestId('settings-minecraft-folder');
    expect(input.className).toContain('min-w-0');
    expect(input.className).toContain('flex-1');
  });
});

describe('SettingsDialog override inside an instance', () => {
  const instanceDir = 'C:\\Users\\me\\AppData\\Roaming\\PrismLauncher\\instances\\26.3';
  const prism: InstallTargetOption = {
    ...prismInstance(7, 'c:/users/me/appdata/roaming/PrismLauncher/instances/26.3/minecraft/'),
    id: 'prism:26.3',
    displayName: '26.3',
  };
  const official: InstallTargetOption = {
    ...(LOCATIONS[0] as InstallTargetOption),
    gameDir: instanceDir,
  };

  it('normalises Windows paths', () => {
    expect(pathKey('C:\\Games\\MC\\')).toBe('c:/games/mc');
    expect(pathKey('/home/Me/mc/')).toBe('/home/Me/mc');
    expect(overrideInstance(instanceDir, [official, prism])).toBe(prism);
    expect(overrideInstance(`${instanceDir}\\minecraft\\saves`, [prism])).toBe(prism);
    expect(overrideInstance('C:\\Users\\me\\AppData\\Roaming\\PrismLauncher', [prism])).toBeNull();
    expect(overrideInstance('C:\\Users\\me\\AppData\\Roaming\\.minecraft', [prism])).toBeNull();
    expect(overrideInstance(null, [prism])).toBeNull();
  });

  it('shows a hint with a button that selects the instance', async () => {
    const props = renderLocations({
      load: async () => ({ ...VIEW, minecraftDir: instanceDir }),
      locations: [official, prism],
    });
    const hint = await screen.findByTestId('settings-override-hint');
    expect(hint.textContent).toContain(
      "This folder belongs to the Prism Launcher instance '26.3'. Select that instance above instead, and click Use detected here.",
    );
    const rowHint = screen.getByTestId('location-override-hint');
    expect(screen.getByTestId('location-row-official:default').contains(rowHint)).toBe(true);
    const button = screen.getByTestId('settings-override-hint-select');
    expect(button.textContent).toBe('Select 26.3');
    await userEvent.setup().click(button);
    expect(props.onSelectTarget).toHaveBeenCalledExactlyOnceWith('prism:26.3');
    await userEvent.setup().click(screen.getByTestId('location-override-hint-select'));
    expect(props.onSelectTarget).toHaveBeenLastCalledWith('prism:26.3');
    expect(props.save).not.toHaveBeenCalled();
  });

  it('shows no hint for an ordinary override', async () => {
    renderLocations({
      load: async () => ({ ...VIEW, minecraftDir: '/games/minecraft' }),
      locations: [{ ...official, gameDir: '/games/minecraft' }, prism],
    });
    await waitFor(() => expect(toggle().disabled).toBe(false));
    expect(screen.queryByTestId('settings-override-hint')).toBeNull();
    expect(screen.queryByTestId('location-override-hint')).toBeNull();
  });
});

describe('Settings as a list of pages (ADR 0143 D18)', () => {
  const VIEW: AppSettingsView = {
    minecraftDir: null,
    detectedMinecraftDir: null,
    updates: { autoCheck: true },
  };
  const shown = (slug: string): boolean => {
    const tab = screen.getByTestId(`settings-page-${slug}`);
    const panel = document.getElementById(tab.getAttribute('aria-controls') ?? '');
    return tab.getAttribute('aria-selected') === 'true' && panel?.className !== 'hidden';
  };

  it('is a large dialog with a page list of one Tab stop, the first page shown', () => {
    renderDialog(VIEW);
    const dialog = screen.getByTestId('settings-dialog');
    expect(dialog.className).toContain('w-[min(94vw,1200px)]');
    expect(dialog.className).toContain('max-h-[90vh]');
    const list = screen.getByRole('tablist', { name: 'Settings pages' });
    expect(list.getAttribute('aria-orientation')).toBe('vertical');
    expect(list.style.width).toBe('200px');
    const tabs = screen.getAllByRole('tab');
    // Without the optional services: no Pictures, World backups, AI helper or AI pictures.
    expect(tabs.map((tab) => tab.textContent)).toEqual([
      'Game locations',
      'Vanilla assets',
      'Updates',
      'Looks',
      'Showcase',
      'Search',
      'Plugins',
    ]);
    expect(tabs.filter((tab) => tab.tabIndex === 0)).toHaveLength(1);
    expect(shown('game-locations')).toBe(true);
    expect(shown('updates')).toBe(false);
    // Every page stays mounted (its lazy parts load as before), hidden but the current one.
    const panels = dialog.querySelectorAll('[role="tabpanel"]');
    expect(panels).toHaveLength(7);
    expect([...panels].filter((panel) => panel.className !== 'hidden')).toHaveLength(1);
  });

  it('moves with the arrow keys, Home and End, and shows the page clicked', async () => {
    renderDialog(VIEW);
    const user = userEvent.setup();
    await user.click(screen.getByTestId('settings-page-updates'));
    expect(shown('updates')).toBe(true);
    expect(shown('game-locations')).toBe(false);
    expect(document.activeElement).toBe(screen.getByTestId('settings-page-updates'));
    await user.keyboard('{ArrowDown}');
    expect(shown('looks')).toBe(true);
    expect(document.activeElement).toBe(screen.getByTestId('settings-page-looks'));
    await user.keyboard('{End}');
    expect(shown('plugins')).toBe(true);
    await user.keyboard('{ArrowDown}');
    expect(shown('game-locations')).toBe(true);
    await user.keyboard('{ArrowUp}');
    expect(shown('plugins')).toBe(true);
    await user.keyboard('{Home}');
    expect(shown('game-locations')).toBe(true);
    expect(screen.getByTestId('settings-page-game-locations').tabIndex).toBe(0);
    expect(screen.getByTestId('settings-page-plugins').tabIndex).toBe(-1);
  });

  it('has the same pages in a select for narrow windows', async () => {
    renderDialog(VIEW);
    const select = screen.getByTestId('settings-page-select') as HTMLSelectElement;
    expect(select.parentElement?.hasAttribute('data-settings-narrow')).toBe(true);
    expect(screen.getByTestId('settings-pages').hasAttribute('data-settings-pages')).toBe(true);
    expect(SETTINGS_CSS).toContain(
      '@media (width>=800px){[data-settings-body]{flex-direction:row}[data-settings-narrow]{display:none}[data-settings-pages]{display:flex}}',
    );
    await userEvent.setup().selectOptions(select, 'search');
    expect(shown('search')).toBe(true);
  });

  it('opens at the page of a catalogue line, or the AI helper', () => {
    expect(startPage(undefined, undefined)).toBe('game-locations');
    expect(startPage('ai', undefined)).toBe('ai-helper');
    expect(startPage(undefined, 'unknown-line')).toBe('game-locations');
    // Every catalogue line's section is a page.
    for (const line of SETTINGS_CATALOGUE) {
      const page = SETTINGS_PAGES.find((entry) => entry.slug === startPage(undefined, line.id));
      expect(page?.label, line.id).toBe(line.section);
    }
    Element.prototype.scrollIntoView = () => {};
    render(
      <SettingsDialog
        mcVersion="1.0-test"
        status={null}
        progress={null}
        load={async () => VIEW}
        save={vi.fn(async () => {})}
        browse={async () => null}
        extract={async () => null}
        onClose={vi.fn()}
        focusSetting="remember-searches"
      />,
    );
    expect(shown('search')).toBe(true);
    expect(document.activeElement).toBe(screen.getByTestId('settings-remember-searches'));
  });

  it('gives checkboxes and radios at least 24 pixels and caps page text at 72 characters', () => {
    renderDialog(VIEW);
    const dialog = screen.getByTestId('settings-dialog');
    expect(dialog.hasAttribute('data-settings')).toBe(true);
    expect(dialog.querySelector('style')?.textContent).toBe(SETTINGS_CSS);
    expect(SETTINGS_CSS).toContain(
      '[data-settings] input:is([type=checkbox],[type=radio]){width:24px;height:24px;',
    );
    expect(SETTINGS_CSS).toContain('[data-settings-page] p{max-width:72ch}');
    const panel = dialog.querySelector('[role="tabpanel"]:not(.hidden)');
    expect(panel?.hasAttribute('data-settings-page')).toBe(true);
  });
});
