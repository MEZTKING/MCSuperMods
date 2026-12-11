// @vitest-environment happy-dom

/**
 * Changes shown as changes (ADR 0150 D7, D8, B1225): the banner above the Studio and under a
 * changed picture, Compare with Minecraft's (pictures side by side, text under More options), Put
 * Minecraft's back, the sidebar's **Changes to Minecraft**, My things' and the Fabric jar dialog's
 * lines, the compare views found by glob and the checks' plain words. MSM's own stand-ins only.
 */

import { type Element, type Project, type ResourceLocation, utf8 } from '@msm/core';
import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AssetList } from '../../src/renderer/src/components/AssetList';
import { EditorArea } from '../../src/renderer/src/components/EditorArea';
import { ElementSidebar } from '../../src/renderer/src/components/ElementSidebar';
import { ExportFabricJarDialog } from '../../src/renderer/src/components/ExportFabricJarDialog';
import { MyThings } from '../../src/renderer/src/components/home/MyThings';
import type { ThingCard } from '../../src/renderer/src/components/home/things';
import {
  COMPARE_VIEWS,
  collectCompareViews,
  compareViewsFor,
} from '../../src/renderer/src/components/minecraft-files/compare';
import {
  commonScale,
  pictureFrames,
} from '../../src/renderer/src/components/minecraft-files/compare/picture.compare';
import type {
  MinecraftChangeRecord,
  MinecraftChangesView,
} from '../../src/renderer/src/session/minecraft-changes';
import {
  clientPlainProblemsLoaded,
  minecraftPlainProblemsLoaded,
  plainProblem,
} from '../../src/renderer/src/session/plain-problems';
import { MINECRAFT_PLAIN_PROBLEMS } from '../../src/renderer/src/session/plain-problems-minecraft';
import type { SessionSnapshot } from '../../src/renderer/src/session/project-session';
import { useUiStore } from '../../src/renderer/src/store/ui-store';
import { element } from './fixtures';

afterEach(() => {
  cleanup();
  act(() => useUiStore.setState({ snapshot: null }));
});

const RECIPE = {
  type: 'minecraft:crafting_shapeless',
  result: { id: 'minecraft:stone', count: 1 },
};
const MINE = { ...RECIPE, result: { id: 'minecraft:stone', count: 4 } };
const json = (value: unknown) => utf8.encode(JSON.stringify(value));

/** The start of an MSM stand-in PNG: the signature and the size the pictures are drawn by. */
function makePng(width: number, height: number): Uint8Array {
  const bytes = new Uint8Array(33);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  const view = new DataView(bytes.buffer);
  view.setUint32(16, width);
  view.setUint32(20, height);
  return bytes;
}

const recipe = element('minecraft:stone_bricks' as ResourceLocation, 'minecraft:recipe', MINE);
const tag = element('minecraft:mineable/pickaxe' as ResourceLocation, 'minecraft:tag/block', {
  values: ['minecraft:my_block'],
});
const own = element('minecraft:my_own' as ResourceLocation, 'minecraft:recipe', RECIPE);

const RECORDS: MinecraftChangeRecord[] = [
  {
    packPath: 'assets/minecraft/textures/block/lava_still.png',
    how: 'replaces',
    asset: 'textures/block/lava_still.png',
  },
  {
    packPath: 'data/minecraft/recipe/stone_bricks.json',
    how: 'replaces',
    element: 'minecraft:stone_bricks' as ResourceLocation,
  },
  {
    packPath: 'data/minecraft/tags/block/mineable/pickaxe.json',
    how: 'adds-to',
    element: 'minecraft:mineable/pickaxe' as ResourceLocation,
  },
];

const PROJECT: Project = {
  formatVersion: 1,
  name: 'Demo',
  targets: [],
  plugins: [],
  settings: {},
  namespaces: [
    {
      name: 'minecraft',
      elements: [own, tag, recipe],
      assets: [
        { path: 'textures/block/lava_still.png', mediaType: 'image/png' },
        { path: 'textures/block/lava_still.png.mcmeta', mediaType: 'application/json' },
      ],
    },
  ],
};

/** Minecraft's stand-ins: a two-frame strip with its sidecar, and a recipe. */
const GAME = new Map<string, Uint8Array>([
  ['assets/minecraft/textures/block/lava_still.png', makePng(16, 32)],
  ['assets/minecraft/textures/block/lava_still.png.mcmeta', json({ animation: { frametime: 2 } })],
  ['data/minecraft/recipe/stone_bricks.json', json(RECIPE)],
]);
const OURS = new Map<string, Uint8Array>([
  ['textures/block/lava_still.png', makePng(16, 48)],
  ['textures/block/lava_still.png.mcmeta', json({ animation: { frametime: 2 } })],
]);

