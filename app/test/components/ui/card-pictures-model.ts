/**
 * The card pictures of ADR 0143 D8 (B1053), shared by `card-pictures-unique.test.ts` and
 * `tools/card-sheet` (the contact sheet): the screens whose cards carry pictures, every card's
 * still drawn through the app's own code (`card-picture.ts`, `drawn-still.ts`) in Node, and the
 * checks of P2, P3 and P5.
 *
 * - **Home**: the first five Featured cards (the Showcase's drawn stills), Learn's two (icons, no
 *   still), then every gallery group (`galleryGroups`) with the cards' stills by `cardStill`.
 * - **Catalogue**: the Game and map Studio's game types, then **More to start from**
 *   (`buildCatalogue`, pictures from `FLOW_CARDS`, drawn by `lookStill`).
 * - **New project**: every starter under its category (`STARTER_GROUPS`' order), by `cardStill`.
 * - **Creator**: every Creator flow under its group (`CREATOR_GROUPS`), its look by `lookStill`.
 * - **Home with a mod**: every Make tile under its group (`TILE_GROUPS`), the look of its first
 *   flow (ADR 0143 D25); the tool-like tiles keep their icon.
 *
 * The checks:
 *
 * - **P2** no two cards on a screen share a lead slot with the same colours; no two cards in one
 *   row (every run of `ROW_SPAN` cards of a row group) share a lead slot at all; no two stills
 *   on a screen are byte-identical.
 * - **P3** two stills on a screen differ in at least {@link P3_PIXEL_SHARE} of their pixels (a
 *   pixel differs when its OKLab distance is at least {@link PIXEL_DIFFERS}), or by a mean OKLab
 *   difference of at least {@link P3_MEAN}.
 * - **P5** every look's lead slot is one Blockloom draws (`drawn` of the recipe table).
 *
 * The library's values come from the caller ({@link ScreensInput}), so the file runs under
 * Vitest and under Node's module hooks (`tools/shared/workspace-hooks.ts`) alike.
 */

import type { ExampleProject, ProjectStarter, Target } from '@msm/plugin-api';
import type { ArtLook, ArtRecipeId } from '@msm/plugin-library';
import { CREATOR_GROUPS } from '../../../src/renderer/src/components/creator/creator-model';
import {
  type CardStill,
  cardStill,
  type LookDrawer,
  lookStill,
} from '../../../src/renderer/src/components/home/gallery/card-picture';
import { exampleForStarter } from '../../../src/renderer/src/components/home/gallery/flow-examples';
import {
  galleryGroups,
  starterAsExample,
} from '../../../src/renderer/src/components/home/gallery/gallery-model';
import { MAKE_TILES, TILE_GROUPS } from '../../../src/renderer/src/components/home/tiles';
import type { RgbaImage } from '../../../src/renderer/src/components/texture-editor/pixels';
import { buildCatalogue } from '../../../src/renderer/src/gamehub/catalogue-model';
import { decodePng } from '../../../src/renderer/src/liveviews/looks/font/png';
import {
  clearDrawnStills,
  drawnStill,
  ownStill,
  type StillCodec,
  type StillSize,
} from '../../../src/renderer/src/showcase/drawn-still';
import { FLOW_CARDS } from '../../../src/renderer/src/showcase/flow-clips';
import { SHOWCASES } from '../../../src/renderer/src/showcase/showcases';
import { clearShownStills, oklab } from '../../../src/renderer/src/showcase/still-likeness';
import { encodeRgbaPng } from '../../../src/renderer/src/tryit/render/fallback-colours';

/** A card picture's size on every screen (ADR 0143 D5): 240 by 150. */
export const CARD_STILL: StillSize = Object.freeze({ width: 240, height: 150 });

/** The screens, in the sheet's order. */
export const SCREEN_IDS = ['home', 'catalogue', 'new-project', 'creator', 'home-with-mod'] as const;
export type ScreenId = (typeof SCREEN_IDS)[number];

/** Each screen's name on the sheet. */
export const SCREEN_TITLES: Readonly<Record<ScreenId, string>> = {
  home: 'Home',
  catalogue: 'Catalogue',
  'new-project': 'New project',
  creator: 'Creator flows',
  'home-with-mod': 'Home with a mod',
};

