/**
 * **From my game**, one of Bring in a pack or mod's sources (ADR 0151 D1; B1245), hosted by the
 * dialog (B1244): the resource packs, worlds' data packs and mods of every game folder MSM finds
 * (`bringIn:gameSources`, read-only, listed by main), grouped by the instance or launcher they are
 * in, data packs named with their world, with a filter. Choosing one hands the dialog the source
 * to open (`{ type: 'game', id }`); nothing is read before that.
 *
 * @packageDocumentation
 */

import { Box, FileArchive, Folder, Package } from 'lucide-react';
import { useEffect, useId, useMemo, useState } from 'react';
import type {
  BringInGameSource,
  BringInGameSourceType,
  BringInPlatform,
  BringInSource,
} from '../../../../shared/bring-in';
import { fileSizeWords } from './ResultCard';

/** The headings of each type, in the order shown. */
export const GAME_SOURCE_TYPES: readonly { type: BringInGameSourceType; heading: string }[] =
  Object.freeze([
    { type: 'resourcepack', heading: 'Resource packs' },
    { type: 'datapack', heading: 'Data packs' },
    { type: 'mod', heading: 'Mods' },
  ]);

/** One game folder's sources, by type. */
export interface GameFolderGroup {
  id: string;
  name: string;
  byType: { type: BringInGameSourceType; heading: string; sources: BringInGameSource[] }[];
  count: number;
}

/** True when a source matches the filter's words (its name, its world's or its game folder's). */
export function gameSourceMatches(source: BringInGameSource, filter: string): boolean {
  const words = filter
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter((word) => word !== '');
  if (words.length === 0) return true;
  const text = [source.name, source.world?.name ?? '', source.gameFolder.name]
    .join(' ')
    .toLowerCase();
  return words.every((word) => text.includes(word));
}

/** The sources grouped by game folder, then type, then (data packs) world and name (pure). */
export function groupGameSources(
  sources: readonly BringInGameSource[],
  filter: string,
): GameFolderGroup[] {
  const folders = new Map<string, { name: string; sources: BringInGameSource[] }>();
  for (const source of sources) {
    if (!gameSourceMatches(source, filter)) continue;
    const folder = folders.get(source.gameFolder.id) ?? {
      name: source.gameFolder.name,
      sources: [],
    };
    folder.sources.push(source);
    folders.set(source.gameFolder.id, folder);
  }
  const byName = (a: string, b: string): number => a.localeCompare(b, 'en-GB');
  return [...folders.entries()]
    .map(([id, folder]) => ({
      id,
      name: folder.name,
      count: folder.sources.length,
      byType: GAME_SOURCE_TYPES.map(({ type, heading }) => ({
        type,
        heading,
        sources: folder.sources
          .filter((source) => source.type === type)
          .sort(
            (a, b) => byName(a.world?.name ?? '', b.world?.name ?? '') || byName(a.name, b.name),
          ),
      })).filter((group) => group.sources.length > 0),
    }))
    .sort((a, b) => byName(a.name, b.name));
}

type Listing =
  | { state: 'reading' }
  | { state: 'failed' }
  | { state: 'shown'; sources: BringInGameSource[]; cut: boolean };

/** Props of {@link GameSource}. */
export interface GameSourceProps {
  platform: Pick<BringInPlatform, 'gameSources'>;
  /** One was chosen: the dialog opens it for the review. */
  onChosen(source: Extract<BringInSource, { type: 'game' }>, chosen: BringInGameSource): void;
}

/** The sentence when no game folder holds a pack or mod. */
export const NO_GAME_SOURCES =
  'MCSuperMods found no resource packs, data packs or mods in your game folders.';

