/**
 * Portals take you there (ADR 0147 D9, A8). B1160's scaffold: the source calls
 * {@link PortalTravel.tick} once a tick with the player, and hands a travel the engine asks for to
 * the view through `LocalWorldSource.onTravel` (the view makes the destination's land, as My world
 * generation does). B1169 fills it; until then standing in a portal takes you nowhere, as today.
 */
import type { Vec3 } from '../types.js';

/** Where a portal takes the player. */
export interface TravelRequest {
  /** The destination dimension's id. */
  readonly dimension: string;
  /** Where in that dimension, in world blocks (the position scaled, A8). */
  readonly centre: Vec3;
  /** `portal` builds an exit portal, `surface` puts the player on the surface. */
  readonly arrival: 'portal' | 'surface';
  /** The portal block travelled through. */
  readonly portal: string;
}

/** What portal travel sees of the player in one tick. */
export interface TravelInput {
  /** The current tick. */
  readonly now: number;
  /** Where the player's feet are. */
  readonly position: Vec3;
  /** The portal block the player stands in, if any. */
  readonly inPortal: string | undefined;
}

/** Portal travel. */
export class PortalTravel {
  /** One tick; returns a travel to make now, or `undefined` (always in the stub). */
  tick(_input: TravelInput): TravelRequest | undefined {
    return undefined;
  }

  /** Forgets the time stood in a portal. */
  clear(): void {}
}
