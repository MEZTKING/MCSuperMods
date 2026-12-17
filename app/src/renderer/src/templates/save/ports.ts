/**
 * The Save dialog's ports over the window's session and main (B1459): the session's reference
 * index and lowering with the built-in plugins on each of the mod's versions, the mod's files,
 * Export for Bedrock's plan for **Works on**, the app's version and My templates. Loaded with the
 * dialog, never at first paint.
 *
 * @packageDocumentation
 */

import {
  type Element,
  type ElementKindRegistry,
  lowerProjectAsync,
  type Project,
  type Reference,
} from '@msm/core';
import type { Plugin, Target, TargetFacts } from '@msm/plugin-api';
import { loadTarget } from '@msm/targets';
import type { BedrockExportPlatform } from '../../../../shared/bedrock-export';
import type { TemplatesPlatform } from '../../../../shared/templates';
import type { ExternalPluginState } from '../../plugins/external-plugins';
import { bedrockPlan, templateEditions } from '../editions';
import type { SaveTemplatePorts } from './run';

/** What the Save dialog reads of the window's session. */
export interface SaveTemplateSession {
  readonly registry: ElementKindRegistry;
  readAsset(namespace: string, path: string): Promise<Uint8Array>;
  loadTarget(id: string): Promise<TargetFacts | undefined>;
  /** The open mod's version with its hooks. */
  readonly target: Target;
  readonly kindPlugins: ReadonlyMap<string, string>;
  readonly externalPlugins: readonly ExternalPluginState[];
}

/** A version with its hooks (an older one's `convertLowered`), the facts when none load. */
async function fullTarget(session: SaveTemplateSession, facts: TargetFacts): Promise<Target> {
  if (session.target.id === facts.id) return session.target;
  try {
    return (await loadTarget(facts.id))?.target ?? (facts as Target);
  } catch {
    return facts as Target;
  }
}

/**
 * The ports of {@link saveAsTemplate} over the session.
 *
 * @param project - The open mod.
 * @param session - The window's session.
 * @param main - My templates, the plugins, Export for Bedrock's plan (absent outside the app)
 *   and the app's version.
 */
export function sessionSavePorts(
  project: Project,
  session: SaveTemplateSession,
  main: {
    readonly templates: TemplatesPlatform;
    /** The plugins the mod lowers with (their project expanders run first). */
    readonly plugins: readonly Plugin[];
    /**
     * Every reference in a project in memory: the session's index rebuilt on it (given by the
     * window, whose chunk holds the index).
     */
    references(project: Project): Promise<readonly Reference[]>;
    readonly bedrockExport?: BedrockExportPlatform | undefined;
    appVersion(): Promise<string>;
  },
): SaveTemplatePorts {
  return {
    references: main.references,
    lower: async (inMemory, facts) =>
      (
        await lowerProjectAsync(inMemory, session.registry, await fullTarget(session, facts), {
          plugins: main.plugins,
        })
      ).problems,
    readAsset: (namespace, path) => session.readAsset(namespace, path),
    targets: async () => {
      const out: TargetFacts[] = [];
      for (const id of project.targets) {
        const facts = await session.loadTarget(id).catch(() => undefined);
        if (facts !== undefined) out.push(facts);
      }
      return out;
    },
    editions: async (elements: readonly Element[]) => {
      const platform = main.bedrockExport;
      if (platform === undefined) return null;
      const target = (await session.loadTarget(project.targets[0] ?? '')) ?? session.target;
      return templateEditions(
        project,
        elements,
        bedrockPlan(platform, {
          target,
          kindOf: (kind) => session.registry.get(kind),
          isPluginKind: (kind) => pluginOf(session, kind) !== undefined,
        }),
      );
    },
    madeWith: () => main.appVersion(),
    pluginOf: (kind) => pluginOf(session, kind),
    list: () => main.templates.list(),
    save: (request) => main.templates.save(request),
  };
}

/** The third-party plugin that gives a kind, with its version. */
function pluginOf(
  session: SaveTemplateSession,
  kind: string,
): { id: string; version: string } | undefined {
  const id = session.kindPlugins.get(kind);
  const plugin = session.externalPlugins.find((state) => state.id === id);
  return plugin === undefined ? undefined : { id: plugin.id, version: plugin.version };
}
