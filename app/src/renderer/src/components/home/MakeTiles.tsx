/**
 * Home's "Make something" (ADR 0083 D2, ADR 0086 D8, ADR 0143 D25): one card per shown tile, under
 * the sentence-case headings of `TILE_GROUPS` in the order of `MAKE_TILES`, laid on the page
 * column's whole-card grid. A tile is a card of Home's look (`card-style.ts`): the picture of
 * what it makes (the still of its first flow's look, `FLOW_CARDS`, drawn by `lookStill` at the
 * picture's device pixels), its title and its sentence; the card itself is the button. Tool-like
 * tiles (Surprise me, the Rule book, the painter, the AI helper) keep their outline icon, drawn on
 * the picture box at 48 pixels. A group is as wide as its cards, so a group of one or two tiles
 * shares its row with the next group instead of leaving the row empty; each group is one Tab stop
 * with a roving focus (`CardGrid`, ADR 0143 D24). Presentational: the host opens "Surprise me",
 * the Creator flows, the starters, the Rule book, the painter or the AI helper.
 *
 * Test ids: `home-group-<group>`, `home-tile-<tile>`, `home-tile-picture-<tile>` (with
 * `data-loaded`).
 *
 * @packageDocumentation
 */

import type { ArtLook } from '@msm/plugin-library';
import {
  Apple,
  Archive,
  Box,
  Brush,
  Bug,
  Car,
  Castle,
  CircleDot,
  Coins,
  Dices,
  Disc3,
  Earth,
  FlaskConical,
  Image,
  type LucideIcon,
  Package,
  Palette,
  PawPrint,
  ScrollText,
  Shield,
  Sparkle,
  Sparkles,
  Sprout,
  Swords,
  WandSparkles,
  Workflow,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { type StillSize, stillSizeFor } from '../../showcase/drawn-still';
import { FLOW_CARDS } from '../../showcase/flow-clips';
import { CardGrid } from '../ui/CardGrid';
import { cardsWidth, columnFor } from '../ui/layout';
import { usePageColumn } from '../ui/PageColumn';
import { lookStill } from './gallery/card-picture';
import {
  pixelImageClass,
  rowHeadingClass,
  STORE_CARD_GAP,
  storeBodyClass,
  storeCardClass,
  storePictureClass,
  storeSentenceClass,
  storeTitleClass,
} from './gallery/card-style';
import { type MakeTile, type ShownTile, TILE_GROUPS } from './tiles';

/** The picture of each tile id. */
const TILE_ICONS: Readonly<Record<string, LucideIcon>> = {
  surprise: Dices,
  block: Box,
  machine: Archive,
  recipe: ScrollText,
  sparkles: Sparkle,
  wand: WandSparkles,
  world: Earth,
  building: Castle,
  drops: Coins,
  looks: Palette,
  painting: Image,
  sound: Disc3,
  item: Package,
  tool: Swords,
  armour: Shield,
  food: Apple,
  mob: Bug,
  pet: PawPrint,
  vehicle: Car,
  plant: Sprout,
  potion: FlaskConical,
  portal: CircleDot,
  rules: Workflow,
  paint: Brush,
  ai: Sparkles,
};

/** Draws a tile's look as a still `size` big, as a `data:` URL (default `lookStill`). */
export type TileStill = (look: ArtLook, size: StillSize) => Promise<string>;

/** Props of {@link MakeTiles}. */
export interface MakeTilesProps {
  tiles: readonly ShownTile[];
  onTile(tile: ShownTile): void;
  /** Test hook: how a tile's picture is drawn. */
  tileStill?: TileStill;
}

/** The look a tile shows: its first flow's (or starter's), or none for a tool-like tile. */
export function tileLook(tile: MakeTile): ArtLook | undefined {
  if (tile.action.type !== 'flows') return undefined;
  const first = tile.action.flowIds[0] ?? tile.action.starterIds?.[0];
  return first === undefined ? undefined : FLOW_CARDS[first]?.picture;
}

const defaultStill: TileStill = (look, size) => lookStill(look, size);

/** A tile's picture: its look's still (a skeleton until drawn), else its outline icon. */
function TilePicture(props: {
  readonly tile: MakeTile;
  readonly size: StillSize;
  readonly draw: TileStill;
}) {
  const { tile, size, draw } = props;
  const look = tileLook(tile);
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (look === undefined) return;
    let live = true;
    draw(look, size).then(
      (made) => {
        if (live) setUrl(made);
      },
      () => {
        // Not drawn: the card keeps its icon.
      },
    );
    return () => {
      live = false;
    };
  }, [look, size, draw]);
  const Icon = TILE_ICONS[tile.id] ?? Sparkles;
  return (
    <span
      aria-hidden
      // No pointer: the icon is swapped for the still while the tiles draw, and a press on a node
      // swapped out before its release is no click (LookPicture, B1062a).
      className={`${storePictureClass} pointer-events-none flex items-center justify-center`}
      data-testid={`home-tile-picture-${tile.id}`}
      data-loaded={url === null ? 'false' : 'true'}
    >
      {url === null ? (
        <Icon size={48} className="text-accent" />
      ) : (
        <img src={url} alt="" decoding="async" className={pixelImageClass} />
      )}
    </span>
  );
}

