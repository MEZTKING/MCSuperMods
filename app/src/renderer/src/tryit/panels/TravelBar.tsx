/**
 * The portal travel bar (ADR 0147 D9, B1169): "You are in the Nether (a window of it)" with
 * **Back** while away, the wait while the player stands in a portal ("In creative it is at
 * once."), and why a travel did not happen. Test ids: `tryit-travel-bar`, `tryit-travel-where`,
 * `tryit-travel-back`, `tryit-travel-waiting`, `tryit-travel-line`.
 */
import { dimensionWords } from '@msm/sim';
import { useCallback, useSyncExternalStore } from 'react';
import { Button } from '../../components/ui/Button';
import type { TryItArea } from '../session-source';
import { travelOf } from '../travel';

/** Props of {@link TravelBar}. */
export interface TravelBarProps {
  readonly area: TryItArea;
  /** Asks the view to draw again after a change. */
  readonly onChanged: () => void;
}

/** The travel bar; nothing while the view does not follow the area's travel. */
export function TravelBar(props: TravelBarProps) {
  return travelOf(props.area) === undefined ? null : <TravelBarBody {...props} />;
}

function TravelBarBody({ area, onChanged }: TravelBarProps) {
  const subscribe = useCallback(
    (listener: () => void) => travelOf(area)?.subscribe(listener) ?? (() => {}),
    [area],
  );
  const state = useSyncExternalStore(subscribe, () => travelOf(area)?.state ?? null);
  const travel = travelOf(area);
  // The wait grows every tick; the view draws again as the area ticks.
  const waiting = area.source.travel.waiting;
  if (travel === undefined || state === null) return null;
  const away = state.keptDimension !== null;
  if (!away && waiting === null && state.line === null) return null;
  const where = dimensionWords(state.dimension);
  return (
    <div className="flex flex-col gap-1" data-testid="tryit-travel-bar">
      {away && (
        <div className="flex items-center gap-1.5">
          <span data-testid="tryit-travel-where" data-dimension={state.dimension}>
            You are in {where} (a window of it).
          </span>
          <Button
            data-testid="tryit-travel-back"
            disabled={state.status !== 'idle'}
            title={`Back to ${dimensionWords(state.keptDimension ?? '')}, as you left it`}
            onClick={() => {
              void travel.back().then(onChanged);
            }}
          >
            Back
          </Button>
        </div>
      )}
      {waiting !== null && (
        <p
          className="text-muted"
          data-testid="tryit-travel-waiting"
          data-ticks={waiting.ticks}
          data-needed={waiting.needed}
        >
          In {waiting.portalName}: {waiting.ticks} of {waiting.needed} ticks. In creative it is at
          once.
        </p>
      )}
      {state.line !== null && (
        <p className="text-muted" data-testid="tryit-travel-line" data-status={state.status}>
          {state.line}
        </p>
      )}
    </div>
  );
}
