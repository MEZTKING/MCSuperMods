/**
 * Settings > Plugins against main's real plugin service over a temporary MSM home, with a mod
 * open (ADR 0137 D7, D8, D9; B845): the sample plugin added from a packed `.msmplugin` makes its
 * kind available without a restart; Off takes its templates out of the Add dialog at once and On
 * brings them back; Off for this mod does the same for the open mod only; Remove stops it and
 * removes its files, and its things stay in the mod (unavailable for the rest of this run, an
 * unknown kind after the next start) and are saved as they were.
 */

import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createMemoryFileSystem, type Problem } from '@msm/core';
import { zipSync } from 'fflate';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createPluginsService, PLUGINS_DIR } from '../src/main/platform/plugins';
import {
  cardModels,
  installStaged,
  removePlugin,
  setPluginOffForMod,
  setPluginOn,
} from '../src/renderer/src/components/plugins/plugin-actions';
import { builtInPlugins } from '../src/renderer/src/plugins/built-in';
import { memoryStorageBackend } from '../src/renderer/src/plugins/host-services/storage';
import { startPluginRegistry } from '../src/renderer/src/plugins/registry';
import type { ProjectSession } from '../src/renderer/src/session/project-session';
import { sampleBundle, sampleManifest, sampleSymbols, vmWorkers } from './helpers/plugins-fixtures';
import { newSession } from './session-fixture';

const ROOT = '/projects/demo';
const codes = (problems: readonly Problem[]) => problems.map((problem) => problem.code);
const text = (value: string) => new TextEncoder().encode(value);

let home: string;

beforeEach(async () => {
  home = await mkdtemp(join(tmpdir(), 'msm-plugin-session-'));
});
afterEach(async () => {
  await rm(home, { recursive: true, force: true });
});

/** The sample plugin (`sample.greetings`, kind `sample:greeting`) packed as a `.msmplugin`. */
async function packSample(): Promise<string> {
  const path = join(home, 'greetings.msmplugin');
  await writeFile(
    path,
    zipSync({
      'msm-plugin.json': text(JSON.stringify(sampleManifest())),
      'main.js': text(sampleBundle()),
      'symbols.json': text(sampleSymbols()),
    }),
  );
  return path;
}

const templateIds = (session: ProjectSession): string[] =>
  session.library.templates.map((template) => template.id);

async function setUp() {
  const service = createPluginsService({ msmHome: home, openPath: async () => '' });
  const fs = createMemoryFileSystem();
  const { session } = newSession(fs, {
    recent: [{ root: ROOT, name: 'demo', openedAt: '2026-01-01T00:00:00.000Z', exists: true }],
  });
  await session.newProject();
  expect(session.snapshot.root).toBe(ROOT);
  const registry = await startPluginRegistry(
    { plugins: service },
    {
      builtIns: builtInPlugins,
      spawn: vmWorkers().spawn,
      session,
      appStorage: memoryStorageBackend(),
      heartbeat: false,
      apply: (set) =>
        session.setExternalPlugins({ plugins: set.plugins, symbols: set.symbols, status: set }),
    },
  );
  await registry.setProject(ROOT);
  return { service, fs, session, registry };
}

/** The card of the sample plugin, as Settings > Plugins works it out. */
async function sampleCard(
  service: ReturnType<typeof createPluginsService>,
  registry: Awaited<ReturnType<typeof setUp>>['registry'],
) {
  const [model] = cardModels(await service.state(), registry.states);
  if (model === undefined) throw new Error('No card.');
  return model;
}

