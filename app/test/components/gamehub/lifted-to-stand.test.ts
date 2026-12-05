/**
 * The team fields' places lifted for the test area (B884, B890): the room kept below the lowest
 * place is the round runner's own `ROOM_BELOW`, not a copy of it.
 */
import { describe, expect, it } from 'vitest';
import { liftedToStand } from '../../../src/renderer/src/gamehub/rounds/capture-the-flag';
import { ROOM_BELOW } from '../../../src/renderer/src/gamehub/rounds/run';

describe('liftedToStand (B890)', () => {
  it("lifts every place to the lowest one plus the runner's room below", () => {
    expect(ROOM_BELOW).toBe(12);
    expect(
      liftedToStand([
        [0, 64, 0],
        [10, 70, 4],
        [20, 90, 8],
      ]),
    ).toEqual([
      [0, 64 + ROOM_BELOW, 0],
      [10, 64 + ROOM_BELOW, 4],
      [20, 90, 8],
    ]);
    expect(liftedToStand([])).toEqual([]);
  });
});
