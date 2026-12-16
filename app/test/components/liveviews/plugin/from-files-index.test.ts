/**
 * The lowered-file index of ADR 0137 D12 (B853, spike B840 S13's keying): every built-in kind
 * the index names is found again from the file its own lowering writes on each built-in target,
 * and reads back to the element's data; the sample plugin's greeting and the spike's two
 * invented kinds map to the views S13 found (plus models, item looks and pictures now); a
 * merging tag joins the project's own; the reader serves the lowered files first.
 */

import { ElementKindRegistry, registerPlugin } from '@msm/core';
import type { Element, OutputFile, Project } from '@msm/plugin-api';
import { builtInTargets } from '@msm/targets';
import { describe, expect, it } from 'vitest';
import {
  createFromFilesIndex,
  FROM_FILES_KINDS,
  fromFilesRule,
  loweredFileReader,
  MODEL_FILE_KINDS,
  PICTURE_KIND,
  projectWithStandIns,
  standInsOf,
} from '../../../../src/renderer/src/liveviews/plugin/from-files-index';
import { LIVE_VIEWS } from '../../../../src/renderer/src/liveviews/registry';
import { builtInPlugins } from '../../../../src/renderer/src/plugins/built-in';
import { sampleLowerGreeting } from './sample-greeting';

/** The sample plugin's own lowering (bundled from its source, as its build does). */
const lowerGreeting = await sampleLowerGreeting();

const registry = new ElementKindRegistry();
for (const plugin of builtInPlugins) registerPlugin(registry, plugin);

const indexFor = (target: (typeof builtInTargets)[number]['target']) =>
  createFromFilesIndex({
    folderFor: (kind) => registry.folderFor(kind),
    folders: target.folders,
  });

const target = builtInTargets[0]?.target;
if (target === undefined) throw new Error('No built-in target.');

const element = (id: string, kind: string, data: unknown): Element =>
  ({ id, kind, data, formatVersion: 1, meta: {} }) as unknown as Element;

const project = (...elements: Element[]): Project =>
  ({
    formatVersion: 1,
    name: 'Demo',
    namespaces: [{ name: 'demo', assets: [], elements }],
    targets: [],
    plugins: [],
    settings: {},
  }) as unknown as Project;

