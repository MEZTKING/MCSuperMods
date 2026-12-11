/**
 * The files of a publish (ADR 0152 D3, D11): each ticked route built in memory by the session's
 * own builders, with its report, as the exports build them. The Fabric mod always carries the
 * runtime inside (`separateRuntime` off); the data pack takes the resource pack as its second
 * file when the mod has pictures, sounds, models or words. Loaded by `import()` from
 * {@link ProjectSession.buildPublishFiles}, so none of it is in first paint.
 *
 * @packageDocumentation
 */

import type { Json, JsonObject } from '@msm/core';
import type { ExportReport } from '@msm/exporters';
import type { PublishRoute } from '@msm/interop';
import { unzipSync } from 'fflate';
import { publishJarOptions } from './dependencies';

/** The jar's metadata file. */
const MOD_JSON = 'fabric.mod.json';

/** One route's built file. */
export interface BuiltRoute {
  readonly route: PublishRoute;
  /** The route's report; an error in it blocks the publish. */
  readonly report: ExportReport;
  /** The route's file; absent when an error blocked it. */
  readonly data?: Uint8Array;
  /** For the data pack: the resource pack, its second file, when the mod has looks of its own. */
  readonly resources?: { readonly report: ExportReport; readonly data?: Uint8Array };
  /** For the Fabric mod: its `fabric.mod.json`, read from the built jar. */
  readonly modJson?: JsonObject | null;
}

/** The session's builders a publish uses. */
export interface PublishBuilder {
  buildContentJar(
    options?: Record<string, Json>,
  ): Promise<{ report: ExportReport; modId: string; data?: Uint8Array }>;
  buildPack(pack: 'resource' | 'data'): Promise<{ report: ExportReport; data?: Uint8Array }>;
  buildPaperPlugin(): Promise<{ report: ExportReport; data?: Uint8Array }>;
}

/** The `fabric.mod.json` in a built jar, or `null`. */
export function modJsonOf(jar: Uint8Array | undefined): JsonObject | null {
  if (jar === undefined) return null;
  try {
    const bytes = unzipSync(jar, { filter: (file) => file.name === MOD_JSON })[MOD_JSON];
    if (bytes === undefined) return null;
    const value = JSON.parse(new TextDecoder().decode(bytes)) as Json;
    return typeof value === 'object' && value !== null && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
}

/** Whether a pack's report wrote any file under `assets/` (pack settings alone do not count). */
function hasLooks(report: ExportReport): boolean {
  return report.files.some((path) => path.startsWith('assets/'));
}

/**
 * Builds each of `routes` in turn (D3) with `builder`, in the order given. Nothing is written
 * anywhere and nothing is sent.
 */
export async function buildPublishFiles(
  builder: PublishBuilder,
  routes: readonly PublishRoute[],
): Promise<BuiltRoute[]> {
  const built: BuiltRoute[] = [];
  for (const route of routes) {
    if (route === 'fabric-mod') {
      const jar = await builder.buildContentJar(publishJarOptions().options);
      built.push({
        route,
        report: jar.report,
        ...(jar.data === undefined ? {} : { data: jar.data }),
        modJson: modJsonOf(jar.data),
      });
    } else if (route === 'data-pack') {
      const data = await builder.buildPack('data');
      const looks = await builder.buildPack('resource');
      built.push({
        route,
        report: data.report,
        ...(data.data === undefined ? {} : { data: data.data }),
        ...(hasLooks(looks.report) || !looks.report.ok
          ? {
              resources: {
                report: looks.report,
                ...(looks.data === undefined ? {} : { data: looks.data }),
              },
            }
          : {}),
      });
    } else {
      const pack =
        route === 'resource-pack'
          ? await builder.buildPack('resource')
          : await builder.buildPaperPlugin();
      built.push({
        route,
        report: pack.report,
        ...(pack.data === undefined ? {} : { data: pack.data }),
      });
    }
  }
  return built;
}
