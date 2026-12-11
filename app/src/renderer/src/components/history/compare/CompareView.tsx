/**
 * **Compare** (ADR 0153 D7; B1280), a lazy chunk opened by a point's **Compare with now** or
 * **Compare with…** (`../actions/compare.action.tsx`): the two sides loaded in memory
 * (`point-project.ts`), what changed between them in words with counts (`ChangedList.tsx`), and
 * each changed thing's own live view twice, one pair open at a time (`pairs.tsx`). Nothing is
 * written to the mod or the history.
 *
 * Test ids: `history-compare` (with `data-before` and `data-after`: `now` or the point's id),
 * `history-compare-loading`, `history-compare-failed`, `history-compare-same`,
 * `history-compare-counts`.
 *
 * @packageDocumentation
 */

import { diffPoints, type HistoryDiff } from '@msm/core';
import { useEffect, useMemo, useState } from 'react';
import type { HistoryPlatform } from '../../../../../shared/history';
import { bridge } from '../../../session/bridge-fs';
import type { ProjectSession } from '../../../session/project-session';
import { useUiStore } from '../../../store/ui-store';
import { setOpenPair } from '../../upgrade/before-after/sides';
import { ChangedList, changedGroups, countWords } from './ChangedList';
import { type CompareViewsHost, FilePair, ThingPair } from './pairs';
import { type CompareSide, type LoadedSide, olderFirst, sideCache } from './point-project';

/** Props of {@link CompareView}. */
export interface CompareViewProps {
  readonly session: ProjectSession;
  readonly history: HistoryPlatform;
  /** The two sides, in either order (the older is drawn first). */
  readonly sides: readonly [CompareSide, CompareSide];
  /** The app's side of the pairs (default: the preload's Minecraft files). */
  readonly host?: CompareViewsHost;
}

/** The pairs' host over the preload bridge and the session. */
function bridgeHost(session: ProjectSession): CompareViewsHost {
  const minecraft = (() => {
    try {
      return bridge().minecraft;
    } catch {
      return undefined;
    }
  })();
  return {
    minecraftStatus: (version) =>
      minecraft === undefined ? Promise.resolve({}) : minecraft.status(version),
    readVanillaAsset: (version, path) =>
      minecraft === undefined ? Promise.resolve(null) : minecraft.readAsset(version, path),
    // The Set up link says where Minecraft's folder is set up, as the Creator's and the AI
    // helper's previews do (B1280's follow-up, B1283).
    onSetup: () =>
      useUiStore.getState().setMessage({
        kind: 'info',
        text: 'Set up your Minecraft folder in Settings, under Game locations, to see Minecraft’s own parts here.',
      }),
    projectRoot: session.snapshot.root,
  };
}

const sideKey = (side: CompareSide): string => (side.type === 'now' ? 'now' : side.point.id);

type State =
  | { readonly status: 'loading' }
  | { readonly status: 'failed'; readonly message: string }
  | {
      readonly status: 'ready';
      readonly before: LoadedSide;
      readonly after: LoadedSide;
      readonly diff: HistoryDiff;
    };

/** The compare; see the module comment. */
export default function CompareView(props: CompareViewProps) {
  const { session, history } = props;
  const load = useMemo(() => sideCache(history, session), [history, session]);
  const host = useMemo(() => props.host ?? bridgeHost(session), [props.host, session]);
  const [first, second] = olderFirst(props.sides[0], props.sides[1]);
  const key = `${sideKey(first)}>${sideKey(second)}`;
  const [state, setState] = useState<State>({ status: 'loading' });

  useEffect(() => {
    let live = true;
    setState({ status: 'loading' });
    Promise.all([load(first), load(second)]).then(
      ([before, after]) => {
        if (!live) return;
        setState({
          status: 'ready',
          before,
          after,
          diff: diffPoints(before.manifest, after.manifest, session.registry),
        });
      },
      (error: unknown) => {
        if (!live) return;
        setState({
          status: 'failed',
          message: error instanceof Error ? error.message : 'History could not read that point.',
        });
      },
    );
    return () => {
      live = false;
    };
  }, [key, load, session.registry]);
  // Closing the compare closes its open pair.
  useEffect(() => () => setOpenPair(null), []);

  return (
    <div
      className="flex flex-col gap-2"
      data-testid="history-compare"
      data-before={sideKey(first)}
      data-after={sideKey(second)}
    >
      {state.status === 'loading' && (
        <p className="text-muted text-sm" role="status" data-testid="history-compare-loading">
          Reading both sides…
        </p>
      )}
      {state.status === 'failed' && (
        <p className="text-sm text-warning" role="alert" data-testid="history-compare-failed">
          {state.message}
        </p>
      )}
      {state.status === 'ready' && (
        <>
          <p className="text-sm">{`From ${state.before.label} to ${state.after.label}.`}</p>
          {state.diff.empty ? (
            <p className="text-sm" data-testid="history-compare-same">
              Nothing differs: the two are the same.
            </p>
          ) : (
            <>
              <p className="text-muted text-sm" data-testid="history-compare-counts">
                {countWords(changedGroups(state.diff))}
              </p>
              <ChangedList
                diff={state.diff}
                compareKey={key}
                renderPair={(entry) => {
                  const pair = {
                    entry,
                    before: state.before,
                    after: state.after,
                    registry: session.registry,
                    host,
                  };
                  return entry.type === 'thing' ? <ThingPair {...pair} /> : <FilePair {...pair} />;
                }}
              />
            </>
          )}
        </>
      )}
    </div>
  );
}