/**
 * How many cards one row of a screen's grid holds at most: Home's rows and the Catalogue's grid
 * up to ten (ADR 0143 D1), New project's and the Creator's grids four (a large dialog,
 * `cardsIn(1200)`), Home with a mod's tiles ten. "No two cards in one row share a lead slot" is
 * checked over every run of this many cards in a row group, so it holds at any window width.
 */
export const ROW_SPAN: Readonly<Record<ScreenId, number>> = {
  home: 10,
  catalogue: 10,
  'new-project': 4,
  creator: 4,
  'home-with-mod': 10,
};

/** Where a card's picture comes from. */
export type CardSource =
  /** A Featured card: the Showcase's drawn still of its example. */
  | { readonly type: 'featured'; readonly example: ExampleProject }
  /** A gallery or New project card: `cardStill` (its example's pictures, else its look). */
  | {
      readonly type: 'card';
      readonly flowId: string;
      readonly example: ExampleProject | undefined;
      readonly fallback: ExampleProject | undefined;
    }
  /** A card that shows a look (the Catalogue, the Creator, Home with a mod's tiles). */
  | { readonly type: 'look'; readonly look: ArtLook }
  /** A card with an icon and no picture (Learn, the tool-like tiles). */
  | { readonly type: 'icon' };

/** One card on a screen. */
export interface ScreenCard {
  readonly id: string;
  readonly label: string;
  readonly source: CardSource;
}

/** One row group of a screen (a gallery group, a category, a tile group). */
export interface ScreenRow {
  readonly title: string;
  readonly cards: readonly ScreenCard[];
}

/** One screen. */
export interface Screen {
  readonly id: ScreenId;
  readonly rows: readonly ScreenRow[];
}

/** What the screens are made from: the session library and a target. */
export interface ScreensInput {
  readonly starters: readonly ProjectStarter[];
  readonly examples: readonly ExampleProject[];
  readonly target: Target;
}

/** New project's groups, in its order (`NewProjectDialog.tsx`' `STARTER_GROUPS`). */
const STARTER_GROUPS: readonly { category: ProjectStarter['category']; title: string }[] = [
  { category: 'blank', title: 'Blank' },
  { category: 'pack', title: 'Packs' },
  { category: 'content', title: 'Themed content' },
];

/** The first five Featured cards (ADR 0143 D6's thumbnails; the Showcase's order). */
export const FEATURED_SHOWN = 5;

/** The starters, first id wins, as the session's library gives them. */
function uniqueStarters(starters: readonly ProjectStarter[]): ProjectStarter[] {
  const seen = new Set<string>();
  return starters.filter((starter) => {
    if (seen.has(starter.id)) return false;
    seen.add(starter.id);
    return true;
  });
}

/** A gallery or New project card's source. */
function cardSource(
  starter: ProjectStarter | undefined,
  starterId: string,
  exampleId: string | undefined,
  examples: ReadonlyMap<string, ExampleProject>,
): CardSource {
  const flowCard = FLOW_CARDS[starterId];
  const id = flowCard?.exampleId ?? exampleId;
  return {
    type: 'card',
    flowId: starterId,
    example: id === undefined || id === null ? undefined : examples.get(id),
    fallback: starter === undefined ? undefined : starterAsExample(starter),
  };
}

/** The look of a flow or starter, or an icon where `FLOW_CARDS` has none. */
function lookSource(starterId: string | undefined): CardSource {
  const look = starterId === undefined ? undefined : FLOW_CARDS[starterId]?.picture;
  return look === undefined ? { type: 'icon' } : { type: 'look', look };
}

