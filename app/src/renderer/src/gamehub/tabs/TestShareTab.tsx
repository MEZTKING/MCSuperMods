/**
 * The hub's tab "Test and share" (ADR 0132; B734): Try it, Watch a round, Play my game, Play with
 * friends, Export as a data pack, Export as a map, Add to a modpack and Export as a Paper plugin,
 * each with one sentence and its state ({@link shareRows}). A row shows only when the host
 * provides its handler: Play with friends from Plan B, Export as a Paper plugin from Plan C (its
 * state line from the exporter's own check, {@link usePaperPill}), and Export as a data pack only
 * while the game plays without mods.
 *
 * @packageDocumentation
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { PAPER_WORDS, paperPill } from '../../components/export-paper-model';
import { buttonClass } from '../../components/ui/Button';
import { shareRows } from '../map-steps';
import { type HubContextValue, useHub } from './shared/hub-context';
import { TabIntro } from './shared/TabIntro';

/** How long the pill waits after an edit before it checks again, in milliseconds. */
const PAPER_PILL_DEBOUNCE_MS = 500;

/**
 * Export as a Paper plugin's state line (B788): "Works on Paper servers." or the first reason it
 * does not, or the first rule the server leaves out (ADR 0144 D10), from the exporter's own
 * check, worked out again after edits; `undefined` without the export or without a game.
 */
export function usePaperPill(hub: HubContextValue): string | undefined {
  const [pill, setPill] = useState<string | undefined>(undefined);
  const check = useRef(hub.paperCheck);
  check.current = hub.paperCheck;
  const wanted =
    hub.paperCheck !== undefined &&
    hub.actions.onExportPaperPlugin !== undefined &&
    hub.game !== null;
  const project = hub.project;
  useEffect(() => {
    if (!wanted) {
      setPill(undefined);
      return;
    }
    let live = true;
    setPill((current) => current ?? PAPER_WORDS.checking);
    const timer = setTimeout(() => {
      const run = check.current;
      if (run === undefined) return;
      run().then(
        (preview) => {
          if (live) setPill(paperPill(preview, project));
        },
        () => {
          if (live) setPill(PAPER_WORDS.failed);
        },
      );
    }, PAPER_PILL_DEBOUNCE_MS);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [wanted, project]);
  return pill;
}

/** The "Test and share" tab. */
export function TestShareTab() {
  const hub = useHub();
  const paper = usePaperPill(hub);
  const rows = useMemo(
    () => shareRows(hub.project, hub.actions, hub.game, paper),
    [hub.project, hub.actions, hub.game, paper],
  );
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3" data-testid="game-hub-tab-test-share-view">
      <TabIntro tab="test-share" />
      {rows.length === 0 ? (
        <p className="text-muted text-sm" data-testid="game-hub-share-none">
          Trying and sharing are not available here.
        </p>
      ) : (
        <ul className="flex max-w-3xl flex-col gap-2" aria-label="Ways to test and share">
          {rows.map((row) => (
            <li
              key={row.id}
              className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded border border-border p-2"
              data-testid={`game-hub-share-${row.id}`}
              data-ready={row.ready}
            >
              <button
                type="button"
                className={`${buttonClass} w-48 shrink-0 justify-center`}
                disabled={!row.ready}
                data-testid={`game-hub-share-${row.id}-button`}
                onClick={() => hub.actions[row.action]?.()}
              >
                {row.label}
              </button>
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="text-sm">{row.sentence}</span>
                <span className="text-muted text-xs" data-testid={`game-hub-share-${row.id}-state`}>
                  {row.state}
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
