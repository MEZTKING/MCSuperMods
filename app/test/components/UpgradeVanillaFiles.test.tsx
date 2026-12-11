// @vitest-environment happy-dom
/**
 * The upgrade report's part "Minecraft changed these too" (ADR 0136 D11, B823): a mod that
 * replaces a loot table Minecraft changed between the built-in targets is told so, from the
 * newer target's `changes.vanillaFiles` fact; every kind of change gets its sentence; the part
 * hides itself when nothing is touched; More options compares Minecraft's own two files. Since
 * ADR 0150 D10 (B1230): the project's own pictures and sidecars are listed beside things, files
 * the comparison leaves out are said, **Start again from the new one** shows the old change beside
 * the new one, and things sharing a name are kept apart by kind (ADR 0156).
 */
import type {
  Element,
  ElementKind,
  Project,
  TargetFacts,
  VanillaFileChanges,
} from '@msm/plugin-api';
import { targetFacts } from '@msm/targets';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  assetFilesOf,
  assetWords,
  elementFilesOf,
  hitName,
  LEFT_OUT_WORDS,
  leftOutCount,
  STARTED_AGAIN_WORDS,
  type VanillaFileHit,
  VanillaFiles,
  vanillaFileHits,
  vanillaFileListsOf,
  vanillaFileSentence,
} from '../../src/renderer/src/components/upgrade/parts/VanillaFiles';
import { builtInPlugins } from '../../src/renderer/src/plugins/built-in';
import { displayNameOf } from '../../src/renderer/src/session/plain-problems';

afterEach(cleanup);

const kinds = new Map<string, ElementKind>(
  builtInPlugins.flatMap((plugin) =>
    (plugin.contributes?.elementKinds ?? []).map((kind) => [kind.id, kind] as const),
  ),
);

function element(id: string, kind: string, data: Element['data']): Element {
  return { formatVersion: 1, id, kind, data, meta: {} } as Element;
}

function projectOf(elements: Element[]): Project {
  const byNamespace = new Map<string, Element[]>();
  for (const e of elements) {
    const ns = e.id.split(':')[0] as string;
    byNamespace.set(ns, [...(byNamespace.get(ns) ?? []), e]);
  }
  return {
    formatVersion: 1,
    name: 'Fixture',
    namespaces: [...byNamespace].map(([name, list]) => ({ name, elements: list, assets: [] })),
    targets: ['mc-26.3'],
    plugins: [],
    settings: {},
  };
}

const list = (over: Partial<VanillaFileChanges>): VanillaFileChanges => ({
  from: 'mc-1.0',
  to: 'mc-2.0',
  refs: { from: '1.0', to: '2.0' },
  leftOut: [],
  added: [],
  removed: [],
  moved: {},
  changed: [],
  ...over,
});

describe('vanillaFileHits on the built-in targets', () => {
  it('tells a mod that replaces a loot table Minecraft changed', async () => {
    const older = targetFacts('mc-26.3') as TargetFacts;
    const newer = targetFacts('mc-26.4') as TargetFacts;
    const lists = vanillaFileListsOf([newer.changes]);
    expect(lists).toHaveLength(1);
    const project = projectOf([
      element('minecraft:chests/igloo_chest', 'minecraft:loot_table', { pools: [] }),
      element('my_mod:chests/ruby', 'minecraft:loot_table', { pools: [] }),
    ]);
    const files = await elementFilesOf(
      project,
      (e) => kinds.get(e.kind)?.lower(e, older),
      displayNameOf,
    );
    expect(files.map((f) => f.files.map((x) => x.path))).toEqual([
      ['data/minecraft/loot_table/chests/igloo_chest.json'],
      ['data/my_mod/loot_table/chests/ruby.json'],
    ]);
    const hits = vanillaFileHits(lists, files);
    expect(hits).toEqual([
      {
        elementId: 'minecraft:chests/igloo_chest',
        kind: 'minecraft:loot_table',
        name: displayNameOf(project.namespaces[0]?.elements[0] as Element),
        path: 'data/minecraft/loot_table/chests/igloo_chest.json',
        change: 'changed',
        how: 'replaces',
      },
    ]);

    const onShow = vi.fn();
    render(<VanillaFiles hits={hits} onShow={onShow} fromVersion="a" toVersion="b" />);
    expect(screen.getByRole('heading').textContent).toBe('Minecraft changed these too (1)');
    expect(screen.getByTestId('upgrade-vanilla-file-0-text').textContent).toContain(
      'Minecraft changed this one too.',
    );
    await userEvent.setup().click(screen.getByTestId('upgrade-vanilla-file-0-show'));
    expect(onShow).toHaveBeenCalledWith('minecraft:chests/igloo_chest', 'minecraft:loot_table');
    // The path shows only under More options.
    expect(screen.getByTestId('upgrade-vanilla-file-0-path').textContent).toContain(
      'data/minecraft/loot_table/chests/igloo_chest.json',
    );
  });
});