/** Every screen of ADR 0143 D8's P2, with its rows and cards. */
export function screens(input: ScreensInput): Screen[] {
  const starters = uniqueStarters(input.starters);
  const byId = new Map(starters.map((starter) => [starter.id, starter]));
  const examples = new Map(input.examples.map((example) => [example.id, example]));
  const out: Screen[] = [];

  // Home.
  const featured: ScreenCard[] = [];
  for (const clip of SHOWCASES.slice(0, FEATURED_SHOWN)) {
    const example = examples.get(clip.exampleId);
    if (example !== undefined) {
      featured.push({
        id: `featured-${clip.id}`,
        label: clip.title,
        source: { type: 'featured', example },
      });
    }
  }
  const home: ScreenRow[] = [
    { title: 'Featured', cards: featured },
    {
      title: 'Learn',
      cards: [
        { id: 'learn-showroom', label: 'Redstone showroom', source: { type: 'icon' } },
        { id: 'learn-first-mod', label: 'Your first mod', source: { type: 'icon' } },
      ],
    },
  ];
  for (const group of galleryGroups({
    starters,
    examples: input.examples,
    target: input.target,
    exampleFor: exampleForStarter,
  })) {
    home.push({
      title: group.title,
      cards: group.cards.map((card) => ({
        id: card.id,
        label: card.title,
        source: cardSource(byId.get(card.starterId), card.starterId, card.exampleId, examples),
      })),
    });
  }
  out.push({ id: 'home', rows: home });

  // The Catalogue.
  const catalogue = buildCatalogue({
    starters,
    examples: input.examples,
    target: input.target,
    exampleFor: exampleForStarter,
    pictureFor: (starterId) => FLOW_CARDS[starterId]?.picture,
  });
  const catalogueCard = (card: (typeof catalogue.types)[number]): ScreenCard => ({
    id: `catalogue-${card.id}`,
    label: card.title,
    source: { type: 'look', look: card.picture },
  });
  out.push({
    id: 'catalogue',
    rows: [
      { title: 'Game types', cards: catalogue.types.map(catalogueCard) },
      { title: 'More to start from', cards: catalogue.more.map(catalogueCard) },
    ],
  });

  // New project.
  out.push({
    id: 'new-project',
    rows: STARTER_GROUPS.map(({ category, title }) => ({
      title,
      cards: starters
        .filter((starter) => starter.category === category)
        .map((starter) => ({
          id: `starter-${starter.id}`,
          label: starter.title,
          source: cardSource(
            starter,
            starter.id,
            exampleForStarter(starter.id, input.examples),
            examples,
          ),
        })),
    })).filter((row) => row.cards.length > 0),
  });

  // The Creator's flow picker.
  out.push({
    id: 'creator',
    rows: CREATOR_GROUPS.map(({ group, title }) => ({
      title,
      cards: starters
        .filter((starter) => starter.creator?.group === group)
        .map((starter) => ({
          id: `flow-${starter.id}`,
          label: starter.title,
          source: lookSource(starter.id),
        })),
    })).filter((row) => row.cards.length > 0),
  });

  // Home with a mod: the Make tiles.
  out.push({
    id: 'home-with-mod',
    rows: TILE_GROUPS.map(({ id, title }) => ({
      title,
      cards: MAKE_TILES.filter((tile) => tile.group === id).map((tile) => ({
        id: `tile-${tile.id}`,
        label: tile.label,
        source:
          tile.action.type === 'flows'
            ? lookSource(tile.action.flowIds[0] ?? tile.action.starterIds?.[0])
            : ({ type: 'icon' } as const),
      })),
    })).filter((row) => row.cards.length > 0),
  });
  return out;
}

/** What a card's lead slot is, for P2: a look's recipe and colours, or an example's picture. */
export interface CardLead {
  /** `look:<recipe>` or `example:<the still's hash>`. */
  readonly slot: string;
  /** The slot with its colours (`look:<recipe>:<colour>:<accent>`), or the slot again. */
  readonly withColours: string;
  /** The look, when the picture is one. */
  readonly look?: ArtLook;
}

/** One picture a card shows or may show, drawn. */
export interface CardPicture {
  readonly image: RgbaImage;
  readonly lab: Float32Array;
  readonly lead: CardLead;
  /** Where it comes from: the card's example's own pictures, or its look. */
  readonly source: CardStill['source'];
}

/** A card's drawn still, its lead, and every picture it may show at run time. */
export interface DrawnCard extends CardPicture {
  readonly card: ScreenCard;
  /**
   * The pictures the card may show, whichever cards are drawn first (`cardStill`'s run-time
   * fallback): its look, and its example's own pictures when it has some; the shown one is
   * among them.
   */
  readonly candidates: readonly CardPicture[];
}

