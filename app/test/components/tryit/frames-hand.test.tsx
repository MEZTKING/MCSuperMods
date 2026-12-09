// @vitest-environment happy-dom

/**
 * B1091: item frames by hand in Try it's view (ADR 0138 D20 as amended). The picker's Redstone
 * group and its search offer the item frame and the glow item frame; a click on a pointed frame
 * hits or uses it; the pointed frame is outlined by its measured box; the redstone pass draws a
 * glow frame lighter and a frame's item as its own picture, turned by its rotation, with a colour
 * box until the picture is loaded.
 */

import type { RedstoneFacts, ShapeBox } from '@msm/plugin-api';
import type { HandItemFrame, RedstoneItemFrame, SimFiles } from '@msm/sim';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { frameAction } from '../../../src/renderer/src/tryit/input';
import {
  type PistonDrawSource,
  PistonPass,
} from '../../../src/renderer/src/tryit/redstone/piston-pass';
import {
  frameOutline,
  isRedstoneThing,
  redstoneThings,
} from '../../../src/renderer/src/tryit/redstone/redstone-things';
import {
  frameBoxes,
  framePictureQuad,
  THING_COLOURS,
} from '../../../src/renderer/src/tryit/redstone/things-pass';
import { FLOATS_PER_VERTEX } from '../../../src/renderer/src/tryit/render/particles';
import TryItView from '../../../src/renderer/src/tryit/TryItView';
import { useTryItStore } from '../../../src/renderer/src/tryit/tryit-store';
import { expectPlain } from '../plain-sweep';
import { fakeSession, TARGET } from './tryit-fixture';

const FACTS = TARGET.redstone as RedstoneFacts;
/** A frame's measured box facing down, as the built-in targets' facts give it. */
const BOX: ShapeBox = [2, 15, 2, 14, 16, 14];

beforeEach(() => {
  useTryItStore.getState().reset();
  useTryItStore.setState({ cardSeen: true, smaller: null });
});

afterEach(() => {
  cleanup();
  useTryItStore.getState().reset();
  vi.unstubAllGlobals();
});

