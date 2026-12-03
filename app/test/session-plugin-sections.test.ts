/**
 * B850 (ADR 0137 D2 `studioSections` with `where: 'meta'`): a plugin's data section on a built-in
 * kind writes the plugin's own bag `meta.plugins.<id>` through the session as an ordinary
 * undoable edit; an expander of the same plugin reads the bag; the project file keeps it (sorted
 * keys) and drops an empty bag.
 */

import {
  createMemoryFileSystem,
  type Element,
  type Json,
  type ResourceLocation,
  utf8,
} from '@msm/core';
import { definePlugin, type ElementPatch, type Plugin } from '@msm/plugin-api';
import { describe, expect, it } from 'vitest';
import { builtInPlugins } from '../src/renderer/src/plugins/built-in';
import {
  connectPluginStudios,
  type PluginStudioSource,
  pluginStudioData,
  sectionEntriesFor,
} from '../src/renderer/src/studios/plugin/plugin-studio-host';
import { checkDataSection } from '../src/renderer/src/studios/plugin/widgets';
import { defaultTarget, newSession } from './session-fixture';

const PLUGIN = 'sample.signs';
const BLOCK: ResourceLocation = 'demo:ruby_block' as ResourceLocation;

/** The plugin's data section on `msm:block`, as its data file would give it. */
const SECTION = {
  id: 'sample.signs:sign',
  kind: 'msm:block',
  title: 'Sign text',
  where: 'meta',
  items: [{ type: 'field', path: '/sign', label: 'Text on the sign', widget: 'text' }],
};

/** In process, the same plugin's expander: a block's sign text becomes its display name. */
const signsPlugin: Plugin = definePlugin({
  id: PLUGIN,
  apiVersion: '^1.15.0',
  contributes: {
    projectExpanders: [
      {
        id: 'sample.signs.names',
        kinds: ['msm:block'],
        expand: ({ elements }) => {
          const patches: ElementPatch[] = [];
          for (const element of elements) {
            const sign = element.meta.plugins?.[PLUGIN]?.sign;
            if (element.kind === 'msm:block' && typeof sign === 'string') {
              patches.push({
                elementId: element.id,
                path: ['display_name'],
                value: sign,
                origin: { elementId: element.id, pointer: '' },
              });
            }
          }
          return { patches, problems: [] };
        },
      },
    ],
  },
});

/** A registry stand-in holding the plugin's section. */
function registryWithSection(): PluginStudioSource {
  return {
    appPoints: (point) =>
      point === 'studioSections' ? [{ pluginId: PLUGIN, entry: { data: SECTION } }] : [],
    states: [{ id: PLUGIN, name: 'Signs' }],
    plugins: [{ id: PLUGIN, contributes: {} }],
    subscribe: () => () => {},
  };
}

const blockOf = (element: Element | undefined): Element => {
  if (element === undefined) throw new Error('No block.');
  return element;
};

describe('a data section on msm:block writing the plugin bag', () => {
  it('writes meta.plugins.<id>, undoes, feeds the expander and round trips', async () => {
    const fs = createMemoryFileSystem();
    const { session } = newSession(fs, {}, { plugins: [...builtInPlugins, signsPlugin] });
    await session.newProject();
    session.addElement({ id: BLOCK, kind: 'msm:block' });
    const disconnect = connectPluginStudios(registryWithSection(), session);
    const data = pluginStudioData();
    const [entry] = sectionEntriesFor(data, 'msm:block');
    expect(entry?.pluginName).toBe('Signs');
    const checked = checkDataSection(entry?.data, { kind: 'any' });
    expect(checked.ok && checked.value.where).toBe('meta');

    const element = () =>
      blockOf(
        session.snapshot.project?.namespaces
          .flatMap((namespace) => namespace.elements)
          .find((candidate) => candidate.id === BLOCK),
      );
    const before = structuredClone(element().data) as Json;
    // What the section's text field does on each key: one coalesced edit of the bag.
    for (const text of ['R', 'Ru', 'Ruby']) {
      data.setPluginValue?.(BLOCK, PLUGIN, '/sign', text, { coalesce: 'typing:/sign' });
    }
    expect(element().meta.plugins).toEqual({ [PLUGIN]: { sign: 'Ruby' } });
    expect(element().data).toEqual(before);

    const project = session.snapshot.project;
    if (project === null) throw new Error('No project.');
    const lowered = await session.loweredElements(project, defaultTarget.id);
    const expanded = lowered.expanded.namespaces
      .flatMap((namespace) => namespace.elements)
      .find((candidate) => candidate.id === BLOCK);
    if (expanded === undefined) throw new Error('The block was not expanded.');
    expect((expanded.data as { display_name?: string }).display_name).toBe('Ruby');

    await session.save();
    const path = Object.keys(fs.snapshot()).find((file) => file.endsWith('/ruby_block.json'));
    if (path === undefined) throw new Error('The block was not saved.');
    const saved = JSON.parse(utf8.decode(fs.snapshot()[path] as Uint8Array)) as {
      meta: Record<string, unknown>;
    };
    expect(saved.meta.plugins).toEqual({ [PLUGIN]: { sign: 'Ruby' } });

    // One undo step takes the whole typing back; the bag and the map go with it.
    session.undo();
    expect('plugins' in element().meta).toBe(false);
    await session.save();
    const again = JSON.parse(utf8.decode(fs.snapshot()[path] as Uint8Array)) as {
      meta: Record<string, unknown>;
    };
    expect('plugins' in again.meta).toBe(false);
    disconnect();
    expect(pluginStudioData().sections).toEqual([]);
  });
});
