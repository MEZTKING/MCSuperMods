/**
 * The Game and map Studio's catalogue (ADR 0132; plan `docs/PLAN-game-studio.md` section 12, "The
 * catalogue"; B731): the heading and sentence, **Start from an empty game**, the kind-of-game
 * chips, a card per game type in the mock-up's order (its picture, three pills: the kind, the
 * players and whether it plays without mods; its name and sentence; **Make this** and **Try it**,
 * or "Coming soon" while the type is not built), then **More to start from**.
 *
 * Takes no props: it reads `useHub()` (the mod, its game, the session's `library` and the app's
 * handlers `onMakeGameType` and `onTryGameType`; a missing handler hides its button) and leaves
 * with the hub store's `setCatalogue(false)`. The model is `catalogue-model.ts`; the cards use the
 * gallery's card look (`card-style.ts`, read-only), and a card's picture is Home's drawn look
 * (`lookStill`), with a plain box of the same size until it is drawn.
 *
 * Keyboard: the chips are a toolbar (one Tab stop; the arrow keys, Home and End move and choose);
 * in a grid the left and right arrows move between cards.
 *
 * Test ids: `game-hub-catalogue`, `catalogue-empty-game`, `catalogue-has-game`, `catalogue-chips`,
 * `catalogue-chip-<chip>`, `catalogue-types`, `catalogue-none`, `catalogue-more`,
 * `catalogue-card-<id>` (with `data-coming-soon`), `catalogue-picture-<id>` (with
 * `data-loaded`), `catalogue-kind-<id>`, `catalogue-players-<id>`, `catalogue-mark-<id>` (with
 * `data-mark`), `catalogue-make-<id>`, `catalogue-try-<id>`, `catalogue-soon-<id>`.
 *
 * @packageDocumentation
 */

import { Hammer, Play, Plus } from 'lucide-react';
import { type KeyboardEvent, useEffect, useMemo, useRef, useState } from 'react';
import { lookStill } from '../components/home/gallery/card-picture';
import {
  gridClass,
  pixelImageClass,
  primaryButtonClass,
  secondaryButtonClass,
  storeActionsClass,
  storeBodyClass,
  storeCardClass,
  storePictureClass,
  storeSentenceClass,
  storeTitleClass,
} from '../components/home/gallery/card-style';
import { exampleForStarter } from '../components/home/gallery/flow-examples';
import { onCardArrows } from '../components/home/gallery/Rail';
import { buttonClass } from '../components/ui/Button';
import { stillSizeFor } from '../showcase/drawn-still';
import { FLOW_CARDS } from '../showcase/flow-clips';
import {
  buildCatalogue,
  CATALOGUE_CHIPS,
  CATEGORY_LABELS,
  type CatalogueCard,
  type CatalogueChip,
  filterCards,
  MARK_LABELS,
} from './catalogue-model';
import { HUB_KINDS } from './hub-model';
import { useHubStore } from './hub-store';
import { useHub } from './tabs/shared/hub-context';

/** The picture box's size in CSS pixels (the gallery's card). */
const PICTURE_WIDTH = 240;
const PICTURE_HEIGHT = 150;

const pillClass =
  'inline-flex items-center rounded-full border border-border bg-bg px-2 py-0.5 text-[10px] font-medium';
const chipClass =
  'cursor-pointer rounded-full border border-border bg-panel px-3 py-1 font-medium text-xs ' +
  'hover:border-accent focus-visible:outline-2 focus-visible:outline-accent ' +
  'aria-pressed:border-accent aria-pressed:bg-accent aria-pressed:text-panel';

const pictureOf = (starterId: string) => FLOW_CARDS[starterId]?.picture;

