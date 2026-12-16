/**
 * B1161: a Try it area with each built-in target's measured preview facts (B1158), for the tests
 * of real shapes, surfaces and movement through the real player path (`LocalWorldSource.act`
 * and `tick`).
 */
import type { PreviewFacts, RedstoneFacts, Target } from '@msm/plugin-api';
import { type BlockPos, type BlockState, LocalWorldSource } from '../../src/index.js';
import { FAKE_TARGET } from '../blocks/helpers.js';
import { evFiles } from '../events/helpers.js';
import { previewFactsOf, targetsWith } from '../targets-with.js';

/** One built-in target with its measured facts. */
export interface TargetWithFacts {
  readonly id: string;
  readonly redstone: RedstoneFacts;
  readonly facts: PreviewFacts;
}

let loaded: Promise<readonly TargetWithFacts[]> | undefined;

/** The built-in targets with preview facts and their facts, loaded once for the test file. */
export function targetsWithFacts(): Promise<readonly TargetWithFacts[]> {
  loaded ??= (async () => {
    const out: TargetWithFacts[] = [];
    // B1375c: the targets with preview facts (an older target leaves them out, ADR 0158 D9).
    for (const target of await targetsWith(previewFactsOf)) {
      const load = (target as Target & { loadPreviewFacts?: () => Promise<PreviewFacts> })
        .loadPreviewFacts;
      if (load === undefined) continue;
      out.push({
        id: target.id,
        redstone: target.redstone as RedstoneFacts,
        facts: await load.call(target),
      });
    }
    return out;
  })();
  return loaded;
}

/** An empty area (the floor at y 0) with the target's facts, the player at `start`. */
export function factsArea(
  target: TargetWithFacts,
  start: { x: number; y: number; z: number } = { x: 4.5, y: 0, z: 4.5 },
): LocalWorldSource {
  const area = new LocalWorldSource({
    files: evFiles({}),
    target: { ...FAKE_TARGET, redstone: target.redstone } as never,
    seed: 3,
    logLimit: 100_000,
    start,
  });
  area.setStateFacts(target.facts);
  return area;
}

/** A vanilla state with the properties given (the rest the game's defaults, by the facts). */
export const vanilla = (id: string, properties: Record<string, string> = {}): BlockState => ({
  name: `minecraft:${id}`,
  properties,
});

export const at = (x: number, y: number, z: number): BlockPos => ({ x, y, z });

/** Yaw looking east (+x). */
export const EAST = -90;

/** One tick of walking input. */
export function walk(
  area: LocalWorldSource,
  input: {
    forward?: number;
    jump?: boolean;
    sneak?: boolean;
    yaw?: number;
  } = {},
): void {
  area.act({
    type: 'move',
    forward: input.forward ?? 0,
    strafe: 0,
    jump: input.jump ?? false,
    sneak: input.sneak ?? false,
    toggleFly: false,
    yaw: input.yaw ?? EAST,
    pitch: 0,
  });
}

/** Ticks the area `n` times. */
export function ticks(area: LocalWorldSource, n: number): void {
  for (let i = 0; i < n; i += 1) area.tick();
}

/** Fills a floor of one block over x and z from 0 to `size` - 1 at height `y`. */
export function floorOf(area: LocalWorldSource, state: BlockState, y = 0, size = 48): void {
  for (let x = 0; x < size; x += 1) {
    for (let z = 0; z < 10; z += 1) area.world.set(at(x, y, z), state);
  }
}
