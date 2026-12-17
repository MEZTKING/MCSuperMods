/**
 * Get more's **Templates** (ADR 0161 D8; B1461): the templates of MCSuperMods' catalogue, read by
 * main from its signed `templates/index.json` with the plugins' one key. A card per template
 * (its picture, title and sentence, **What it adds**, **Works on**, **Needs**, the maker and the
 * date, the licence in words, "Has scripts", and "On Bedrock, <n> of its <m> things are left
 * out." where the index counts any, B1503), newest first or by name, the filter box with the
 * app's one matcher, and a template's page (`TemplatePage.tsx`) with **See it**, **Add to my
 * mod** and **Keep it**. A template in My templates says so, or **Update ready** when the
 * catalogue lists a newer version; a recalled one says why; the re-check's mark says it does
 * not work with the newest MCSuperMods yet.
 *
 * Without the catalogue's key the tab says the catalogue is not open yet and asks main for
 * nothing more; offline it shows the kept list; while the catalogue's host is between two
 * versions it says so over the kept list. A card's picture is asked for only once the card is
 * near the view.
 *
 * The default export is the tab, a lazy chunk of its own.
 *
 * @packageDocumentation
 */

import type { TemplateIndex } from '@msm/core/template';
import { type RefObject, useEffect, useId, useMemo, useRef, useState } from 'react';
import type { CatalogueIndex } from '../../../../shared/platform';
import type {
  TemplateCatalogueView,
  TemplateListItem,
  TemplateRecord,
  TemplatesPlatform,
} from '../../../../shared/templates';
import { exactFirst } from '../../search/local-match';
import { TemplateCardBody } from '../templates/TemplateCardBody';
import { Button } from '../ui/Button';
import { type AddKeptTemplate, type NeededPlugin, TemplatePage } from './TemplatePage';
import {
  doesNotWorkWords,
  listedBedrockWords,
  listedManifest,
  orderTemplateCards,
  type TemplateCatalogueCard,
  type TemplateOrder,
  templateCards,
  templateCardTexts,
  templateRecalledWords,
  TEMPLATE_CATALOGUE_WORDS as WORDS,
} from './template-catalogue';

/** What the tab needs of main. */
export type TemplatesTabPlatform = Pick<
  TemplatesPlatform,
  'catalogue' | 'cataloguePicture' | 'fromCatalogue' | 'openedEntries' | 'keep' | 'list'
>;

/** Props of {@link TemplatesTab}. */
export interface TemplatesTabProps {
  readonly platform: TemplatesTabPlatform;
  /** A template whose page opens first (search's row). */
  readonly focusId?: string | null;
  /** The plugins' kept index (for **Needs**' Get it), `null` when there is none. */
  readonly pluginIndex: CatalogueIndex | null;
  /** The ids of the plugins installed. */
  readonly installedPlugins: ReadonlySet<string>;
  /** **Get it** on a plugin a template needs: the Plugins tab at its page (none: no Get it). */
  onGetPlugin?: (id: string) => void;
  /** Opened from the Add dialog: Add to my mod hands the kept template to it. */
  onAddToMod?: (record: TemplateRecord) => void;
  /** Adds a kept template under a name (tests; default the window's). */
  readonly add?: AddKeptTemplate;
  /** Whether a mod is open (tests; default the window's). */
  readonly modOpen?: boolean;
  /** See it's drawing time (tests, the e2e). */
  readonly onSeeItDrawn?: (ms: number) => void;
  /** Test hook passed to See it. */
  readonly webgl?: boolean;
}

const badgeClass =
  'inline-flex items-center rounded border border-border bg-bg px-1.5 py-px text-xs leading-4';

const BADGES = {
  add: null,
  kept: WORDS.kept,
  update: WORDS.update,
  'does-not-work': null,
  recalled: WORDS.recalled,
} as const;

const errorText = (problem: unknown): string =>
  problem instanceof Error ? problem.message : String(problem);

/**
 * A card's picture, asked of main once the card is near the view (at once where there is no
 * `IntersectionObserver`, as in the unit tests), kept by the SHA-256 its entry names (main).
 */
