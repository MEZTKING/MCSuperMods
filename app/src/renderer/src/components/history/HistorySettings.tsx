/**
 * Settings > **History** (ADR 0153 D9; B1282), a lazy chunk of the Settings dialog: what the open
 * mod's history takes, the most a mod's history may keep (this computer's choice, applied to
 * every mod), **Make it smaller** (says what would go first, then removes it on the user's word)
 * and **Turn history off for this mod** (the project setting `msm.history`; the points already
 * made stay).
 *
 * Lines (`settings-catalogue.ts`): `history-cap`, `history-smaller`, `history-off`. Test ids:
 * `settings-history`, `settings-history-no-mod`, `settings-history-cap`,
 * `settings-history-smaller`, `settings-history-proposal`, `settings-history-remove`,
 * `settings-history-keep`, `settings-history-result`, `settings-history-off`.
 *
 * @packageDocumentation
 */

import type { Project } from '@msm/plugin-api';
import { useId, useState } from 'react';
import type { HistoryPlatform, HistoryPointView } from '../../../../shared/history';
import {
  bytesWords,
  HISTORY_CAP_CHOICES,
  localOffsetMinutes,
  readHistoryCap,
  writeHistoryCap,
} from '../../session/history-keep';
import { historyEnabled } from '../../session/history-run';
import { fieldClass } from '../NewElementDialog';
import { Button } from '../ui/Button';
import { HistorySizeLine } from './HistorySize';

/** Props of {@link HistorySettings}. */
export interface HistorySettingsProps {
  readonly history: HistoryPlatform;
  /** The open mod, or `null` with none open. */
  readonly project: Pick<Project, 'settings'> | null;
  /** Turns new points on or off for the open mod (one undo step); absent, the line is not shown. */
  readonly setEnabled?: ((enabled: boolean) => void) | undefined;
}

/** A point **Make it smaller** would remove, as it is said. */
interface Going {
  readonly id: string;
  readonly createdAt: string;
  readonly label: string;
}

type Smaller =
  | { readonly status: 'idle' }
  | { readonly status: 'checking' }
  | {
      readonly status: 'proposal';
      readonly going: readonly Going[];
      readonly bytesAfter: number;
    }
  | { readonly status: 'removing' }
  | { readonly status: 'said'; readonly text: string };

/** How many of the points that would go are named before "and N more". */
const NAMED_FIRST = 3;

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

