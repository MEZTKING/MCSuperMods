/**
 * Get more (ADR 0137 D9, D14; B858): the plugins of MCSuperMods' catalogue, read by main from
 * its signed index. A card per plugin, the filter box with the app's one matcher, and a plugin's
 * page with its pictures, **What it adds**, **What it may do**, its versions and what changed,
 * and **Add it** (or **Update**), which downloads the version, checks it against the index and
 * opens the question before install. A version that is recalled or needs a newer MCSuperMods is
 * never offered.
 *
 * Without the catalogue's key the page says the catalogue is not open yet; offline, it says so,
 * and the plugins you have work as before.
 *
 * A lazy chunk of its own, loaded when Get more is opened.
 *
 * @packageDocumentation
 */

import { useEffect, useId, useMemo, useState } from 'react';
import type {
  CatalogueView,
  PluginsOverview,
  PluginsPlatform,
  StagedPluginPackage,
} from '../../../../shared/platform';
import { exactFirst } from '../../search/local-match';
import { Button } from '../ui/Button';
import { MoreOptions } from '../ui/MoreOptions';
import {
  type ApiCheck,
  appApiCheck,
  type CatalogueCard,
  catalogueCards,
  doesNotWorkWords,
  notWorkingWith,
  recallOf,
} from './catalogue-model';
import { capabilityLines, NOTHING_MORE, permissionLines } from './permission-words';

/** What Get more needs of main. */
export type GetMorePlatform = Required<
  Pick<PluginsPlatform, 'catalogue' | 'cataloguePicture' | 'stageFromCatalogue'>
>;

/** Props of {@link GetMore}. */
export interface GetMoreProps {
  platform: GetMorePlatform;
  /** The plugins installed, for "Added" and "Update ready". */
  overview: PluginsOverview | null;
  /** A plugin whose page opens first (a mod's **Get it**). */
  focusId?: string | null;
  /** A checked version, staged: the page opens the question before install. */
  onStaged(staged: StagedPluginPackage): void;
  /** Whether this MCSuperMods' plugin API satisfies a range (tests). */
  apiOk?: ApiCheck;
}

/** The words of a card's badge. */
const STATE_WORDS = {
  add: null,
  added: 'Added',
  update: 'Update ready',
  'needs-newer': 'Needs a newer MCSuperMods',
  'does-not-work': null,
  recalled: 'Turned off by MCSuperMods',
} as const;

const badgeClass =
  'inline-flex items-center rounded border border-border bg-bg px-1.5 py-px text-xs leading-4';

const errorText = (problem: unknown): string =>
  problem instanceof Error ? problem.message : String(problem);

