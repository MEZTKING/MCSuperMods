/**
 * The Modpack Studio's **What players get** (B750): the mods list as the launcher will show it,
 * one line a mod with its name, version and where it comes from (`players-get.ts`), following
 * every change of the modpack at once. The jar file names show only under the Studio's More
 * options (`modpack-player-files`).
 *
 * Test ids: `modpack-players-get`, `modpack-player-mod` (each row, `data-from` `msm` or
 * `modrinth`), `modpack-players-count`.
 *
 * @packageDocumentation
 */

import { useId } from 'react';
import { type PlayerModRow, SOURCE_WORDS } from './players-get';

/** The words of What players get. */
export const PLAYERS_GET_WORDS = {
  heading: 'What players get',
  intro: 'The mods list players see in their launcher when they play this modpack.',
  count: (count: number): string => (count === 1 ? '1 mod' : `${count} mods`),
  versionInFile: 'Version in its file',
  name: 'Mod',
  version: 'Version',
  from: 'From',
} as const;

/** What players get. */
export function PlayersGet(props: { rows: readonly PlayerModRow[] }) {
  const headingId = useId();
  return (
    <section className="flex flex-col gap-1" aria-labelledby={headingId}>
      <div className="flex flex-wrap items-baseline gap-2">
        <h3 id={headingId} className="font-semibold text-sm">
          {PLAYERS_GET_WORDS.heading}
        </h3>
        <span className="text-muted text-xs" data-testid="modpack-players-count">
          {PLAYERS_GET_WORDS.count(props.rows.length)}
        </span>
      </div>
      <p className="text-muted text-xs">{PLAYERS_GET_WORDS.intro}</p>
      <div className="overflow-hidden rounded-md border border-border">
        <div
          aria-hidden
          className="grid grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1.3fr)] gap-2 border-border border-b bg-bg px-2 py-1 text-muted text-xs"
        >
          <span>{PLAYERS_GET_WORDS.name}</span>
          <span>{PLAYERS_GET_WORDS.version}</span>
          <span>{PLAYERS_GET_WORDS.from}</span>
        </div>
        <ul
          aria-labelledby={headingId}
          className="m-0 list-none p-0"
          data-testid="modpack-players-get"
        >
          {props.rows.map((row) => (
            <li
              key={`${row.from}:${row.fileName ?? row.name}`}
              data-testid="modpack-player-mod"
              data-from={row.from}
              className="grid grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1.3fr)] gap-2 px-2 py-1 text-sm odd:bg-panel even:bg-bg"
            >
              <span className="truncate font-medium" title={row.name}>
                {row.name}
              </span>
              <span
                className="truncate text-muted"
                title={row.version ?? PLAYERS_GET_WORDS.versionInFile}
              >
                {row.version ?? PLAYERS_GET_WORDS.versionInFile}
              </span>
              <span className="truncate text-muted" title={SOURCE_WORDS[row.from]}>
                {SOURCE_WORDS[row.from]}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
