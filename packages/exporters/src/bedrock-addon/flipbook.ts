/**
 * Java's frame animation (`<picture>.png.mcmeta`'s `animation`) to Bedrock's flipbook
 * (ADR 0155 D6, A3; B1304).
 *
 * Bedrock's flipbook at the paired version has three fields, the facts' `flipbook`: the picture's
 * path, its short name and `ticks_per_frame` (Java's `frametime`). The schemas package's
 * flipbook schema at the paired version has no `frames` and no `blend_frames`, so an animation that plays
 * its frames in an order of its own, gives a frame its own time or blends its frames goes with
 * changes: on Bedrock its frames play in the order they are drawn, each for `frametime`, without
 * blending, each named. Frames that are not square (Java's `width` and `height`) have no field
 * either: such an animation is left out and the picture stands still.
 *
 * Owner: B1304.
 */

import type { BedrockAddonFacts, Json } from '@msm/plugin-api';

/** What a flipbook entry says, or why the animation does not go. */
export interface FlipbookAnswer {
  /** The flipbook entry, when the animation goes. */
  entry?: { [key: string]: Json };
  /** The changes on the way, each a part and its words. */
  changes: readonly { part: string; words: string }[];
  /** Why it is left out, when it is. */
  leftOut?: string;
}

/** The width and height of a PNG from its header, or `undefined` when it is not one. */
export function pngSize(bytes: Uint8Array): { width: number; height: number } | undefined {
  const signature = [137, 80, 78, 71, 13, 10, 26, 10];
  if (bytes.length < 24 || signature.some((byte, i) => bytes[i] !== byte)) return undefined;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return { width: view.getUint32(16), height: view.getUint32(20) };
}

/** The `animation` object of a `.mcmeta`'s bytes, or `undefined` when it has none. */
export function animationOf(mcmeta: Uint8Array | undefined): { [key: string]: Json } | undefined {
  if (mcmeta === undefined) return undefined;
  try {
    const json = JSON.parse(new TextDecoder().decode(mcmeta)) as Json;
    if (json === null || typeof json !== 'object' || Array.isArray(json)) return undefined;
    const animation = json.animation;
    if (animation === null || typeof animation !== 'object' || Array.isArray(animation)) {
      return undefined;
    }
    return animation;
  } catch {
    return undefined;
  }
}

/** A whole number at least 1, or the fallback. */
function ticks(value: Json | undefined, fallback: number): number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 ? value : fallback;
}

/**
 * Bedrock's flipbook entry of a picture with Java's `animation`.
 *
 * @param animation - The `.mcmeta`'s `animation` object.
 * @param texture - The picture's path in the resource pack, without `.png`.
 * @param tile - The picture's short name in `terrain_texture.json`.
 * @param size - The picture's size, for the frames it holds.
 */
export function flipbookOf(
  animation: { [key: string]: Json },
  texture: string,
  tile: string,
  size: { width: number; height: number } | undefined,
  facts: BedrockAddonFacts,
): FlipbookAnswer {
  const fields = facts.textures.flipbook;
  const width = animation.width;
  const height = animation.height;
  const frameSide = size?.width;
  if (
    (typeof width === 'number' && width !== frameSide) ||
    (typeof height === 'number' && height !== frameSide)
  ) {
    return {
      changes: [],
      leftOut: 'Bedrock flipbooks take square frames only, so the picture stands still.',
    };
  }
  const frametime = ticks(animation.frametime, 1);
  const changes: { part: string; words: string }[] = [];
  const count = size !== undefined && size.width > 0 ? Math.floor(size.height / size.width) : 0;
  if (Array.isArray(animation.frames)) {
    const order = animation.frames.map((frame) =>
      typeof frame === 'number'
        ? { index: frame, time: undefined }
        : frame !== null && typeof frame === 'object' && !Array.isArray(frame)
          ? { index: frame.index, time: frame.time }
          : { index: undefined, time: undefined },
    );
    const inOrder = order.length === count && order.every((frame, i) => frame.index === i);
    if (!inOrder) {
      changes.push({
        part: 'its frame order',
        words: 'Bedrock plays a flipbook in the order its frames are drawn.',
      });
    }
    if (order.some((frame) => frame.time !== undefined && frame.time !== frametime)) {
      changes.push({
        part: 'its frame times',
        words: `Bedrock gives every frame the same time, ${frametime} ${frametime === 1 ? 'tick' : 'ticks'}.`,
      });
    }
  }
  if (animation.interpolate === true) {
    changes.push({
      part: 'its blended frames',
      words: 'Bedrock flipbooks do not blend one frame into the next.',
    });
  }
  return {
    entry: {
      [fields.texture]: texture,
      [fields.tile]: tile,
      [fields.ticksPerFrame]: frametime,
    },
    changes,
  };
}
