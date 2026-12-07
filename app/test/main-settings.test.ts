import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DEFAULT_AI_SETTINGS } from '@msm/ai';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createSettingsStore, resolveMsmHome } from '../src/main/platform/settings';

let temp: string;

beforeEach(async () => {
  temp = await mkdtemp(join(tmpdir(), 'msm-main-settings-'));
});

afterEach(async () => {
  await rm(temp, { recursive: true, force: true });
});

describe('resolveMsmHome', () => {
  it('uses MSM_HOME when absolute, otherwise <home>/.msm', () => {
    expect(resolveMsmHome({ MSM_HOME: join(temp, 'x') }, '/home/a')).toBe(join(temp, 'x'));
    expect(resolveMsmHome({}, join(temp, 'home'))).toBe(join(temp, 'home', '.msm'));
    expect(resolveMsmHome({ MSM_HOME: 'relative' }, join(temp, 'home'))).toBe(
      join(temp, 'home', '.msm'),
    );
  });
});

const noLaunchers = { prismDataDirs: [], multimcRoots: [], curseForgeRoots: [] };

describe('settings store', () => {
  const store = () =>
    createSettingsStore({
      msmHome: join(temp, 'msm'),
      installEnv: { platform: 'linux', home: join(temp, 'home') },
    });

  it('defaults to nothing when no file and no launcher folder exist', async () => {
    expect(await store().get()).toEqual({
      minecraftDir: null,
      updates: { autoCheck: true },
      launchers: noLaunchers,
      installTarget: null,
      ai: DEFAULT_AI_SETTINGS,
      backups: { beforeInstall: true, keep: 5 },
      instances: { ask: 'first-time', madeByItself: [] },
      localServers: { whiteList: false, onlineMode: true },
      looks: { size: 'auto' },
      detectedMinecraftDir: null,
    });
    expect(await store().minecraftDir()).toBeNull();
    expect(await store().installTarget()).toBeNull();
    expect(await store().launcherSettings()).toEqual(noLaunchers);
    expect(await store().autoCheckUpdates()).toBe(true);
  });

  it('stores world backup settings only when they differ from the defaults (ADR 0102)', async () => {
    expect(await store().backupSettings()).toEqual({ beforeInstall: true, keep: 5 });
    await store().set({ backups: { beforeInstall: false, keep: 3 } });
    expect(await store().backupSettings()).toEqual({ beforeInstall: false, keep: 3 });
    const text = await readFile(join(temp, 'msm', 'settings.json'), 'utf8');
    expect(JSON.parse(text).backups).toEqual({ beforeInstall: false, keep: 3 });
    await store().set({ backups: { beforeInstall: true, keep: 5 } });
    const after = JSON.parse(await readFile(join(temp, 'msm', 'settings.json'), 'utf8'));
    expect(after.backups).toBeUndefined();
    // A hand-edited file is cleaned: keep is clamped, anything but false keeps backups on.
    await writeFile(
      join(temp, 'msm', 'settings.json'),
      JSON.stringify({
        minecraftDir: null,
        updates: { autoCheck: true },
        backups: { beforeInstall: 'no', keep: 999 },
      }),
    );
    expect(await store().backupSettings()).toEqual({ beforeInstall: true, keep: 50 });
  });

  it('keeps Size of everything, Automatic by default and left out of the file (ADR 0143 D11)', async () => {
    const file = join(temp, 'msm', 'settings.json');
    expect(await store().looksSettings()).toEqual({ size: 'auto' });
    await store().set({ updates: { autoCheck: false } });
    const plain = await readFile(file, 'utf8');
    expect(plain).not.toContain('looks');
    await store().set({ looks: { size: 125 } });
    expect(await store().looksSettings()).toEqual({ size: 125 });
    expect((await store().get()).looks).toEqual({ size: 125 });
    expect(JSON.parse(await readFile(file, 'utf8')).looks).toEqual({ size: 125 });
    // Other changes keep it; Automatic again leaves the file as it was.
    await store().set({ updates: { autoCheck: false } });
    expect(await store().looksSettings()).toEqual({ size: 125 });
    await store().set({ looks: { size: 'auto' } });
    expect(await readFile(file, 'utf8')).toBe(plain);
    // A hand-edited size that is not a step is Automatic.
    for (const size of [95, '110', 'big', null]) {
      await writeFile(file, JSON.stringify({ looks: { size } }));
      expect(await store().looksSettings()).toEqual({ size: 'auto' });
    }
    await writeFile(file, JSON.stringify({ looks: { size: 90 } }));
    expect(await store().looksSettings()).toEqual({ size: 90 });
  });

  it('tells its listeners when Size of everything changes, and only then', async () => {
    const settings = store();
    const heard: unknown[] = [];
    const stop = settings.onLooksChanged((looks) => heard.push(looks));
    await settings.set({ looks: { size: 110 } });
    await settings.set({ looks: { size: 110 } });
    await settings.set({ updates: { autoCheck: false } });
    await settings.set({ looks: { size: 'auto' } });
    expect(heard).toEqual([{ size: 110 }, { size: 'auto' }]);
    // A failing listener does not fail the write.
    settings.onLooksChanged(() => {
      throw new Error('gone');
    });
    await expect(settings.set({ looks: { size: 150 } })).resolves.toBeUndefined();
    stop();
    await settings.set({ looks: { size: 90 } });
    expect(heard).toEqual([{ size: 110 }, { size: 'auto' }, { size: 150 }]);
  });

  it('detects the default launcher folder', async () => {
    await mkdir(join(temp, 'home', '.minecraft'), { recursive: true });
    const detected = join(temp, 'home', '.minecraft');
    expect(await store().get()).toEqual({
      minecraftDir: null,
      updates: { autoCheck: true },
      launchers: noLaunchers,
      installTarget: null,
      ai: DEFAULT_AI_SETTINGS,
      backups: { beforeInstall: true, keep: 5 },
      instances: { ask: 'first-time', madeByItself: [] },
      localServers: { whiteList: false, onlineMode: true },
      looks: { size: 'auto' },
      detectedMinecraftDir: detected,
    });
    expect(await store().minecraftDir()).toBe(detected);
  });

  it('persists the chosen folder as sorted JSON and prefers it', async () => {
    await mkdir(join(temp, 'home', '.minecraft'), { recursive: true });
    const chosen = join(temp, 'games', 'mc');
    await store().set({ minecraftDir: chosen });
    expect(await readFile(join(temp, 'msm', 'settings.json'), 'utf8')).toBe(
      `{\n  "minecraftDir": ${JSON.stringify(chosen)},\n  "updates": {\n    "autoCheck": true\n  }\n}\n`,
    );
    expect((await store().get()).minecraftDir).toBe(chosen);
    expect(await store().minecraftDir()).toBe(chosen);
    await store().set({ minecraftDir: null });
    expect(await store().minecraftDir()).toBe(join(temp, 'home', '.minecraft'));
  });

  it('merges partial updates and keeps the update setting', async () => {
    const chosen = join(temp, 'games', 'mc');
    await store().set({ minecraftDir: chosen });
    await store().set({ updates: { autoCheck: false } });
    expect(await store().autoCheckUpdates()).toBe(false);
    expect((await store().get()).minecraftDir).toBe(chosen);
    await store().set({ minecraftDir: null });
    expect(await store().autoCheckUpdates()).toBe(false);
    expect(await readFile(join(temp, 'msm', 'settings.json'), 'utf8')).toBe(
      '{\n  "minecraftDir": null,\n  "updates": {\n    "autoCheck": false\n  }\n}\n',
    );
    await store().set({});
    expect(await store().autoCheckUpdates()).toBe(false);
  });

  it('treats anything but an explicit false as auto-check on', async () => {
    await mkdir(join(temp, 'msm'), { recursive: true });
    await writeFile(join(temp, 'msm', 'settings.json'), '{"updates":{"autoCheck":"no"}}');
    expect(await store().autoCheckUpdates()).toBe(true);
    await writeFile(join(temp, 'msm', 'settings.json'), '{"updates":null}');
    expect(await store().autoCheckUpdates()).toBe(true);
    await writeFile(join(temp, 'msm', 'settings.json'), '{"updates":{"autoCheck":false}}');
    expect(await store().autoCheckUpdates()).toBe(false);
  });

  it('rejects relative folders and ignores a corrupt file', async () => {
    await expect(store().set({ minecraftDir: 'relative/mc' })).rejects.toThrow(/absolute/);
    await mkdir(join(temp, 'msm'), { recursive: true });
    await writeFile(join(temp, 'msm', 'settings.json'), '{ not json');
    expect((await store().get()).minecraftDir).toBeNull();
    await writeFile(join(temp, 'msm', 'settings.json'), '{"minecraftDir":"relative"}');
    expect((await store().get()).minecraftDir).toBeNull();
  });

  it('round-trips launcher folders and the install target as sorted JSON', async () => {
    const prism = join(temp, 'prism');
    const cf = join(temp, 'cf', 'minecraft');
    const target = { launcher: 'prism' as const, root: prism, instance: 'My Pack' };
    await store().set({
      launchers: { prismDataDirs: [prism], multimcRoots: [], curseForgeRoots: [cf] },
      installTarget: target,
    });
    expect(await store().launcherSettings()).toEqual({
      prismDataDirs: [prism],
      multimcRoots: [],
      curseForgeRoots: [cf],
    });
    expect(await store().installTarget()).toEqual(target);
    const view = await store().get();
    expect(view.installTarget).toEqual(target);
    expect(view.launchers?.curseForgeRoots).toEqual([cf]);
    expect(await readFile(join(temp, 'msm', 'settings.json'), 'utf8')).toBe(
      `${JSON.stringify(
        {
          installTarget: { instance: 'My Pack', launcher: 'prism', root: prism },
          launchers: { curseForgeRoots: [cf], multimcRoots: [], prismDataDirs: [prism] },
          minecraftDir: null,
          updates: { autoCheck: true },
        },
        null,
        2,
      )}\n`,
    );
  });

  it('keeps other fields on partial updates and clears the target with null', async () => {
    const chosen = join(temp, 'games', 'mc');
    const prism = join(temp, 'prism');
    const official = { launcher: 'official' as const, root: chosen };
    await store().set({ minecraftDir: chosen, updates: { autoCheck: false } });
    await store().set({ installTarget: official });
    await store().set({
      launchers: { prismDataDirs: [prism], multimcRoots: [], curseForgeRoots: [] },
    });
    const view = await store().get();
    expect(view.minecraftDir).toBe(chosen);
    expect(view.updates.autoCheck).toBe(false);
    expect(view.installTarget).toEqual(official);
    expect(view.launchers?.prismDataDirs).toEqual([prism]);
    await store().set({ minecraftDir: null });
    expect(await store().installTarget()).toEqual(official);
    await store().set({ installTarget: null });
    expect(await store().installTarget()).toBeNull();
    expect((await store().launcherSettings()).prismDataDirs).toEqual([prism]);
    // Back to defaults: the file looks exactly as it did before launcher support.
    await store().set({
      launchers: { prismDataDirs: [], multimcRoots: [], curseForgeRoots: [] },
    });
    expect(await readFile(join(temp, 'msm', 'settings.json'), 'utf8')).toBe(
      '{\n  "minecraftDir": null,\n  "updates": {\n    "autoCheck": false\n  }\n}\n',
    );
  });

  it('normalises, deduplicates and caps launcher folders', async () => {
    const prism = join(temp, 'prism');
    const many = Array.from({ length: 20 }, (_, i) => join(temp, 'mmc', String(i)));
    await store().set({
      launchers: {
        prismDataDirs: [prism, `${prism}/`, join(temp, 'x', '..', 'prism')],
        multimcRoots: many,
        curseForgeRoots: [],
      },
    });
    const launchers = await store().launcherSettings();
    expect(launchers.prismDataDirs).toEqual([prism]);
    expect(launchers.multimcRoots).toEqual(many.slice(0, 16));
  });

  it('rejects relative launcher folders and invalid install targets', async () => {
    const lists = { prismDataDirs: [], multimcRoots: [], curseForgeRoots: [] };
    await expect(
      store().set({ launchers: { ...lists, curseForgeRoots: ['curseforge/minecraft'] } }),
    ).rejects.toThrow(/absolute/);
    await expect(
      store().set({ installTarget: { launcher: 'prism', root: 'relative', instance: 'a' } }),
    ).rejects.toThrow(/install target/);
    await expect(
      store().set({ installTarget: { launcher: 'prism', root: join(temp, 'p'), instance: '..' } }),
    ).rejects.toThrow(/install target/);
    await expect(
      store().set({
        installTarget: { launcher: 'official', root: join(temp, 'm'), instance: 'a' },
      }),
    ).rejects.toThrow(/install target/);
    expect(await store().installTarget()).toBeNull();
  });

  it('falls back to defaults for malformed launcher fields', async () => {
    await mkdir(join(temp, 'msm'), { recursive: true });
    const file = join(temp, 'msm', 'settings.json');
    const prism = join(temp, 'prism');
    await writeFile(file, JSON.stringify({ launchers: 'everywhere', installTarget: 'prism' }));
    expect(await store().launcherSettings()).toEqual(noLaunchers);
    expect(await store().installTarget()).toBeNull();
    await writeFile(
      file,
      JSON.stringify({
        launchers: { prismDataDirs: [prism, 'relative', 7, null], multimcRoots: 'x' },
        installTarget: { launcher: 'prism', root: prism, instance: '../escape' },
      }),
    );
    expect(await store().launcherSettings()).toEqual({ ...noLaunchers, prismDataDirs: [prism] });
    expect(await store().installTarget()).toBeNull();
    await writeFile(
      file,
      JSON.stringify({ installTarget: { launcher: 'prism', root: prism, instance: 'A', x: 1 } }),
    );
    expect(await store().installTarget()).toBeNull();
    await writeFile(file, JSON.stringify({ installTarget: { launcher: 'official', root: 'rel' } }));
    expect(await store().installTarget()).toBeNull();
  });
});

