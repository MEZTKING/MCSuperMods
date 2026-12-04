/**
 * The one problem a part of batch 2 reports while its brief has not made it work yet (ADR 0132;
 * B741): the mechanics, the two wins, the lobby's new fields and `msm:story`. Code
 * `games.not-ready` (info): the part is kept, lowers to nothing and does nothing in the game.
 */
import type { Problem, ResourceLocation } from '@msm/plugin-api';

/** The code of {@link notReady}. */
export const NOT_READY_CODE = 'games.not-ready';

/**
 * The info problem "This part is not ready yet" for `elementId` at `path`, naming the part.
 *
 * @param elementId The element the part belongs to.
 * @param path The RFC 6901 pointer of the part in the element's data.
 * @param part The part's name in plain words, such as "Start spots".
 */
export function notReady(
  elementId: ResourceLocation,
  path: string | undefined,
  part: string,
): Problem {
  return {
    severity: 'info',
    code: NOT_READY_CODE,
    elementId,
    ...(path === undefined ? {} : { path }),
    message: `This part is not ready yet: ${part} does nothing in this version.`,
  };
}
