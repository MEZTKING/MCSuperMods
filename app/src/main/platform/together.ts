/**
 * Working together's service loaded on first use (ADR 0162 D8; B1475, as `templates-lazy.ts`):
 * `together/service.ts` is a lazy main chunk, so main's first chunk grows only by these lines and
 * the channels' checks. The service is made once, on its first call. At start the sessions'
 * folders left by a run that ended without leaving (a crash) are swept, loading the chunk only
 * when `<msmHome>/together/` exists.
 *
 * @packageDocumentation
 */

import { stat } from 'node:fs/promises';
import { join } from 'node:path';
import type { TogetherDeps, TogetherService } from '../together/service';
import { TOGETHER_DIR } from './together-facts';

/** The working together service, made on its first call. */
export function createLazyTogetherService(deps: TogetherDeps): TogetherService {
  let made: Promise<TogetherService> | null = null;
  const service = (): Promise<TogetherService> => {
    made ??= import('../together/service').then(({ createTogetherService }) =>
      createTogetherService(deps),
    );
    return made;
  };
  return {
    settings: async () => (await service()).settings(),
    setSettings: async (patch) => (await service()).setSettings(patch),
    setRelayPassword: async (request) => (await service()).setRelayPassword(request),
    clearRelayPassword: async () => (await service()).clearRelayPassword(),
    begin: async (request) => (await service()).begin(request),
    link: async (request) => (await service()).link(request),
    end: async (request) => (await service()).end(request),
    folderCreate: async (request) => (await service()).folderCreate(request),
    folderWrite: async (request) => (await service()).folderWrite(request),
    folderOpen: async (request) => (await service()).folderOpen(request),
    bytesBegin: async (request) => (await service()).bytesBegin(request),
    bytesChunk: async (request) => (await service()).bytesChunk(request),
    bytesEnd: async (request) => (await service()).bytesEnd(request),
    bytesAbort: async (request) => (await service()).bytesAbort(request),
    keepCopy: async (request) => (await service()).keepCopy(request),
    async sweep() {
      try {
        if (!(await stat(join(deps.msmHome, TOGETHER_DIR))).isDirectory()) return [];
      } catch {
        return [];
      }
      return (await service()).sweep();
    },
    // Nothing to end before the service is made.
    dispose: async () => (made === null ? undefined : (await made).dispose()),
  };
}
