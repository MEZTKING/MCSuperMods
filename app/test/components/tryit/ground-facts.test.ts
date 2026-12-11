/**
 * A ground is the same whether or not the target's measured preview facts are in (B1243): the
 * facts load lazily (`Target.loadPreviewFacts`), and a ground laid before they arrive used to keep
 * the states the catalogue gave without them (`minecraft:grass_block`), while the same ground laid
 * again afterwards ("Clear the area", a ground switch) took the facts' properties
 * (`minecraft:grass_block[snowy=false]`).
 */

import type { PreviewFacts, Target } from '@msm/plugin-api';
import { flatGround, GroundBuilder, stateKey } from '@msm/sim';
import { describe, expect, it } from 'vitest';
import {
  previewFactsOf,
  TryItArea,
  toSimFiles,
} from '../../../src/renderer/src/tryit/session-source';
import { demoOutputs, TARGET } from './tryit-fixture';

/** The target as a fresh object whose facts arrive only when the test says so. */
function lateTarget(): { target: Target; arrive: () => Promise<void> } {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const real = TARGET.loadPreviewFacts;
  if (typeof real !== 'function') throw new Error('the target has no preview facts');
  const target = Object.create(TARGET) as Target;
  Object.defineProperty(target, 'loadPreviewFacts', {
    value: (): Promise<PreviewFacts> => gate.then(() => real.call(TARGET)),
  });
  return {
    target,
    arrive: async () => {
      release();
      await previewFactsOf(target);
      // The area takes them in the promise's next turn.
      await Promise.resolve();
    },
  };
}

/** Every block of the area with its full state, in a fixed order. */
function allStates(area: TryItArea): string[] {
  const out: string[] = [];
  for (const { pos, state } of area.source.world.blocks()) {
    out.push(`${pos.x},${pos.y},${pos.z} ${stateKey(state)}`);
  }
  return out;
}

/** A small ground of states whose properties only the facts know in a test (no jar here). */
function propertyGround() {
  const ground = new GroundBuilder();
  for (let z = 0; z < 8; z += 1) {
    for (let x = 0; x < 8; x += 1) ground.set(x, 0, z, 'minecraft:grass_block[snowy=false]');
  }
  ground.set(2, 1, 2, 'minecraft:oak_log[axis=x]');
  ground.set(3, 1, 2, 'minecraft:oak_log[axis=z]');
  ground.set(4, 1, 2, 'minecraft:oak_stairs[facing=east,half=top,waterlogged=true]');
  return ground.build();
}

const area = (target: Target) =>
  new TryItArea({ files: toSimFiles(demoOutputs()), target, vanillaData: null });

describe('a ground and the preview facts (B1243)', () => {
  it('laid before the facts arrive, it reads as the same ground laid after them', async () => {
    const { target, arrive } = lateTarget();
    const tryIt = area(target);
    tryIt.clock.pause();
    tryIt.loadGround('flat', flatGround(), 'Flat world');
    await arrive();
    const first = allStates(tryIt);
    expect(first).toContain('0,3,0 minecraft:grass_block[snowy=false]');
    // "Clear the area" lays the ground again, now with the facts.
    tryIt.clear();
    expect(allStates(tryIt)).toEqual(first);
    tryIt.loadGround('flat', flatGround(), 'Flat world');
    expect(allStates(tryIt)).toEqual(first);
    tryIt.dispose();
  });

  it('keeps the properties the ground gave, not only the defaults', async () => {
    const { target, arrive } = lateTarget();
    const tryIt = area(target);
    tryIt.clock.pause();
    tryIt.loadGround('world', propertyGround(), 'A few blocks');
    await arrive();
    const first = allStates(tryIt);
    expect(first).toContain('2,1,2 minecraft:oak_log[axis=x]');
    expect(first).toContain('3,1,2 minecraft:oak_log[axis=z]');
    expect(first.find((line) => line.startsWith('4,1,2 '))).toContain('waterlogged=true');
    tryIt.clear();
    expect(allStates(tryIt)).toEqual(first);
    tryIt.dispose();
  });

  it('re-reads a block placed before the facts arrived, keeping what it can', async () => {
    const { target, arrive } = lateTarget();
    const tryIt = area(target);
    tryIt.clock.pause();
    tryIt.loadGround('flat', flatGround(), 'Flat world');
    tryIt.source.world.set({ x: 5, y: 4, z: 5 }, { name: 'minecraft:grass_block', properties: {} });
    await arrive();
    expect(
      stateKey(tryIt.source.world.get({ x: 5, y: 4, z: 5 }) ?? { name: '', properties: {} }),
    ).toBe('minecraft:grass_block[snowy=false]');
    tryIt.dispose();
  });

  it('with the facts loaded first, the first ground already has them', async () => {
    await previewFactsOf(TARGET);
    const tryIt = area(TARGET);
    tryIt.clock.pause();
    tryIt.loadGround('flat', flatGround(), 'Flat world');
    // Read at once: nothing waits for a later turn.
    const first = allStates(tryIt);
    expect(first).toContain('0,3,0 minecraft:grass_block[snowy=false]');
    tryIt.clear();
    expect(allStates(tryIt)).toEqual(first);
    tryIt.dispose();
  });
});