function setUp(listed = true) {
  const putBack = vi.fn(async () => undefined);
  const view: MinecraftChangesView = {
    mcVersion: '26.3',
    records: RECORDS,
    listed,
    readMinecraft: async (path) => (listed ? (GAME.get(path) ?? null) : null),
    readAsset: async (path) => OURS.get(path) ?? null,
    putBack,
  };
  const snapshot: SessionSnapshot = {
    root: '/p',
    project: PROJECT,
    dirty: false,
    canUndo: false,
    canRedo: false,
    undoLabel: undefined,
    redoLabel: undefined,
    problems: [],
    minecraftChanges: view,
  };
  act(() => useUiStore.setState({ snapshot }));
  return { putBack, view };
}

function editor(selected: Element) {
  return render(<EditorArea element={selected} onApply={vi.fn()} form={<p>Studio</p>} />);
}

describe('the banner of a change (ADR 0150 D8)', () => {
  it('shows above the Studio of a change, and puts Minecraft’s back', async () => {
    const { putBack } = setUp();
    editor(recipe);
    const banner = await screen.findByTestId('minecraft-change-banner');
    expect(within(banner).getByTestId('minecraft-change-title').textContent).toBe(
      'This changes Minecraft itself',
    );
    await userEvent.click(screen.getByTestId('minecraft-change-put-back'));
    expect(putBack).toHaveBeenCalledWith({ element: 'minecraft:stone_bricks' }, 'Stone bricks');
  });

  it('says a tag that only adds adds to Minecraft’s list', async () => {
    setUp();
    editor(tag);
    expect((await screen.findByTestId('minecraft-change-title')).textContent).toBe(
      "This adds to Minecraft's list",
    );
  });

  it('shows no banner on a thing that does not change Minecraft', async () => {
    setUp();
    editor(own);
    await screen.findByText('Studio');
    expect(screen.queryByTestId('minecraft-change-banner')).toBeNull();
  });

  it('compares a change in its kind’s own view, and as text under More options', async () => {
    setUp();
    editor(recipe);
    await userEvent.click(await screen.findByTestId('minecraft-change-compare'));
    // A recipe has its own view since B1228: two crafting pictures.
    expect(await screen.findByTestId('compare-recipe')).toBeTruthy();
    expect((await screen.findByTestId('compare-text-minecraft')).textContent).toContain(
      '"count": 1',
    );
    expect(screen.getByTestId('compare-text-yours').textContent).toContain('"count": 4');
  });

  it('says where Minecraft’s files come from when the game is not set up', async () => {
    setUp(false);
    editor(recipe);
    await userEvent.click(await screen.findByTestId('minecraft-change-compare'));
    expect((await screen.findByTestId('compare-not-set-up')).textContent).toContain(
      'set up the Minecraft folder first',
    );
  });

  it('marks a changed picture, and opens its banner with the two pictures side by side', async () => {
    const { putBack } = setUp();
    render(
      <AssetList namespace="minecraft" assets={PROJECT.namespaces[0]?.assets ?? []} actions={{}} />,
    );
    await userEvent.click(
      await screen.findByTestId('asset-minecraft-change-minecraft:textures/block/lava_still.png'),
    );
    expect(
      screen.queryByTestId('asset-minecraft-change-minecraft:textures/block/lava_still.png.mcmeta'),
    ).toBeNull();
    await userEvent.click(await screen.findByTestId('minecraft-change-compare'));
    const minecraft = await screen.findByTestId('compare-minecraft');
    const yours = screen.getByTestId('compare-yours');
    const box = (root: HTMLElement) => root.querySelector<HTMLElement>('[role="img"]')?.style;
    // The same scale: both 16 pixels wide, one frame high.
    expect(box(minecraft)?.width).toBe(box(yours)?.width);
    expect(box(minecraft)?.height).toBe(box(minecraft)?.width);
    expect(box(yours)?.height).toBe(box(yours)?.width);
    await userEvent.click(screen.getByTestId('minecraft-change-put-back'));
    expect(putBack).toHaveBeenCalledWith(
      { asset: 'textures/block/lava_still.png' },
      'Lava still (block)',
    );
  });

  it('marks nothing in another namespace', () => {
    setUp();
    render(
      <AssetList namespace="demo" assets={PROJECT.namespaces[0]?.assets ?? []} actions={{}} />,
    );
    expect(screen.queryByText('Changes Minecraft')).toBeNull();
  });
});