describe('Settings > Plugins with a mod open (B845)', () => {
  it('brings the schemas of a plugin added with the schemas already loaded (B862)', async () => {
    const { service, session, registry } = await setUp();
    const before = await session.schemas();
    const version = session.schemasVersion;
    expect(() => before.schemaIndex.resolveSchemaRef('::sample::greeting::Greeting')).toThrow();
    const staged = await service.stagePackage(await packSample());
    if (!staged.ok) throw new Error(staged.message);
    await installStaged(service, registry, staged.staged);
    expect(session.schemasVersion).toBeGreaterThan(version);
    const after = await session.schemas();
    expect(after).not.toBe(before);
    expect(after.schemaIndex.resolveSchemaRef('::sample::greeting::Greeting')).toBeDefined();
  });

  it('adds the sample plugin from its file, turns it off and on, and removes it', async () => {
    const { service, fs, session, registry } = await setUp();
    expect(session.registry.get('sample:greeting')).toBeUndefined();
    expect(templateIds(session)).not.toContain('sample-greeting');

    // The question before install: main has only checked the package; nothing has started.
    const staged = await service.stagePackage(await packSample());
    if (!staged.ok) throw new Error(staged.message);
    expect(staged.staged.manifest.id).toBe('sample.greetings');
    expect(staged.staged.newPermissions).toEqual([]);
    expect(registry.states).toEqual([]);

    // Add it: its kind and templates are there at once, without a restart.
    const added = await installStaged(service, registry, staged.staged);
    expect(added).toEqual({ ok: true, id: 'sample.greetings', version: '1.0.0' });
    expect(registry.states.map((state) => [state.id, state.state])).toEqual([
      ['sample.greetings', 'loaded'],
    ]);
    expect(session.registry.get('sample:greeting')?.folder).toBe('greeting');
    expect(templateIds(session)).toContain('sample-greeting');
    session.addElement({ id: 'demo:hello', kind: 'sample:greeting', data: { message: 'Hi' } });
    await session.flushValidation();
    expect(codes(session.snapshot.problems)).not.toContain('element.unknown-kind');
    expect(codes(session.snapshot.problems)).not.toContain('plugin.unavailable');
    expect((await session.exportPack('data', 'zip')).ok).toBe(true);

    // Off: its templates leave the Add dialog at once; its thing stays, unavailable.
    let card = await sampleCard(service, registry);
    expect(card.installed?.source).toBe('file');
    await setPluginOn(service, registry, card, false, ROOT);
    expect((await service.state()).plugins[0]?.status).toBe('off');
    expect(registry.states[0]?.stopped?.reason).toBe('off');
    expect(templateIds(session)).not.toContain('sample-greeting');
    expect(session.registry.get('sample:greeting')).toBeDefined();
    await session.flushValidation();
    expect(codes(session.snapshot.problems)).toContain('plugin.unavailable');

    // On again: back at once.
    card = await sampleCard(service, registry);
    await setPluginOn(service, registry, card, true, ROOT);
    expect(registry.states[0]?.state).toBe('loaded');
    expect(templateIds(session)).toContain('sample-greeting');
    await session.flushValidation();
    expect(codes(session.snapshot.problems)).not.toContain('plugin.unavailable');

    // Off for this mod, then on for it again.
    card = await sampleCard(service, registry);
    await setPluginOffForMod(service, registry, card, ROOT, true);
    expect((await service.state()).plugins[0]?.offForProjects).toEqual([ROOT]);
    expect(registry.states[0]?.stopped?.reason).toBe('off');
    expect(templateIds(session)).not.toContain('sample-greeting');
    card = await sampleCard(service, registry);
    await setPluginOffForMod(service, registry, card, ROOT, false);
    expect(registry.states[0]?.state).toBe('loaded');
    expect(templateIds(session)).toContain('sample-greeting');

    // Remove: it stops and its files go; its thing stays in the mod.
    card = await sampleCard(service, registry);
    expect(await removePlugin(service, registry, card)).toEqual({
      ok: true,
      id: 'sample.greetings',
      version: '1.0.0',
    });
    expect((await service.state()).plugins).toEqual([]);
    expect(
      (await readdir(join(home, PLUGINS_DIR))).filter((name) => !name.startsWith('.')),
    ).toEqual([]);
    expect(templateIds(session)).not.toContain('sample-greeting');
    await session.flushValidation();
    // A kind cannot leave the registry while the app runs (spike B840 S9): unavailable now.
    expect(codes(session.snapshot.problems)).toContain('plugin.unavailable');
    await session.save();
    expect(session.snapshot.dirty).toBe(false);
    registry.terminate();

    // The next start, without the plugin: an unknown kind, and the thing is kept as it was.
    const next = newSession(fs, {
      recent: [{ root: ROOT, name: 'demo', openedAt: '2026-01-01T00:00:00.000Z', exists: true }],
    }).session;
    expect(await next.openRecent(ROOT)).toEqual({ ok: true });
    expect(codes(next.snapshot.problems)).toContain('element.unknown-kind');
    const element = next.snapshot.project?.namespaces
      .flatMap((namespace) => namespace.elements)
      .find((entry) => entry.id === 'demo:hello');
    expect(element).toMatchObject({ kind: 'sample:greeting', data: { message: 'Hi' } });
  });
});