describe('the lowered-file index (S13)', () => {
  it('names only kinds the host can show: a registry view or the 3D preview', () => {
    for (const entry of FROM_FILES_KINDS) {
      expect(
        Object.hasOwn(LIVE_VIEWS, entry.kind) || MODEL_FILE_KINDS.has(entry.kind),
        entry.kind,
      ).toBe(true);
      expect(registry.get(entry.kind), entry.kind).toBeDefined();
    }
    // S13's 64 kinds that read back, the wolf's sound variant (B1201), and the three model kinds.
    expect(FROM_FILES_KINDS).toHaveLength(68);
  });

  for (const { target: each } of builtInTargets) {
    it(`finds each kind again from its own lowered file on ${each.id}`, async () => {
      const index = indexFor(each);
      const missed: string[] = [];
      let checked = 0;
      // Kinds of a data folder the target's game has not got lower to nothing there by design
      // (ADR 0158 A4, B1394: `datapack.not-in-this-version` says so); 0 on a current version.
      let absent = 0;
      for (const entry of FROM_FILES_KINDS) {
        const kind = registry.get(entry.kind);
        if (kind === undefined) continue;
        const folder = entry.kind.replace(/^minecraft:(tag\/)?/, '');
        const since = each.folders.dataSince as Readonly<Record<string, string>> | undefined;
        const versioned = builtInTargets.some(({ target: other }) =>
          Object.hasOwn(other.folders.dataSince ?? {}, folder),
        );
        if (versioned && since?.[folder] === undefined) {
          absent += 1;
          continue;
        }
        const data = await (kind.defaultDataFor ? kind.defaultDataFor(each) : kind.defaultData);
        const probe = element('spike:probe/thing', entry.kind, data);
        let files: readonly OutputFile[];
        try {
          files = await kind.lower(probe, each);
        } catch {
          // A default that does not lower (the model kinds' empty data): checked below by hand.
          continue;
        }
        const own = files.find((file) => file.path.includes('/probe/thing.'));
        if (own === undefined) continue;
        const found = index.lookUp(own.path);
        if (found?.kind !== entry.kind || found.id !== 'spike:probe/thing') {
          missed.push(`${entry.kind} ${own.path} -> ${JSON.stringify(found)}`);
          continue;
        }
        const back = standInsOf([own], index).shown[0]?.element.data;
        if (JSON.stringify(back) !== JSON.stringify(data)) missed.push(`${entry.kind} reads back`);
        checked += 1;
      }
      expect(missed).toEqual([]);
      // Every kind but those whose default data does not lower as it is.
      expect(checked).toBeGreaterThanOrEqual(64 - absent);
    });
  }

  it('shows the sample plugin’s greeting as its function and the load tag', () => {
    const index = indexFor(target);
    const files = lowerGreeting(
      element('demo:hello', 'sample:greeting', { message: 'Hi there', colour: 'gold' }),
      target,
    );
    const { shown, unknown } = standInsOf(files, index);
    expect(unknown).toEqual([]);
    expect(shown.map((part) => [part.element.kind, part.element.id])).toEqual([
      ['minecraft:function', 'demo:greet_hello'],
      ['minecraft:tag/function', 'minecraft:load'],
    ]);
    expect(shown[0]?.element.data).toEqual({
      lines: ['tellraw @a {"text": "Hi there", "color": "gold"}'],
    });
    expect(shown[1]?.mergesTags).toBe(true);
  });

  it('shows the invented treasure and gadget kinds, pictures included', () => {
    const index = indexFor(target);
    const files: OutputFile[] = [
      {
        path: `data/demo/${target.folders.data.loot_table}/thing.json`,
        contents: { pools: [] },
        layer: 'datapack',
      },
      {
        path: `data/demo/${target.folders.data.function}/give_thing.mcfunction`,
        contents: new TextEncoder().encode('loot give @s loot demo:thing\n'),
        layer: 'datapack',
      },
      {
        path: `assets/demo/${target.folders.resource.model}/item/thing.json`,
        contents: { parent: 'minecraft:item/generated', textures: { layer0: 'demo:item/thing' } },
        layer: 'resourcepack',
      },
      {
        path: `assets/demo/${target.folders.resource.item_definition}/thing.json`,
        contents: { model: { type: 'minecraft:model', model: 'demo:item/thing' } },
        layer: 'resourcepack',
      },
      {
        path: `assets/demo/${target.folders.resource.textures}/item/thing.png`,
        contents: new Uint8Array([137, 80, 78, 71]),
        layer: 'resourcepack',
      },
      {
        path: 'assets/demo/sounds/thing.ogg',
        contents: new Uint8Array([1]),
        layer: 'resourcepack',
      },
      { path: 'msm/demo/thing.json', contents: {}, layer: 'msm' },
    ];
    const { shown, unknown } = standInsOf(files, index);
    expect(shown.map((part) => [part.element.kind, part.element.id])).toEqual([
      ['minecraft:loot_table', 'demo:thing'],
      ['minecraft:function', 'demo:give_thing'],
      ['minecraft:model', 'demo:item/thing'],
      ['minecraft:item_definition', 'demo:thing'],
      [PICTURE_KIND, 'demo:item/thing'],
    ]);
    // MSM's own layer is not a pack file; the sound has no view.
    expect(unknown).toEqual(['assets/demo/sounds/thing.ogg']);
  });

  it('picks the longest folder and leaves unknown folders out', () => {
    const index = indexFor(target);
    const tags = target.folders.data.tags;
    expect(index.lookUp(`data/demo/${tags}/item/gems.json`)).toEqual({
      kind: 'minecraft:tag/item',
      id: 'demo:gems',
    });
    expect(index.lookUp(`data/demo/${target.folders.data.loot_table}/blocks/ruby.json`)).toEqual({
      kind: 'minecraft:loot_table',
      id: 'demo:blocks/ruby',
    });
    expect(index.lookUp('data/demo/worldgen/biome/ruby.json')).toBeNull();
    expect(index.lookUp(`data/demo/${target.folders.data.function}/x.json`)).toBeNull();
    expect(index.lookUp('readme.txt')).toBeNull();
  });

  it('gives the rule’s data as patterns for the check and the catalogue', () => {
    const patterns = fromFilesRule({
      folderFor: (kind) => registry.folderFor(kind),
      folders: target.folders,
    });
    expect(patterns).toContainEqual({
      pattern: `data/<namespace>/${target.folders.data.function}/**.mcfunction`,
      kind: 'minecraft:function',
    });
    expect(patterns).toContainEqual({
      pattern: `assets/<namespace>/${target.folders.resource.textures}/**.png`,
      kind: PICTURE_KIND,
    });
  });
});

describe('the stand-ins over the project', () => {
  it('joins a merging tag file to the project’s own tag, as the export does', () => {
    const own = element('minecraft:load', 'minecraft:tag/function', { values: ['demo:start'] });
    const index = indexFor(target);
    const files = lowerGreeting(
      element('demo:hello', 'sample:greeting', { message: 'Hi' }),
      target,
    );
    const laid = projectWithStandIns(project(own), standInsOf(files, index).shown);
    const elements = laid.namespaces.flatMap((namespace) => namespace.elements);
    const load = elements.find((entry) => entry.id === 'minecraft:load');
    expect(load?.data).toEqual({ values: ['demo:start', 'demo:greet_hello'] });
    expect(elements.some((entry) => entry.id === 'demo:greet_hello')).toBe(true);
  });

  it('reads the lowered files first, then the project’s', async () => {
    const read = loweredFileReader(
      [
        {
          path: 'assets/demo/textures/a.png',
          contents: new Uint8Array([1, 2]),
          layer: 'resourcepack',
        },
        { path: 'assets/demo/models/b.json', contents: { parent: 'x' }, layer: 'resourcepack' },
      ],
      async (path) => (path === 'assets/demo/textures/c.png' ? new Uint8Array([3]) : null),
    );
    expect(await read('assets/demo/textures/a.png')).toEqual(new Uint8Array([1, 2]));
    expect(
      JSON.parse(
        new TextDecoder().decode((await read('assets/demo/models/b.json')) ?? new Uint8Array()),
      ),
    ).toEqual({ parent: 'x' });
    expect(await read('assets/demo/textures/c.png')).toEqual(new Uint8Array([3]));
    expect(await read('assets/demo/textures/d.png')).toBeNull();
  });
});