describe('vanillaFileHits', () => {
  const files = [
    {
      elementId: 'a:one',
      name: 'One',
      files: [
        {
          path: 'data/minecraft/tags/block/logs.json',
          layer: 'datapack' as const,
          merge: 'tag' as const,
        },
        { path: 'assets/minecraft/textures/gui/old.png', layer: 'resourcepack' as const },
        { path: 'data/minecraft/recipe/new.json', layer: 'datapack' as const },
      ],
    },
    {
      elementId: 'a:two',
      name: 'Two',
      files: [
        { path: 'data/minecraft/recipe/gone.json', layer: 'datapack' as const },
        { path: 'data/minecraft/recipe/gone.json', layer: 'datapack' as const },
        { path: 'data/minecraft/loot_table/x.json', layer: 'msm' as const },
      ],
    },
  ];

  it('finds each kind once per thing and path, changes first, and skips the runtime layer', () => {
    const hits = vanillaFileHits(
      [
        list({
          changed: ['data/minecraft/tags/block/logs.json'],
          removed: ['data/minecraft/recipe/gone.json'],
          moved: {
            'assets/minecraft/textures/gui/old.png': 'assets/minecraft/textures/gui/new.png',
          },
          added: ['data/minecraft/recipe/new.json', 'data/minecraft/loot_table/x.json'],
        }),
      ],
      files,
    );
    expect(hits.map((h) => [h.elementId, h.change, h.how, h.movedTo])).toEqual([
      ['a:one', 'changed', 'adds-to', undefined],
      ['a:two', 'removed', 'replaces', undefined],
      ['a:one', 'moved', 'replaces', 'assets/minecraft/textures/gui/new.png'],
      ['a:one', 'added', 'replaces', undefined],
    ]);
  });

  it('over a chain, lets the first step that names a path decide', () => {
    const hits = vanillaFileHits(
      [
        list({ added: ['data/minecraft/recipe/new.json'] }),
        list({ changed: ['data/minecraft/recipe/new.json'] }),
      ],
      files,
    );
    expect(hits.map((h) => h.change)).toEqual(['added']);
    expect(vanillaFileListsOf([undefined])).toEqual([]);
  });
});

