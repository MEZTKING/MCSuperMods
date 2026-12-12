// @vitest-environment happy-dom
/**
 * The page **What this mod does** (ADR 0151 D8; B1248) over a session holding MSM's own made-up
 * brought-in mod: every part, a line opening its Studio (a block's look and its item's look each
 * by name), Compare with Minecraft's, Make it editable, the page following an edit 300 ms after
 * it, the links that open it, and the time for 8,000 elements.
 */

import { createMemoryFileSystem, type Project, type ResourceLocation } from '@msm/core';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ElementSidebar } from '../../src/renderer/src/components/ElementSidebar';
import { MyThings } from '../../src/renderer/src/components/home/MyThings';
import type { ProjectSession } from '../../src/renderer/src/session/project-session';
import { whatsInModModel } from '../../src/renderer/src/whats-in-mod/model';
import { useWhatsInMod } from '../../src/renderer/src/whats-in-mod/open';
import {
  collectParts,
  WHATS_IN_MOD_PARTS,
  type WhatsInModHost,
} from '../../src/renderer/src/whats-in-mod/parts';
import WhatThisModDoes from '../../src/renderer/src/whats-in-mod/WhatThisModDoes';
import { makePng } from '../helpers/synthetic-jar';
import { defaultTarget, newSession } from '../session-fixture';
import { largeMod, madeUpMod, writeMadeUpMod } from './made-up-mod';

afterEach(() => {
  cleanup();
  useWhatsInMod.setState({ open: false });
});

async function openMadeUpMod() {
  const fs = createMemoryFileSystem();
  await writeMadeUpMod(fs, defaultTarget.id);
  const { session } = newSession(fs);
  const outcome = await session.openProject();
  if (!outcome.ok) throw new Error(`The made-up mod did not open: ${JSON.stringify(outcome)}`);
  // The schemas are not loaded under happy-dom (the vendored files are read by file URL): the page
  // falls back to the saved project, as it does before a version's schemas are in.
  return session;
}

function renderPage(session: ProjectSession, onOpen = vi.fn(), onClose = vi.fn()) {
  render(
    <WhatThisModDoes
      session={session}
      vanillaAssets={null}
      onOpen={onOpen}
      onSetUp={vi.fn()}
      onClose={onClose}
    />,
  );
  return onOpen;
}

function lineNamed(name: string): HTMLElement {
  const found = screen
    .getAllByTestId('whats-in-mod-line')
    .find((each) => within(each).queryByText(name, { selector: '.font-medium' }) !== null);
  if (found === undefined) throw new Error(`No line named ${name}.`);
  return found;
}

