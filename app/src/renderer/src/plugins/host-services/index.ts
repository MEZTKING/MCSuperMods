/**
 * The host's services for plugins' calls (ADR 0137 D4, B842): one handler per plugin that
 * routes a call that passed `sandbox/host.ts`'s checks (permission, request in flight, size,
 * user action) to its service. A plugin reaches only its own store; the project, the dialogs
 * and the clipboard are the app's, reached the same way for every plugin.
 *
 * @packageDocumentation
 */

import type { HostCallHandler } from '../sandbox/host';
import { createClipboardService } from './clipboard';
import { createFetchService } from './fetch';
import { createFilesService } from './files';
import { createProjectService } from './project';
import { createStorageService } from './storage';

/** What the services are built over. */
export interface HostServicesOptions {
  project: ReturnType<typeof createProjectService>;
  storage: ReturnType<typeof createStorageService>;
  fetch: ReturnType<typeof createFetchService>;
  files: ReturnType<typeof createFilesService>;
  clipboard: ReturnType<typeof createClipboardService>;
}

/** The handler of one plugin's calls. */
export function hostCallsFor(
  services: HostServicesOptions,
  plugin: { id: string; name: string },
): HostCallHandler {
  return async ({ name, args }) => {
    switch (name) {
      case 'project.info':
        return services.project.info();
      case 'project.list':
        return services.project.list(args);
      case 'project.get':
        return services.project.get(args);
      case 'project.problems':
        return services.project.problems(args);
      case 'assets.list':
        return services.project.assetsList(args);
      case 'assets.read':
        return services.project.assetsRead(args);
      case 'storage.get':
        return services.storage.get(plugin.id, args);
      case 'storage.set':
        return services.storage.set(plugin.id, args);
      case 'storage.remove':
        return services.storage.remove(plugin.id, args);
      case 'storage.keys':
        return services.storage.keys(plugin.id, args);
      case 'network.fetch':
        return services.fetch.fetch(plugin.id, args);
      case 'files.pick':
        return services.files.pick(plugin.name, args);
      case 'files.save':
        return services.files.save(plugin.name, args);
      case 'clipboard.copyText':
        return services.clipboard.copyText(args);
    }
  };
}

export {
  createClipboardService,
  createFetchService,
  createFilesService,
  createProjectService,
  createStorageService,
};
