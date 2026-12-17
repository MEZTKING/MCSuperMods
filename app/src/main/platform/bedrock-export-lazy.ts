/**
 * Export for Bedrock's service loaded on first use (ADR 0155 D8, D17; B1311, as B1263's
 * `publish-lazy.ts`): `bedrock-export.ts`, with the assembler (`@msm/exporters/bedrock-addon`, its
 * parts and the command translator) it alone uses, is a lazy, minified main chunk
 * (`bedrock-export-*.js`, `electron.vite.config.ts`), so main's own file grows only by these
 * lines and the channels' checks. The service is made once, on its first call. The targets' add-on
 * facts and tables are chunks of their own, loaded by the service through the targets' hooks.
 *
 * @packageDocumentation
 */

import type { BedrockExportDeps, BedrockExportService } from './bedrock-export';

/** The Bedrock export service, made on its first call. */
export function createLazyBedrockExportService(deps: BedrockExportDeps): BedrockExportService {
  let made: Promise<BedrockExportService> | null = null;
  const service = (): Promise<BedrockExportService> => {
    made ??= import('./bedrock-export').then(({ createBedrockExportService }) =>
      createBedrockExportService(deps),
    );
    return made;
  };
  return {
    facts: async (request) => (await service()).facts(request),
    plan: async (request) => (await service()).plan(request),
    projectPlan: async (request) => (await service()).projectPlan(request),
    build: async (request) => (await service()).build(request),
    previewElement: async (request) => (await service()).previewElement(request),
    openInMinecraft: async (request) => (await service()).openInMinecraft(request),
    showInFolder: async (request) => (await service()).showInFolder(request),
  };
}
