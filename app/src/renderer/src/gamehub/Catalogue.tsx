/**
 * The Game and map Studio's catalogue (ADR 0132; plan `docs/PLAN-game-studio.md` section 12, "The
 * catalogue"; B731): the heading and sentence, **Start from an empty game**, the kind-of-game
 * chips, a card per game type in the mock-up's order (its picture, its name and sentence, the facts
 * line "Team · 4-16 players", **Make this** and **Try it**, or "Coming soon" while the type is not
 * built), then **More to start from**. B1056 (ADR 0143 D5, D9, D24): both grids are whole-card
 * grids in the page column (`PageColumn`, `CardGrid`), each one Tab stop; **Plays without mods** is
 * said once in each section's sentence, and a card says only the exception (**Needs MSM's mod**,
 * on the facts line); a card that plays without mods keeps the words for screen readers.
 *
 * Takes no props: it reads `useHub()` (the mod, its game, the session's `library` and the app's
 * handlers `onMakeGameType` and `onTryGameType`; a missing handler hides its button) and leaves
 * with the hub store's `setCatalogue(false)`. The model is `catalogue-model.ts`; the cards use the
 * gallery's card look (`card-style.ts`, read-only), and a card's picture is Home's drawn look
 * (`lookStill`), with a plain box of the same size until it is drawn.
 *
 * Keyboard: the chips are a toolbar (one Tab stop; the arrow keys, Home and End move and choose);
 * each grid is one Tab stop with a roving focus (`CardGrid`: the arrow keys, Home and End).
 *
 * Test ids: `game-hub-catalogue`, `catalogue-empty-game`, `catalogue-has-game`, `catalogue-chips`,
 * `catalogue-chip-<chip>`, `catalogue-types`, `catalogue-none`, `catalogue-more`,
 * `catalogue-card-<id>` (with `data-coming-soon`), `catalogue-picture-<id>` (with
 * `data-loaded`), `catalogue-types-sentence`, `catalogue-more-sentence`, `catalogue-facts-<id>`, `catalogue-kind-<id>`, `catalogue-players-<id>`, `catalogue-mark-<id>` (with
 * `data-mark`), `catalogue-make-<id>`, `catalogue-try-<id>`, `catalogue-soon-<id>`.
 *
 * @packageDocumentation
 */

