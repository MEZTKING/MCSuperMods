/**
 * The one card look of Home's gallery (ADR 0129 D5, the user's layout A "Store rows"), shared by
 * the gallery's cards and the Showcase's cards in their store look, so every card on Home has the
 * same picture ratio (16:10), tag, title, sentence, actions, hover and focus.
 *
 * @packageDocumentation
 */

/**
 * The card's size in CSS pixels: 242 wide (the rows' columns: the 240 by 150 picture box and the
 * 1-pixel border; whole pixels, so a picture is drawn at exact device pixels, where the old
 * `15.125rem` of the app's 14-pixel root was 211.75) and {@link STORE_CARD_HEIGHT} high (the
 * picture box, the words and the actions, as laid out). The More ideas row places its cards by
 * these (`ideas/idea-seeds.ts`); `home-gallery-path` holds both to the gallery's own cards.
 */
export const STORE_CARD_WIDTH = 242;
// The border, the picture box, the words and the actions in the app's 14-pixel rem (their line
// heights are set by the classes, not the font), as `home-gallery-path` measures it: 302.5 since
// the card anatomy of ADR 0143 D5 (B1055: a two-line `text-lg` title, a `text-sm` sentence, no
// kicker; measured on a gallery card of the built app under xvfb; 286.75 after B1052's type
// scale, 272.25 before).
export const STORE_CARD_HEIGHT = 302.5;
/** The gap between cards (`gap-[12px]` in the rows and grids). */
export const STORE_CARD_GAP = 12;

/** The card's frame. */
export const storeCardClass =
  'group/card flex min-w-0 flex-col overflow-hidden rounded-card border border-border bg-panel ' +
  'transition-[border-color,transform] duration-150 hover:-translate-y-0.5 hover:border-accent ' +
  'focus-within:border-accent motion-reduce:transition-none motion-reduce:hover:translate-y-0';

/** The picture's box: 16:10, no border radius of its own (the card clips it). */
export const storePictureClass = 'relative block aspect-[16/10] w-full overflow-hidden bg-bg';

/** The words and actions under the picture (12 pixels round them, ADR 0143 D10). */
export const storeBodyClass = 'flex flex-1 flex-col gap-1 p-3';

/**
 * The kicker above the title, in sentence case (ADR 0143 D3, D5): the card's own group, only
 * where cards of several groups share one heading (Featured and its Show all).
 */
export const storeTagClass = 'font-semibold text-muted text-xs';

/**
 * The title (ADR 0143 D5): `text-lg`, up to two lines and never cut; the two lines' space is kept
 * so every card has one height (More ideas places its cards by {@link STORE_CARD_HEIGHT}).
 */
export const storeTitleClass = 'line-clamp-2 min-h-[2lh] break-words font-semibold text-lg';

/**
 * The sentence (ADR 0143 D5, D23): `text-sm`, two lines kept so cards in a row line up; the
 * sentences are written to fit (`card-sentences.test.ts`).
 */
export const storeSentenceClass = 'line-clamp-2 min-h-[2lh] text-muted text-sm';

/**
 * The actions row: one primary and at most one secondary, at the bottom (ADR 0143 D7). It never
 * wraps, since a second line would make the card taller than {@link STORE_CARD_HEIGHT} (More ideas
 * places its cards by it): with a wider system font the primary keeps its size and the secondary
 * shrinks, its words cut with an ellipsis in a `truncate` span that carries a `title`.
 */
export const storeActionsClass =
  'mt-auto flex min-w-0 gap-2 pt-3 [&>*:first-child]:shrink-0 [&>*]:min-w-0';

/**
 * The primary action (**Make this**) and the secondary one (**See the example**): the app's own
 * (`components/ui/Button.tsx`, ADR 0143 D7), kept under these names for the cards.
 */
export { primaryButtonClass, secondaryButtonClass } from '../../ui/Button';

/**
 * A grid of cards that fills its box (the Game and map Studio's catalogue). Home's rows and Show
 * all use the whole-card grid instead (`components/ui/CardGrid.tsx`, ADR 0143 D2).
 */
export const gridClass =
  'm-0 grid list-none grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-[12px] p-0';

/** A row's or a section's heading on Home (ADR 0143 D3: `text-xl`). */
export const rowHeadingClass = 'font-semibold text-xl';

/** The count beside a row's heading. */
export const rowCountClass = 'ml-2 font-normal text-muted text-sm';

/** The picture of a card, drawn pixel for pixel. */
export const pixelImageClass = 'block size-full object-cover [image-rendering:pixelated]';