/** How the stills are drawn in Node: a codec, the target, and optionally the look drawer. */
export interface DrawDeps {
  readonly target: Target;
  readonly codec: StillCodec;
  /** Decodes a still's `data:` URL into pixels. */
  readonly decodeUrl: (url: string) => RgbaImage;
  readonly draw?: LookDrawer;
}

const hex = (rgb: readonly number[] | undefined): string =>
  rgb === undefined ? '-' : rgb.map((one) => one.toString(16).padStart(2, '0')).join('');

/** The lead of a look. */
export function lookLead(look: ArtLook): CardLead {
  return {
    slot: `look:${look.recipe}`,
    withColours: `look:${look.recipe}:${hex(look.colour)}:${hex(look.accent)}`,
    look,
  };
}

/** A short, stable hash of bytes (FNV-1a), for an example picture's lead. */
function hashOf(bytes: Uint8Array | Uint8ClampedArray): string {
  let h = 0x811c9dc5;
  for (const byte of bytes) h = Math.imul(h ^ byte, 0x01000193) >>> 0;
  return h.toString(16).padStart(8, '0');
}

/** The lead of an example still: the hash of the still's pixels stands in for its pictures. */
function exampleLead(image: RgbaImage): CardLead {
  const slot = `example:${hashOf(image.data)}`;
  return { slot, withColours: slot };
}

function picture(image: RgbaImage, lead: CardLead, source: CardStill['source']): CardPicture {
  return { image, lab: labOf(image), lead, source };
}

/**
 * Draws every card of `screen` in order, one after the other (so `cardStill`'s run-time P2 and P3
 * fallback sees the cards in the screen's order), from a clean record of what is shown; icon
 * cards are left out.
 */
export async function drawScreen(screen: Screen, deps: DrawDeps): Promise<DrawnCard[][]> {
  clearDrawnStills();
  clearShownStills();
  const rows: DrawnCard[][] = [];
  for (const row of screen.rows) {
    const drawn: DrawnCard[] = [];
    for (const card of row.cards) {
      const one = await drawCard(card, deps);
      if (one !== null) drawn.push(one);
    }
    rows.push(drawn);
  }
  return rows;
}

/** Whether a flow card reuses a Showcase card's clip, so it always shows its look. */
function showsShowcaseClip(flowId: string): boolean {
  const clip = FLOW_CARDS[flowId]?.clip ?? null;
  return clip !== null && !clip.id.startsWith('flow-');
}

/** Draws one card's still and its other candidates, or `null` for an icon card. */
export async function drawCard(card: ScreenCard, deps: DrawDeps): Promise<DrawnCard | null> {
  const { source } = card;
  if (source.type === 'icon') return null;
  if (source.type === 'look') {
    const image = deps.decodeUrl(await lookStill(source.look, CARD_STILL, deps.codec, deps.draw));
    const one = picture(image, lookLead(source.look), 'look');
    return { ...one, card, candidates: [one] };
  }
  if (source.type === 'featured') {
    const image = deps.decodeUrl(
      await drawnStill(source.example, deps.target, deps.codec, CARD_STILL),
    );
    const one = picture(image, exampleLead(image), 'example');
    return { ...one, card, candidates: [one] };
  }
  const flowCard = FLOW_CARDS[source.flowId];
  const made = await cardStill({
    flowCard,
    example: source.example,
    fallback: source.fallback,
    target: deps.target,
    size: CARD_STILL,
    codec: deps.codec,
    draw: deps.draw,
  });
  if (made === null) return null;
  const image = deps.decodeUrl(made.url);
  const look = flowCard?.picture;
  const shown = picture(
    image,
    made.source === 'look' && look !== undefined ? lookLead(look) : exampleLead(image),
    made.source,
  );
  const candidates: CardPicture[] = [shown];
  if (flowCard !== undefined && look !== undefined) {
    if (made.source === 'example') {
      const other = deps.decodeUrl(await lookStill(look, CARD_STILL, deps.codec, deps.draw));
      candidates.push(picture(other, lookLead(look), 'look'));
    } else if (source.example !== undefined && !showsShowcaseClip(source.flowId)) {
      const own = await ownStill(source.example, deps.target, deps.codec, CARD_STILL);
      if (own !== null) {
        const other = deps.decodeUrl(own.url);
        candidates.push(picture(other, exampleLead(other), 'example'));
      }
    }
  }
  return { ...shown, card, candidates };
}

