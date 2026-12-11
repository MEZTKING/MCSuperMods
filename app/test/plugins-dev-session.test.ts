/**
 * Dev mode end to end (ADR 0137 D11, B859's exit criterion): a folder loaded in dev mode through
 * main's real service and the real `fs.watch`, its plugin run by the registry in the real worker
 * bootstrap (a `node:vm` stand-in for the worker), and an edit of its bundle seen as a new
 * command within S10's time (save to repaint 13 to 91 ms, median 33 ms; spike B840). The time is
 * the trailing debounce (`PLUGIN_DEV_DEBOUNCE_MS`, 50 ms) plus the read and the worker's start.
 *
 * The read and the start are work, measured as the processor time this process spent from the
 * save to the new command (`process.cpuUsage`), so the check holds on a loaded machine: the wall
 * time there also counts waiting for a free processor (118 ms against 91 at load 15, ADR 0150
 * F11), which is the machine's and not dev mode's. The wall times are still reported.
 */

import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { type PluginsWithDev, withPluginDev } from '../src/main/platform/plugin-dev';
import { createPluginsService } from '../src/main/platform/plugins';
import { DevMode } from '../src/renderer/src/components/plugins/dev/dev-mode';
import { builtInPlugins } from '../src/renderer/src/plugins/built-in';
import { memoryStorageBackend } from '../src/renderer/src/plugins/host-services/storage';
import { PluginRegistry } from '../src/renderer/src/plugins/registry';
import { PLUGIN_DEV_DEBOUNCE_MS } from '../src/shared/ipc-channels';
import type { PlatformAdapter } from '../src/shared/platform';
import { vmWorkers } from './helpers/plugins-fixtures';

/** S10's slowest save to repaint (spike B840), which an edit must beat (median of the edits). */
const S10_MS = 91;
const EDITS = 5;

let home: string;
let folder: string;
let service: PluginsWithDev | undefined;
let registry: PluginRegistry | undefined;

beforeEach(async () => {
  home = await mkdtemp(join(tmpdir(), 'msm-dev-session-home-'));
  folder = await mkdtemp(join(tmpdir(), 'msm-dev-session-work-'));
});
afterEach(async () => {
  registry?.terminate();
  service?.closeDev();
  registry = undefined;
  service = undefined;
  await rm(home, { recursive: true, force: true });
  await rm(folder, { recursive: true, force: true });
});

const MANIFEST = {
  manifestVersion: 2,
  id: 'maker.board',
  name: 'Board',
  version: '0.1.0',
  apiVersion: '^1.31.0',
  main: 'dist/main.js',
  schemas: [],
  capabilities: ['commands'],
  experimental: ['commands'],
  permissions: [],
};

/** The bundle with the commands `ids`. */
const bundle = (ids: string[]): string =>
  `defineMsmPlugin({ id: 'maker.board', apiVersion: '^1.31.0', contributes: { commands: [${ids
    .map((id) => `{ id: '${id}', title: 'Command ${id}', run() { return null; } }`)
    .join(', ')}] } });`;

const commandIds = (): string[] =>
  (registry?.appPoints('commands') ?? []).map((item) => String(item.entry.data.id));

/** Resolves with the time from `start` until `seen()`, polling every millisecond. */
async function timeUntil(seen: () => boolean, start: number, limitMs = 5000): Promise<number> {
  for (;;) {
    if (seen()) return performance.now() - start;
    if (performance.now() - start > limitMs) throw new Error(`Not seen within ${limitMs} ms`);
    await new Promise((resolve) => setTimeout(resolve, 1));
  }
}

