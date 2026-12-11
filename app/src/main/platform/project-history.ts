/**
 * Project history's service loaded on first use (ADR 0153 D10; B1276, as B1263's
 * `publish-lazy.ts`): `history/service.ts`, with core's history and `@msm/interop`'s Git reader
 * it alone uses, is a lazy, minified main chunk (`history-*.js`, `electron.vite.config.ts`), so
 * main's own file grows only by these lines and the channels' checks. The service is made once,
 * on its first call; listeners may be added before.
 *
 * @packageDocumentation
 */

import type { HistoryChanged } from '../../shared/history';
import type { HistoryService, HistoryServiceDeps } from '../history/service';

/** The history service, made on its first call. */
export function createLazyHistoryService(deps: HistoryServiceDeps): HistoryService {
  let made: Promise<HistoryService> | null = null;
  const listeners = new Set<(change: HistoryChanged) => void>();
  const service = (): Promise<HistoryService> => {
    made ??= import('../history/service').then(({ createHistoryService }) => {
      const real = createHistoryService(deps);
      real.onChanged((change) => {
        for (const listener of listeners) listener(change);
      });
      return real;
    });
    return made;
  };
  return {
    record: async (request) => (await service()).record(request),
    list: async () => (await service()).list(),
    read: async (request) => (await service()).read(request),
    name: async (request) => (await service()).name(request),
    delete: async (request) => (await service()).delete(request),
    size: async () => (await service()).size(),
    prune: async (request) => (await service()).prune(request),
    gitLog: async (request) => (await service()).gitLog(request),
    gitRead: async (request) => (await service()).gitRead(request),
    setEnabled: async (request) => (await service()).setEnabled(request),
    onChanged(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    // Nothing to let go before the service is made.
    dispose: async () => (made === null ? undefined : (await made).dispose()),
  };
}
