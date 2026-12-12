/**
 * **Find online** and **From another site**, two of Bring in a pack or mod's sources (ADR 0151 D1
 * and D3; B1245), hosted by the dialog (B1244).
 *
 * - **Find online** searches Modrinth through main (`onlinePacks:*`): the search box, the chips
 *   **Data packs**, **Resource packs**, **Mods** (mods for Fabric) and **Modpacks** (B1343: Fabric
 *   modpacks, whose **Bring it in** opens the Modpack Studio's review), the version line "For
 *   Minecraft <version>" with **Any version** under More options, the order (relevance, **Most
 *   downloaded**, **Newest**), result cards ({@link ResultCard}) and paging. Nothing is sent until
 *   the user presses **Search** or Enter; after that a chip, the order or a page asks again, one
 *   request at a time (a press while one runs waits for it, and only the newest press is sent).
 * - **Bring it in** on a card asks for the project's newest version for that Minecraft version and
 *   loader, downloads its primary file into MSM's download cache, where main checks it against
 *   Modrinth's SHA-512 ("Checked: this is the file Modrinth lists."; a mismatch is refused in
 *   Modrinth's words), and hands the dialog the download to open ({@link OnlineChosen}).
 * - **From another site** is one sentence with **Open CurseForge** and **Open Planet Minecraft**,
 *   opened in the browser.
 *
 * @packageDocumentation
 */

import type { ModrinthHit, ModrinthVersion, ModrinthVersionFile } from '@msm/interop';
import { primaryFile } from '@msm/interop';
import { ExternalLink, Search } from 'lucide-react';
import { type FormEvent, useCallback, useEffect, useId, useRef, useState } from 'react';
import type {
  BringInSource,
  OnlinePacksDownloaded,
  OnlinePacksPlatform,
  OnlinePacksSearchRequest,
} from '../../../../shared/bring-in';
import { openModpackBringIn } from '../../modpacks/open-bring-in';
import { buttonClass, primaryButtonClass } from '../ui/Button';
import { MoreOptions } from '../ui/MoreOptions';
import { ResultCard, type ResultDownloadState } from './ResultCard';

/** What a chip searches for. */
export type OnlineType = OnlinePacksSearchRequest['type'];

/** The order of the results. */
export type OnlineSort = NonNullable<OnlinePacksSearchRequest['sort']>;

/** The chips, in order. */
export const ONLINE_CHIPS: readonly { type: OnlineType; label: string }[] = Object.freeze([
  { type: 'datapack', label: 'Data packs' },
  { type: 'resourcepack', label: 'Resource packs' },
  { type: 'mod', label: 'Mods' },
  // ADR 0151 R3 (B1343): a modpack is brought in by the Modpack Studio, not this dialog.
  { type: 'modpack', label: 'Modpacks' },
]);

/** The orders, in order. */
export const ONLINE_SORTS: readonly { sort: OnlineSort; label: string }[] = Object.freeze([
  { sort: 'relevance', label: 'Best match' },
  { sort: 'downloads', label: 'Most downloaded' },
  { sort: 'newest', label: 'Newest' },
]);

/** Results a page. */
export const ONLINE_PAGE_SIZE = 20;

/** The loader mods are searched for (ADR 0151 D3: MSM makes Fabric mods). */
export const ONLINE_MOD_LOADER = 'fabric';

/** The loaders a version must name for each type (Modrinth's names). */
export function versionLoaders(type: OnlineType): string[] {
  if (type === 'mod' || type === 'modpack') return [ONLINE_MOD_LOADER];
  if (type === 'datapack') return ['datapack'];
  return ['minecraft'];
}

/** The search request for the box, chip, version and order (pure; the test reads it). */
export function searchRequestOf(options: {
  query: string;
  type: OnlineType;
  mcVersion: string | null;
  sort: OnlineSort;
  offset: number;
}): OnlinePacksSearchRequest {
  return {
    query: options.query.trim().slice(0, 200),
    type: options.type,
    mcVersion: options.mcVersion,
    ...(options.type === 'mod' || options.type === 'modpack' ? { loader: ONLINE_MOD_LOADER } : {}),
    sort: options.sort,
    offset: options.offset,
    limit: ONLINE_PAGE_SIZE,
  };
}

/** What **Bring it in** hands the dialog: the download to open, and what it came from. */
export interface OnlineChosen {
  /** Opens the checked file with `bringIn:open`. */
  source: Extract<BringInSource, { type: 'download' }>;
  download: OnlinePacksDownloaded;
  hit: ModrinthHit;
  version: ModrinthVersion;
  file: ModrinthVersionFile;
}

