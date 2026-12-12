/**
 * Bring in a pack or mod's services loaded on first use (B1240): `bring-in.ts` and
 * `online-packs.ts` (with the parts of Modrinth's client only they use) are lazy, minified main
 * chunks (`electron.vite.config.ts`), so main's own file grows only by these lines and the
 * channels' checks. Each service is made once, on its first call.
 *
 * @packageDocumentation
 */

import type { BringInProgress } from '../../shared/bring-in';
import type { BringInDeps, BringInService } from './bring-in';
import type { OnlinePacksDeps, OnlinePacksService } from './online-packs';

/** The bring-in service, made on its first call; progress listeners may be added before. */
export function createLazyBringInService(deps: BringInDeps): BringInService {
  let made: Promise<BringInService> | null = null;
  const listeners = new Set<(progress: BringInProgress) => void>();
  const service = (): Promise<BringInService> => {
    made ??= import('./bring-in').then(({ createBringInService }) => {
      const real = createBringInService(deps);
      real.onProgress((progress) => {
        for (const listener of listeners) listener(progress);
      });
      return real;
    });
    return made;
  };
  return {
    open: async (request) => (await service()).open(request),
    read: async (request) => (await service()).read(request),
    close: async (request) => (await service()).close(request),
    writeProject: async (request) => (await service()).writeProject(request),
    // ADR 0151 R3 (B1343): a brought-in modpack's kept files.
    writeModpackKept: async (request) => (await service()).writeModpackKept(request),
    gameSources: async () => (await service()).gameSources(),
    registered: async (request) => (await service()).registered(request),
    // ADR 0151 R2 (B1258): the changed copy of a mod's jar.
    makeChangedJar: async (request) => (await service()).makeChangedJar(request),
    changedJarFolders: async () => (await service()).changedJarFolders(),
    putChangedJarInGame: async (request) => (await service()).putChangedJarInGame(request),
    changedJarPlaced: async (request) => (await service()).changedJarPlaced(request),
    putOriginalBack: async (request) => (await service()).putOriginalBack(request),
    saveChangedJar: async (request) => (await service()).saveChangedJar(request),
    onProgress(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    dispose() {
      void made?.then((real) => real.dispose());
    },
  };
}

/** The online service, made on its first call. */
export function createLazyOnlinePacksService(deps: OnlinePacksDeps): OnlinePacksService {
  let made: Promise<OnlinePacksService> | null = null;
  const service = (): Promise<OnlinePacksService> => {
    made ??= import('./online-packs').then(({ createOnlinePacksService }) =>
      createOnlinePacksService(deps),
    );
    return made;
  };
  return {
    search: async (request) => (await service()).search(request),
    project: async (request) => (await service()).project(request),
    versions: async (request) => (await service()).versions(request),
    download: async (request) => (await service()).download(request),
    byHash: async (request) => (await service()).byHash(request),
  };
}