/** The size a tile's still is drawn at: its 240 by 150 picture box at the screen's pixels. */
function useStillSize(): StillSize {
  const read = (): StillSize =>
    stillSizeFor(
      240,
      150,
      typeof window === 'undefined' ? 1 : Number(window.devicePixelRatio) || 1,
    );
  const [size, setSize] = useState(read);
  useEffect(() => {
    const update = (): void =>
      setSize((before) => {
        const next = read();
        return next.width === before.width && next.height === before.height ? before : next;
      });
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);
  return size;
}

/** The "Make something" tiles, under their headings. */
export function MakeTiles({ tiles, onTile, tileStill }: MakeTilesProps) {
  const page = usePageColumn();
  const perRow =
    page?.cards ?? columnFor(typeof window === 'undefined' ? 0 : window.innerWidth).cards;
  const size = useStillSize();
  const draw = tileStill ?? defaultStill;
  return (
    <section aria-labelledby="home-make-heading" className="flex flex-col gap-3">
      <h2 id="home-make-heading" className={rowHeadingClass}>
        Make something
      </h2>
      <div className="flex flex-wrap items-start" style={{ columnGap: STORE_CARD_GAP, rowGap: 24 }}>
        {TILE_GROUPS.map((group) => {
          const shown = tiles.filter((entry) => entry.tile.group === group.id);
          if (shown.length === 0) return null;
          const across = Math.min(shown.length, perRow);
          return (
            <section
              key={group.id}
              aria-label={group.title}
              data-testid={`home-group-${group.id}`}
              className="flex min-w-0 max-w-full flex-col gap-3"
              style={{ width: cardsWidth(across) }}
            >
              <h3 className="font-semibold text-base">{group.title}</h3>
              <CardGrid rows="all" cards={across} label={group.title}>
                {shown.map((entry) => {
                  const surprise = entry.tile.action.type === 'surprise';
                  return (
                    <li
                      key={entry.tile.id}
                      className={`${storeCardClass} ${surprise ? 'border-accent' : ''}`}
                    >
                      <button
                        type="button"
                        data-testid={`home-tile-${entry.tile.id}`}
                        className="flex size-full cursor-pointer flex-col p-0 text-left focus-visible:-outline-offset-2"
                        onClick={() => onTile(entry)}
                      >
                        <TilePicture tile={entry.tile} size={size} draw={draw} />
                        <span className={storeBodyClass}>
                          <span className={storeTitleClass}>{entry.tile.label}</span>
                          <span className={storeSentenceClass} title={entry.tile.sentence}>
                            {entry.tile.sentence}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </CardGrid>
            </section>
          );
        })}
      </div>
    </section>
  );
}