/** The catalogue of game types; see the module comment. */
export function Catalogue() {
  const { game, library, actions, onMakeNew } = useHub();
  const [chip, setChip] = useState<CatalogueChip>('all');
  const [chipFocus, setChipFocus] = useState(0);
  const chipBar = useRef<HTMLDivElement | null>(null);

  const model = useMemo(
    () =>
      buildCatalogue({
        starters: library?.starters ?? [],
        examples: library?.examples ?? [],
        target: library?.target ?? null,
        needsMod: library?.needsMod,
        exampleFor: exampleForStarter,
        pictureFor: pictureOf,
      }),
    [library],
  );
  const shown = filterCards(model.types, chip);
  const hasGame = game !== null;
  const leave = (): void => useHubStore.getState().setCatalogue(false);

  const choose = (index: number): void => {
    const entry = CATALOGUE_CHIPS[index];
    if (entry === undefined) return;
    setChip(entry.id);
    setChipFocus(index);
    chipBar.current?.querySelectorAll<HTMLButtonElement>('button')[index]?.focus();
  };
  const onChipKey = (event: KeyboardEvent<HTMLDivElement>): void => {
    const last = CATALOGUE_CHIPS.length - 1;
    const next =
      event.key === 'ArrowRight'
        ? Math.min(last, chipFocus + 1)
        : event.key === 'ArrowLeft'
          ? Math.max(0, chipFocus - 1)
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? last
              : null;
    if (next === null) return;
    event.preventDefault();
    choose(next);
  };

  const make = (starterId: string): void => {
    actions.onMakeGameType?.(starterId);
    leave();
  };
  const card = (entry: CatalogueCard) => (
    <GameCard
      key={entry.id}
      card={entry}
      {...(actions.onMakeGameType === undefined ? {} : { onMake: make })}
      {...(actions.onTryGameType === undefined ? {} : { onTry: actions.onTryGameType })}
    />
  );

  return (
    <section
      aria-labelledby="game-hub-catalogue-title"
      className="flex flex-col gap-4"
      data-testid="game-hub-catalogue"
    >
      <div className="flex flex-wrap items-start gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h2 id="game-hub-catalogue-title" className="font-semibold text-lg">
            Pick a game type
          </h2>
          <p className="max-w-3xl text-sm">
            Each starts as a working game you can play in Try it at once, then change: teams,
            timers, kits, arenas, rules and the map. All of it is your own copy.
          </p>
        </div>
        <button
          type="button"
          className={buttonClass}
          disabled={hasGame}
          data-testid="catalogue-empty-game"
          onClick={() => {
            onMakeNew(HUB_KINDS.game);
            leave();
          }}
        >
          <Plus size={14} aria-hidden />
          Start from an empty game
        </button>
      </div>
      {hasGame && (
        <p className="text-muted text-sm" data-testid="catalogue-has-game">
          Your mod has a game already. Make this asks whether to add the new game to this mod, where
          players choose between them in a main lobby, or to start a new mod for it.
        </p>
      )}
      <div
        ref={chipBar}
        role="toolbar"
        aria-label="Kinds of game"
        aria-orientation="horizontal"
        className="flex flex-wrap gap-1.5"
        data-testid="catalogue-chips"
        onKeyDown={onChipKey}
      >
        {CATALOGUE_CHIPS.map((entry, index) => (
          <button
            key={entry.id}
            type="button"
            tabIndex={index === chipFocus ? 0 : -1}
            aria-pressed={chip === entry.id}
            className={chipClass}
            data-testid={`catalogue-chip-${entry.id}`}
            onFocus={() => setChipFocus(index)}
            onClick={() => choose(index)}
          >
            {entry.label}
          </button>
        ))}
      </div>
      {shown.length === 0 ? (
        <p className="text-muted text-sm" data-testid="catalogue-none">
          No game types of this kind yet.
        </p>
      ) : (
        <ul
          aria-label="Game types"
          className={gridClass}
          data-testid="catalogue-types"
          onKeyDown={onCardArrows}
        >
          {shown.map(card)}
        </ul>
      )}
      {model.more.length > 0 && (
        <section
          aria-labelledby="game-hub-catalogue-more"
          className="flex flex-col gap-2"
          data-testid="catalogue-more"
        >
          <h3 id="game-hub-catalogue-more" className="font-semibold text-base">
            More to start from
          </h3>
          <p className="text-muted text-sm">
            Worlds and games to build on, made of the same parts as the game types.
          </p>
          <ul aria-label="More to start from" className={gridClass} onKeyDown={onCardArrows}>
            {model.more.map(card)}
          </ul>
        </section>
      )}
    </section>
  );
}

