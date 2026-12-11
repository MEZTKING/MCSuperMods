/**
 * A clip's ground is the same whether or not the target's measured preview facts were in when it
 * was laid (B1243): a clip started before they arrived used to start over with other states (its
 * grass `minecraft:grass_block` the first time, `minecraft:grass_block[snowy=false]` after).
 */

import type { PreviewFacts, Target } from '@msm/plugin-api';
import { stateKey } from '@msm/sim';
import { afterEach, describe, expect, it } from 'vitest';
import type { PlayableClip } from '../../../src/renderer/src/showcase/clip';
import { ClipPlayer } from '../../../src/renderer/src/showcase/clip-player';
import { SHOWCASE_CLIPS } from '../../../src/renderer/src/showcase/scripts';
import { previewFactsOf } from '../../../src/renderer/src/tryit/session-source';
import { filesOf, TARGETS } from './showcase-fixture';

const woodSet = SHOWCASE_CLIPS[0] as PlayableClip;
const players: ClipPlayer[] = [];

afterEach(() => {
  for (const player of players.splice(0)) player.dispose();
});

/** Every block of the clip's area with its full state, in a fixed order. */
function allStates(player: ClipPlayer): string[] {
  const out: string[] = [];
  for (const { pos, state } of player.area.source.world.blocks()) {
    out.push(`${pos.x},${pos.y},${pos.z} ${stateKey(state)}`);
  }
  return out;
}

/** `target` as a fresh object whose facts arrive only when the test says so. */
function lateTarget(target: Target): { target: Target; arrive: () => Promise<void> } {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const real = target.loadPreviewFacts;
  if (typeof real !== 'function') throw new Error('the target has no preview facts');
  const late = Object.create(target) as Target;
  Object.defineProperty(late, 'loadPreviewFacts', {
    value: (): Promise<PreviewFacts> => gate.then(() => real.call(target)),
  });
  return {
    target: late,
    arrive: async () => {
      release();
      await previewFactsOf(late);
      await Promise.resolve();
    },
  };
}

/** Plays the clip to its end and one tick more, so it starts over from its setup. */
function startOver(player: ClipPlayer): void {
  player.playToEnd();
  player.stepTick();
  expect(player.loops).toBe(1);
}

describe('a clip and the preview facts (B1243)', () => {
  it('started before the facts arrive, it starts over with the same blocks', async () => {
    const real = TARGETS[0] as Target;
    const example = await filesOf(woodSet.exampleId, real);
    const { target, arrive } = lateTarget(real);
    const player = new ClipPlayer({ clip: woodSet, example: { ...example, target } });
    players.push(player);
    await arrive();
    const first = allStates(player);
    expect(first).toContain('10,8,10 minecraft:grass_block[snowy=false]');
    startOver(player);
    expect(allStates(player)).toEqual(first);
  });

  it('with the facts loaded first, the first frame already has them', async () => {
    const target = TARGETS[0] as Target;
    const example = await filesOf(woodSet.exampleId, target);
    await previewFactsOf(target);
    const player = new ClipPlayer({ clip: woodSet, example });
    players.push(player);
    const first = allStates(player);
    expect(first).toContain('10,8,10 minecraft:grass_block[snowy=false]');
    startOver(player);
    expect(allStates(player)).toEqual(first);
  });
});