describe('VanillaFiles', () => {
  const hit = (over: Partial<VanillaFileHit>): VanillaFileHit => ({
    elementId: 'minecraft:chests/igloo_chest',
    name: 'Igloo chest',
    path: 'data/minecraft/loot_table/chests/igloo_chest.json',
    change: 'changed',
    how: 'replaces',
    ...over,
  });

  it('shows nothing when no thing is touched', () => {
    const view = render(<VanillaFiles hits={[]} onShow={() => {}} fromVersion="a" toVersion="b" />);
    expect(view.container.innerHTML).toBe('');
  });

  it('words every kind plainly, with no version, id or path', () => {
    const sentences = (['changed', 'removed', 'moved', 'added'] as const).flatMap((change) =>
      (['replaces', 'adds-to'] as const).map((how) => vanillaFileSentence({ change, how })),
    );
    expect(new Set(sentences).size).toBe(6);
    for (const sentence of sentences) {
      expect(sentence).not.toMatch(/\d|:|\//);
      expect(sentence.startsWith('Minecraft ')).toBe(true);
    }
  });

  it('compares Minecraft’s own two files side by side under More options', async () => {
    const read = vi.fn(async (version: string) =>
      new TextEncoder().encode(`{"version": "${version}"}`),
    );
    render(
      <VanillaFiles
        hits={[hit({})]}
        onShow={() => {}}
        fromVersion="older"
        toVersion="newer"
        readVanillaFile={read}
      />,
    );
    await userEvent.setup().click(screen.getByTestId('upgrade-vanilla-file-0-compare'));
    expect((await screen.findByTestId('upgrade-vanilla-file-0-before')).textContent).toBe(
      'older{"version": "older"}',
    );
    expect(screen.getByTestId('upgrade-vanilla-file-0-after').textContent).toBe(
      'newer{"version": "newer"}',
    );
    expect(read.mock.calls).toEqual([
      ['older', 'data/minecraft/loot_table/chests/igloo_chest.json'],
      ['newer', 'data/minecraft/loot_table/chests/igloo_chest.json'],
    ]);
  });

  it('says how to see them when neither version is set up, and reads a moved file at its new place', async () => {
    const read = vi.fn(async () => null);
    render(
      <VanillaFiles
        hits={[hit({ change: 'moved', movedTo: 'data/minecraft/loot_table/chests/igloo.json' })]}
        onShow={() => {}}
        fromVersion="older"
        toVersion="newer"
        readVanillaFile={read}
      />,
    );
    await userEvent.setup().click(screen.getByTestId('upgrade-vanilla-file-0-compare'));
    expect((await screen.findByTestId('upgrade-vanilla-file-0-not-set-up')).textContent).toContain(
      'set up both versions',
    );
    expect(read.mock.calls[1]).toEqual(['newer', 'data/minecraft/loot_table/chests/igloo.json']);
  });
});

describe('pictures, sidecars and left-out files (ADR 0150 D10)', () => {
  const project: Project = {
    formatVersion: 1,
    name: 'Fixture',
    namespaces: [
      {
        name: 'minecraft',
        elements: [],
        assets: [
          { path: 'textures/block/lava_still.png' },
          { path: 'textures/block/lava_still.png.mcmeta' },
          { path: 'texts/splashes.txt' },
        ],
      },
      { name: 'my_mod', elements: [], assets: [{ path: 'textures/block/lava_still.png' }] },
    ],
    targets: ['mc-26.3'],
    plugins: [],
    settings: {},
  } as unknown as Project;

  it('lists the project’s own pictures and sidecars at Minecraft’s paths beside things', () => {
    const assets = assetFilesOf(project);
    expect(assets.map((asset) => [asset.namespace, asset.role, asset.name])).toEqual([
      ['minecraft', 'picture', 'Lava still'],
      ['minecraft', 'sidecar', 'Lava still'],
      ['minecraft', 'file', 'Splashes'],
      ['my_mod', 'picture', 'Lava still'],
    ]);
    const hits = vanillaFileHits(
      [
        list({
          changed: [
            'assets/minecraft/textures/block/lava_still.png',
            'assets/minecraft/textures/block/lava_still.png.mcmeta',
          ],
        }),
      ],
      [],
      assets,
    );
    expect(hits.map((hit) => [hit.asset?.role, hit.change, hit.how, hit.elementId])).toEqual([
      ['picture', 'changed', 'replaces', undefined],
      ['sidecar', 'changed', 'replaces', undefined],
    ]);
    expect(hits.map(hitName)).toEqual([
      'Lava still (picture)',
      'Lava still (how its picture moves or stretches)',
    ]);
    expect(assetWords('textures/entity/cow/cow_v2.png')).toBe('Cow v2');
  });

  it('shows no Show me for a picture, and its file under More options', () => {
    const [hit] = vanillaFileHits(
      [list({ changed: ['assets/minecraft/textures/block/lava_still.png'] })],
      [],
      assetFilesOf(project),
    );
    render(
      <VanillaFiles
        hits={[hit as VanillaFileHit]}
        onShow={() => {}}
        fromVersion="a"
        toVersion="b"
      />,
    );
    expect(screen.queryByTestId('upgrade-vanilla-file-0-show')).toBeNull();
    expect(screen.getByTestId('upgrade-vanilla-file-0-name').textContent).toBe(
      'Lava still (picture)',
    );
    expect(screen.getByTestId('upgrade-vanilla-file-0-path').textContent).toContain(
      'minecraft:textures/block/lava_still.png',
    );
  });

  it('counts the changes to Minecraft’s buildings the comparison leaves out, and says so', () => {
    const lists = [list({ leftOut: ['data/<namespace>/structure/<path>.nbt'] })];
    const elements = [
      {
        elementId: 'minecraft:village/plains/houses/plains_small_house_1',
        kind: 'minecraft:structure_template',
        name: 'Small house',
        files: [
          {
            path: 'data/minecraft/structure/village/plains/houses/plains_small_house_1.nbt',
            layer: 'datapack' as const,
          },
        ],
      },
      {
        elementId: 'my_mod:hut',
        kind: 'minecraft:structure_template',
        name: 'Hut',
        files: [{ path: 'data/my_mod/structure/hut.nbt', layer: 'datapack' as const }],
      },
    ];
    expect(leftOutCount(lists, elements)).toBe(1);
    expect(leftOutCount([list({})], elements)).toBe(0);
    render(<VanillaFiles hits={[]} onShow={() => {}} fromVersion="a" toVersion="b" leftOut={1} />);
    expect(screen.getByTestId('upgrade-vanilla-files-left-out').textContent).toBe(LEFT_OUT_WORDS);
    expect(screen.getByRole('heading').textContent).toBe('Minecraft changed these too (0)');
  });

  it('keeps two things of one name apart by kind', () => {
    const path = 'assets/minecraft/items/stone.json';
    const statePath = 'assets/minecraft/blockstates/stone.json';
    const hits = vanillaFileHits(
      [list({ changed: [path, statePath] })],
      [
        {
          elementId: 'minecraft:stone',
          kind: 'minecraft:block_definition',
          name: 'Stone',
          files: [{ path: statePath, layer: 'resourcepack' as const }],
        },
        {
          elementId: 'minecraft:stone',
          kind: 'minecraft:item_definition',
          name: 'Stone',
          files: [{ path, layer: 'resourcepack' as const }],
        },
      ],
    );
    expect(hits.map((hit) => [hit.kind, hit.path])).toEqual([
      ['minecraft:block_definition', statePath],
      ['minecraft:item_definition', path],
    ]);
  });
});

describe('Start again from the new one (ADR 0150 D10)', () => {
  const recipe: VanillaFileHit = {
    elementId: 'minecraft:stone_bricks',
    kind: 'minecraft:recipe',
    name: 'Stone bricks',
    path: 'data/minecraft/recipe/stone_bricks.json',
    change: 'changed',
    how: 'replaces',
  };

  it('offers it only where it can start again, and shows the old change beside the new one', async () => {
    const startAgain = vi.fn(async () => ({
      old: new TextEncoder().encode('{"old": true}'),
      now: new TextEncoder().encode('{"new": true}'),
    }));
    render(
      <VanillaFiles
        hits={[recipe, { ...recipe, how: 'adds-to' }, { ...recipe, change: 'moved' }]}
        onShow={() => {}}
        fromVersion="a"
        toVersion="b"
        startAgain={startAgain}
      />,
    );
    expect(screen.queryByTestId('upgrade-vanilla-file-1-start-again')).toBeNull();
    expect(screen.queryByTestId('upgrade-vanilla-file-2-start-again')).toBeNull();
    await userEvent.setup().click(screen.getByTestId('upgrade-vanilla-file-0-start-again'));
    expect(startAgain).toHaveBeenCalledWith(recipe);
    const done = await screen.findByTestId('upgrade-vanilla-file-0-started-again');
    expect(done.textContent).toContain(STARTED_AGAIN_WORDS);
    expect(screen.getByTestId('upgrade-vanilla-file-0-old').textContent).toBe(
      'Your old change{"old": true}',
    );
    expect(screen.getByTestId('upgrade-vanilla-file-0-new').textContent).toBe(
      'Minecraft’s new one{"new": true}',
    );
  });

  it('says why when it cannot', async () => {
    const startAgain = vi.fn(async () => {
      throw new Error('Minecraft’s new one could not be read.');
    });
    render(
      <VanillaFiles
        hits={[recipe]}
        onShow={() => {}}
        fromVersion="a"
        toVersion="b"
        startAgain={startAgain}
      />,
    );
    await userEvent.setup().click(screen.getByTestId('upgrade-vanilla-file-0-start-again'));
    expect(
      (await screen.findByTestId('upgrade-vanilla-file-0-start-again-failed')).textContent,
    ).toBe('Minecraft’s new one could not be read.');
  });

  it('is not offered without a way to apply it', () => {
    render(<VanillaFiles hits={[recipe]} onShow={() => {}} fromVersion="a" toVersion="b" />);
    expect(screen.queryByTestId('upgrade-vanilla-file-0-start-again')).toBeNull();
  });
});
