// @vitest-environment happy-dom
/**
 * **Change something in Minecraft** (ADR 0150 D1, D3, D7; B1224): the picker's states (not set
 * up, a search that finds nothing, a picked picture, recipe and sound event), the two ways in and
 * the keyboard. The "game" is B1222's listing of made-up paths answered with MSM's own bytes; the
 * kinds' live views are stood in for (each has tests of its own).
 */

import { createElement, createEmptyProject, type Project } from '@msm/core';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MinecraftFilesDialog } from '../../../src/renderer/src/components/minecraft-files/MinecraftFilesDialog';
import type { MinecraftFilesRequest } from '../../../src/renderer/src/components/minecraft-files/open';
import {
  CHANGES_MINECRAFT_WORDS,
  type MinecraftFilesHost,
  NOT_SET_UP_WORDS,
  ONLY_CHANGE_WORDS,
} from '../../../src/renderer/src/components/minecraft-files/use-minecraft-files';
import type { MinecraftChange } from '../../../src/renderer/src/minecraft-files/copy-model';
import { fakeHost, RECIPE, SIDECAR } from './fake-host';

vi.mock('../../../src/renderer/src/liveviews/BundleLiveView', () => ({
  default: (props: { element: { id: string; kind: string; data: unknown } }) => (
    <p data-testid="stub-live-view">
      {props.element.kind} {props.element.id} {JSON.stringify(props.element.data)}
    </p>
  ),
}));

vi.setConfig({ testTimeout: 30_000 });

/** The catalogue works out every kind's place once; the first render may take a while. */
const SLOW = { timeout: 15_000 };

const READERS = { vanillaAssets: null, projectRoot: null };

/** An element's text. */
function text(element: Element | null): string {
  return element?.textContent ?? '';
}

beforeEach(() => {
  // The default view: More options closed until a test opens it (ids hidden).
  window.msmMoreOptionsOpen = false;
});

afterEach(() => {
  cleanup();
  window.msmMoreOptionsOpen = true;
});

function show(host: MinecraftFilesHost, request: MinecraftFilesRequest = {}, onClose = vi.fn()) {
  const view = render(
    <MinecraftFilesDialog host={host} readers={READERS} request={request} onClose={onClose} />,
  );
  return { ...view, onClose };
}

/** The first change the host was asked to apply, and its status line. */
function applied(host: ReturnType<typeof fakeHost>): [MinecraftChange, string] {
  const call = host.apply.mock.calls[0];
  if (call === undefined) throw new Error('Nothing was applied.');
  return call;
}

function dialog(): HTMLElement {
  return screen.getByTestId('mc-files-dialog');
}

async function openGroup(id: string): Promise<void> {
  fireEvent.click(await screen.findByTestId(`mc-files-group-${id}`, {}, SLOW));
}

async function pick(testId: string): Promise<void> {
  fireEvent.click(await screen.findByTestId(`mc-files-entry-${testId}`, {}, SLOW));
}

function projectWith(...elements: ReturnType<typeof createElement>[]): Project {
  const project = createEmptyProject('demo');
  project.namespaces.push({ name: 'demo', elements: [], assets: [] });
  project.namespaces.push({ name: 'minecraft', elements, assets: [] });
  return project;
}