/** **From my game**: the game's own packs and mods, read-only. */
export function GameSource(props: GameSourceProps) {
  const { platform, onChosen } = props;
  const [listing, setListing] = useState<Listing>({ state: 'reading' });
  const [filter, setFilter] = useState('');
  const filterId = useId();

  useEffect(() => {
    let live = true;
    platform
      .gameSources()
      .then((answer) => {
        if (live) setListing({ state: 'shown', sources: answer.sources, cut: answer.cut });
      })
      .catch(() => {
        if (live) setListing({ state: 'failed' });
      });
    return () => {
      live = false;
    };
  }, [platform]);

  const groups = useMemo(
    () => (listing.state === 'shown' ? groupGameSources(listing.sources, filter) : []),
    [listing, filter],
  );

  if (listing.state === 'reading') {
    return (
      <p className="text-muted text-sm" aria-live="polite" data-testid="bring-in-game-reading">
        Looking in your game folders…
      </p>
    );
  }
  if (listing.state === 'failed') {
    return (
      <p className="text-error text-sm" role="alert" data-testid="bring-in-game-failed">
        Your game folders could not be read. Try again, or bring it in From a file.
      </p>
    );
  }
  if (listing.sources.length === 0) {
    return (
      <p className="text-muted text-sm" data-testid="bring-in-game-none">
        {NO_GAME_SOURCES}
      </p>
    );
  }
  return (
    <section className="flex flex-col gap-3" aria-label="From my game" data-testid="bring-in-game">
      <label htmlFor={filterId} className="sr-only">
        Filter
      </label>
      <input
        id={filterId}
        type="search"
        className="min-h-[32px] rounded-control border border-border bg-bg px-2 text-sm"
        placeholder="Filter by name, world or instance"
        value={filter}
        onChange={(event) => setFilter(event.target.value)}
        data-testid="bring-in-game-filter"
      />
      {listing.cut && (
        <p className="text-muted text-sm" data-testid="bring-in-game-cut">
          Your game folders hold more than MCSuperMods lists here. Use the filter to find one.
        </p>
      )}
      {groups.length === 0 && (
        <p className="text-muted text-sm" data-testid="bring-in-game-no-match">
          Nothing matches the filter.
        </p>
      )}
      {groups.map((group) => (
        <section
          key={group.id}
          className="flex flex-col gap-2"
          aria-label={group.name}
          data-testid="bring-in-game-folder"
        >
          <h3 className="font-semibold text-base">{group.name}</h3>
          {group.byType.map((typeGroup) => (
            <div key={typeGroup.type} className="flex flex-col gap-1">
              <h4 className="text-muted text-sm">{typeGroup.heading}</h4>
              <ul className="flex flex-col gap-1">
                {typeGroup.sources.map((source) => (
                  <li key={source.id}>
                    <button
                      type="button"
                      className="flex min-h-[32px] w-full items-center gap-2 rounded-control border border-border bg-panel px-2 text-left text-sm hover:border-accent"
                      onClick={() => onChosen({ type: 'game', id: source.id }, source)}
                      data-testid="bring-in-game-source"
                      data-source={source.id}
                    >
                      <SourceIcon source={source} />
                      <span className="min-w-0 flex-1 truncate">{source.name}</span>
                      <span className="shrink-0 text-muted">{sourceDetail(source)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      ))}
    </section>
  );
}

/** The quiet words beside a source: its world, and its size or that it is a folder. */
export function sourceDetail(source: BringInGameSource): string {
  const parts: string[] = [];
  if (source.world !== null) parts.push(`in ${source.world.name}`);
  parts.push(source.isFolder || source.size === null ? 'a folder' : fileSizeWords(source.size));
  return parts.join(' · ');
}

function SourceIcon({ source }: { source: BringInGameSource }) {
  if (source.type === 'mod') return <Package size={14} aria-hidden className="shrink-0" />;
  if (source.isFolder) return <Folder size={14} aria-hidden className="shrink-0" />;
  return source.type === 'datapack' ? (
    <Box size={14} aria-hidden className="shrink-0" />
  ) : (
    <FileArchive size={14} aria-hidden className="shrink-0" />
  );
}