/** Get more. */
export function GetMore(props: GetMoreProps) {
  const { platform } = props;
  const apiOk = props.apiOk ?? appApiCheck;
  const filterId = useId();
  const [view, setView] = useState<CatalogueView | null>(null);
  const [query, setQuery] = useState('');
  const [openId, setOpenId] = useState<string | null>(props.focusId ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    platform
      .catalogue('open')
      .then((answer) => {
        if (live) setView(answer);
      })
      .catch((problem: unknown) => {
        if (live) setError(`The catalogue could not be read. ${errorText(problem)}`);
      });
    return () => {
      live = false;
    };
  }, [platform]);

  const index = view?.index ?? null;
  const cards = useMemo(
    () => (index === null ? [] : catalogueCards(index, props.overview, apiOk)),
    [index, props.overview, apiOk],
  );
  const shown = useMemo(() => {
    const lower = query.trim().toLowerCase();
    return exactFirst(
      cards,
      query,
      (card) => card.plugin.name.toLowerCase().includes(lower) || card.plugin.id.includes(lower),
      (card) => [
        card.plugin.name,
        card.plugin.sentence,
        card.plugin.author,
        card.plugin.id,
        ...capabilityLines(card.offered?.capabilities ?? card.newest?.capabilities ?? []),
      ],
    );
  }, [cards, query]);
  const open = openId === null ? null : (cards.find((card) => card.plugin.id === openId) ?? null);

  const add = async (card: CatalogueCard): Promise<void> => {
    if (card.offered === null) return;
    setBusy(true);
    setError(null);
    try {
      const answer = await platform.stageFromCatalogue(card.plugin.id, card.offered.version);
      if (answer.ok) props.onStaged(answer.staged);
      else setError(`${card.plugin.name} could not be added. ${answer.message}`);
    } catch (problem) {
      setError(`${card.plugin.name} could not be added. ${errorText(problem)}`);
    }
    setBusy(false);
  };

  if (view === null) {
    return (
      <div className="flex flex-col gap-1" data-testid="get-more">
        {error === null ? (
          <p className="text-sm text-muted" data-testid="get-more-loading">
            Reading the catalogue…
          </p>
        ) : (
          <p role="alert" className="text-sm text-error" data-testid="get-more-error">
            {error}
          </p>
        )}
      </div>
    );
  }

  if (view.state === 'not-open') {
    return (
      <div className="flex flex-col gap-1" data-testid="get-more">
        <p className="text-sm" data-testid="get-more-not-open">
          {view.message ?? 'The catalogue of plugins is not open yet.'}
        </p>
      </div>
    );
  }

  const offline = view.state === 'offline';
  return (
    <div className="flex flex-col gap-2" data-testid="get-more" data-state={view.state}>
      {view.message !== null && (
        <p
          className={`text-sm ${view.state === 'refused' ? 'text-error' : ''}`}
          data-testid={offline ? 'get-more-offline' : 'get-more-message'}
        >
          {view.message}
        </p>
      )}
      {open === null ? (
        <>
          {index !== null && (
            <span className="flex items-center gap-1.5">
              <label htmlFor={filterId} className="text-sm">
                Find a plugin
              </label>
              <input
                id={filterId}
                type="search"
                className="min-w-0 flex-1 rounded border border-border bg-bg px-1.5 py-0.5 text-sm"
                data-testid="get-more-filter"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </span>
          )}
          {index === null ? null : cards.length === 0 ? (
            <p className="text-sm text-muted" data-testid="get-more-empty">
              The catalogue has no plugins yet.
            </p>
          ) : shown.length === 0 ? (
            <p className="text-sm text-muted" data-testid="get-more-none">
              No plugin matches.
            </p>
          ) : (
            <div className="flex flex-col gap-1.5" data-testid="get-more-cards">
              {shown.map((card) => {
                const words = STATE_WORDS[card.state];
                return (
                  <div
                    key={card.plugin.id}
                    className="flex flex-col gap-1 rounded border border-border p-2"
                    data-testid={`get-more-${card.plugin.id}`}
                    data-state={card.state}
                  >
                    <span className="flex flex-wrap items-center gap-1.5 text-sm">
                      <span className="font-medium">{card.plugin.name}</span>
                      {words !== null && <span className={badgeClass}>{words}</span>}
                    </span>
                    <p className="text-sm">{card.plugin.sentence}</p>
                    <p className="text-xs text-muted">Made by {card.plugin.author}.</p>
                    {card.notWorking !== null && (
                      <p
                        className="text-xs text-error"
                        data-testid={`get-more-${card.plugin.id}-not-working`}
                      >
                        {doesNotWorkWords(card.notWorking)}
                      </p>
                    )}
                    <div>
                      <Button
                        data-testid={`get-more-${card.plugin.id}-open`}
                        onClick={() => setOpenId(card.plugin.id)}
                      >
                        See it
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      ) : (
        <PluginPage
          card={open}
          platform={platform}
          busy={busy}
          offline={offline}
          apiOk={apiOk}
          recalledWhy={(version) =>
            index === null ? null : (recallOf(index, open.plugin.id, version)?.reason ?? null)
          }
          onBack={() => setOpenId(null)}
          onAdd={() => void add(open)}
        />
      )}
      {openId !== null && open === null && index !== null && (
        <p className="text-sm text-muted" data-testid="get-more-not-listed">
          The catalogue does not list this plugin.
        </p>
      )}
      {error !== null && (
        <p role="alert" className="text-sm text-error" data-testid="get-more-error">
          {error}
        </p>
      )}
    </div>
  );
}

interface PluginPageProps {
  card: CatalogueCard;
  platform: GetMorePlatform;
  busy: boolean;
  offline: boolean;
  apiOk: ApiCheck;
  recalledWhy(version: string): string | null;
  onBack(): void;
  onAdd(): void;
}

/** One plugin's page. */
function PluginPage(props: PluginPageProps) {
  const { card, platform } = props;
  const { plugin } = card;
  const about = card.offered ?? card.newest ?? plugin.versions[0] ?? null;
  const adds = capabilityLines(about?.capabilities ?? []);
  const may = permissionLines(about?.permissions ?? []);
  const [pictures, setPictures] = useState<string[]>([]);

  useEffect(() => {
    let live = true;
    setPictures([]);
    void (async () => {
      const out: string[] = [];
      for (const path of plugin.pictures) {
        try {
          const data = await platform.cataloguePicture(plugin.id, path);
          if (data !== null) out.push(data);
        } catch {
          // A picture that cannot be read is left out.
        }
      }
      if (live) setPictures(out);
    })();
    return () => {
      live = false;
    };
  }, [platform, plugin.id, plugin.pictures]);

  return (
    <section
      className="flex flex-col gap-1.5"
      aria-label={plugin.name}
      data-testid={`get-more-page-${plugin.id}`}
    >
      <div>
        <Button data-testid="get-more-back" onClick={props.onBack}>
          All plugins
        </Button>
      </div>
      <h4 className="text-base font-semibold">{plugin.name}</h4>
      <p className="text-sm">{plugin.sentence}</p>
      <p className="text-xs text-muted">Made by {plugin.author}.</p>
      {pictures.length > 0 && (
        <div className="flex flex-wrap gap-1.5" data-testid="get-more-pictures">
          {pictures.map((data, number) => (
            <img
              key={number}
              src={`data:image/png;base64,${data}`}
              alt={`${plugin.name}, ${number + 1} of ${pictures.length}`}
              className="max-h-40 max-w-full rounded border border-border"
            />
          ))}
        </div>
      )}
      {adds.length > 0 && (
        <div className="flex flex-col gap-0.5" data-testid="get-more-adds">
          <h5 className="text-xs font-semibold">What it adds</h5>
          <p className="text-sm">{adds.join(', ')}.</p>
        </div>
      )}
      <div className="flex flex-col gap-0.5" data-testid="get-more-may">
        <h5 className="text-xs font-semibold">What it may do</h5>
        {may.length === 0 ? (
          <p className="text-sm">{NOTHING_MORE}</p>
        ) : (
          may.map((line) => (
            <p key={line.text} className="text-sm">
              {line.code === 'send' ? line.text : `${line.text}.`}
            </p>
          ))
        )}
      </div>
      {card.state === 'needs-newer' && (
        <p className="text-sm text-error" data-testid="get-more-needs-newer">
          This plugin needs a newer MCSuperMods, so it is not offered. Update MCSuperMods to add it.
        </p>
      )}
      {card.notWorking !== null && (
        <p className="text-sm text-error" data-testid="get-more-not-working">
          {doesNotWorkWords(card.notWorking)}
        </p>
      )}
      {card.state === 'recalled' && (
        <p className="text-sm text-error" data-testid="get-more-recalled">
          MCSuperMods turned this plugin off, so it is not offered.
        </p>
      )}
      {card.state === 'added' && (
        <p className="text-sm text-muted" data-testid="get-more-added">
          You have it.
        </p>
      )}
      {(card.state === 'add' || card.state === 'update') && card.offered !== null && (
        <div className="flex items-center gap-1.5">
          <Button
            data-testid="get-more-add"
            className="border-accent"
            disabled={props.busy || props.offline}
            onClick={props.onAdd}
          >
            {props.busy ? 'Getting it…' : card.state === 'update' ? 'Update' : 'Add it'}
          </Button>
          <span className="text-xs text-muted">
            You see what it may do before anything of it runs.
          </span>
        </div>
      )}
      <div className="flex flex-col gap-0.5" data-testid="get-more-versions">
        <h5 className="text-xs font-semibold">Versions and what changed</h5>
        <ul className="m-0 flex list-none flex-col gap-1 p-0">
          {plugin.versions.map((version) => {
            const recalled = props.recalledWhy(version.version);
            const newer = !props.apiOk(version.api);
            const broken = notWorkingWith(version);
            return (
              <li key={version.version} className="text-sm" data-version={version.version}>
                <span className="font-medium">{version.version}</span>
                <span className="text-xs text-muted"> {version.date}</span>
                {recalled !== null && (
                  <span className="text-xs text-error"> Turned off: {recalled}</span>
                )}
                {recalled === null && newer && (
                  <span className="text-xs text-muted"> Needs a newer MCSuperMods.</span>
                )}
                {recalled === null && !newer && broken !== null && (
                  <span className="text-xs text-muted"> {doesNotWorkWords(broken)}</span>
                )}
                <p className="m-0 whitespace-pre-line text-xs">{version.changelog}</p>
              </li>
            );
          })}
        </ul>
      </div>
      <MoreOptions storageKey="get-more-page" autoOpen={false}>
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2 gap-y-0.5 text-xs">
          <dt className="text-muted">Id</dt>
          <dd className="m-0 font-mono">{plugin.id}</dd>
          <dt className="text-muted">Licence</dt>
          <dd className="m-0">{plugin.licence}</dd>
          <dt className="text-muted">Source</dt>
          <dd className="m-0 break-all font-mono">{plugin.source}</dd>
          {about !== null && (
            <>
              <dt className="text-muted">Plugin API</dt>
              <dd className="m-0 font-mono">{about.api}</dd>
              <dt className="text-muted">SHA-256</dt>
              <dd className="m-0 break-all font-mono">{about.sha256}</dd>
            </>
          )}
        </dl>
      </MoreOptions>
    </section>
  );
}

export default GetMore;