/** The sentence for a project with no file for the version and loader asked for. */
export function noVersionSentence(type: OnlineType, mcVersion: string | null): string {
  const what = type === 'mod' || type === 'modpack' ? 'Fabric file' : 'file';
  return mcVersion === null
    ? `This project has no ${what} to bring in.`
    : `This project has no ${what} for Minecraft ${mcVersion}. Try Any version under More options.`;
}

/** The sentence for a file Modrinth lists without a SHA-512 (it cannot be checked). */
export const NO_HASH_SENTENCE =
  'Modrinth does not list a check for this file, so MCSuperMods does not bring it in.';

type Results =
  | { state: 'idle' }
  | { state: 'searching' }
  | { state: 'failed'; message: string }
  | { state: 'shown'; hits: ModrinthHit[]; total: number; offset: number; type: OnlineType };

/** Props of {@link OnlineSource}. */
export interface OnlineSourceProps {
  platform: OnlinePacksPlatform;
  /** The open mod's Minecraft version (`Target.mcVersion`); none open: the default target's. */
  mcVersion: string;
  /** A file was downloaded and checked: the dialog opens it for the review. */
  onChosen(chosen: OnlineChosen): void;
  /** The clock for "Updated 3 weeks ago" (tests pass a fixed one). */
  now?: () => number;
}

