/**
 * Publish to Modrinth's service loaded on first use (B1263, as B1240's `bring-in-lazy.ts`):
 * `publish.ts`, with `@msm/interop`'s write client it alone uses, is a lazy, minified main chunk
 * (`electron.vite.config.ts`), so main's own file grows only by these lines and the channels'
 * checks. The service is made once, on its first call; progress listeners may be added before.
 *
 * @packageDocumentation
 */

import type { PublishProgress } from '../../shared/publish';
import type { PublishDeps, PublishService } from './publish';

/** The publish service, made on its first call. */
export function createLazyPublishService(deps: PublishDeps): PublishService {
  let made: Promise<PublishService> | null = null;
  const listeners = new Set<(progress: PublishProgress) => void>();
  const service = (): Promise<PublishService> => {
    made ??= import('./publish').then(({ createPublishService }) => {
      const real = createPublishService(deps);
      real.onProgress((progress) => {
        for (const listener of listeners) listener(progress);
      });
      return real;
    });
    return made;
  };
  return {
    tokenStatus: async () => (await service()).tokenStatus(),
    setToken: async (request) => (await service()).setToken(request),
    clearToken: async () => (await service()).clearToken(),
    checkToken: async () => (await service()).checkToken(),
    findProject: async (request) => (await service()).findProject(request),
    slugFree: async (request) => (await service()).slugFree(request),
    gameVersions: async () => (await service()).gameVersions(),
    loaders: async () => (await service()).loaders(),
    categories: async () => (await service()).categories(),
    dryRun: async (request) => (await service()).dryRun(request),
    send: async (request) => (await service()).send(request),
    // Nothing to stop before the service is made.
    cancel: async () => (made === null ? undefined : (await made).cancel()),
    screenshots: async () => (await service()).screenshots(),
    screenshot: async (request) => (await service()).screenshot(request),
    onProgress(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