describe('settings store: recent projects', () => {
  const storeOn = (platform: 'linux' | 'win32') =>
    createSettingsStore({
      msmHome: join(temp, 'msm'),
      installEnv: { platform, home: join(temp, 'home') },
    });
  const entry = (root: string, openedAt = '2026-01-01T00:00:00.000Z') => ({
    root,
    name: root.slice(root.lastIndexOf('/') + 1),
    openedAt,
  });

  it('is empty by default and leaves the field out of the file when empty', async () => {
    const store = storeOn('linux');
    expect(await store.recentProjects()).toEqual([]);
    await store.set({ updates: { autoCheck: true } });
    const text = await readFile(join(temp, 'msm', 'settings.json'), 'utf8');
    expect(text).not.toContain('recentProjects');
    // `get()` keeps its shape: the list is not part of the settings view.
    expect(Object.keys(await store.get())).not.toContain('recentProjects');
  });

  it('records newest first, de-duplicates by normalised root and caps at ten', async () => {
    const store = storeOn('linux');
    await store.recordRecentProject(entry('/p/a', '1'));
    await store.recordRecentProject(entry('/p/b', '2'));
    // The same root with a trailing separator and a `.` segment moves to the top.
    const list = await store.recordRecentProject({ ...entry('/p/a', '3'), root: '/p/./a/' });
    expect(list).toEqual([{ root: '/p/a', name: 'a', openedAt: '3' }, entry('/p/b', '2')]);
    for (let index = 0; index < 12; index += 1) {
      await store.recordRecentProject(entry(`/q/${index}`, `t${index}`));
    }
    const capped = await store.recentProjects();
    expect(capped).toHaveLength(10);
    expect(capped[0]?.root).toBe('/q/11');
    expect(capped.map((item) => item.root)).not.toContain('/p/a');
  });

  it('persists sorted keys and keeps the list across other settings changes', async () => {
    const store = storeOn('linux');
    await store.recordRecentProject(entry('/p/a', 'x'));
    await store.set({ minecraftDir: join(temp, 'mc') });
    expect(await store.recentProjects()).toEqual([entry('/p/a', 'x')]);
    const text = await readFile(join(temp, 'msm', 'settings.json'), 'utf8');
    expect(text).toContain(
      '"recentProjects": [\n    {\n      "name": "a",\n      "openedAt": "x",\n      "root": "/p/a"\n    }\n  ],',
    );
    expect(text.indexOf('"minecraftDir"')).toBeLessThan(text.indexOf('"recentProjects"'));
  });

  it('matches roots case-insensitively on Windows only', async () => {
    const win = storeOn('win32');
    await win.recordRecentProject(entry('/Proj/Ruby', '1'));
    await win.recordRecentProject({ ...entry('/proj/ruby', '2') });
    expect((await win.recentProjects()).map((item) => item.openedAt)).toEqual(['2']);
    expect(await win.findRecentProject('/PROJ/RUBY')).toEqual(entry('/proj/ruby', '2'));
    await rm(join(temp, 'msm'), { recursive: true, force: true });
    const linux = storeOn('linux');
    await linux.recordRecentProject(entry('/Proj/Ruby', '1'));
    await linux.recordRecentProject(entry('/proj/ruby', '2'));
    expect(await linux.recentProjects()).toHaveLength(2);
    expect(await linux.findRecentProject('/PROJ/RUBY')).toBeNull();
  });

  it('removes one entry, clears the list and drops malformed stored entries', async () => {
    const store = storeOn('linux');
    await store.recordRecentProject(entry('/p/a'));
    await store.recordRecentProject(entry('/p/b'));
    expect((await store.removeRecentProject('/p/a/')).map((item) => item.root)).toEqual(['/p/b']);
    expect(await store.removeRecentProject('relative')).toHaveLength(1);
    await store.clearRecentProjects();
    expect(await store.recentProjects()).toEqual([]);
    await writeFile(
      join(temp, 'msm', 'settings.json'),
      JSON.stringify({
        recentProjects: [
          entry('/p/ok'),
          { root: 'relative', name: 'r', openedAt: 'x' },
          { root: '/p/no-name', openedAt: 'x' },
          'nonsense',
          entry('/p/ok'),
        ],
      }),
    );
    expect(await store.recentProjects()).toEqual([entry('/p/ok')]);
  });
});

