/**
 * A project's `plugins` map (ADR 0137 D9; B858): the host writes the third-party plugins a mod
 * uses as `"<id>@<range>"` entries of `msm.project.json`'s `plugins` list, keeps what it does not
 * know, and a mod that names a missing plugin still opens.
 */

import { createMemoryFileSystem } from '@msm/core';
import { describe, expect, it } from 'vitest';
import { builtInPlugins } from '../src/renderer/src/plugins/built-in';
import { loadExternalPlugins } from '../src/renderer/src/plugins/external-plugins';
import {
  parseProjectPlugin,
  pluginsInUse,
  projectPlugins,
  rangeFor,
} from '../src/renderer/src/session/project-plugins';
import { sampleManifest, stubPluginsPlatform, vmWorkers } from './helpers/plugins-fixtures';
import { newSession } from './session-fixture';

const utf8 = new TextDecoder();

describe('project plugin entries', () => {
  it('reads and writes id@range, a bare id meaning any version', () => {
    expect(parseProjectPlugin('sample.tools@^1.2.0')).toEqual({
      id: 'sample.tools',
      range: '^1.2.0',
    });
    expect(parseProjectPlugin('sample.tools')).toEqual({ id: 'sample.tools', range: null });
    expect(parseProjectPlugin('Not An Id')).toBeNull();
    expect(projectPlugins(['a.b@^1.0.0', 'a.b@^2.0.0', 'x y', 'c.d'])).toEqual([
      { id: 'a.b', range: '^1.0.0' },
      { id: 'c.d', range: null },
    ]);
    expect(rangeFor('1.4.2')).toBe('^1.4.2');
    expect(rangeFor('')).toBeNull();
  });

  it('adds plugins in use, drops known ones no longer used and keeps the rest in order', () => {
    const host = {
      kindPlugins: new Map([
        ['minecraft:recipe', 'msm.datapack'],
        ['sample:greeting', 'sample.greetings'],
        ['tools:thing', 'sample.tools'],
      ]),
      externalIds: new Set(['sample.greetings', 'sample.tools']),
      versionOf: (id: string) =>
        ({ 'sample.greetings': '1.0.0', 'sample.tools': '2.1.0' })[id] ?? '',
    };
    const elements = [
      { kind: 'minecraft:recipe', meta: { plugins: { 'other.notes': { x: 1 } } } },
      { kind: 'sample:greeting', meta: {} },
    ];
    expect(
      pluginsInUse(
        {
          elements,
          list: ['msm.datapack', 'gone.plugin@^3.0.0', 'sample.tools@^2.0.0', 'odd text'],
        },
        host,
      ),
    ).toEqual([
      'msm.datapack',
      'gone.plugin@^3.0.0',
      'odd text',
      'other.notes',
      'sample.greetings@^1.0.0',
    ]);
    // A bare id of a plugin in use gets a range; a range once written stays.
    expect(
      pluginsInUse({ elements, list: ['sample.greetings', 'other.notes@^0.1.0'] }, host),
    ).toEqual(['sample.greetings@^1.0.0', 'other.notes@^0.1.0']);
  });
});

async function pluginSession() {
  const { platform: plugins } = stubPluginsPlatform([{ manifest: sampleManifest() }]);
  const external = await loadExternalPlugins(plugins, {
    builtIns: builtInPlugins,
    spawn: vmWorkers().spawn,
  });
  const fs = createMemoryFileSystem();
  const { session } = newSession(
    fs,
    {},
    {
      externalPlugins: external.plugins,
      externalPluginStatus: external,
      externalSymbols: external.symbols,
    },
  );
  await session.newProject();
  return { session, fs, external };
}

const savedPlugins = async (fs: ReturnType<typeof createMemoryFileSystem>) =>
  (JSON.parse(utf8.decode(await fs.readFile('msm.project.json'))) as { plugins: string[] }).plugins;

describe('the session writes the plugins map (B858)', () => {
  it('names a third-party plugin with its range once one of its things is in the mod', async () => {
    const { session, fs, external } = await pluginSession();
    // Nothing of it yet: the saved list does not name it.
    expect((await savedPlugins(fs)).some((entry) => entry.startsWith('sample.greetings'))).toBe(
      false,
    );
    session.addElement({ id: 'demo:hello', kind: 'sample:greeting', data: { message: 'Hi' } });
    await session.save();
    expect(await savedPlugins(fs)).toContain('sample.greetings@^1.0.0');
    // The built-in plugins' entries stay as they were.
    expect(await savedPlugins(fs)).toContain('msm.datapack');
    external.terminate();
  });

  it('opens a mod that names a missing plugin, keeping the entry', async () => {
    const { session, fs, external } = await pluginSession();
    session.addElement({ id: 'demo:hello', kind: 'sample:greeting', data: { message: 'Hi' } });
    await session.save();
    external.terminate();
    const text = utf8.decode(await fs.readFile('msm.project.json'));
    const project = JSON.parse(text) as { plugins: string[] };
    project.plugins.push('gone.plugin@^3.0.0');
    await fs.writeFile('msm.project.json', new TextEncoder().encode(JSON.stringify(project)));

    // Without the plugins: the mod still opens, and names both.
    const { session: again } = newSession(fs);
    expect(await again.openProject()).toEqual({ ok: true });
    const list = again.snapshot.project?.plugins ?? [];
    expect(list).toContain('sample.greetings@^1.0.0');
    expect(list).toContain('gone.plugin@^3.0.0');
    // Both are what "This mod uses the plugin X" offers (the bar's test: plugins-get-more).
    expect(projectPlugins(list).filter((entry) => !entry.id.startsWith('msm.'))).toEqual([
      { id: 'sample.greetings', range: '^1.0.0' },
      { id: 'gone.plugin', range: '^3.0.0' },
    ]);
    // Saving without them keeps their entries (their things are still in the mod).
    await again.save();
    expect(await savedPlugins(fs)).toEqual(expect.arrayContaining(list));
  });
});