/** One card: picture, pills, name, sentence and its buttons (or Coming soon). */
function GameCard(props: {
  card: CatalogueCard;
  onMake?: (starterId: string) => void;
  onTry?: (starterId: string, exampleId: string) => void;
}) {
  const { card, onMake, onTry } = props;
  const { starterId, exampleId } = card;
  return (
    <li
      className={storeCardClass}
      data-testid={`catalogue-card-${card.id}`}
      data-coming-soon={card.comingSoon ? 'true' : 'false'}
    >
      <CardPicture card={card} />
      <div className={storeBodyClass}>
        <div className="flex flex-wrap gap-1">
          {card.category !== null && (
            <span className={pillClass} data-testid={`catalogue-kind-${card.id}`}>
              {CATEGORY_LABELS[card.category]}
            </span>
          )}
          {card.playersLabel !== null && (
            <span className={pillClass} data-testid={`catalogue-players-${card.id}`}>
              {card.playersLabel}
            </span>
          )}
          {card.mark !== null && (
            <span
              className={`${pillClass} ${card.mark === 'without-mods' ? 'border-accent' : ''}`}
              data-testid={`catalogue-mark-${card.id}`}
              data-mark={card.mark}
            >
              {MARK_LABELS[card.mark]}
            </span>
          )}
        </div>
        <h3 className={storeTitleClass}>{card.title}</h3>
        <p className={storeSentenceClass}>{card.sentence}</p>
        <div className={storeActionsClass}>
          {card.comingSoon || starterId === null ? (
            <span className="text-muted text-xs italic" data-testid={`catalogue-soon-${card.id}`}>
              Coming soon
            </span>
          ) : (
            <>
              {onMake !== undefined && (
                <button
                  type="button"
                  className={primaryButtonClass}
                  aria-label={`Make this: ${card.title}`}
                  data-testid={`catalogue-make-${card.id}`}
                  onClick={() => onMake(starterId)}
                >
                  <Hammer size={12} aria-hidden />
                  Make this
                </button>
              )}
              {onTry !== undefined && exampleId !== null && (
                <button
                  type="button"
                  className={secondaryButtonClass}
                  aria-label={`Try it: ${card.title}`}
                  data-testid={`catalogue-try-${card.id}`}
                  onClick={() => onTry(starterId, exampleId)}
                >
                  <Play size={12} aria-hidden />
                  Try it
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </li>
  );
}

/** The card's drawn picture, with a plain box of the same size until it is drawn. */
function CardPicture(props: { card: CatalogueCard }) {
  const { card } = props;
  const [url, setUrl] = useState<string | null>(null);
  const look = card.picture;
  useEffect(() => {
    let live = true;
    const ratio = globalThis.devicePixelRatio ?? 1;
    lookStill(look, stillSizeFor(PICTURE_WIDTH, PICTURE_HEIGHT, ratio))
      .then((made) => {
        if (live) setUrl(made);
      })
      .catch(() => {
        // No canvas (or the drawing failed): the plain box stays.
      });
    return () => {
      live = false;
    };
  }, [look]);
  return (
    <div
      className={storePictureClass}
      data-testid={`catalogue-picture-${card.id}`}
      data-loaded={url === null ? 'false' : 'true'}
      aria-hidden
    >
      {url !== null && <img src={url} alt="" className={pixelImageClass} />}
    </div>
  );
}
