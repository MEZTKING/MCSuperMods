/**
 * B1160: the adapter over plugin API 1.47.0's `PreviewFacts`, checked on a hand-written table
 * (a stairs block with a `StateField` table, scaffolding, an offset plant and a surface row),
 * and on the real tables (B1158); B1161's offsets, scaffolding floor and fluids.
 */
import type { PreviewFacts } from '@msm/plugin-api';
import { describe, expect, it } from 'vitest';
import {
  type BlockState,
  fieldAt,
  fromPreviewFacts,
  NO_STATE_FACTS,
  stateIndex,
} from '../../src/index.js';
import { HAND_FACTS } from './hand-facts.js';

const stairs = (facing: string, half: string, waterlogged: string): BlockState => ({
  name: 'minecraft:oak_stairs',
  properties: { facing, half, waterlogged },
});

describe('state facts (B1160)', () => {
  const rows = HAND_FACTS.blockStates.blocks['minecraft:oak_stairs'];
  if (rows === undefined) throw new Error('no stairs');
  const facts = fromPreviewFacts(HAND_FACTS);

  it('counts states with the last property fastest, unknown values taking the default', () => {
    expect(stateIndex(rows, stairs('north', 'top', 'true'))).toBe(0);
    expect(stateIndex(rows, stairs('north', 'bottom', 'false'))).toBe(3);
    expect(stateIndex(rows, stairs('south', 'top', 'false'))).toBe(5);
    expect(stateIndex(rows, { name: 'minecraft:oak_stairs', properties: {} })).toBe(3);
    expect(fieldAt(rows, rows.outline, 6)).toBe(2);
  });

  it('reads every state of the stairs through its StateField tables, in blocks', () => {
    for (const facing of ['north', 'south']) {
      for (const waterlogged of ['true', 'false']) {
        expect(facts.collision(stairs(facing, 'top', waterlogged))).toEqual([[0, 0.5, 0, 1, 1, 1]]);
        expect(facts.collision(stairs(facing, 'bottom', waterlogged))).toEqual([
          [0, 0, 0, 1, 0.5, 1],
        ]);
      }
    }
    expect(facts.lightBlock(stairs('north', 'top', 'true'))).toBe(1);
    expect(facts.lightBlock(stairs('north', 'top', 'false'))).toBe(0);
    expect(facts.faceOcclusion(stairs('north', 'bottom', 'false'), 'down')).toEqual([
      [0, 0, 0, 1, 1, 1],
    ]);
    expect(facts.faceOcclusion(stairs('north', 'bottom', 'false'), 'up')).toEqual([]);
    expect(facts.skyPassesDown(stairs('north', 'top', 'false'))).toBe(true);
    expect(facts.skyPassesDown(stairs('north', 'top', 'true'))).toBe(false);
    expect(facts.sounds(stairs('north', 'top', 'true'))?.break).toBe('minecraft:block.wood.break');
  });

  it('gives scaffolding its collision only to what stands on it, a bottom piece its floor', () => {
    const scaffolding = { name: 'minecraft:scaffolding', properties: { bottom: 'false' } };
    expect(facts.collision(scaffolding)).toEqual([[0, 0, 0, 1, 1, 1]]);
    expect(facts.collision(scaffolding, 'sneakingAbove')).toEqual([]);
    expect(facts.collision(scaffolding, 'belowOrInside')).toEqual([]);
    const bottom = { name: 'minecraft:scaffolding', properties: { bottom: 'true' } };
    expect(facts.collision(bottom, 'sneakingAbove')).toEqual([[0, 0, 0, 1, 0.125, 1]]);
    expect(facts.collision(bottom, 'belowOrInside')).toEqual([]);
  });

  it('reads the fluid a state holds', () => {
    expect(facts.fluid?.(stairs('north', 'top', 'true'))).toEqual({
      id: 'minecraft:water',
      amount: 8,
    });
    expect(facts.fluid?.(stairs('north', 'top', 'false'))).toBeNull();
    expect(facts.fluid?.({ name: 'minecraft:stone', properties: {} })).toBeUndefined();
  });

  it('moves offset plants by position (B1161) and reads placing, light, surfaces and sounds', () => {
    const poppy = { name: 'minecraft:poppy', properties: {} };
    const moved = facts.offset(poppy, { x: 3, y: 0, z: 9 });
    expect(facts.offset(poppy, { x: 3, y: 7, z: 9 })).toEqual(moved);
    expect(Math.abs(moved.x)).toBeLessThanOrEqual(0.25);
    expect(moved.y).toBe(0);
    expect(
      facts.offset({ name: 'minecraft:glowstone', properties: {} }, { x: 3, y: 0, z: 9 }),
    ).toEqual({
      x: 0,
      y: 0,
      z: 0,
    });
    expect(facts.outline(poppy)).toEqual([[0, 0, 0, 1, 0.125, 1]]);
    expect(facts.replaceable(poppy, 'beside')).toBe(true);
    expect(facts.replaceable(poppy, 'clicked')).toBe(false);
    const glowstone = { name: 'minecraft:glowstone', properties: {} };
    expect(facts.lightEmission(glowstone)).toBe(15);
    expect(facts.sturdyTop(glowstone)).toBe(true);
    expect(facts.sounds(glowstone)).toBeUndefined();
    expect(facts.surface('minecraft:honey_block')).toEqual({
      friction: 0.6,
      speedFactor: 0.4,
      jumpFactor: 0.5,
    });
    expect(facts.surface('minecraft:stone')).toEqual({
      friction: 0.6,
      speedFactor: 1,
      jumpFactor: 1,
    });
    expect(facts.has('minecraft:stone')).toBe(false);
    expect(facts.collision({ name: 'minecraft:stone', properties: {} })).toBeUndefined();
    expect(facts.facts?.mobLife.hurtTicks).toBe(10);
  });

  it('knows nothing without facts, so the catalogue keeps its own answers', () => {
    const state = stairs('north', 'top', 'false');
    expect(NO_STATE_FACTS.has(state.name)).toBe(false);
    expect(NO_STATE_FACTS.collision(state)).toBeUndefined();
    expect(NO_STATE_FACTS.lightEmission(state)).toBeUndefined();
    expect(NO_STATE_FACTS.sounds(state)).toBeUndefined();
    expect(NO_STATE_FACTS.surface('minecraft:honey_block').speedFactor).toBe(1);
  });
});