/** P3: the share of pixels two stills must differ in, else {@link P3_MEAN}. */
export const P3_PIXEL_SHARE = 0.25;
/** P3: the mean OKLab difference two stills must reach, else {@link P3_PIXEL_SHARE}. */
export const P3_MEAN = 0.08;
/** The OKLab distance from which two pixels count as different (about one noticeable step). */
export const PIXEL_DIFFERS = 0.02;

/** Whether the recipe table says Blockloom draws a recipe (`artRecipeInfo(id).drawn`). */
export type ArtLookCheck = (recipe: ArtRecipeId) => boolean;

/**
 * Cards left out of the checks, with why: **Open the Game and map Studio** shows the picture of
 * its row's first game type by design (`gallery-model.ts`' `gameHubLeadCard`), so it is
 * Lifesteal's still; giving it a look of its own is `gallery-model.ts`' and `HomeGallery.tsx`'
 * (B1055).
 */
export const KNOWN_SAME_PICTURE: readonly string[] = ['lead-game-hub'];

/** One breach of P2, P3 or P5. */
export interface Breach {
  readonly rule: 'P2' | 'P3' | 'P5';
  readonly screen: ScreenId;
  /** The cards' ids. */
  readonly cards: readonly string[];
  /** What is wrong, in words. */
  readonly why: string;
}

/** A still's pixels in OKLab, three numbers a pixel. */
export function labOf(image: RgbaImage): Float32Array {
  const out = new Float32Array(image.width * image.height * 3);
  const memo = new Map<number, [number, number, number]>();
  for (let i = 0, o = 0; i < image.data.length; i += 4, o += 3) {
    const r = image.data[i] ?? 0;
    const g = image.data[i + 1] ?? 0;
    const b = image.data[i + 2] ?? 0;
    const key = (r << 16) | (g << 8) | b;
    let lab = memo.get(key);
    if (lab === undefined) {
      lab = oklab(r, g, b);
      memo.set(key, lab);
    }
    out[o] = lab[0];
    out[o + 1] = lab[1];
    out[o + 2] = lab[2];
  }
  return out;
}

/** How two stills of one size differ: the share of differing pixels and the mean OKLab distance. */
export function difference(a: Float32Array, b: Float32Array): { share: number; mean: number } {
  const pixels = a.length / 3;
  let differing = 0;
  let total = 0;
  for (let o = 0; o < a.length; o += 3) {
    const dl = (a[o] ?? 0) - (b[o] ?? 0);
    const da = (a[o + 1] ?? 0) - (b[o + 1] ?? 0);
    const db = (a[o + 2] ?? 0) - (b[o + 2] ?? 0);
    const d = Math.sqrt(dl * dl + da * da + db * db);
    total += d;
    if (d >= PIXEL_DIFFERS) differing += 1;
  }
  return { share: differing / pixels, mean: total / pixels };
}

/** Whether two stills are byte for byte the same. */
function sameBytes(a: RgbaImage, b: RgbaImage): boolean {
  if (a.width !== b.width || a.height !== b.height) return false;
  for (let i = 0; i < a.data.length; i += 1) if (a.data[i] !== b.data[i]) return false;
  return true;
}

/** P2's identical stills and P3's near-identical ones between two pictures, or `null`. */
function likeness(a: CardPicture, b: CardPicture): string | null {
  if (sameBytes(a.image, b.image)) return 'identical stills';
  const { share, mean } = difference(a.lab, b.lab);
  if (share < P3_PIXEL_SHARE && mean < P3_MEAN) {
    return `near-identical: ${(share * 100).toFixed(1)} % of pixels differ, mean ${mean.toFixed(3)}`;
  }
  return null;
}

/**
 * The checks of one screen's drawn rows (`span`: `ROW_SPAN`; `drawn(recipe)`: the recipe
 * table's `drawn`):
 *
 * - on the stills as shown: P2 (same lead and colours on the screen, same lead in a row,
 *   identical stills) and P3;
 * - on every candidate: P5 for every look, the row rule for every look, and P2 and P3 between a
 *   look and every other card's candidates, so the run-time fallback (a card showing its look in
 *   place of its example's pictures) can never make a breach, in whatever order cards are drawn.
 */
