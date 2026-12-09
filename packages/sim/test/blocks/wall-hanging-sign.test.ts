/**
 * A wall hanging sign faces along the wall, away from where the player looks across it, as the
 * game records it (B1179; `sim-parity`'s `hanging_sign_under_a_block_and_on_a_wall`).
 */
import { describe, expect, it } from 'vitest';
import { wallHangingFacing } from '../../src/blocks/types2/placement.js';

describe('wallHangingFacing', () => {
  it('turns the look across an east face round', () => {
    // Yaw 180 looks north, 0 south.
    expect(wallHangingFacing('east', 180)).toBe('south');
    expect(wallHangingFacing('east', 0)).toBe('north');
  });

  it('turns the look across a north face round', () => {
    // Yaw 90 looks west, 270 east.
    expect(wallHangingFacing('north', 90)).toBe('east');
    expect(wallHangingFacing('north', 270)).toBe('west');
  });

  it('takes the look off the face axis when the player looks mostly along it', () => {
    // Looking east-north-east at an east face: the across part is north.
    expect(wallHangingFacing('east', 250)).toBe('south');
  });
});
