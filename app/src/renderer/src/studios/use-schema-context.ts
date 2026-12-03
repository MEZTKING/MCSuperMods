/**
 * Loads the session's schema context for the open project's target (memoised by the session)
 * and exposes it to the Studio views. It loads it again when the plugins change while the mod is
 * open (`session.schemasVersion`), so a plugin's kinds get their schemas without a restart
 * (B862); the context of before stays shown until the new one is ready.
 *
 * @packageDocumentation
 */

import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import type { ProjectSession } from '../session/project-session';
import type { SchemaContext } from '../session/schema-context';

/** The schema context, or why it is not available yet. */
export type SchemaContextState =
  | { status: 'loading' }
  | { status: 'ready'; context: SchemaContext }
  | { status: 'failed'; message: string };

/**
 * The schema context for `targetId` (the open project's target), or `loading` without a
 * project.
 */
export function useSchemaContext(
  session: ProjectSession,
  targetId: string | null,
): SchemaContextState {
  const [state, setState] = useState<SchemaContextState>({ status: 'loading' });
  const subscribe = useCallback(
    (changed: () => void) => session.subscribe(() => changed()),
    [session],
  );
  const version = useSyncExternalStore(subscribe, () => session.schemasVersion);
  useEffect(() => {
    // Read so the context is asked for again when the plugins change.
    void version;
    if (targetId === null) {
      setState({ status: 'loading' });
      return;
    }
    let live = true;
    session.schemas().then(
      (context) => {
        if (live) setState({ status: 'ready', context });
      },
      (error: unknown) => {
        if (live) {
          setState({
            status: 'failed',
            message: error instanceof Error ? error.message : String(error),
          });
        }
      },
    );
    return () => {
      live = false;
    };
  }, [session, targetId, version]);
  return state;
}
