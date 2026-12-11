/**
 * The lines of **What this mod does** (B1248): a list of {@link ModLine}s, each with its picture,
 * name, what it is, its sentence and note, and **Open** for each element it opens (a block's
 * look and its item's look each by name, ADR 0156 D7). Long lists show their first lines and
 * **Show all**, so a mod of thousands of things draws at once.
 *
 * @packageDocumentation
 */

import type { ElementRef } from '@msm/core';
import { type ReactNode, useEffect, useState } from 'react';
import { kindThingWords } from '../components/kind-words';
import { Button } from '../components/ui/Button';
import { pngDataUrl } from '../preview/bundle-source';
import type { ModLine } from './model';
import type { WhatsInModHost } from './parts';

/** How many lines a list shows before **Show all**. */
export const LINES_SHOWN = 40;

/** A picture of the mod's, read when shown: `assets/<ns>/<path>`. */
export function LinePicture(props: { path: string; host: WhatsInModHost; size?: number }) {
  const { path, host } = props;
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    const match = /^assets\/([^/]+)\/(.+)$/.exec(path);
    if (match === null) return;
    let live = true;
    host.readAsset(match[1] as string, match[2] as string).then(
      (bytes) => {
        if (live) setUrl(pngDataUrl(bytes));
      },
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [path, host]);
  const size = props.size ?? 24;
  return url === null ? (
    <span
      aria-hidden
      className="inline-block shrink-0 rounded bg-bg"
      style={{ width: size, height: size }}
    />
  ) : (
    <img
      src={url}
      alt=""
      width={size}
      height={size}
      className="shrink-0 rounded"
      style={{ imageRendering: 'pixelated' }}
    />
  );
}

/** The words of an Open button for one of a line's elements. */
function openWords(line: ModLine, ref: ElementRef, index: number): string {
  if (line.madeBy !== undefined) return 'Open what made it';
  if (line.open.length === 1 || index === 0) return 'Open';
  return `Open ${kindThingWords(ref.kind)}`;
}

/** Props of {@link LineList}. */
export interface LineListProps {
  readonly lines: readonly ModLine[];
  readonly host: WhatsInModHost;
  /** The list's test id. */
  readonly testId: string;
  /** More for a line, after its Open buttons. */
  readonly extra?: (line: ModLine) => ReactNode;
  /** Lines shown before **Show all** (default {@link LINES_SHOWN}). */
  readonly shown?: number;
}

/** The list. */
export function LineList(props: LineListProps) {
  const { lines, host, testId } = props;
  const [all, setAll] = useState(false);
  const limit = props.shown ?? LINES_SHOWN;
  const shown = all ? lines : lines.slice(0, limit);
  return (
    <div className="flex flex-col gap-1">
      <ul className="m-0 flex list-none flex-col gap-1 p-0" data-testid={testId}>
        {shown.map((line) => (
          <li
            key={line.key}
            data-testid="whats-in-mod-line"
            data-key={line.key}
            className="flex flex-wrap items-center gap-2 rounded border border-border bg-panel px-2 py-1"
          >
            {line.picture !== undefined && <LinePicture path={line.picture} host={host} />}
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="text-sm">
                <span className="font-medium">{line.name}</span>{' '}
                <span className="text-muted text-xs">{line.what}</span>
              </span>
              {line.sentence !== undefined && (
                <span className="text-sm" data-testid="whats-in-mod-sentence">
                  {line.sentence}
                </span>
              )}
              {line.note !== undefined && (
                <span className="text-muted text-xs" data-testid="whats-in-mod-note">
                  {line.note}
                </span>
              )}
            </span>
            {line.open.map((ref, index) => (
              <Button
                key={`${ref.kind} ${ref.id}`}
                data-testid="whats-in-mod-open"
                data-kind={ref.kind}
                onClick={() => host.open(ref)}
              >
                {openWords(line, ref, index)}
              </Button>
            ))}
            {props.extra?.(line)}
          </li>
        ))}
      </ul>
      {!all && lines.length > limit && (
        <Button className="self-start" data-testid={`${testId}-all`} onClick={() => setAll(true)}>
          Show all {lines.length.toLocaleString('en-GB')}
        </Button>
      )}
    </div>
  );
}
