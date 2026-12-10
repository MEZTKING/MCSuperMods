// @vitest-environment happy-dom

/**
 * B1227: the sounds live view of a change of Minecraft's sounds plays each event twice:
 * **Minecraft's** (the event as the game has it without the change, from the user's own game) and
 * **Yours** (with the change). MSM's own made-up events and bytes.
 */

import type { Element, Json, Project, ResourceLocation } from '@msm/core';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import SoundsView from '../../../../src/renderer/src/liveviews/looks/sounds/SoundsView';
import { NOT_SET_UP_VANILLA_DATA } from '../../../../src/renderer/src/liveviews/vanilla-data';
import { DEFAULT_PREFS } from '../../../../src/renderer/src/liveviews/view-prefs';
import { fakePlayer, fakeVanilla, oggOf, SoundHarness } from '../../audio/fake-player';

afterEach(cleanup);

const CHANGE: Json = { 'test.moo': { replace: true, sounds: ['demo:moo'] } };

describe("the sounds view of a change of Minecraft's (B1227)", () => {
  it("plays Minecraft's own event and yours", async () => {
    const element = {
      id: 'minecraft:sounds' as ResourceLocation,
      kind: 'minecraft:sounds',
      data: CHANGE,
    } as Element;
    const project = {
      formatVersion: 1,
      name: 'Demo',
      targets: [],
      plugins: [],
      settings: {},
      namespaces: [
        {
          name: 'demo',
          elements: [],
          assets: [{ path: 'sounds/moo.ogg', mediaType: 'audio/ogg' }],
        },
        { name: 'minecraft', elements: [element], assets: [] },
      ],
    } as unknown as Project;
    const vanilla = fakeVanilla({ 'test.moo': { sounds: ['test/moo1'] } });
    const fake = fakePlayer();
    render(
      <SoundHarness
        player={fake.player}
        sources={{ project, sounds: vanilla, readProjectAsset: null, random: () => 0 }}
      >
        <SoundsView
          project={project}
          element={element}
          vanilla={NOT_SET_UP_VANILLA_DATA}
          vanillaAssets={null}
          sounds={vanilla}
          readProject={async (path: string) =>
            path === 'assets/demo/sounds/moo.ogg' ? oggOf('moo') : null
          }
          preferences={DEFAULT_PREFS}
          onPreferences={() => {}}
          onSetup={() => {}}
        />
      </SoundHarness>,
    );
    expect(screen.getByTestId('sounds-view-play-test.moo').textContent).toContain('Yours');
    await act(async () => {
      fireEvent.click(screen.getByTestId('sounds-view-minecraft-test.moo'));
    });
    expect(vanilla.files).toEqual(['minecraft/sounds/test/moo1.ogg']);
    await act(async () => {
      fireEvent.click(screen.getByTestId('sounds-view-play-test.moo'));
    });
    expect(fake.played.at(-1)?.bytes).toEqual(oggOf('moo'));
    expect(vanilla.files).toHaveLength(1);
  });
});
