/**
 * Try it's own texture atlas (ADR 0147 D11). B1160's scaffold: `TryItCanvas` wraps the prepared
 * resources' atlas in a {@link TryItAtlas} and calls {@link TryItAtlas.tick} each frame with the
 * area's animation clock; B1171 plays animated pictures and keeps large ones whole. The stub is
 * deepslate's atlas as today: one frame, never changed.
 */

/** The atlas the blocks are drawn with. */
export class TryItAtlas {
  readonly image: ImageData;

  constructor(image: ImageData) {
    this.image = image;
  }

  /** Moves animations on to `nowMs`; true when the atlas changed and must be uploaded. */
  tick(_nowMs: number): boolean {
    return false;
  }
}