describe('Change something in Minecraft (ADR 0150 D1, D3, D7)', () => {
  it('says the Minecraft folder is not set up, offers the set-up and lists once it is', async () => {
    const host = fakeHost({ listing: null });
    const view = show(host);
    const status = await screen.findByTestId('mc-files-not-set-up');
    expect(text(status)).toContain(NOT_SET_UP_WORDS);
    fireEvent.click(within(status).getByTestId('mc-files-set-up'));
    expect(host.openSetUp).toHaveBeenCalledTimes(1);
    // The dialog stays under Settings; once the folder is set up it lists.
    const ready = fakeHost();
    view.rerender(
      <MinecraftFilesDialog host={ready} readers={READERS} retry={1} onClose={view.onClose} />,
    );
    expect(await screen.findByTestId('mc-files-group-pictures', {}, SLOW)).toBeTruthy();
    expect(screen.queryByTestId('mc-files-not-set-up')).toBeNull();
  });

  it('says so when a search finds nothing in the group', async () => {
    show(fakeHost());
    await openGroup('pictures');
    fireEvent.change(screen.getByTestId('mc-files-search'), {
      target: { value: 'nothing like this' },
    });
    expect(text(await screen.findByTestId('mc-files-none'))).toContain(
      'Nothing in Pictures matches. Try another word or another group.',
    );
    expect(text(screen.getByTestId('mc-files-count'))).toContain('0 files');
    expect(text(screen.getByTestId('mc-files-group-pictures'))).toContain('0');
  });

  it('shows a picked picture at its size and changes it in the painter', async () => {
    const host = fakeHost();
    const { onClose } = show(host, { group: 'pictures' });
    await pick('assets-minecraft-textures-block-lava-still-png');
    const picture = await screen.findByTestId('mc-files-picture');
    // 16 by 32 fits the 256-pixel box eight times over, drawn pixel-sharp.
    expect(picture.getAttribute('width')).toBe('128');
    expect(picture.getAttribute('height')).toBe('256');
    expect(text(dialog())).toContain('16 by 32 pixels, a moving picture');
    expect(text(screen.getByTestId('mc-files-change-line'))).toContain(CHANGES_MINECRAFT_WORDS);
    fireEvent.click(screen.getByTestId('mc-files-change'));
    await waitFor(() => expect(host.paint).toHaveBeenCalledTimes(1));
    expect(host.paint.mock.calls[0]?.[0]).toMatchObject({
      namespace: 'minecraft',
      path: 'textures/block/lava_still.png',
      sidecar: SIDECAR,
      existing: false,
    });
    expect(host.apply).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('starts a picture of the mod’s own from a picked picture under a name', async () => {
    const host = fakeHost();
    show(host, { group: 'pictures', way: 'start' });
    await pick('assets-minecraft-textures-block-stone-png');
    fireEvent.click(screen.getByTestId('mc-files-start'));
    fireEvent.change(screen.getByTestId('mc-files-name'), { target: { value: 'Ruby block' } });
    fireEvent.click(screen.getByTestId('mc-files-start-confirm'));
    await waitFor(() => expect(host.paint).toHaveBeenCalledTimes(1));
    expect(host.paint.mock.calls[0]?.[0]).toMatchObject({
      namespace: 'demo',
      path: 'textures/block/ruby_block.png',
      existing: false,
    });
  });

  it('shows a picked recipe in its live view and changes it at Minecraft’s own path', async () => {
    const host = fakeHost();
    show(host);
    await openGroup('crafting');
    await pick('data-minecraft-recipe-stone-bricks-json');
    const live = await screen.findByTestId('stub-live-view');
    expect(text(live)).toContain('minecraft:recipe minecraft:stone_bricks');
    expect(text(live)).toContain('crafting_shapeless');
    fireEvent.click(screen.getByTestId('mc-files-change'));
    await waitFor(() => expect(host.apply).toHaveBeenCalledTimes(1));
    const [change, done] = applied(host);
    expect(change.items).toHaveLength(1);
    expect(change.items[0]).toMatchObject({
      op: 'create',
      elementId: 'minecraft:stone_bricks',
      after: RECIPE,
    });
    expect(change.opens).toEqual({ element: 'minecraft:stone_bricks', kind: 'minecraft:recipe' });
    expect(done).toContain('Undo takes it back');
  });

  it('starts a recipe of the mod’s own from a picked recipe, its id under More options', async () => {
    const host = fakeHost();
    show(host);
    await openGroup('crafting');
    await pick('data-minecraft-recipe-stone-bricks-json');
    fireEvent.click(screen.getByTestId('mc-files-start'));
    fireEvent.change(screen.getByTestId('mc-files-name'), { target: { value: 'Ruby bricks' } });
    expect(screen.queryByTestId('mc-files-name-id')).toBeNull();
    fireEvent.click(screen.getByTestId('more-options-mc-files-name-more'));
    expect(text(screen.getByTestId('mc-files-name-id'))).toContain('demo:ruby_bricks');
    fireEvent.click(screen.getByTestId('mc-files-start-confirm'));
    await waitFor(() => expect(host.apply).toHaveBeenCalledTimes(1));
    const [change] = applied(host);
    expect(change.items.map((item) => [item.op, item.elementId])).toEqual([
      ['create', 'demo:ruby_bricks'],
    ]);
  });

  it('plays a picked sound event and changes it as one event of Minecraft’s sounds', async () => {
    const host = fakeHost();
    show(host);
    await openGroup('sounds');
    await pick('minecraft-sounds-json-entity-cow-ambient');
    expect(await screen.findByTestId('sound-play-button')).toBeTruthy();
    fireEvent.click(screen.getByTestId('mc-files-change'));
    await waitFor(() => expect(host.apply).toHaveBeenCalledTimes(1));
    const [change] = applied(host);
    expect(change.items[0]).toMatchObject({
      op: 'create',
      elementId: 'minecraft:sounds',
      after: {},
    });
    expect(change.opens).toEqual({
      element: 'minecraft:sounds',
      kind: 'minecraft:sounds',
      key: 'entity.cow.ambient',
    });
  });

  it('opens the change the project already has', async () => {
    const element = createElement({
      id: 'minecraft:stone_bricks',
      kind: 'minecraft:recipe',
      data: RECIPE,
    });
    const host = fakeHost({ project: projectWith(element) });
    show(host);
    await openGroup('crafting');
    await pick('data-minecraft-recipe-stone-bricks-json');
    const button = screen.getByTestId('mc-files-change');
    expect(text(button)).toContain('Open my change');
    fireEvent.click(button);
    await waitFor(() => expect(host.apply).toHaveBeenCalledTimes(1));
    const [change] = applied(host);
    expect(change.items).toEqual([]);
  });

  it('offers only Change for a file the game reads at its own place', async () => {
    show(fakeHost());
    await openGroup('words');
    await pick('minecraft-lang-de-de-json');
    expect((screen.getByTestId('mc-files-start') as HTMLButtonElement).disabled).toBe(true);
    expect(text(screen.getByTestId('mc-files-start-why'))).toContain(ONLY_CHANGE_WORDS);
    expect(text(await screen.findByTestId('mc-files-preview'))).toContain('2 lines');
    expect(text(screen.getByTestId('mc-files-preview'))).toContain('Eins');
  });

  it('finds ids only while More options is open', async () => {
    show(fakeHost());
    await openGroup('crafting');
    fireEvent.change(screen.getByTestId('mc-files-search'), {
      target: { value: 'minecraft:stone_bricks' },
    });
    expect(await screen.findByTestId('mc-files-none')).toBeTruthy();
    fireEvent.click(screen.getByTestId('more-options-mc-files-more-options'));
    expect(
      text(await screen.findByTestId('mc-files-entry-data-minecraft-recipe-stone-bricks-json')),
    ).toContain('minecraft:stone_bricks');
  });

  it('moves through the list by keys and type-ahead, and Escape returns focus to the opener', async () => {
    function Opener() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button type="button" data-testid="opener" onClick={() => setOpen(true)}>
            Open
          </button>
          {open && (
            <MinecraftFilesDialog
              host={host}
              readers={READERS}
              request={{ group: 'pictures' }}
              onClose={() => setOpen(false)}
            />
          )}
        </>
      );
    }
    const host = fakeHost();
    render(<Opener />);
    const opener = screen.getByTestId('opener');
    opener.focus();
    fireEvent.click(opener);
    const list = await screen.findByTestId('mc-files-list', {}, SLOW);
    const selected = () => list.querySelector('[aria-selected="true"]')?.textContent ?? '';
    act(() => list.focus());
    fireEvent.keyDown(list, { key: 'ArrowDown' });
    const first = selected();
    expect(first).not.toBe('');
    fireEvent.keyDown(list, { key: 'End' });
    const last = selected();
    expect(last).not.toBe(first);
    fireEvent.keyDown(list, { key: 'Home' });
    expect(selected()).toBe(first);
    // Type-ahead: the first letter of the last entry's name jumps to an entry starting with it.
    fireEvent.keyDown(list, { key: last.charAt(0) });
    expect(selected().charAt(0).toLowerCase()).toBe(last.charAt(0).toLowerCase());
    expect(list.getAttribute('aria-activedescendant')).toMatch(/^mc-files-option-/);
    fireEvent.keyDown(list, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByTestId('mc-files-dialog')).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(opener));
  });
});
