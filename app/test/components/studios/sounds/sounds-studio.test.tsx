// @vitest-environment happy-dom

/**
 * B1227: the Sounds Studio on a change of Minecraft's sounds. The event the picker opened shows
 * before it is changed; leaving out one of Minecraft's files writes `replace: true`; **Replace
 * with my sound…** brings the picked file into the user's namespace and changes the event in one
 * step; **Add my sound…** keeps Minecraft's; the subtitle reads in words; the search finds another
 * event; the user's own sounds file lists its events. Every file is MSM's own made-up bytes.
 */

import type { Element, Json, Project, ResourceLocation } from '@msm/core';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  type BlocksItemsStudioHost,
  BlocksItemsStudioHostContext,
} from '../../../../src/renderer/src/studios/blocks-items/host';
import {
  forgetMinecraftLanguages,
  MinecraftLanguageContext,
  type MinecraftLanguageSource,
} from '../../../../src/renderer/src/studios/lang/minecraft-language';
import SoundsStudio, {
  eventOfPointer,
} from '../../../../src/renderer/src/studios/sounds/SoundsStudio';
import { studios } from '../../../../src/renderer/src/studios/sounds/studios';
import type { StudioProps } from '../../../../src/renderer/src/studios/types';
import { fakePlayer, fakeVanilla, oggOf, SoundHarness } from '../../audio/fake-player';

afterEach(() => {
  cleanup();
  forgetMinecraftLanguages();
  delete (globalThis as { msm?: unknown }).msm;
});

/** MSM's own stand-in of Minecraft's `sounds.json`. */
const SOUNDS: Json = {
  'test.moo': { subtitle: 'subtitles.test.moo', sounds: ['test/moo1', 'test/moo2'] },
  'test.door.open': { subtitle: 'subtitles.test.door', sounds: ['test/door'] },
};

/** MSM's own stand-in English lines. */
const ENGLISH = { 'subtitles.test.moo': 'Test cow moos', 'subtitles.test.door': 'Test door opens' };

const LANGUAGE: MinecraftLanguageSource = {
  version: 'test',
  langFolder: 'lang',
  read: async (paths) =>
    new Map(
      paths.map((path) => [
        path,
        path === 'assets/minecraft/lang/en_us.json'
          ? new TextEncoder().encode(JSON.stringify(ENGLISH))
          : null,
      ]),
    ),
};

function project(elements: Element[]): Project {
  return {
    formatVersion: 1,
    name: 'Demo',
    targets: [],
    plugins: [],
    settings: {},
    namespaces: [
      { name: 'demo', elements: elements.filter((one) => one.id.startsWith('demo:')), assets: [] },
      {
        name: 'minecraft',
        elements: elements.filter((one) => one.id.startsWith('minecraft:')),
        assets: [],
      },
    ],
  } as Project;
}

function soundsElement(id: string, data: Json): Element {
  return { id: id as ResourceLocation, kind: 'minecraft:sounds', data } as Element;
}

function setUp(options: {
  element: Element;
  focusPointer?: string | null;
  applyChanges?: BlocksItemsStudioHost['applyChanges'];
}) {
  const onChange = vi.fn();
  const onFocused = vi.fn();
  const host = {
    thumbnail: async () => new Uint8Array(),
    revision: 0,
    paintTexture: () => {},
    ...(options.applyChanges === undefined ? {} : { applyChanges: options.applyChanges }),
  } as BlocksItemsStudioHost;
  const props = {
    project: project([options.element]),
    element: options.element,
    onChange,
    focusPointer: options.focusPointer ?? null,
    onFocused,
  } as unknown as StudioProps;
  const wrap = (children: ReactNode) => (
    <SoundHarness
      player={fakePlayer().player}
      sources={{ project: props.project, sounds: fakeVanilla(SOUNDS), readProjectAsset: null }}
    >
      <MinecraftLanguageContext.Provider value={LANGUAGE}>
        <BlocksItemsStudioHostContext.Provider value={host}>
          {children}
        </BlocksItemsStudioHostContext.Provider>
      </MinecraftLanguageContext.Provider>
    </SoundHarness>
  );
  render(wrap(<SoundsStudio {...props} />));
  return { onChange, onFocused };
}

