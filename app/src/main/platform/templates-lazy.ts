/**
 * My templates and the templates catalogue, loaded on first use (ADR 0161 D4, D8; B1456, as
 * `bedrock-dev-lazy.ts`): `templates.ts`, with `@msm/core/template` and the zip writer and
 * reader, is a lazy main chunk, so main's first chunk grows only by these lines and the channels'
 * checks. The service is made once, on its first call.
 *
 * @packageDocumentation
 */

import type { TemplatesPlatform } from '../../shared/templates';
import type { TemplatesDeps } from './templates';

/** The templates service, made on its first call. */
export function createLazyTemplatesService(deps: TemplatesDeps): TemplatesPlatform {
  let made: Promise<TemplatesPlatform> | null = null;
  const service = (): Promise<TemplatesPlatform> => {
    made ??= import('./templates').then(({ createTemplatesService }) =>
      createTemplatesService(deps),
    );
    return made;
  };
  return {
    list: async () => (await service()).list(),
    picture: async (request) => (await service()).picture(request),
    read: async (request) => (await service()).read(request),
    save: async (request) => (await service()).save(request),
    remove: async (request) => (await service()).remove(request),
    saveAsFile: async (request) => (await service()).saveAsFile(request),
    share: async (request) => (await service()).share(request),
    openFile: async (request) => (await service()).openFile(request),
    openedEntries: async (request) => (await service()).openedEntries(request),
    keep: async (request) => (await service()).keep(request),
    catalogue: async (request) => (await service()).catalogue(request),
    cataloguePicture: async (request) => (await service()).cataloguePicture(request),
    fromCatalogue: async (request) => (await service()).fromCatalogue(request),
  };
}
