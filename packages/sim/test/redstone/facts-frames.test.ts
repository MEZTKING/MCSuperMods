/**
 * B1185: the readers of plugin API 1.48.0's facts (ADR 0138 D23 as amended) and R41's hanging
 * rule. `frameHangs` replays the B1184 probe's sweep (`frames-sweep.json`: every block's default
 * state of each target, a frame placed by hand while sneaking on each of the six faces, nothing in
 * the cell in front) with the target's own preview facts and finds no exception; one `it` a target.
 */

import { readFile } from 'node:fs/promises';
import type { PreviewFacts, RedstoneFacts, ShapeBox, Target } from '@msm/plugin-api';
import { describe, expect, it } from 'vitest';
import { rowProperties } from '../../src/blocks/state-facts.js';
import { frameBoxInCell, RedstoneFactsIndex } from '../../src/redstone/index.js';
import type { BlockState, Face } from '../../src/types.js';
import { redstoneOf, targetsWith } from '../targets-with.js';

const RESULTS = new URL('../../../../docs/reference/spikes/b1184/results/', import.meta.url);

/** The faces in the sweep's order (its `sneakFrame` strings). */
const FACES: readonly Face[] = ['down', 'up', 'north', 'south', 'west', 'east'];

interface Sweep {
  places: {
    A: {
      blocks: Record<string, { sneakFrame: string }>;
      extras: { boxes: Record<string, Record<Face, { boxInPixelsOfItsCell: number[] }>> };
    };
  };
}

// Loaded before the cases are collected, so each target gets its own case.
const targets: readonly Target[] = await targetsWith(redstoneOf);

function targetOf(id: string): Target {
  const found = targets.find((one) => one.id === id);
  if (found === undefined) throw new Error(`No target ${id}`);
  return found;
}

/** The first target: the readers' checks need one target's facts. */
const FIRST = targets[0]?.id ?? '';

describe.each(targets.map((one) => one.id))('item frames by hand on %s (R41)', (id) => {
  it("hang where the probe's sweep hung them, with no exception", async () => {
    const target = targetOf(id);
    const index = new RedstoneFactsIndex(target.redstone as RedstoneFacts);
    const preview = (await target.loadPreviewFacts?.()) as PreviewFacts;
    expect(preview.solidFlips?.length).toBeGreaterThan(100);
    const sweep = JSON.parse(
      await readFile(new URL(`${id}/frames-sweep.json`, RESULTS), 'utf8'),
    ) as Sweep;
    const exceptions: string[] = [];
    let compared = 0;
    let measured = 0;
    for (const [block, result] of Object.entries(sweep.places.A.blocks)) {
      const name = `minecraft:${block}`;
      const rows = preview.blockStates.blocks[name];
      if (rows === undefined) continue;
      measured += 1;
      const state: BlockState = { name, properties: { ...rowProperties(rows).defaults } };
      FACES.forEach((face, i) => {
        const hangs = index.frameHangs(state, face, preview);
        compared += 1;
        if (hangs !== (result.sneakFrame[i] === 'Y')) exceptions.push(`${block} ${face}`);
      });
    }
    expect(exceptions).toEqual([]);
    expect(compared).toBe(measured * 6);
    expect(measured).toBeGreaterThan(1280);
  }, 60_000);
});

describe('the readers of the B1184 facts', () => {
  it("turn the frame's box to each face as the probe measured it", async () => {
    const sweep = JSON.parse(
      await readFile(new URL(`${FIRST}/frames-sweep.json`, RESULTS), 'utf8'),
    ) as Sweep;
    const frames = (await targetOf(FIRST).loadPreviewFacts?.())?.frames;
    for (const face of FACES) {
      expect(frameBoxInCell(frames?.box as ShapeBox, face), face).toEqual(
        sweep.places.A.extras.boxes.item_frame?.[face].boxInPixelsOfItsCell,
      );
    }
  });

  it('refuse a frame whose box meets something in the cell in front', async () => {
    const frames = (await targetOf(FIRST).loadPreviewFacts?.())?.frames;
    const index = new RedstoneFactsIndex(targetOf(FIRST).redstone as RedstoneFacts);
    const preview: PreviewFacts = {
      blockStates: {
        shapes: [[], [[0, 0, 0, 16, 16, 16]]],
        blocks: {
          'minecraft:stone': {
            properties: [],
            defaultState: 0,
            collision: 1,
            outline: 1,
            lightEmission: 0,
            lightBlock: 15,
            flags: 70,
            soundType: 'stone',
          },
        },
      },
      surfaces: {},
      offsets: {},
      soundTypes: {},
      mobLife: {
        hand: { damage: 1, attackSpeed: 4 },
        hurtTicks: 10,
        removeAfterDeathTicks: 20,
        cooldownFloor: 0.2,
        items: {},
      },
      fuel: {},
      light: { max: 15, skyFull: 15 },
      ...(frames === undefined ? {} : { frames }),
    };
    const stone: BlockState = { name: 'minecraft:stone', properties: {} };
    expect(index.frameHangs(stone, 'west', preview)).toBe(true);
    // A bottom slab in the cell under the block stops a frame hung under it (its box is at the top).
    expect(index.frameHangs(stone, 'down', preview, [[0, 0, 0, 16, 8, 16]])).toBe(true);
    expect(index.frameHangs(stone, 'up', preview, [[0, 0, 0, 16, 8, 16]])).toBe(false);
    // Unmeasured: a project's block, or no preview facts.
    expect(index.frameHangs({ name: 'mymod:ruby', properties: {} }, 'up', preview)).toBe(undefined);
    expect(index.frameHangs(stone, 'up', undefined)).toBe(undefined);
    const { frames: _frames, ...withoutFrames } = preview;
    expect(index.frameHangs(stone, 'up', withoutFrames)).toBe(undefined);
  });

  it('find a game event by name and what each change sends', async () => {
    for (const target of targets) {
      const index = new RedstoneFactsIndex(target.redstone as RedstoneFacts);
      expect(index.vibrationEvent('step')).toEqual({
        name: 'step',
        frequency: 1,
        radius: 16,
        heard: true,
        silencedBySneaking: true,
      });
      expect(index.vibrationEvent('minecraft:resonate_7')?.frequency).toBe(7);
      expect(index.vibrationEvent('no_such_event')).toBeUndefined();
      expect(index.causeEvent('lever')).toBe('block_activate');
      expect(index.causeEvent('lever', false)).toBe('block_deactivate');
      expect(index.causeEvent('block_place_by_player')).toBe('block_place');
      expect(index.causeEvent('dust')).toBeNull();
      expect(index.causeEvent('player')).toBeUndefined();
      expect((target.redstone as RedstoneFacts & { frames?: unknown }).frames).toBeUndefined();
      expect(index.frameHandFacts(await target.loadPreviewFacts?.())?.rotationSteps).toBe(8);
      expect(index.frameHandFacts(undefined)).toBeUndefined();
    }
  });
});