describe("the targets' measured facts (B1158)", () => {
  it('reads oak stairs on every state and the honey block once a target has them', async () => {
    const { previewFactsOf, targetsWith } = await import('../targets-with.js');
    for (const target of await targetsWith(previewFactsOf)) {
      const load = (target as { loadPreviewFacts?: () => Promise<PreviewFacts> }).loadPreviewFacts;
      expect(load, target.id).toBeDefined();
      if (load === undefined) continue;
      const loaded = await load.call(target);
      const facts = fromPreviewFacts(loaded);
      const rows = loaded.blockStates.blocks['minecraft:oak_stairs'];
      expect(rows).toBeDefined();
      if (rows === undefined) continue;
      const count = rows.properties.reduce((n, [, values]) => n * values.length, 1);
      for (let index = 0; index < count; index += 1) {
        const properties: Record<string, string> = {};
        let rest = index;
        for (let i = rows.properties.length - 1; i >= 0; i -= 1) {
          const [name, values] = rows.properties[i] as readonly [string, readonly string[]];
          properties[name] = values[rest % values.length] as string;
          rest = Math.floor(rest / values.length);
        }
        const state = { name: 'minecraft:oak_stairs', properties };
        expect(stateIndex(rows, state)).toBe(index);
        // Every state's boxes fill its half block (the slab part), whatever the steps' turn.
        const boxes = facts.collision(state) ?? [];
        const y = properties.half === 'top' ? 0.75 : 0.25;
        for (const x of [0.1, 0.4, 0.6, 0.9]) {
          for (const z of [0.1, 0.4, 0.6, 0.9]) {
            const inside = boxes.some(
              (b) => b[0] <= x && x <= b[3] && b[1] <= y && y <= b[4] && b[2] <= z && z <= b[5],
            );
            expect(inside).toBe(true);
          }
        }
      }
      expect(facts.surface('minecraft:honey_block').speedFactor).toBe(0.4);
    }
  });
});
