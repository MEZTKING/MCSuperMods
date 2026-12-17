/**
 * What the Add dialog's marks read of the window (B1435): the registered session's kinds, the
 * add-on facts from main (`bedrockExport:facts`, through the export's gatherer) and the
 * exporter's identifier rule. Its own chunk, loaded by `./marks` on first use.
 *
 * @packageDocumentation
 */

import type { Element, Json } from '@msm/core';
import { bedrockIdentifier } from '@msm/exporters/bedrock-addon';
import type { ElementKind } from '@msm/plugin-api';
import {
  BEDROCK_EXPORT_PLUGIN_KIND_LEFT_OUT,
  type BedrockExportPlatform,
} from '../../../../shared/bedrock-export';
import { creditSession } from '../../bring-in/credit';
import { templateContext, templateElementId } from '../../studios/templates';
import { bedrockFacts } from '../bedrock-export/gather';
import type { TemplateMarkDeps } from './marks';

/** The namespace a template is checked in. */
const CHECK_NAMESPACE = 'bedrock_check';

/** The window's session, as the marks read it (registered by `main.tsx`). */
interface MarksSession {
  readonly registry: { get(kind: string): ElementKind | undefined };
  readonly kindPlugins: ReadonlyMap<string, string>;
  readonly externalPlugins: readonly { readonly id: string }[];
  kindDefault(kind: string): Json | undefined;
}

/** The marks' needs over the window's session and channels. */
export async function windowMarkDeps(): Promise<TemplateMarkDeps> {
  const session = creditSession() as unknown as MarksSession | null;
  const platform = (globalThis as { msm?: { bedrockExport?: BedrockExportPlatform } }).msm
    ?.bedrockExport;
  return {
    kindOf: (kind) => session?.registry.get(kind),
    pluginKindWords: (kind) => {
      const plugin = session?.kindPlugins.get(kind);
      return session?.externalPlugins.some((state) => state.id === plugin)
        ? BEDROCK_EXPORT_PLUGIN_KIND_LEFT_OUT
        : undefined;
    },
    element: async (template, target) => {
      const id = templateElementId(template, CHECK_NAMESPACE, template.defaultName ?? 'example');
      const data = await template.data(
        templateContext(id, [CHECK_NAMESPACE], session?.kindDefault(template.kind), target),
      );
      return { formatVersion: 1, id, kind: template.kind, data, meta: {} } as Element;
    },
    facts: (targetId) =>
      platform === undefined
        ? Promise.reject(new Error('No Bedrock facts here.'))
        : bedrockFacts(platform, targetId),
    bedrockId: (id, facts) => bedrockIdentifier(id, facts.identifiers).id,
  };
}