describe('What this mod does: the page', () => {
  it('finds its parts in parts/, in order, and refuses a module without one', () => {
    expect(WHATS_IN_MOD_PARTS.map((part) => part.id)).toEqual([
      'adds',
      'add-on',
      'changed-copy',
      'changes-minecraft',
      'changes-other-mods',
      'runs',
      'perf',
      'recipes',
      'worldgen',
      'looks',
      'kept',
      'change-this-mod',
      'mod-card',
      'mod-things',
      'mod-code',
      'registered',
      'credit',
    ]);
    expect(() => collectParts({ './broken.part.tsx': { nothing: true } })).toThrow(
      /must export "part"/,
    );
  });

  it('shows every part of the made-up mod, with its summary', async () => {
    const session = await openMadeUpMod();
    renderPage(session);
    expect(
      await screen.findByTestId('whats-in-mod-summary', {}, { timeout: 10_000 }),
    ).toHaveProperty(
      'textContent',
      'It adds 3 things, has 1 recipe, changes 3 files of Minecraft’s, changes things of 1 other mod and keeps 2 files as they are.',
    );
    // The mod card, its things and its code are for a mod brought in whole (B1250's own test);
    // the made-up mod was a pack. What runs when (B1249) is left out of a mod that can hold no
    // function, as this one; its own test is `components/whats-in-mod/runs-part.test.tsx`.
    // The add-on's parts (B1252) are for a mod brought in whole and for an add-on; Will it slow
    // the game? (B1291) is left out the same way, its own test in liveviews/perf.
    const absent = new Set([
      'mod-card',
      'mod-things',
      'mod-code',
      'runs',
      'add-on',
      'changed-copy',
      'change-this-mod',
      'perf',
    ]);
    for (const id of WHATS_IN_MOD_PARTS.map((part) => part.id)) {
      if (absent.has(id)) {
        expect(screen.queryByTestId(`whats-in-mod-part-${id}`)).toBeNull();
      } else {
        expect(screen.getByTestId(`whats-in-mod-part-${id}`)).toBeTruthy();
      }
    }
    expect(screen.queryByTestId('whats-in-mod-part-runs')).toBeNull();
    expect(screen.getByText('4 Amber Planks from 1 Amber Log, at a crafting table.')).toBeTruthy();
    expect(screen.getByText('Read by OptiFine, not by Minecraft.')).toBeTruthy();
    expect(screen.getByTestId('whats-in-mod-licence').dataset.family).toBe('open');
    // Each part's own pieces: the change notes, the map line, Play, the pictures, the words.
    const changes = screen.getByTestId('whats-in-mod-part-changes-minecraft');
    expect(within(changes).getAllByTestId('whats-in-mod-note')[0]?.textContent).toBe(
      'The game takes a block state variant by variant: any variant this file leaves out stays as it was.',
    );
    const worldgen = screen.getByTestId('whats-in-mod-part-worldgen');
    expect(within(worldgen).getByTestId('studio-map-line')).toBeTruthy();
    expect(within(worldgen).getByTestId('whats-in-mod-worldgen-note')).toBeTruthy();
    const looks = screen.getByTestId('whats-in-mod-part-looks');
    expect(within(looks).getAllByTestId('whats-in-mod-picture')).toHaveLength(3);
    expect(within(looks).getByTestId('sound-play-button')).toBeTruthy();
    expect(within(looks).getByText('English (US)')).toBeTruthy();
    const others = screen.getByTestId('whats-in-mod-part-changes-other-mods');
    expect(within(others).getByText('The mod “c”')).toBeTruthy();
    // Recipes and drops: See it draws the recipe's own live view (B1228b), not a picture of ours.
    const recipes = screen.getByTestId('whats-in-mod-part-recipes');
    await userEvent.click(within(recipes).getAllByTestId('whats-in-mod-see-it')[0] as HTMLElement);
    expect(await within(recipes).findByTestId('whats-in-mod-live-view')).toBeTruthy();
  }, 60_000);

  it('opens a line’s element in its Studio: the block’s look and its item’s look each by name', async () => {
    const session = await openMadeUpMod();
    const onClose = vi.fn();
    const onOpen = renderPage(session, vi.fn(), onClose);
    await screen.findByTestId('whats-in-mod-summary', {}, { timeout: 10_000 });
    const log = lineNamed('Amber Log');
    const buttons = within(log).getAllByTestId('whats-in-mod-open');
    expect(buttons.map((button) => button.textContent)).toEqual([
      'Open',
      'Open how the item looks',
    ]);
    await userEvent.click(buttons[0] as HTMLElement);
    await userEvent.click(buttons[1] as HTMLElement);
    expect(onOpen.mock.calls).toEqual([
      [{ id: 'amber:amber_log', kind: 'minecraft:block_definition' }, null],
      [{ id: 'amber:amber_log', kind: 'minecraft:item_definition' }, null],
    ]);
    // The page closes itself so the Studio shows.
    expect(onClose).toHaveBeenCalledTimes(2);
  }, 60_000);

  it('follows an edit, 300 ms after it', async () => {
    const session = await openMadeUpMod();
    renderPage(session);
    await screen.findByText(
      '4 Amber Planks from 1 Amber Log, at a crafting table.',
      {},
      { timeout: 10_000 },
    );
    const before = Number(screen.getByTestId('whats-in-mod').dataset.revision);
    session.setElementData(
      'amber:amber_planks' as ResourceLocation,
      {
        type: 'minecraft:crafting_shapeless',
        ingredients: ['amber:amber_log'],
        result: { id: 'amber:amber_planks', count: 6 },
      },
      { kind: 'minecraft:recipe' },
    );
    const edited = Date.now();
    await screen.findByText(
      '6 Amber Planks from 1 Amber Log, at a crafting table.',
      {},
      { timeout: 5_000 },
    );
    expect(Date.now() - edited).toBeGreaterThanOrEqual(250);
    expect(Number(screen.getByTestId('whats-in-mod').dataset.revision)).toBeGreaterThan(before);
  }, 60_000);

  it('makes a kept file editable as one step, then opens it', async () => {
    const session = await openMadeUpMod();
    const onOpen = renderPage(session);
    const button = await screen.findByTestId('whats-in-mod-make-editable', {}, { timeout: 10_000 });
    await userEvent.click(button);
    await waitFor(() =>
      expect(onOpen).toHaveBeenCalledWith(
        { id: 'amber:odd_planks', kind: 'minecraft:recipe' },
        null,
      ),
    );
    const project = session.snapshot.project as Project;
    const amber = project.namespaces.find((namespace) => namespace.name === 'amber');
    expect(amber?.elements.some((element) => element.id === 'amber:odd_planks')).toBe(true);
    expect(amber?.assets.some((asset) => asset.path.includes('odd_planks'))).toBe(false);
    expect(session.snapshot.undoLabel).toBe('Make it editable');
  }, 60_000);

  it('shows a kept file’s text on a press', async () => {
    const session = await openMadeUpMod();
    renderPage(session);
    await screen.findByTestId('whats-in-mod-part-kept', {}, { timeout: 10_000 });
    const optifine = lineNamed('amber.properties');
    await userEvent.click(within(optifine).getByTestId('whats-in-mod-show-kept'));
    expect((await within(optifine).findByTestId('whats-in-mod-kept-shown')).textContent).toContain(
      'MSM made-up file',
    );
  }, 60_000);
});

