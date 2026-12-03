// @vitest-environment happy-dom

/**
 * `useSchemaContext` asks the session again when the plugins change while a mod is open
 * (`session.schemasVersion`, B862): a plugin added from a file with a mod open had its kind's
 * schema reported as unknown until the next start, because the hook kept the context it had.
 */

import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { ProjectSession } from '../../../src/renderer/src/session/project-session';
import type { SchemaContext } from '../../../src/renderer/src/session/schema-context';
import { useSchemaContext } from '../../../src/renderer/src/studios/use-schema-context';

afterEach(cleanup);

/** A session that hands out a new context after each change of its plugins. */
function fakeSession() {
  const listeners = new Set<() => void>();
  let version = 0;
  const session = {
    get schemasVersion() {
      return version;
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    schemas: async () => ({ version }) as unknown as SchemaContext,
  };
  const pluginsChanged = () => {
    version += 1;
    for (const listener of listeners) listener();
  };
  return { session: session as unknown as ProjectSession, pluginsChanged };
}

const versionOf = (state: ReturnType<typeof useSchemaContext>) =>
  state.status === 'ready' ? (state.context as unknown as { version: number }).version : null;

describe('useSchemaContext', () => {
  it('loads the context again when the plugins change', async () => {
    const { session, pluginsChanged } = fakeSession();
    const { result } = renderHook(() => useSchemaContext(session, 'mc-26.3'));
    await waitFor(() => expect(versionOf(result.current)).toBe(0));
    act(() => pluginsChanged());
    await waitFor(() => expect(versionOf(result.current)).toBe(1));
  });

  it('stays loading without a project', () => {
    const { session, pluginsChanged } = fakeSession();
    const { result } = renderHook(() => useSchemaContext(session, null));
    act(() => pluginsChanged());
    expect(result.current.status).toBe('loading');
  });
});