/** "3 November 2026, 14:05" in the user's locale. */
function whenWords(createdAt: string): string {
  const date = new Date(createdAt);
  if (Number.isNaN(date.getTime())) return 'an unknown time';
  return date.toLocaleString(undefined, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** What **Make it smaller** would remove, the oldest first, in one sentence. */
export function proposalWords(going: readonly Going[], bytesAfter: number): string {
  const named = going
    .slice(0, NAMED_FIRST)
    .map((point) => `${whenWords(point.createdAt)} (“${point.label}”)`);
  const more = going.length - named.length;
  const list = more > 0 ? `${named.join(', ')} and ${more} more` : named.join(', ');
  return `This would remove ${plural(going.length, 'point', 'points')}, the oldest first: ${list}. History would then take ${bytesWords(bytesAfter)}.`;
}

/** The sentence when nothing can go. */
export const NOTHING_TO_REMOVE = 'Nothing can go: every point is recent, named, or the newest one.';

/** The page. */
export default function HistorySettings(props: HistorySettingsProps) {
  const { history, project } = props;
  const capId = useId();
  const offId = useId();
  const [cap, setCap] = useState(readHistoryCap);
  const [smaller, setSmaller] = useState<Smaller>({ status: 'idle' });

  const prune = (dryRun: boolean) =>
    history.prune({
      capBytes: cap.bytes,
      utcOffsetMinutes: localOffsetMinutes(),
      dryRun,
    });

  const check = async (): Promise<void> => {
    setSmaller({ status: 'checking' });
    try {
      const answer = await prune(true);
      if (!answer.ok) {
        setSmaller({ status: 'said', text: answer.message });
        return;
      }
      if (answer.removed.length === 0) {
        setSmaller({ status: 'said', text: NOTHING_TO_REMOVE });
        return;
      }
      const list = await history.list();
      const byId = new Map<string, HistoryPointView>(
        list.ok ? list.points.map((point) => [point.id, point]) : [],
      );
      const going = [...answer.removed]
        .sort((a, b) => a.sequence - b.sequence)
        .map((point) => {
          const view = byId.get(point.id);
          return {
            id: point.id,
            createdAt: view?.createdAt ?? '',
            label: view?.name ?? view?.label ?? 'A point',
          };
        });
      setSmaller({ status: 'proposal', going, bytesAfter: answer.bytesAfter });
    } catch {
      setSmaller({ status: 'said', text: 'History could not be read.' });
    }
  };

  const remove = async (): Promise<void> => {
    setSmaller({ status: 'removing' });
    try {
      const answer = await prune(false);
      if (!answer.ok) {
        setSmaller({ status: 'said', text: answer.message });
        return;
      }
      setSmaller({
        status: 'said',
        text:
          answer.removed.length === 0
            ? NOTHING_TO_REMOVE
            : `Removed ${plural(answer.removed.length, 'point', 'points')}. History now takes ${bytesWords(answer.bytesAfter)}.`,
      });
    } catch {
      setSmaller({ status: 'said', text: 'History could not be made smaller.' });
    }
  };

  const busy = smaller.status === 'checking' || smaller.status === 'removing';
  const enabled = project === null ? true : historyEnabled(project);

  return (
    <section className="flex flex-col gap-2" data-testid="settings-history" aria-label="History">
      <h3>History</h3>
      <p className="text-sm">
        MCSuperMods keeps points of your mod as you work, inside the mod's folder, so you can go
        back. Older points are thinned out: everything from the last day, then a point a day for 30
        days, then one a week. Named points stay until you delete them.
      </p>
      {project === null ? (
        <p className="text-sm text-muted" data-testid="settings-history-no-mod">
          Open a mod to see what its history takes and to make it smaller.
        </p>
      ) : (
        <HistorySizeLine history={history} />
      )}
      <div className="flex flex-wrap items-center gap-1.5" data-setting="history-cap">
        <label htmlFor={capId}>Most history a mod may keep</label>
        <select
          id={capId}
          data-testid="settings-history-cap"
          className={fieldClass}
          value={cap.id}
          onChange={(event) => {
            writeHistoryCap(event.target.value);
            setCap(readHistoryCap());
            setSmaller({ status: 'idle' });
          }}
        >
          {HISTORY_CAP_CHOICES.map((choice) => (
            <option key={choice.id} value={choice.id}>
              {choice.words}
            </option>
          ))}
        </select>
      </div>
      <p className="text-sm text-muted">
        Over this, the oldest points that are not named go first. It applies to every mod on this
        computer.
      </p>
      {project !== null && (
        <div className="flex flex-col gap-1.5" data-setting="history-smaller">
          <div>
            <Button
              data-setting-label
              data-testid="settings-history-smaller"
              disabled={busy || smaller.status === 'proposal'}
              onClick={() => void check()}
            >
              Make it smaller
            </Button>
          </div>
          {smaller.status === 'checking' && (
            <p className="text-sm text-muted" role="status">
              Looking at what could go…
            </p>
          )}
          {smaller.status === 'removing' && (
            <p className="text-sm text-muted" role="status">
              Removing points…
            </p>
          )}
          {smaller.status === 'proposal' && (
            <div className="flex flex-col gap-1.5" data-testid="settings-history-proposal">
              <p className="text-sm">{proposalWords(smaller.going, smaller.bytesAfter)}</p>
              <div className="flex flex-wrap gap-1.5">
                <Button data-testid="settings-history-remove" onClick={() => void remove()}>
                  Remove them
                </Button>
                <Button
                  data-testid="settings-history-keep"
                  onClick={() => setSmaller({ status: 'idle' })}
                >
                  Keep them
                </Button>
              </div>
            </div>
          )}
          {smaller.status === 'said' && (
            <p className="text-sm" role="status" data-testid="settings-history-result">
              {smaller.text}
            </p>
          )}
        </div>
      )}
      {project !== null && props.setEnabled !== undefined && (
        <>
          <div className="flex items-center gap-1.5" data-setting="history-off">
            <input
              id={offId}
              type="checkbox"
              data-testid="settings-history-off"
              checked={!enabled}
              onChange={(event) => props.setEnabled?.(!event.target.checked)}
            />
            <label htmlFor={offId}>Turn history off for this mod</label>
          </div>
          <p className="text-sm text-muted">
            No new points are made for this mod; the points already made stay. Save the mod to keep
            this choice.
          </p>
        </>
      )}
    </section>
  );
}