describe('the lists say what changes Minecraft (ADR 0150 D8)', () => {
  it('groups changes under Changes to Minecraft and Adds to Minecraft’s', () => {
    setUp();
    render(
      <ElementSidebar project={PROJECT} selectedId={null} onSelect={vi.fn()} onRemove={vi.fn()} />,
    );
    const changes = screen.getByRole('region', { name: 'Changes to Minecraft' });
    expect(within(changes).getByTestId('element-row-minecraft:stone_bricks')).toBeTruthy();
    const adds = screen.getByRole('region', { name: "Adds to Minecraft's" });
    expect(within(adds).getByTestId('element-row-minecraft:mineable/pickaxe')).toBeTruthy();
    expect(within(changes).queryByTestId('element-row-minecraft:my_own')).toBeNull();
    expect(screen.getByTestId('element-row-minecraft:my_own')).toBeTruthy();
  });

  it('marks a thing that changes Minecraft in My things', () => {
    setUp();
    const card = (main: Element): ThingCard =>
      ({
        key: main.id,
        name: main.id,
        what: 'Recipe',
        sort: 'item',
        main,
        elements: [main],
      }) as unknown as ThingCard;
    render(
      <MyThings
        project={PROJECT}
        cards={[card(recipe), card(own)]}
        texturesFolder="textures"
        onOpen={vi.fn()}
        onRename={vi.fn()}
        onDuplicate={vi.fn()}
        onDelete={vi.fn()}
      />,
    );
    expect(
      within(screen.getByTestId('my-thing-minecraft:stone_bricks')).getByTestId(
        'my-thing-changes-minecraft',
      ),
    ).toBeTruthy();
    expect(
      within(screen.getByTestId('my-thing-minecraft:my_own')).queryByTestId(
        'my-thing-changes-minecraft',
      ),
    ).toBeNull();
  });

  it('counts the changes in the Fabric jar dialog', () => {
    setUp();
    render(<ExportFabricJarDialog options={[]} onExport={vi.fn()} onClose={vi.fn()} />);
    expect(screen.getByTestId('fabric-jar-minecraft-changes').textContent).toBe(
      "Changes 3 of Minecraft's own files.",
    );
  });
});

describe('Compare with Minecraft’s views (ADR 0150 D7)', () => {
  it('finds the views beside the registry by glob', () => {
    // Every `*.compare.tsx` beside the registry, by file name (C2 adds a kind's view as a file).
    const ids = COMPARE_VIEWS.map((view) => view.id);
    expect(ids).toEqual(expect.arrayContaining(['picture', 'text']));
    expect(new Set(ids).size).toBe(ids.length);
    const text = COMPARE_VIEWS.find((view) => view.id === 'text');
    const added = collectCompareViews({
      './a.compare.tsx': { compare: text },
      './b.compare.tsx': {
        compare: [
          { id: 'recipe', place: 'side-by-side', accepts: () => true, component: () => null },
        ],
      },
    });
    expect(added.map((view) => view.id)).toEqual(['text', 'recipe']);
    expect(() => collectCompareViews({ './c.compare.tsx': {} })).toThrow(/must export/);
  });

  it('draws a picture side by side and any text under More options', () => {
    const picture = compareViewsFor({
      packPath: 'assets/minecraft/textures/block/stone.png',
      minecraft: null,
      yours: null,
    });
    expect(picture.sideBySide?.id).toBe('picture');
    expect(picture.text).toEqual([]);
    const recipeViews = compareViewsFor({
      packPath: 'data/minecraft/recipe/stone_bricks.json',
      minecraft: null,
      yours: null,
    });
    expect(recipeViews.sideBySide).toBeNull();
    expect(recipeViews.text.map((view) => view.id)).toEqual(['text']);
  });

  it('steps a moving picture’s frames at Minecraft’s timing, at one scale', () => {
    expect(pictureFrames(makePng(16, 32), json({ animation: { frametime: 2 } }))).toEqual({
      width: 16,
      height: 32,
      frames: 2,
      frameTime: 2,
    });
    expect(pictureFrames(makePng(16, 32), null)?.frames).toBe(1);
    expect(commonScale([16, 32])).toBe(5);
    expect(commonScale([320])).toBe(0.5);
  });
});

describe('the checks’ plain words (ADR 0150 D8)', () => {
  it('words every code with the problem’s own sentence', async () => {
    await clientPlainProblemsLoaded;
    await minecraftPlainProblemsLoaded;
    for (const code of [
      'minecraft.change-same',
      'minecraft.change-not-in-version',
      'minecraft.change-new-land-only',
      'minecraft.tag-takes-out',
    ]) {
      expect(MINECRAFT_PLAIN_PROBLEMS[code]?.own).toBe(true);
      const plain = plainProblem(
        { severity: 'info', code, message: 'Stone bricks is the same as Minecraft’s own.' },
        'Stone bricks',
      );
      expect(plain).toEqual({ text: 'Stone bricks is the same as Minecraft’s own.', known: true });
      expect(MINECRAFT_PLAIN_PROBLEMS[code]?.words('Stone bricks')).toContain('Stone bricks');
    }
  });
});