function view() {
  const fake = fakeSession();
  return render(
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
}

const press = (code: string) => {
  fireEvent.keyDown(screen.getByTestId('tryit-canvas'), { code });
  fireEvent.keyUp(screen.getByTestId('tryit-canvas'), { code });
};

describe('item frames in the picker (B1091)', () => {
  it('offers the item frame and the glow item frame last in the Redstone group, as items', () => {
    const things = redstoneThings(FACTS);
    expect(things.slice(-2)).toEqual([
      {
        id: 'minecraft:item_frame',
        name: 'Item Frame',
        kind: 'item',
        texture: 'minecraft:item/item_frame',
      },
      {
        id: 'minecraft:glow_item_frame',
        name: 'Glow Item Frame',
        kind: 'item',
        texture: 'minecraft:item/glow_item_frame',
      },
    ]);
    expect(isRedstoneThing(FACTS, 'minecraft:glow_item_frame')).toBe(true);
    expect(isRedstoneThing(undefined, 'minecraft:item_frame')).toBe(false);
  });

  it('finds them by the search and holds the one chosen', async () => {
    view();
    await waitFor(() => expect(screen.getByTestId('tryit-state')).toBeTruthy());
    press('KeyE');
    fireEvent.change(screen.getByTestId('tryit-picker-filter'), { target: { value: 'frame' } });
    const group = screen.getByTestId('tryit-picker-redstone');
    expect(group.textContent).toContain('Item Frame');
    expect(group.textContent).toContain('Glow Item Frame');
    expect(group.textContent).not.toContain('Lever');
    expectPlain(group);
    fireEvent.click(screen.getByTestId('tryit-picker-item-minecraft:glow_item_frame'));
    await waitFor(() =>
      expect(screen.getByTestId('tryit-state').dataset.selected).toBe('minecraft:glow_item_frame'),
    );
  });
});

describe('clicks on a pointed frame (B1091)', () => {
  const frame = { pos: { x: 3, y: 1, z: 4 }, facing: 'west' as const };

  it('hits it with a break and uses it with the held thing', () => {
    expect(frameAction('break', frame, undefined)).toEqual({
      type: 'hitFrame',
      pos: frame.pos,
      facing: 'west',
    });
    expect(frameAction('use', frame, 'minecraft:stone')).toEqual({
      type: 'useFrame',
      pos: frame.pos,
      facing: 'west',
      item: 'minecraft:stone',
    });
  });

  it('outlines the frame by its measured box on its face', () => {
    const outline = frameOutline({ ...frame, rotation: 0 }, BOX);
    expect(outline.pos).toEqual(frame.pos);
    // Facing west, it lies against the block to the east: the cell's last sixteenth in x.
    expect(outline.boxes).toEqual([[15 / 16, 2 / 16, 2 / 16, 1, 14 / 16, 14 / 16]]);
  });
});

describe('frames drawn (B1091)', () => {
  const frame: RedstoneItemFrame = {
    pos: { x: 3, y: 1, z: 4 },
    facing: 'north',
    item: 'minecraft:stone',
    rotation: 0,
  };

  it('draws a glow frame lighter and leaves the item to its picture once it has one', () => {
    const glow: HandItemFrame = { ...frame, glow: true };
    expect(frameBoxes(glow)[0]?.rgba).toEqual(THING_COLOURS.glowFrame);
    expect(frameBoxes(frame)[0]?.rgba).toEqual(THING_COLOURS.frame);
    expect(frameBoxes(frame, true)).toHaveLength(1);
  });

  it('turns the picture an eighth of a turn a step, upright at rotation 0', () => {
    const upright = framePictureQuad(frame);
    // Facing north, the picture stands in front of the cell's south face, top left first.
    expect(upright.map((corner) => [corner.u, corner.v])).toEqual([
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ]);
    const [topLeft, topRight] = upright;
    expect(topLeft?.at.y).toBeCloseTo(topRight?.at.y ?? 0);
    expect(topLeft?.at.y).toBeGreaterThan(1.5);
    // Two steps is a quarter turn: the top edge now runs up and down.
    const [turnedLeft, turnedRight] = framePictureQuad({ ...frame, rotation: 2 });
    expect(turnedLeft?.at.x).toBeCloseTo(turnedRight?.at.x ?? 0);
    expect(framePictureQuad({ ...frame, rotation: 8 })).toEqual(upright);
    // An animated picture's first frame only.
    expect(framePictureQuad(frame, 0.25)[2]?.v).toBe(0.25);
  });

  it('loads the item picture once and then draws it in its own run', async () => {
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(async () => ({ width: 16, height: 64, close: () => {} })),
    );
    const runs: { count: number; texture: unknown }[][] = [];
    const gl = {
      TEXTURE_2D: 1,
      RGBA: 2,
      UNSIGNED_BYTE: 3,
      TEXTURE_MIN_FILTER: 4,
      TEXTURE_MAG_FILTER: 5,
      NEAREST: 6,
      TEXTURE_WRAP_S: 7,
      TEXTURE_WRAP_T: 8,
      CLAMP_TO_EDGE: 9,
      createTexture: () => ({ picture: true }),
      bindTexture: () => {},
      texImage2D: () => {},
      texParameteri: () => {},
      deleteTexture: () => {},
    } as unknown as WebGLRenderingContext;
    const white = { white: true } as unknown as WebGLTexture;
    const pass = new PistonPass({
      gl,
      white,
      draw: (_clip, _vertices, list) =>
        runs.push(list.map(({ count, texture }) => ({ count, texture }))),
    });
    const png = new Uint8Array([137, 80, 78, 71]);
    const files: SimFiles = new Map([['assets/minecraft/textures/block/stone.png', png]]);
    const source: PistonDrawSource = {
      pistons: () => [],
      get: () => null,
      ticks: 2,
      frames: () => [frame],
      things: () => [],
      pictures: { files, folders: { textures: 'textures' } as never, vanilla: null },
    };
    // First: the colour box while the picture loads.
    expect(pass.draw(source, [], 1)).toBe(3);
    expect(runs[0]).toEqual([{ count: 3 * 36, texture: white }]);
    await waitFor(() => {
      runs.length = 0;
      pass.draw(source, [], 1);
      expect(runs[0]).toHaveLength(2);
    });
    expect(runs[0]).toEqual([
      { count: 36, texture: white },
      { count: 6, texture: { picture: true } },
    ]);
    expect(FLOATS_PER_VERTEX).toBeGreaterThan(0);
  });
});
