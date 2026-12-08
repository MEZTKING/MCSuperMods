// @vitest-environment happy-dom

/**
 * Try it hands the canvas the engine's item frames and things (B1094, after B1085): the
 * `pistons` source `TryItView` gives the scene reads `frames()` and `thingViews()` from the
 * area's redstone engine, so the piston pass draws frames, items, arrows, carts, lit TNT, the
 * bolt and bodies.
 */

import {
  LocalWorldSource,
  type RedstoneEngine,
  type RedstoneItemFrame,
  type RedstoneThingView,
} from '@msm/sim';
import { cleanup, render, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PistonDrawSource } from '../../../../src/renderer/src/tryit/redstone/piston-pass';
import TryItView from '../../../../src/renderer/src/tryit/TryItView';
import { useTryItStore } from '../../../../src/renderer/src/tryit/tryit-store';
import { fakeSession } from '../tryit-fixture';

const seen: { pistons?: PistonDrawSource | null | undefined } = {};

vi.mock('../../../../src/renderer/src/tryit/render/TryItScene', () => ({
  NO_WEBGL_MESSAGE: 'Preview unavailable.',
  TryItScene: (props: { pistons?: PistonDrawSource | null; children?: ReactNode }) => {
    seen.pistons = props.pistons;
    return <div data-testid="scene-stand-in">{props.children}</div>;
  },
}));

const FRAME: RedstoneItemFrame = {
  pos: { x: 3, y: 1, z: 4 },
  facing: 'north',
  item: 'minecraft:stone',
  rotation: 2,
};
const ARROW: RedstoneThingView = {
  id: 'thing-1',
  kind: 'arrow',
  pos: { x: 2.5, y: 1, z: 2.5 },
  box: [2.4, 1, 2.4, 2.6, 1.1, 2.6],
  still: true,
};

beforeEach(() => {
  useTryItStore.getState().reset();
  useTryItStore.setState({ cardSeen: true, smaller: null });
  seen.pistons = undefined;
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  useTryItStore.getState().reset();
});

describe("Try it's canvas source for frames and things", () => {
  it("reads the engine's frames and things", async () => {
    const real = Object.getOwnPropertyDescriptor(LocalWorldSource.prototype, 'redstone');
    vi.spyOn(LocalWorldSource.prototype, 'redstone', 'get').mockImplementation(function (
      this: LocalWorldSource,
    ) {
      const engine = real?.get?.call(this) as RedstoneEngine;
      return Object.assign(Object.create(engine) as RedstoneEngine, {
        frames: () => [FRAME],
        thingViews: () => [ARROW],
      });
    });
    const fake = fakeSession();
    render(
      <TryItView
        session={fake.session}
        root="/projects/demo"
        vanilla={null}
        readProjectAsset={async () => null}
        playAvailable
        onPlay={vi.fn()}
        onTestInMinecraft={vi.fn()}
        webgl={false}
      />,
    );
    await waitFor(() => expect(seen.pistons).toBeTruthy());
    expect(seen.pistons?.frames?.()).toEqual([FRAME]);
    expect(seen.pistons?.things?.()).toEqual([ARROW]);
  });

  it('gives none when the engine has no frames or things', async () => {
    const real = Object.getOwnPropertyDescriptor(LocalWorldSource.prototype, 'redstone');
    vi.spyOn(LocalWorldSource.prototype, 'redstone', 'get').mockImplementation(function (
      this: LocalWorldSource,
    ) {
      const engine = real?.get?.call(this) as RedstoneEngine;
      return Object.assign(Object.create(engine) as RedstoneEngine, {
        frames: undefined,
        thingViews: undefined,
      });
    });
    const fake = fakeSession();
    render(
      <TryItView
        session={fake.session}
        root="/projects/demo"
        vanilla={null}
        readProjectAsset={async () => null}
        playAvailable
        onPlay={vi.fn()}
        onTestInMinecraft={vi.fn()}
        webgl={false}
      />,
    );
    await waitFor(() => expect(seen.pistons).toBeTruthy());
    expect(seen.pistons?.frames?.()).toEqual([]);
    expect(seen.pistons?.things?.()).toEqual([]);
  });
});