describe('the Sounds Studio (B1227)', () => {
  it('is the Studio of minecraft:sounds and takes the picker pointer to an event', () => {
    expect(studios.map((entry) => entry.kindId)).toEqual(['minecraft:sounds']);
    expect(studios[0]?.handlesFocus).toBe(true);
    expect(eventOfPointer('/test.moo/sounds/0')).toBe('test.moo');
    expect(eventOfPointer('/a~1b')).toBe('a/b');
  });

  it('shows the opened event before it is changed, in words, with Minecraft files', async () => {
    const { onFocused } = setUp({
      element: soundsElement('minecraft:sounds', {}),
      focusPointer: '/test.moo',
    });
    const card = await screen.findByTestId('sounds-event-test.moo');
    expect(onFocused).toHaveBeenCalled();
    expect(card.getAttribute('data-changed')).toBeNull();
    await waitFor(() => expect(within(card).getByText('Test cow moos')).toBeTruthy());
    expect(within(card).getAllByTestId(/^sounds-mc-file-test\.moo-/)).toHaveLength(2);
    expect(within(card).getByTestId('sounds-play-minecraft-test.moo')).toBeTruthy();
    expect(within(card).getByTestId('sounds-play-yours-test.moo')).toBeTruthy();
  });

  it('leaves one of Minecraft files out with replace and names the other in full', async () => {
    const { onChange } = setUp({
      element: soundsElement('minecraft:sounds', {}),
      focusPointer: '/test.moo',
    });
    await screen.findByTestId('sounds-mc-file-test.moo-1');
    fireEvent.click(screen.getByTestId('sounds-leave-file-test.moo-0'));
    expect(onChange).toHaveBeenCalledWith('/test.moo', {
      replace: true,
      sounds: ['minecraft:test/moo2'],
      subtitle: 'subtitles.test.moo',
    });
  });

  it('replaces with a picked sound: the file and the event in one step', async () => {
    const applyChanges = vi.fn(async () => {});
    (globalThis as { msm?: unknown }).msm = {
      dialogs: { pickFiles: async () => [{ name: 'Moo.ogg', data: oggOf('moo') }] },
    };
    setUp({
      element: soundsElement('minecraft:sounds', {}),
      focusPointer: '/test.moo',
      applyChanges,
    });
    await screen.findByTestId('sounds-mc-file-test.moo-0');
    fireEvent.click(screen.getByTestId('sounds-replace-test.moo'));
    await waitFor(() => expect(applyChanges).toHaveBeenCalledTimes(1));
    const [items, , writes] = applyChanges.mock.calls[0] as unknown as [
      { op: string; asset?: { path: string }; after?: Json }[],
      string,
      unknown[],
    ];
    expect(writes).toEqual([]);
    expect(items[0]).toMatchObject({
      op: 'asset',
      asset: { namespace: 'demo', path: 'sounds/moo.ogg' },
    });
    expect(items[1]).toMatchObject({
      op: 'update',
      after: {
        'test.moo': { replace: true, sounds: ['demo:moo'], subtitle: 'subtitles.test.moo' },
      },
    });
  });

  it('adds a picked sound and keeps Minecraft own', async () => {
    const applyChanges = vi.fn(async () => {});
    (globalThis as { msm?: unknown }).msm = {
      dialogs: { pickFiles: async () => [{ name: 'extra.ogg', data: oggOf('x') }] },
    };
    setUp({
      element: soundsElement('minecraft:sounds', {}),
      focusPointer: '/test.moo',
      applyChanges,
    });
    await screen.findByTestId('sounds-mc-file-test.moo-0');
    fireEvent.click(screen.getByTestId('sounds-add-test.moo'));
    await waitFor(() => expect(applyChanges).toHaveBeenCalledTimes(1));
    const [items] = applyChanges.mock.calls[0] as unknown as [{ after?: Json }[]];
    expect(items[1]?.after).toEqual({ 'test.moo': { sounds: ['demo:extra'] } });
  });

  it('shows a changed event as replaced and puts Minecraft back on Keep', async () => {
    const { onChange } = setUp({
      element: soundsElement('minecraft:sounds', {
        'test.moo': { replace: true, sounds: ['demo:moo'] },
      }),
    });
    const card = await screen.findByTestId('sounds-event-test.moo');
    expect(card.getAttribute('data-replaces')).toBe('true');
    await screen.findByTestId('sounds-mc-file-test.moo-0');
    expect(screen.getByTestId('sounds-mc-file-test.moo-0').getAttribute('data-kept')).toBe('false');
    fireEvent.click(screen.getByTestId('sounds-keep-test.moo'));
    expect(onChange).toHaveBeenCalledWith('/test.moo', { sounds: ['demo:moo'] });
  });

  it("changes the subtitle's words as a line of Minecraft's English, in one step", async () => {
    const applyChanges = vi.fn(async () => {});
    setUp({
      element: soundsElement('minecraft:sounds', {}),
      focusPointer: '/test.moo',
      applyChanges,
    });
    const field = (await screen.findByTestId('sounds-subtitle-test.moo')) as HTMLInputElement;
    await waitFor(() => expect(field.value).toBe('Test cow moos'));
    fireEvent.change(field, { target: { value: 'My cow moos' } });
    fireEvent.blur(field);
    await waitFor(() => expect(applyChanges).toHaveBeenCalledTimes(1));
    const [items] = applyChanges.mock.calls[0] as unknown as [Json[]];
    expect(items).toMatchObject([
      {
        op: 'create',
        elementId: 'minecraft:en_us',
        kind: 'minecraft:lang',
        after: { 'subtitles.test.moo': 'My cow moos' },
      },
    ]);
  });

  it('finds another of Minecraft sounds by its subtitle', async () => {
    setUp({ element: soundsElement('minecraft:sounds', {}) });
    await waitFor(() => expect(screen.queryByTestId('sounds-not-set-up')).toBeNull());
    fireEvent.change(screen.getByTestId('sounds-find-search'), { target: { value: 'door opens' } });
    fireEvent.click(await screen.findByTestId('sounds-find-test.door.open'));
    expect(await screen.findByTestId('sounds-event-test.door.open')).toBeTruthy();
  });

  it('lists the user own sounds with Play and the start from Minecraft button', async () => {
    setUp({
      element: soundsElement('demo:sounds', { 'thing.hum': { sounds: ['demo:hum', 'test/moo1'] } }),
    });
    const card = await screen.findByTestId('sounds-event-thing.hum');
    expect(within(card).getAllByTestId(/^sounds-own-thing\.hum-/)).toHaveLength(2);
    expect(screen.getByTestId('sounds-start-from')).toBeTruthy();
  });
});
