/**
 * One result of **Find online** (ADR 0151 D3; B1245): the project's picture, name, author,
 * downloads in words, when it last changed, the licence line, **Open on Modrinth** (in the
 * browser) and **Bring it in**, with the download's state under it.
 *
 * The picture is a drawn stand-in (the project's letters on a colour from its name): the page's
 * content rules show pictures only from the app itself, and nothing is fetched that the user did
 * not ask for. Modrinth's own picture shown through main is a follow-up.
 *
 * @packageDocumentation
 */

import type { ModrinthHit } from '@msm/interop';
import { Download, ExternalLink } from 'lucide-react';
import { monogram, monogramHue, openedAgo } from '../home/recent-summary';
import { buttonClass, primaryButtonClass } from '../ui/Button';
import { LicenceLine } from './LicenceLine';

/** What became of a result's **Bring it in**. */
export type ResultDownloadState =
  | { state: 'idle' }
  | { state: 'finding' }
  | { state: 'downloading'; fileName: string; size: number }
  | { state: 'checked'; fileName: string }
  | { state: 'failed'; message: string };

/** The sentence a checked download shows (ADR 0151 D3). */
export const CHECKED_SENTENCE = 'Checked: this is the file Modrinth lists.';

/** The kinds of page modrinth.com has for the types Find online searches (modpacks: B1343). */
const PAGE_KINDS = new Set(['mod', 'datapack', 'resourcepack', 'modpack']);

/** The project's page on modrinth.com, for **Open on Modrinth**. */
export function modrinthPageUrl(hit: Pick<ModrinthHit, 'slug' | 'types'>, type: string): string {
  const kind = PAGE_KINDS.has(type)
    ? type
    : (hit.types.find((t) => PAGE_KINDS.has(t)) ?? 'project');
  return `https://modrinth.com/${kind}/${encodeURIComponent(hit.slug)}`;
}

/** A download count in words: exact below a thousand, then thousands, then millions. */
export function downloadsWords(downloads: number): string {
  const count = Math.max(0, Math.floor(downloads));
  if (count === 1) return '1 download';
  if (count < 1000) return `${count} downloads`;
  if (count < 1_000_000)
    return `${Math.floor(count / 1000).toLocaleString('en-GB')} thousand downloads`;
  const millions = count / 1_000_000;
  const shown =
    millions >= 10 ? Math.floor(millions).toString() : (Math.floor(millions * 10) / 10).toString();
  return `${shown} million downloads`;
}

/** When the project last changed, in words ("Updated 3 weeks ago"); empty when not known. */
export function updatedWords(updated: string, now: number): string {
  const ago = openedAgo(updated, now);
  return ago === '' ? '' : `Updated ${ago}`;
}

/** A file's size in words. */
export function fileSizeWords(bytes: number): string {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1)} GB`;
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  return `${Math.max(1, Math.ceil(bytes / 1024))} KB`;
}

/** Props of {@link ResultCard}. */
export interface ResultCardProps {
  hit: ModrinthHit;
  /** The chip the search was made with (names the page on modrinth.com). */
  type: string;
  download: ResultDownloadState;
  /** Another result is being brought in: this one waits. */
  busy: boolean;
  now: number;
  onBringIn(hit: ModrinthHit): void;
}

/** One project found online, as a whole card. */
export function ResultCard(props: ResultCardProps) {
  const { hit, download } = props;
  const updated = updatedWords(hit.updated, props.now);
  const working = download.state === 'finding' || download.state === 'downloading';
  return (
    <li
      className="flex flex-col gap-2 rounded-card border border-border bg-panel p-3"
      data-testid="bring-in-result"
      data-project={hit.projectId}
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-control font-semibold text-lg text-white"
          style={{ backgroundColor: `hsl(${monogramHue(hit.title)} 45% 40%)` }}
          data-testid="bring-in-result-picture"
        >
          {monogram(hit.title)}
        </span>
        <div className="flex min-w-0 flex-col">
          <h3 className="truncate font-semibold text-base" title={hit.title}>
            {hit.title}
          </h3>
          {hit.author !== '' && <p className="truncate text-muted text-sm">by {hit.author}</p>}
          <p className="text-muted text-sm">
            {downloadsWords(hit.downloads)}
            {updated === '' ? '' : ` · ${updated}`}
          </p>
        </div>
      </div>
      {hit.description !== '' && <p className="line-clamp-3 text-sm">{hit.description}</p>}
      <LicenceLine
        licenceId={hit.licenceId}
        author={hit.author === '' ? null : hit.author}
        compact
        testId="bring-in-result-licence"
      />
      <div className="mt-auto flex flex-wrap items-center gap-2">
        <button
          type="button"
          className={`${primaryButtonClass} gap-1.5`}
          disabled={props.busy || working}
          onClick={() => props.onBringIn(hit)}
          data-testid="bring-in-result-bring"
        >
          <Download size={14} aria-hidden />
          Bring it in
        </button>
        <a
          href={modrinthPageUrl(hit, props.type)}
          target="_blank"
          rel="noreferrer"
          className={`${buttonClass} gap-1.5 px-3`}
          data-testid="bring-in-result-open"
        >
          <ExternalLink size={14} aria-hidden />
          Open on Modrinth
        </a>
      </div>
      <DownloadLine download={download} />
    </li>
  );
}

/** The download's state under a card, read out as it changes. */
function DownloadLine({ download }: { download: ResultDownloadState }) {
  let text = '';
  if (download.state === 'finding') text = 'Finding the newest file…';
  else if (download.state === 'downloading') {
    text = `Downloading ${download.fileName} (${fileSizeWords(download.size)})…`;
  } else if (download.state === 'checked') text = CHECKED_SENTENCE;
  else if (download.state === 'failed') text = download.message;
  if (text === '') return null;
  const working = download.state === 'finding' || download.state === 'downloading';
  return (
    <div className="flex flex-col gap-1" aria-live="polite">
      {working && (
        <progress
          className="h-1.5 w-full"
          aria-label="Downloading"
          data-testid="bring-in-result-progress"
        />
      )}
      <p
        className={`text-sm ${download.state === 'failed' ? 'text-error' : 'text-muted'}`}
        role={download.state === 'failed' ? 'alert' : undefined}
        data-testid="bring-in-result-state"
      >
        {text}
      </p>
    </div>
  );
}