import { Hammer, Play, Plus } from 'lucide-react';
import { type KeyboardEvent, type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { lookStill } from '../components/home/gallery/card-picture';
import {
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
import { buttonClass } from '../components/ui/Button';
import { CardGrid } from '../components/ui/CardGrid';
import { PageColumn, Prose } from '../components/ui/PageColumn';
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

/** The kind-of-game chips: compact (28 px) toggles (ADR 0143 D7). */
const chipClass =
  'inline-flex min-h-[28px] cursor-pointer items-center rounded-full border border-border-strong bg-panel px-3 ' +
  'font-medium text-sm hover:border-accent ' +
  'aria-pressed:border-accent aria-pressed:bg-accent aria-pressed:text-on-accent';

/**
 * A section's sentence with **Plays without mods** said once (ADR 0143 D9): for every card when
 * none needs MSM's mod, else for all but the cards that say so.
 */
export function withoutModsWords(cards: readonly CatalogueCard[], noun = 'one'): string {
  const marked = cards.filter((card) => card.mark !== null);
  if (marked.length === 0) return '';
  const needing = marked.filter((card) => card.mark === 'needs-mod').length;
  if (needing === marked.length) return 'Each of these needs MSM’s mod.';
  return needing === 0
    ? `Every ${noun} here plays without mods.`
    : `Each plays without mods except where it says ${MARK_LABELS['needs-mod']}.`;
}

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

  const typesWords = withoutModsWords(shown, 'game type');
  const moreWords = withoutModsWords(model.more);

  return (
    <PageColumn>
      <section
        aria-labelledby="game-hub-catalogue-title"
        className="flex flex-col gap-6"
        data-testid="game-hub-catalogue"
      >
        <div className="flex flex-wrap items-start gap-3">
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <h2 id="game-hub-catalogue-title" className="font-semibold text-xl">
              Pick a game type
            </h2>
            <Prose>
              <p className="text-base">
                Each starts as a working game you can play in Try it at once, then change: teams,
                timers, kits, arenas, rules and the map. All of it is your own copy.
              </p>
            </Prose>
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
            Your mod has a game already. Make this asks whether to add the new game to this mod,
            where players choose between them in a main lobby, or to start a new mod for it.
          </p>
        )}
        <div
          ref={chipBar}
          role="toolbar"
          aria-label="Kinds of game"
          aria-orientation="horizontal"
          className="flex flex-wrap gap-2"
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
          <div className="flex flex-col gap-3">
            {typesWords !== '' && (
              <p className="text-muted text-sm" data-testid="catalogue-types-sentence">
                {typesWords}
              </p>
            )}
            <CardGrid rows="all" label="Game types" testId="catalogue-types">
              {shown.map(card)}
            </CardGrid>
          </div>
        )}
        {model.more.length > 0 && (
          <section
            aria-labelledby="game-hub-catalogue-more"
            className="flex flex-col gap-3"
            data-testid="catalogue-more"
          >
            <h3 id="game-hub-catalogue-more" className="font-semibold text-lg">
              More to start from
            </h3>
            <p className="text-muted text-sm" data-testid="catalogue-more-sentence">
              Worlds and games to build on, made of the same parts as the game types.
              {moreWords === '' ? '' : ` ${moreWords}`}
            </p>
            <CardGrid rows="all" label="More to start from">
              {model.more.map(card)}
            </CardGrid>
          </section>
        )}
      </section>
    </PageColumn>
  );
}

/**
 * The card's facts line (ADR 0143 D5, D9): the kind and the players as plain text, then **Needs
 * MSM's mod** in the warning colour where the type needs it. **Plays without mods**, said in the
 * section's sentence, stays on the card for screen readers only.
 */
function Facts(props: { card: CatalogueCard }) {
  const { card } = props;
  const shown: ReactNode[] = [];
  if (card.category !== null) {
    shown.push(
      <span key="kind" data-testid={`catalogue-kind-${card.id}`}>
        {CATEGORY_LABELS[card.category]}
      </span>,
    );
  }
  if (card.playersLabel !== null) {
    shown.push(
      <span key="players" data-testid={`catalogue-players-${card.id}`}>
        {card.playersLabel}
      </span>,
    );
  }
  const mark =
    card.mark === null ? null : (
      <span
        key="mark"
        className={card.mark === 'needs-mod' ? 'font-medium text-warning' : 'sr-only'}
        data-testid={`catalogue-mark-${card.id}`}
        data-mark={card.mark}
      >
        {MARK_LABELS[card.mark]}
      </span>
    );
  if (mark !== null && card.mark === 'needs-mod') shown.push(mark);
  if (shown.length === 0 && mark === null) return null;
  return (
    <p
      className="flex flex-wrap gap-x-1.5 text-muted text-xs"
      data-testid={`catalogue-facts-${card.id}`}
    >
      {shown.flatMap((part, n) =>
        n === 0
          ? [part]
          : [
              <span key={`dot-${n}`} aria-hidden>
                ·
              </span>,
              part,
            ],
      )}
      {card.mark === 'without-mods' && mark}
    </p>
  );
}

/** One card: picture, name, sentence, facts line and its buttons (or Coming soon). */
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
        <h3 className={storeTitleClass}>{card.title}</h3>
        <p className={storeSentenceClass} title={card.longSentence}>
          {card.sentence}
        </p>
        <Facts card={card} />
        <div className={storeActionsClass}>
          {card.comingSoon || starterId === null ? (
            <span className="text-muted text-sm italic" data-testid={`catalogue-soon-${card.id}`}>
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
                  <Hammer size={14} aria-hidden />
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
                  <Play size={14} aria-hidden />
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