describe('AI helper settings', () => {
  const store = () =>
    createSettingsStore({
      msmHome: join(temp, 'msm'),
      installEnv: { platform: 'linux', home: join(temp, 'home') },
    });
  const file = () => join(temp, 'msm', 'settings.json');

  it('defaults to DEFAULT_AI_SETTINGS and leaves defaults out of the file', async () => {
    expect(await store().aiSettings()).toEqual(DEFAULT_AI_SETTINGS);
    await store().set({ updates: { autoCheck: false } });
    expect(await readFile(file(), 'utf8')).not.toContain('"ai"');
    await store().set({ ai: structuredClone(DEFAULT_AI_SETTINGS) as typeof DEFAULT_AI_SETTINGS });
    expect(await readFile(file(), 'utf8')).not.toContain('"ai"');
  });

  it('round-trips changed settings as sorted JSON and shows them in the view', async () => {
    const ai = {
      model: 'claude-sonnet-5-5' as const,
      effort: { chat: 'low' as const, build: 'xhigh' as const },
      fallbacks: false,
      limits: {
        chat: { maxToolTurns: 5, maxOutputTokens: 30_000, taskBudget: false },
        build: { maxToolTurns: 200, maxOutputTokens: 800_000, taskBudget: true },
      },
    };
    await store().set({ ai });
    expect(await store().aiSettings()).toEqual(ai);
    expect((await store().get()).ai).toEqual(ai);
    const text = await readFile(file(), 'utf8');
    expect(text).toContain('"ai": {\n    "effort": {\n      "build": "xhigh",');
    // Other updates keep the AI settings.
    await store().set({ minecraftDir: null });
    expect(await store().aiSettings()).toEqual(ai);
  });

  it('cleans stored values: unknown model and effort fall back, limits are clamped', async () => {
    await mkdir(join(temp, 'msm'), { recursive: true });
    await writeFile(
      file(),
      JSON.stringify({
        ai: {
          model: 'claude-unknown-9',
          effort: { chat: 'extreme', build: 'low' },
          fallbacks: 'yes',
          limits: {
            chat: { maxToolTurns: 0, maxOutputTokens: 10, taskBudget: false },
            build: { maxToolTurns: 5000, maxOutputTokens: 99_000_000, taskBudget: 1 },
          },
        },
      }),
    );
    expect(await store().aiSettings()).toEqual({
      model: DEFAULT_AI_SETTINGS.model,
      effort: { chat: DEFAULT_AI_SETTINGS.effort.chat, build: 'low' },
      fallbacks: DEFAULT_AI_SETTINGS.fallbacks,
      limits: {
        chat: { maxToolTurns: 1, maxOutputTokens: 1000, taskBudget: false },
        build: { maxToolTurns: 1000, maxOutputTokens: 5_000_000, taskBudget: true },
      },
    });
  });

  it('treats a malformed block as the defaults and clamps a sent patch', async () => {
    await mkdir(join(temp, 'msm'), { recursive: true });
    await writeFile(file(), JSON.stringify({ ai: ['nope'] }));
    expect(await store().aiSettings()).toEqual(DEFAULT_AI_SETTINGS);
    const ai = structuredClone(DEFAULT_AI_SETTINGS) as typeof DEFAULT_AI_SETTINGS;
    ai.limits.build.maxOutputTokens = 9_000_000;
    await store().set({ ai });
    expect((await store().aiSettings()).limits.build.maxOutputTokens).toBe(5_000_000);
  });
});