describe('What this mod does: Compare with Minecraft’s', () => {
  it('compares a change with Minecraft’s own when Minecraft has been read', async () => {
    const project = madeUpMod(defaultTarget.id);
    const record = {
      packPath: 'data/minecraft/tags/item/logs.json',
      how: 'adds-to' as const,
      element: 'minecraft:logs' as ResourceLocation,
    };
    const readMinecraft = vi.fn(async () =>
      new TextEncoder().encode(JSON.stringify({ values: ['minecraft:oak_log'] })),
    );
    const model = whatsInModModel({ project, minecraftChanges: [record], minecraftListed: true });
    const host: WhatsInModHost = {
      session: {} as ProjectSession,
      project,
      root: null,
      target: defaultTarget,
      open: vi.fn(),
      readAsset: async () => makePng(4, 4),
      minecraftChanges: {
        mcVersion: defaultTarget.mcVersion,
        records: [record],
        listed: true,
        readMinecraft,
        readAsset: async () => null,
        putBack: async () => undefined,
      },
      vanillaAssets: null,
      onSetUp: vi.fn(),
    };
    const part = WHATS_IN_MOD_PARTS.find((each) => each.id === 'changes-minecraft');
    if (part === undefined) throw new Error('No changes part.');
    render(<part.Part model={model} host={host} />);
    const logs = lineNamed('Logs');
    expect(within(logs).getByTestId('whats-in-mod-sentence').textContent).toBe(
      'Adds to Minecraft’s list.',
    );
    await userEvent.click(within(logs).getByTestId('whats-in-mod-compare'));
    expect(await within(logs).findByTestId('compare-view', {}, { timeout: 5_000 })).toBeTruthy();
    expect(readMinecraft).toHaveBeenCalledWith('data/minecraft/tags/item/logs.json');
    // A change the session has no record of offers no Compare.
    expect(within(lineNamed('Hay block')).queryByTestId('whats-in-mod-compare')).toBeNull();
  });
});

describe('What this mod does: its links', () => {
  it('opens from the top of the element list', async () => {
    render(
      <ElementSidebar
        project={madeUpMod(defaultTarget.id)}
        selectedId={null}
        onSelect={vi.fn()}
        onRemove={vi.fn()}
      />,
    );
    await userEvent.click(screen.getByTestId('sidebar-whats-in-mod'));
    expect(useWhatsInMod.getState().open).toBe(true);
  });

  it('opens from My things', async () => {
    render(
      <MyThings
        project={madeUpMod(defaultTarget.id)}
        cards={[]}
        texturesFolder="textures"
        onOpen={vi.fn()}
        onRename={vi.fn()}
        onDuplicate={vi.fn()}
        onDelete={vi.fn()}
      />,
    );
    await userEvent.click(screen.getByTestId('my-things-whats-in-mod'));
    expect(useWhatsInMod.getState().open).toBe(true);
  });
});

describe('What this mod does: time (ADR 0151 D17)', () => {
  it('draws the page for 8,000 elements within 2 seconds', async () => {
    const project = largeMod(defaultTarget.id, 8_000);
    const session = {
      snapshot: { root: null, project, dirty: false, canUndo: false, canRedo: false, problems: [] },
      subscribe: () => () => undefined,
      expandedProject: async () => ({ project, origins: new Map(), problems: [] }),
      readAsset: async () => makePng(4, 4),
      registry: { all: () => [] },
      target: defaultTarget,
    } as unknown as ProjectSession;
    const started = performance.now();
    renderPage(session);
    await screen.findByTestId('whats-in-mod-summary', {}, { timeout: 10_000 });
    const took = performance.now() - started;
    console.log(`What this mod does: the page of 8,000 elements drawn in ${Math.round(took)} ms`);
    expect(screen.getByTestId('whats-in-mod-adds-blocks-all').textContent).toBe('Show all 1,600');
    expect(took).toBeLessThan(2_000);
  }, 30_000);
});