describe('dev mode, from a saved file to a new command', () => {
  it('sees the new command of an edited bundle within S10’s time', async () => {
    await mkdir(join(folder, 'dist'), { recursive: true });
    await writeFile(join(folder, 'msm-plugin.json'), JSON.stringify(MANIFEST));
    await writeFile(join(folder, 'dist', 'main.js'), bundle(['maker.board.one']));

    service = withPluginDev(createPluginsService({ msmHome: home, openPath: async () => '' }), {
      msmHome: home,
      pickFolder: async () => null,
    });
    expect(await service.devAddPath(folder)).toMatchObject({ ok: true });

    const platform = { plugins: service } as unknown as Pick<PlatformAdapter, 'plugins'>;
    registry = new PluginRegistry(platform, {
      builtIns: builtInPlugins,
      spawn: vmWorkers().spawn,
      appStorage: memoryStorageBackend(),
      heartbeat: false,
    });
    await registry.loadAll();
    expect(commandIds()).toEqual(['maker.board.one']);
    const devMode = new DevMode(registry, service);
    await devMode.refresh();

    const times: number[] = [];
    const work: number[] = [];
    const ids = ['maker.board.one'];
    for (let edit = 0; edit < EDITS; edit += 1) {
      const id = `maker.board.new${edit}`;
      ids.push(id);
      const start = performance.now();
      const used = process.cpuUsage();
      await writeFile(join(folder, 'dist', 'main.js'), bundle(ids));
      times.push(await timeUntil(() => commandIds().includes(id), start));
      const spent = process.cpuUsage(used);
      work.push((spent.user + spent.system) / 1000);
      await devMode.settled();
    }
    expect(commandIds()).toEqual(ids);
    const median = (values: readonly number[]): number =>
      [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? Number.POSITIVE_INFINITY;
    const words = (values: readonly number[]): string =>
      `${[...values]
        .sort((a, b) => a - b)
        .map((ms) => ms.toFixed(1))
        .join(', ')} ms (median ${median(values).toFixed(1)})`;
    console.info(
      `B859 dev mode: save to new command ${words(times)}; processor time ${words(work)}`,
    );
    // The debounce is the one wait a save has; the rest is the read and the start.
    expect(PLUGIN_DEV_DEBOUNCE_MS + median(work)).toBeLessThanOrEqual(S10_MS);

    // One start for each save, noted for the inspector with the time from the first event.
    const restarts = devMode.trace.restarts('maker.board');
    expect(restarts).toHaveLength(EDITS);
    expect(restarts.every((restart) => restart.ok)).toBe(true);
    devMode.dispose();
  });

  it('hands the plugin its own memory across a restart (devState, plugin API 1.32.0)', async () => {
    // A counter that keeps its count in memory; `edition` changes the bundle's text.
    const counter = (edition: number): string =>
      `let count = 0; defineMsmPlugin({ id: 'maker.board', apiVersion: '^1.32.0', contributes: { commands: [{ id: 'maker.board.count', title: 'Count ${edition}', run() { count += 1; return count; } }], devState: { save() { return { count }; }, restore(value) { count = value.count; } } } });`;
    await mkdir(join(folder, 'dist'), { recursive: true });
    await writeFile(
      join(folder, 'msm-plugin.json'),
      JSON.stringify({ ...MANIFEST, apiVersion: '^1.32.0' }),
    );
    await writeFile(join(folder, 'dist', 'main.js'), counter(1));
    service = withPluginDev(createPluginsService({ msmHome: home, openPath: async () => '' }), {
      msmHome: home,
      pickFolder: async () => null,
    });
    expect(await service.devAddPath(folder)).toMatchObject({ ok: true });
    const platform = { plugins: service } as unknown as Pick<PlatformAdapter, 'plugins'>;
    registry = new PluginRegistry(platform, {
      builtIns: builtInPlugins,
      spawn: vmWorkers().spawn,
      appStorage: memoryStorageBackend(),
      heartbeat: false,
    });
    await registry.loadAll();
    const count = async (): Promise<unknown> =>
      registry?.callApp('maker.board', 'command', [
        'maker.board.count',
        { settings: {}, language: 'en' } as never,
      ]);
    expect(await count()).toBe(1);
    expect(await count()).toBe(2);
    const title = (): string => String(registry?.appPoints('commands')[0]?.entry.data.title);
    expect(title()).toBe('Count 1');

    const devMode = new DevMode(registry, service);
    await devMode.refresh();
    await writeFile(join(folder, 'dist', 'main.js'), counter(2));
    await timeUntil(() => title() === 'Count 2', performance.now());
    await devMode.settled();
    // The new worker started from the old one's count, not from 0.
    expect(await count()).toBe(3);
    devMode.dispose();
  });
});