/** **Find online**: Modrinth's search in the app (ADR 0151 D3). */
export function OnlineSource(props: OnlineSourceProps) {
  const { platform, mcVersion, onChosen } = props;
  const [query, setQuery] = useState('');
  const [type, setType] = useState<OnlineType>('datapack');
  const [sort, setSort] = useState<OnlineSort>('relevance');
  const [anyVersion, setAnyVersion] = useState(false);
  const [results, setResults] = useState<Results>({ state: 'idle' });
  const [downloads, setDownloads] = useState<Record<string, ResultDownloadState>>({});
  const [bringing, setBringing] = useState<string | null>(null);
  const searched = useRef(false);
  const running = useRef(false);
  const waiting = useRef<OnlinePacksSearchRequest | null>(null);
  const live = useRef(true);
  const searchId = useId();
  const now = props.now ?? Date.now;

  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);

  /** Sends one search; a press while one runs waits, and only the newest waiting one is sent. */
  const send = useCallback(
    async (request: OnlinePacksSearchRequest): Promise<void> => {
      if (running.current) {
        waiting.current = request;
        return;
      }
      running.current = true;
      setResults({ state: 'searching' });
      let next: OnlinePacksSearchRequest | null = request;
      while (next !== null) {
        const asked: OnlinePacksSearchRequest = next;
        waiting.current = null;
        const answer = await platform.search(asked).catch(() => null);
        if (!live.current) return;
        if (waiting.current === null) {
          if (answer === null) {
            setResults({
              state: 'failed',
              message:
                'Modrinth could not be reached. Check the internet connection and try again.',
            });
          } else if (!answer.ok) {
            setResults({ state: 'failed', message: answer.message });
          } else {
            setResults({
              state: 'shown',
              hits: answer.hits,
              total: answer.total,
              offset: answer.offset,
              type: asked.type,
            });
            setDownloads({});
          }
        }
        next = waiting.current;
      }
      running.current = false;
    },
    [platform],
  );

  const search = (options: {
    type?: OnlineType;
    sort?: OnlineSort;
    any?: boolean;
    offset?: number;
  }) => {
    searched.current = true;
    const any = options.any ?? anyVersion;
    void send(
      searchRequestOf({
        query,
        type: options.type ?? type,
        mcVersion: any ? null : mcVersion,
        sort: options.sort ?? sort,
        offset: options.offset ?? 0,
      }),
    );
  };

  const submit = (event: FormEvent): void => {
    event.preventDefault();
    search({});
  };

  // A chip, the order or Any version asks again only once the user has searched.
  const pickType = (next: OnlineType): void => {
    setType(next);
    if (searched.current) search({ type: next });
  };
  const pickSort = (next: OnlineSort): void => {
    setSort(next);
    if (searched.current) search({ sort: next });
  };
  const pickAny = (next: boolean): void => {
    setAnyVersion(next);
    if (searched.current) search({ any: next });
  };

  const setDownload = (id: string, state: ResultDownloadState): void => {
    if (live.current) setDownloads((all) => ({ ...all, [id]: state }));
  };

  const bringIn = async (hit: ModrinthHit, shownType: OnlineType): Promise<void> => {
    if (bringing !== null) return;
    setBringing(hit.projectId);
    const version = anyVersion ? null : mcVersion;
    try {
      setDownload(hit.projectId, { state: 'finding' });
      const versions = await platform.versions({
        id: hit.projectId,
        loaders: versionLoaders(shownType),
        mcVersion: version,
      });
      if (!versions.ok) {
        setDownload(hit.projectId, { state: 'failed', message: versions.message });
        return;
      }
      const newest = versions.versions[0];
      const file = newest === undefined ? null : primaryFile(newest);
      if (newest === undefined || file === null) {
        setDownload(hit.projectId, {
          state: 'failed',
          message: noVersionSentence(shownType, version),
        });
        return;
      }
      if (file.sha512 === '') {
        setDownload(hit.projectId, { state: 'failed', message: NO_HASH_SENTENCE });
        return;
      }
      setDownload(hit.projectId, {
        state: 'downloading',
        fileName: file.fileName,
        size: file.size,
      });
      const answer = await platform.download({
        file: { fileName: file.fileName, url: file.url, size: file.size, sha512: file.sha512 },
      });
      if (!answer.ok) {
        setDownload(hit.projectId, { state: 'failed', message: answer.message });
        return;
      }
      setDownload(hit.projectId, { state: 'checked', fileName: answer.download.fileName });
      if (!live.current) return;
      if (shownType === 'modpack') {
        // ADR 0151 R3 (B1343): the checked .mrpack opens in the Modpack Studio's review.
        openModpackBringIn({
          type: 'download',
          sha512: answer.download.sha512,
          fileName: answer.download.fileName,
        });
        return;
      }
      onChosen({
        source: {
          type: 'download',
          sha512: answer.download.sha512,
          fileName: answer.download.fileName,
        },
        download: answer.download,
        hit,
        version: newest,
        file,
      });
    } catch {
      setDownload(hit.projectId, {
        state: 'failed',
        message: 'Modrinth could not be reached. Check the internet connection and try again.',
      });
    } finally {
      if (live.current) setBringing(null);
    }
  };

  const shown = results.state === 'shown' ? results : null;
  const pages = shown === null ? 0 : Math.max(1, Math.ceil(shown.total / ONLINE_PAGE_SIZE));
  const page = shown === null ? 0 : Math.floor(shown.offset / ONLINE_PAGE_SIZE) + 1;

  return (
    <section className="flex flex-col gap-3" aria-label="Find online" data-testid="bring-in-online">
      <form
        className="flex flex-wrap items-center gap-2"
        aria-label="Search Modrinth"
        onSubmit={submit}
      >
        <label htmlFor={searchId} className="sr-only">
          Search Modrinth
        </label>
        <input
          id={searchId}
          type="search"
          className="min-h-[32px] min-w-0 flex-1 rounded-control border border-border bg-bg px-2 text-sm"
          placeholder="Search Modrinth"
          value={query}
          maxLength={200}
          onChange={(event) => setQuery(event.target.value)}
          data-testid="bring-in-online-query"
        />
        <button
          type="submit"
          className={`${primaryButtonClass} gap-1.5`}
          data-testid="bring-in-online-search"
        >
          <Search size={14} aria-hidden />
          Search
        </button>
      </form>
      <div className="flex flex-wrap items-center gap-2">
        <fieldset className="flex flex-wrap gap-1.5">
          <legend className="sr-only">What to find</legend>
          {ONLINE_CHIPS.map((chip) => (
            <button
              key={chip.type}
              type="button"
              aria-pressed={type === chip.type}
              className={`inline-flex min-h-[28px] items-center rounded-full border px-3 text-sm ${
                type === chip.type
                  ? 'border-accent bg-accent text-on-accent'
                  : 'border-border-strong bg-panel hover:border-accent'
              }`}
              onClick={() => pickType(chip.type)}
              data-testid={`bring-in-online-chip-${chip.type}`}
            >
              {chip.label}
            </button>
          ))}
        </fieldset>
        <label className="ml-auto flex items-center gap-1.5 text-sm">
          Order
          <select
            className="min-h-[28px] rounded-control border border-border bg-bg px-1 text-sm"
            value={sort}
            onChange={(event) => pickSort(event.target.value as OnlineSort)}
            data-testid="bring-in-online-sort"
          >
            {ONLINE_SORTS.map((option) => (
              <option key={option.sort} value={option.sort}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="text-muted text-sm" data-testid="bring-in-online-version">
        {anyVersion ? 'For any Minecraft version' : `For Minecraft ${mcVersion}`}
        {type === 'mod' || type === 'modpack' ? ', made for Fabric' : ''}
      </p>
      <MoreOptions storageKey="bring-in-online">
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={anyVersion}
            onChange={(event) => pickAny(event.target.checked)}
            data-testid="bring-in-online-any-version"
          />
          Any version
        </label>
      </MoreOptions>
      <div aria-live="polite" className="flex flex-col gap-3">
        {type === 'modpack' && (
          <p className="text-muted text-sm" data-testid="bring-in-online-modpack-note">
            A modpack opens in the Modpack Studio, where you see what it is made of before it comes
            in.
          </p>
        )}
        {results.state === 'idle' && (
          <p className="text-muted text-sm" data-testid="bring-in-online-idle">
            Type what you are looking for, then press Search. Nothing is sent until you do.
          </p>
        )}
        {results.state === 'searching' && (
          <p className="text-muted text-sm" data-testid="bring-in-online-searching">
            Searching Modrinth…
          </p>
        )}
        {results.state === 'failed' && (
          <p className="text-error text-sm" role="alert" data-testid="bring-in-online-failed">
            {results.message}
          </p>
        )}
        {shown !== null && shown.hits.length === 0 && (
          <p className="text-muted text-sm" data-testid="bring-in-online-none">
            Nothing found. Try other words, another chip or Any version.
          </p>
        )}
        {shown !== null && shown.hits.length > 0 && (
          <>
            <p className="text-muted text-sm" data-testid="bring-in-online-count">
              {shown.total === 1 ? '1 found' : `${shown.total.toLocaleString('en-GB')} found`}
            </p>
            <ul
              className="grid grid-cols-[repeat(auto-fill,minmax(242px,1fr))] gap-3"
              aria-label="Found on Modrinth"
              data-testid="bring-in-online-results"
            >
              {shown.hits.map((hit) => (
                <ResultCard
                  key={hit.projectId}
                  hit={hit}
                  type={shown.type}
                  download={downloads[hit.projectId] ?? { state: 'idle' }}
                  busy={bringing !== null && bringing !== hit.projectId}
                  now={now()}
                  onBringIn={(chosen) => void bringIn(chosen, shown.type)}
                />
              ))}
            </ul>
            {pages > 1 && (
              <nav className="flex items-center justify-center gap-2" aria-label="Pages">
                <button
                  type="button"
                  className={buttonClass}
                  disabled={page <= 1}
                  onClick={() => search({ offset: shown.offset - ONLINE_PAGE_SIZE })}
                  data-testid="bring-in-online-previous"
                >
                  Previous
                </button>
                <span className="text-sm" data-testid="bring-in-online-page">
                  Page {page} of {pages.toLocaleString('en-GB')}
                </span>
                <button
                  type="button"
                  className={buttonClass}
                  disabled={page >= pages}
                  onClick={() => search({ offset: shown.offset + ONLINE_PAGE_SIZE })}
                  data-testid="bring-in-online-next"
                >
                  Next
                </button>
              </nav>
            )}
          </>
        )}
      </div>
    </section>
  );
}

/** The sentence of **From another site** (ADR 0151 D1). */
export const ANOTHER_SITE_SENTENCE = 'Download it in your browser, then bring it in From a file.';

/** The sites **From another site** opens in the browser. */
export const ANOTHER_SITES: readonly { label: string; url: string }[] = Object.freeze([
  { label: 'Open CurseForge', url: 'https://www.curseforge.com/minecraft' },
  { label: 'Open Planet Minecraft', url: 'https://www.planetminecraft.com/' },
]);

/** **From another site**: one sentence and the sites, opened in the browser (ADR 0151 D3). */
export function AnotherSiteSource() {
  return (
    <section
      className="flex flex-col gap-3"
      aria-label="From another site"
      data-testid="bring-in-another-site"
    >
      <p className="text-sm">{ANOTHER_SITE_SENTENCE}</p>
      <div className="flex flex-wrap gap-2">
        {ANOTHER_SITES.map((site) => (
          <a
            key={site.url}
            href={site.url}
            target="_blank"
            rel="noreferrer"
            className={`${buttonClass} gap-1.5 px-3`}
          >
            <ExternalLink size={14} aria-hidden />
            {site.label}
          </a>
        ))}
      </div>
    </section>
  );
}
