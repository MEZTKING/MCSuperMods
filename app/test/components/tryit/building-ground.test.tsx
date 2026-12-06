// @vitest-environment happy-dom
/**
 * B911: a plain building as Try it's ground, with or without a game. The Redstone showroom's
 * **Open in Try it** plays a contraption (`play-request.ts` `buildingSourceOf`): its example is
 * built and lowered off the mod, shown in the mod's place with its own banner sentence, and its
 * one building becomes the ground (the store's `building` ground request); **See it in Try it**
 * asks for one of the mod's buildings by id (`tryBuilding`).
 */
import { ElementKindRegistry, registerPlugin } from '@msm/core';
import { libraryExamples } from '@msm/plugin-library';
import { builtInTargets } from '@msm/targets';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { builtInPlugins } from '../../../src/renderer/src/plugins/built-in';
import {
  BUILDING_EXAMPLE_WORDS,
  buildingSourceOf,
} from '../../../src/renderer/src/tryit/play-request';
import TryItView from '../../../src/renderer/src/tryit/TryItView';
import { useTryItStore } from '../../../src/renderer/src/tryit/tryit-store';
import { expectPlain } from '../plain-sweep';
import { fakeSession } from './tryit-fixture';

vi.mock('../../../src/renderer/src/preview/webgl', () => ({ hasWebGL: () => false }));

beforeEach(() => {
  useTryItStore.getState().reset();
  useTryItStore.setState({ cardSeen: true, smaller: null });
});

afterEach(() => {
  cleanup();
  useTryItStore.getState().reset();
});

const registry = new ElementKindRegistry();
for (const plugin of builtInPlugins) registerPlugin(registry, plugin);
const target = (builtInTargets[0] as (typeof builtInTargets)[number]).target;

describe('a plain building as the ground (B911)', () => {
  it('asks for one of the mod’s buildings by id and opens the view', () => {
    useTryItStore.getState().tryBuilding('demo:lamp_room');
    const state = useTryItStore.getState();
    expect(state.open).toBe(true);
    expect(state.groundRequest).toEqual({
      kind: 'building',
      structure: 'demo:lamp_room',
      sourceKey: null,
    });
  });

  it('plays a showroom contraption in the mod’s place, its building the ground', async () => {
    const example = libraryExamples.find((one) => one.id === 'redstone_lever_and_lamp');
    if (example === undefined) throw new Error('no lever and lamp');
    const fake = fakeSession();
    const project = fake.session.snapshot.project;
    render(
      <TryItView
        session={fake.session}
        root="/projects/demo"
        vanilla={null}
        readProjectAsset={async () => null}
        playAvailable
        onPlay={() => {}}
        onTestInMinecraft={() => {}}
        worlds={null}
        webgl={false}
      />,
    );
    await waitFor(() => expect(useTryItStore.getState().area).not.toBeNull());
    const area = useTryItStore.getState().area;
    if (area === null) throw new Error('no area');
    act(() => {
      useTryItStore.getState().play({
        kind: 'example',
        source: buildingSourceOf(example, target, { registry, plugins: builtInPlugins }),
      });
    });
    expect(useTryItStore.getState().example?.exampleId).toBe(example.id);
    expect(screen.getByTestId('tryit-example-words').textContent).toBe(BUILDING_EXAMPLE_WORDS);
    expectPlain(screen.getByTestId('tryit-example'));
    // The contraption's building becomes the ground (One of my buildings' kind).
    await waitFor(() => expect(area.ground).toBe('structure'), { timeout: 20_000 });
    // The mod is not touched.
    expect(fake.session.snapshot.project).toBe(project);
  }, 40_000);
});
