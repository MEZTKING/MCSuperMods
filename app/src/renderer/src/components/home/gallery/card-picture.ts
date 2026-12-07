/**
 * A gallery card's still (ADR 0129 D1, D2, D5): its example's drawn still when the example has
 * pictures of its own (`textures/`), else the card's picture (`FLOW_CARDS`' `picture`, a look
 * drawn with the library's `artLookPng`: Blockloom's drawing where Blockloom draws the recipe,
 * else the recipe's placeholder pattern, ADR 0141 D8), composed the drawn-still way: scaled by a
 * whole number, centred on a tint of its own colour, at the card's device pixels, shown
 * `pixelated`. A card with no entry in `FLOW_CARDS` keeps the old way (its example's still, or
 * the flow's bundle with its default answers).
 *
 * ADR 0143 D8: a look whose recipe is a block face is drawn as a small cube (P4); a card whose
 * example's own pictures are those of a card already shown, or alike to them (P2, P3), shows its
 * look instead: a Showcase card's still (`drawnStill` records it) or another gallery card's. A
 * flow card that reuses a Showcase card's clip shows its look, as Featured shows that clip's
 * still. The looks themselves are distinct on every screen (`card-pictures-unique.test.ts`).
 *
 * The library is loaded with its first use, so Home's first paint does not carry it.
 *
 * @packageDocumentation
 */

import type { ExampleProject, Target } from '@msm/plugin-api';
import { type ArtLook, blockPictureCacheKey } from '@msm/plugin-library';
import {
  CANVAS_CODEC,
  drawnStill,
  type StillCodec,
  type StillSize,
} from '../../../showcase/drawn-still';
import type { FlowCard } from '../../../showcase/flow-clips';
import { imageDataUrl } from '../../texture-editor/png-canvas';

/** Draws a look as PNG bytes (the library's `artLookPng`: Blockloom or the placeholder). */
export type LookDrawer = (look: ArtLook) => Promise<Uint8Array>;

/** The library's drawer, loaded on first use. */
export const libraryLookDrawer: LookDrawer = async (look) => {
  const library = await import('@msm/plugin-library');
  // Blockloom's core is fetched on the first picture (B954).
  await library.loadArt();
  return library.artLookPng(look);
};

/** Which picture a card shows: its example's own pictures, or its drawn look. */
export type CardPictureSource = 'example' | 'look';

/** A drawn card still and where it came from. */
export interface CardStill {
  readonly url: string;
  readonly source: CardPictureSource;
}

/** The drawn looks, by drawer (one in the app; tests bring their own) and look. */
let looks = new WeakMap<LookDrawer, Map<string, Promise<string>>>();

/** The likeness module (ADR 0143 D8 P2 to P4), loaded with the first still. */
const likenessModule = () => import('../../../showcase/still-likeness');

/** Forgets the drawn looks (tests). */
export function clearLookStills(): void {
  looks = new WeakMap();
}

/**
 * An art look drawn as a still `size` big: scaled by a whole number, centred, a block face as a
 * cube (ADR 0143 D8 P4); cached.
 */
export function lookStill(
  look: ArtLook,
  size: StillSize,
  codec: StillCodec = CANVAS_CODEC,
  draw: LookDrawer = libraryLookDrawer,
): Promise<string> {
  // Blockloom's engine version is part of the key (ADR 0135 D5, ADR 0141 D8): a new engine
  // redraws.
  const key = `${JSON.stringify(look)}\u0000${blockPictureCacheKey()}\u0000${size.width}x${size.height}`;
  const mine = looks.get(draw) ?? new Map<string, Promise<string>>();
  looks.set(draw, mine);
  const hit = mine.get(key);
  if (hit !== undefined) return hit;
  const made = (async () => {
    const image = await codec.decode(await draw(look));
    // A look whose recipe is a block face is drawn as a cube (ADR 0143 D8 P4).
    return imageDataUrl(
      codec.encode(await (await likenessModule()).composeLook(look, image, size)),
    );
  })();
  mine.set(key, made);
  made.catch(() => {
    if (mine.get(key) === made) mine.delete(key);
  });
  return made;
}

/** What a card's still is drawn from. */
export interface CardStillInput {
  /** The card's entry in `FLOW_CARDS`, when it has one. */
  readonly flowCard: FlowCard | undefined;
  /** Its example (the flow card's, else the card's own), when the session has it. */
  readonly example: ExampleProject | undefined;
  /** The flow's bundle with its default answers, for a card without a flow card or example. */
  readonly fallback: ExampleProject | undefined;
  readonly target: Target;
  readonly size: StillSize;
  readonly codec?: StillCodec | undefined;
  readonly draw?: LookDrawer | undefined;
}

/**
 * A card's still, or `null` when there is nothing to draw it from. A flow card shows its
 * example's own pictures unless they are a Showcase card's (its clip is one) or alike to a still
 * already shown (ADR 0143 D8 P2, P3), else its look.
 */
export async function cardStill(input: CardStillInput): Promise<CardStill | null> {
  const { flowCard, example, target, size, codec } = input;
  if (flowCard !== undefined) {
    const own =
      example === undefined
        ? null
        : await (await likenessModule()).flowExampleStill(flowCard, example, target, codec, size);
    if (own !== null) return { url: own, source: 'example' };
    return { url: await lookStill(flowCard.picture, size, codec, input.draw), source: 'look' };
  }
  const shown = example ?? input.fallback;
  if (shown === undefined) return null;
  return { url: await drawnStill(shown, target, codec, size), source: 'example' };
}