export function checkScreen(
  screen: ScreenId,
  rows: readonly (readonly DrawnCard[])[],
  span: number,
  drawn: ArtLookCheck,
): Breach[] {
  const breaches: Breach[] = [];
  const kept = rows.map((row) => row.filter((card) => !KNOWN_SAME_PICTURE.includes(card.card.id)));
  const cards = kept.flat();
  const looks = (card: DrawnCard): CardPicture[] =>
    card.candidates.filter((one) => one.source === 'look');
  // P5.
  for (const card of cards) {
    for (const one of looks(card)) {
      const look = one.lead.look;
      if (look !== undefined && !drawn(look.recipe)) {
        breaches.push({
          rule: 'P5',
          screen,
          cards: [card.card.id],
          why: `${look.recipe} is a placeholder, not a Blockloom drawing`,
        });
      }
    }
  }
  // P2: the same lead slot and colours on the screen, among the shown stills and the looks.
  const byColours = new Map<string, Set<string>>();
  for (const card of cards) {
    for (const one of [card, ...looks(card)]) {
      const set = byColours.get(one.lead.withColours) ?? new Set<string>();
      set.add(card.card.id);
      byColours.set(one.lead.withColours, set);
    }
  }
  for (const [lead, ids] of byColours) {
    if (ids.size > 1) {
      breaches.push({
        rule: 'P2',
        screen,
        cards: [...ids],
        why: `same lead and colours (${lead})`,
      });
    }
  }
  // P2: the same lead slot in one row (any run of `span` cards), shown or a look.
  for (const row of kept) {
    for (let i = 0; i < row.length; i += 1) {
      for (let j = i + 1; j < Math.min(row.length, i + span); j += 1) {
        const a = row[i] as DrawnCard;
        const b = row[j] as DrawnCard;
        const slotsA = new Set([a.lead.slot, ...looks(a).map((one) => one.lead.slot)]);
        const shared = [b.lead.slot, ...looks(b).map((one) => one.lead.slot)].find(
          (slot) => slotsA.has(slot) && slot.startsWith('look:'),
        );
        if (shared !== undefined) {
          breaches.push({
            rule: 'P2',
            screen,
            cards: [a.card.id, b.card.id],
            why: `same lead in one row (${shared})`,
          });
        }
      }
    }
  }
  // P2's identical stills and P3, shown against shown, and every look against everything.
  for (let i = 0; i < cards.length; i += 1) {
    for (let j = i + 1; j < cards.length; j += 1) {
      const a = cards[i] as DrawnCard;
      const b = cards[j] as DrawnCard;
      const pairs: [CardPicture, CardPicture][] = [[a, b]];
      for (const one of a.candidates) {
        for (const other of b.candidates) {
          if (one === a && other === b) continue;
          if (one.source === 'look' || other.source === 'look') pairs.push([one, other]);
        }
      }
      for (const [one, other] of pairs) {
        const why = likeness(one, other);
        if (why !== null) {
          const rule = why.startsWith('identical') ? 'P2' : 'P3';
          const what =
            one === a && other === b
              ? why
              : `${why} (${one.source} and ${other.source}, as may be shown)`;
          breaches.push({ rule, screen, cards: [a.card.id, b.card.id], why: what });
          break;
        }
      }
    }
  }
  return breaches;
}

/** A breach as one line. */
export function breachLine(breach: Breach): string {
  return `${breach.rule} ${breach.screen}: ${breach.cards.join(' and ')}: ${breach.why}`;
}

/** Decodes and encodes stills without a canvas (the pure PNG reader and writer). */
export const nodeCodec: StillCodec = {
  decode: async (bytes) => decodePng(bytes),
  encode: (image) =>
    encodeRgbaPng(
      image.width,
      image.height,
      new Uint8Array(image.data.buffer, image.data.byteOffset, image.data.byteLength),
    ),
};

/** The bytes of a `data:` URL. */
export function imageDataUrlBytes(url: string): Uint8Array {
  const comma = url.indexOf(',');
  return Uint8Array.from(atob(url.slice(comma + 1)), (ch) => ch.charCodeAt(0));
}

/** A still's `data:` URL as pixels. */
export function nodeDecodeUrl(url: string): RgbaImage {
  return decodePng(imageDataUrlBytes(url));
}