function usePicture(
  platform: Pick<TemplatesPlatform, 'cataloguePicture'>,
  card: TemplateCatalogueCard,
  offline: boolean,
): [RefObject<HTMLDivElement | null>, string | null] {
  const box = useRef<HTMLDivElement | null>(null);
  const [near, setNear] = useState(typeof IntersectionObserver === 'undefined');
  const [picture, setPicture] = useState<string | null>(null);
  useEffect(() => {
    const element = box.current;
    if (near || element === null || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setNear(true);
          observer.disconnect();
        }
      },
      { rootMargin: '200px' },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [near]);
  const version = card.shown?.version ?? null;
  useEffect(() => {
    if (!near || version === null) return;
    let live = true;
    // Main reads a kept picture without the network; offline it answers `null` for the rest.
    platform.cataloguePicture({ id: card.template.id, version }).then(
      (base64) => {
        if (live) setPicture(base64);
      },
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [platform, near, card.template.id, version, offline]);
  return [box, picture];
}

/** One template's card. */
export function TemplateCard(props: {
  card: TemplateCatalogueCard;
  platform: Pick<TemplatesPlatform, 'cataloguePicture'>;
  offline: boolean;
  onOpen(picture: string | null): void;
}) {
  const { card } = props;
  const { template } = card;
  const [box, picture] = usePicture(props.platform, card, props.offline);
  const badge = BADGES[card.state];
  const bedrock = listedBedrockWords(card.shown);
  const id = `get-more-template-${template.id}`;
  return (
    <div
      ref={box}
      className="flex min-w-0 flex-col gap-1.5 rounded border border-border p-2"
      data-testid={id}
      data-state={card.state}
    >
      {badge !== null && (
        <span className="flex flex-wrap items-center gap-1.5">
          <span className={badgeClass} data-testid={`${id}-badge`}>
            {badge}
          </span>
        </span>
      )}
      {card.shown !== null && (
        <TemplateCardBody
          manifest={listedManifest(template, card.shown)}
          picture={picture}
          testId={`${id}-card`}
        />
      )}
      {bedrock !== null && (
        <p className="m-0 text-sm" data-testid={`${id}-bedrock`}>
          {bedrock}
        </p>
      )}
      {card.shown !== null && (
        <p className="m-0 text-muted text-xs" data-testid={`${id}-date`}>
          {`Listed on ${card.shown.date}.`}
        </p>
      )}
      {card.state === 'recalled' && (
        <p className="m-0 text-error text-xs" data-testid={`${id}-recalled`}>
          {templateRecalledWords(card.recalledWhy ?? '')}
        </p>
      )}
      {card.notWorking !== null && (
        <p className="m-0 text-error text-xs" data-testid={`${id}-not-working`}>
          {doesNotWorkWords(card.notWorking)}
        </p>
      )}
      <div>
        <Button data-testid={`${id}-open`} onClick={() => props.onOpen(picture)}>
          {WORDS.seeIt}
        </Button>
      </div>
    </div>
  );
}

/** The plugins a template's shown version needs that are not installed. */
function missingFor(
  card: TemplateCatalogueCard,
  pluginIndex: CatalogueIndex | null,
  installed: ReadonlySet<string>,
): NeededPlugin[] {
  return Object.keys(card.shown?.plugins ?? {})
    .filter((id) => !installed.has(id) && !/^(?:msm|minecraft)(?:\.|$)/.test(id))
    .sort()
    .map((id) => {
      const listed = pluginIndex?.plugins.find((plugin) => plugin.id === id);
      return { id, name: listed?.name ?? id, listed: listed !== undefined };
    });
}

/** The Templates tab. */
export default function TemplatesTab(props: TemplatesTabProps) {
  const { platform } = props;
  const filterId = useId();
  const orderId = useId();
  const [view, setView] = useState<TemplateCatalogueView | null>(null);
  const [kept, setKept] = useState<readonly TemplateListItem[]>([]);
  const [query, setQuery] = useState('');
  const [order, setOrder] = useState<TemplateOrder>('newest');
  const [open, setOpen] = useState<{ id: string; picture: string | null } | null>(
    props.focusId == null ? null : { id: props.focusId, picture: null },
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    platform.catalogue({ refresh: 'open' }).then(
      (answer) => {
        if (live) setView(answer);
      },
      (problem: unknown) => {
        if (live) setError(`The catalogue could not be read. ${errorText(problem)}`);
      },
    );
    platform.list().then(
      (list) => {
        if (live) setKept(list);
      },
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [platform]);

  const index: TemplateIndex | null = view?.open === true ? view.index : null;
  const cards = useMemo(() => (index === null ? [] : templateCards(index, kept)), [index, kept]);
  const shown = useMemo(() => {
    const lower = query.trim().toLowerCase();
    const ordered = orderTemplateCards(cards, order);
    return lower === ''
      ? ordered
      : exactFirst(
          ordered,
          query,
          (card) => templateCardTexts(card).some((text) => text.toLowerCase().includes(lower)),
          templateCardTexts,
        );
  }, [cards, query, order]);
  const openCard =
    open === null ? null : (cards.find((card) => card.template.id === open.id) ?? null);

  if (view === null) {
    return (
      <div className="flex flex-col gap-1" data-testid="get-more-templates">
        {error === null ? (
          <p className="m-0 text-muted text-sm" data-testid="get-more-templates-loading">
            {WORDS.reading}
          </p>
        ) : (
          <p role="alert" className="m-0 text-error text-sm" data-testid="get-more-templates-error">
            {error}
          </p>
        )}
      </div>
    );
  }

  if (!view.open || view.state === 'not-open') {
    return (
      <div className="flex flex-col gap-1" data-testid="get-more-templates" data-state="not-open">
        <p className="m-0 text-sm" data-testid="get-more-templates-not-open">
          {view.message ?? 'The catalogue is not open yet.'}
        </p>
      </div>
    );
  }

  const offline = view.state === 'offline';
  return (
    <div
      className="flex min-w-0 flex-col gap-2"
      data-testid="get-more-templates"
      data-state={view.state}
    >
      {view.message !== null && (
        <p
          className={`m-0 text-sm ${view.state === 'refused' ? 'text-error' : ''}`}
          data-testid={`get-more-templates-${view.state}`}
        >
          {view.message}
        </p>
      )}
      {openCard !== null && index !== null ? (
        <TemplatePage
          card={openCard}
          index={index}
          platform={platform}
          offline={offline}
          picture={open?.picture ?? null}
          missing={missingFor(openCard, props.pluginIndex, props.installedPlugins)}
          {...(props.onGetPlugin === undefined ? {} : { onGetPlugin: props.onGetPlugin })}
          onBack={() => setOpen(null)}
          onKept={(record) => {
            setKept((list) => [
              { ...record, recall: null },
              ...list.filter((item) => !(item.id === record.id && item.version === record.version)),
            ]);
          }}
          {...(props.onAddToMod === undefined ? {} : { onAddToMod: props.onAddToMod })}
          {...(props.add === undefined ? {} : { add: props.add })}
          {...(props.modOpen === undefined ? {} : { modOpen: props.modOpen })}
          {...(props.onSeeItDrawn === undefined ? {} : { onSeeItDrawn: props.onSeeItDrawn })}
          {...(props.webgl === undefined ? {} : { webgl: props.webgl })}
        />
      ) : (
        index !== null && (
          <>
            <span className="flex flex-wrap items-center gap-1.5">
              <label htmlFor={filterId} className="text-sm">
                {WORDS.find}
              </label>
              <input
                id={filterId}
                type="search"
                className="min-w-0 flex-1 rounded border border-border bg-bg px-1.5 py-0.5 text-sm"
                data-testid="get-more-templates-filter"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
              <label htmlFor={orderId} className="text-sm">
                {WORDS.order}
              </label>
              <select
                id={orderId}
                className="rounded border border-border bg-bg px-1.5 py-0.5 text-sm"
                data-testid="get-more-templates-order"
                value={order}
                onChange={(event) => setOrder(event.target.value as TemplateOrder)}
              >
                <option value="newest">{WORDS.newest}</option>
                <option value="name">{WORDS.byName}</option>
              </select>
            </span>
            {cards.length === 0 ? (
              <p className="m-0 text-muted text-sm" data-testid="get-more-templates-empty">
                {WORDS.empty}
              </p>
            ) : shown.length === 0 ? (
              <p className="m-0 text-muted text-sm" data-testid="get-more-templates-none">
                {WORDS.none}
              </p>
            ) : (
              <div className="flex flex-col gap-1.5" data-testid="get-more-templates-cards">
                {shown.map((card) => (
                  <TemplateCard
                    key={card.template.id}
                    card={card}
                    platform={platform}
                    offline={offline}
                    onOpen={(picture) => setOpen({ id: card.template.id, picture })}
                  />
                ))}
              </div>
            )}
          </>
        )
      )}
      {open !== null && openCard === null && index !== null && (
        <p className="m-0 text-muted text-sm" data-testid="get-more-templates-not-listed">
          {WORDS.notListed}
        </p>
      )}
    </div>
  );
}
