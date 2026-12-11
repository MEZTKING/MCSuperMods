/**
 * **Credit and licence** (ADR 0151 D8, D13; B1248): where a brought-in mod came from, who made
 * it, its version, when it was brought in and its licence in words (B1245's licence line, whose
 * words B1253 finishes); for a mod made here, that nothing in it was brought in.
 *
 * @packageDocumentation
 */

import { LicenceLine } from '../../components/bring-in/LicenceLine';
import { listWords } from '../model';
import type { WhatsInModPart, WhatsInModPartProps } from '.';

/** A date and time of a record as a day in words ("11 December 2026"). */
export function dayWords(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? iso
    : date.toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        timeZone: 'UTC',
      });
}

function Credit({ model }: WhatsInModPartProps) {
  if (model.sources.length === 0) {
    return (
      <p className="text-sm" data-testid="whats-in-mod-made-here">
        Made in MCSuperMods: nothing in it was brought in from a pack or mod.
      </p>
    );
  }
  return (
    <ul className="m-0 flex list-none flex-col gap-2 p-0" data-testid="whats-in-mod-sources">
      {model.sources.map((record) => (
        <li
          key={`${record.sha512} ${record.broughtIn}`}
          className="flex flex-col gap-1 rounded border border-border bg-panel px-2 py-1.5"
          data-testid="whats-in-mod-source"
        >
          <span className="text-sm">
            <span className="font-medium">{record.name}</span>
            {record.version !== undefined && <span className="text-muted"> {record.version}</span>}
            {record.authors.length > 0 && <> by {listWords(record.authors)}</>}
          </span>
          <span className="text-muted text-xs">Brought in on {dayWords(record.broughtIn)}.</span>
          <LicenceLine
            licenceId={record.licence.id ?? null}
            licenceName={record.licence.name ?? null}
            licenceUrl={record.licence.url ?? null}
            author={record.authors[0] ?? null}
            testId="whats-in-mod-licence"
          />
          {record.link !== undefined && (
            <a
              href={record.link}
              target="_blank"
              rel="noreferrer"
              className="self-start text-accent text-sm underline-offset-2 hover:underline"
            >
              Where it came from
            </a>
          )}
        </li>
      ))}
    </ul>
  );
}

export const part: WhatsInModPart = {
  id: 'credit',
  order: 90,
  title: 'Credit and licence',
  shows: () => true,
  Part: Credit,
};
