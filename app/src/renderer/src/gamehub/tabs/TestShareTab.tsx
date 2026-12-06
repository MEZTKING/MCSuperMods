/**
 * The hub's tab "Test and share" (ADR 0132; B734): Try it, Watch a round, Play my game, Play with
 * friends, Export as a data pack, Export as a map, Add to a modpack and Export as a Paper plugin,
 * each with one sentence and its state ({@link shareRows}). A row shows only when the host
 * provides its handler: Play with friends from Plan B, Export as a Paper plugin from Plan C, and
 * Export as a data pack only while the game plays without mods.
 *
 * @packageDocumentation
 */

import { useMemo } from 'react';
import { buttonClass } from '../../components/ui/Button';
import { shareRows } from '../map-steps';
import { useHub } from './shared/hub-context';
import { TabIntro } from './shared/TabIntro';

/** The "Test and share" tab. */
export function TestShareTab() {
  const hub = useHub();
  const rows = useMemo(
    () => shareRows(hub.project, hub.actions, hub.game),
    [hub.project, hub.actions, hub.game],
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
