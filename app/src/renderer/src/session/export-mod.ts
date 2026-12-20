/**
 * **Export as a mod…** (ADR 0159 D5, D6; B1412): one jar a mod loader of the mod's loaders. The
 * Fabric jar is the session's own build, byte for byte as before; the NeoForge jar is
 * `@msm/exporters/neoforge-content-jar`, in this module's own lazy chunk, with the NeoForge runtime and
 * GeckoLib's NeoForge jar from main and the parts a kind says NeoForge cannot carry left out.
 *
 * Every jar is built before any is saved: an error in one blocks all, so nothing is half written.
 * A mod made for one loader keeps today's file name (`<mod id>.jar`); a mod made for both names
 * its jars `<mod id>-<version>+fabric.jar` and `<mod id>-<version>+neoforge.jar` (ADR 0159 D6, the
 * plan's D-e). Loaded on first use by `ProjectSession.exportMod`, never at first paint.
 *
 * @packageDocumentation
 */

import {
  type ElementKindRegistry,
  type ExpandProjectResult,
  type ProjectLoader,
  utf8,
} from '@msm/core';
import {
  createMemorySink,
  createZipBytes,
  type ExportReport,
  type FabricContentJarOptions,
} from '@msm/exporters';
import {
  createNeoForgeContentJarExporter,
  neoforgeLeftOut,
  neoforgeNotes,
} from '@msm/exporters/neoforge-content-jar';
import type { Exporter, Json, OutputSink, Problem, Project, Target } from '@msm/plugin-api';
import { unzipSync } from 'fflate';
import type { PlatformAdapter } from '../../../shared/platform';
import { PLAIN_PROBLEMS, type PlainProblemEntry } from './plain-problems';
import { NEOFORGE_PLAIN_PROBLEMS } from './plain-problems-neoforge';
import type { ExportResult } from './project-session';

// The NeoForge jar's problems in plain words, from here on (before any of them can be met).
Object.assign(PLAIN_PROBLEMS as Record<string, PlainProblemEntry>, NEOFORGE_PLAIN_PROBLEMS);

/** One jar built in memory: its report, the mod id and version it declares and, unblocked, its bytes. */
export interface BuiltModJar {
  report: ExportReport;
  modId: string;
  version?: string | undefined;
  data?: Uint8Array;
  project?: Project;
  target?: Target;
}

/** What the session lends this module (its private pipeline, without exposing it). */
export interface ModJarHost {
  /** The Fabric jar, as `ProjectSession.buildContentJar` builds it. */
  fabric(options: Record<string, Json>): Promise<BuiltModJar>;
  /** The session's export pipeline with the given options and exporter preparation. */
  pipeline(
    exporter: Exporter,
    sink: OutputSink,
    options: Record<string, Json>,
    prepare: (
      exporter: Exporter,
      project: Project,
      lowered: Project,
      target: Target,
    ) => Promise<Exporter>,
  ): Promise<{
    report: ExportReport;
    project: Project;
    target: Target;
    expansion: ExpandProjectResult;
  }>;
  /** The session's version words on a report's problems. */
  words(problems: readonly Problem[], target: Target): Promise<Problem[]>;
  registry: ElementKindRegistry;
  platform: PlatformAdapter;
  /** The session's script transpiler, as the Fabric jar has it. */
  transpile: Pick<FabricContentJarOptions, 'transpileScript'>;
  /** Records the export's ids (`exported-ids.ts`). */
  record(project: Project, target: Target): Promise<void>;
}

/** What Export as a mod… did: the report of every jar and where each was saved. */
export type ExportModResult = ExportResult & {
  /** The loaders exported, in the order saved. */
  loaders?: readonly ProjectLoader[];
  /** Where each jar was saved, in the same order. */
  locations?: readonly string[];
  /** What the window says once every jar is saved. */
  said?: string;
};

/**
 * What the window says once the jars are saved.
 *
 * @param loaders - The loaders exported.
 */
export function modExportedLine(loaders: readonly ProjectLoader[]): string {
  if (loaders.length > 1) {
    return 'Exported a mod jar for Fabric and one for NeoForge to the places you chose. Put each in the mods folder of a Minecraft with its loader.';
  }
  return loaders[0] === 'neoforge'
    ? 'Exported the NeoForge mod jar to the place you chose. Put it in the mods folder of a Minecraft with NeoForge.'
    : 'Exported the Fabric mod jar to the place you chose. Put it in the mods folder with Fabric’s mod library.';
}

/** Where a NeoForge mod jar names itself (`@msm/exporters/neoforge-content-jar`, B1409). */
const NEOFORGE_MODS_TOML = 'META-INF/neoforge.mods.toml';

/**
 * The dialog's **Left out** and **Note** lines come from here too, so the NeoForge exporter is reached by one
 * `import()` only (this module), and its chunk never splits the Fabric jar's code out of the first
 * paint (B1412).
 */
export { neoforgeLeftOut, neoforgeNotes };

/** The words the save dialog uses for a loader's jar. */
const SAVE_WORDS: Readonly<Record<ProjectLoader, { title: string; name: string }>> = {
  fabric: { title: 'Export Fabric mod jar', name: 'Fabric mod' },
  neoforge: { title: 'Export NeoForge mod jar', name: 'NeoForge mod' },
};

/**
 * A mod jar's file name (ADR 0159 D6, the plan's D-e): `<mod id>.jar` for a mod made for one
 * loader, as before; `<mod id>-<version>+<loader>.jar` for each jar of a mod made for both.
 *
 * @param modId - The mod id the jar declares.
 * @param version - Its version (`1.0.0` when it names none).
 * @param loader - The jar's loader.
 * @param both - Whether the mod is made for both loaders.
 */
export function modJarFileName(
  modId: string,
  version: string | undefined,
  loader: ProjectLoader,
  both: boolean,
): string {
  return both ? `${modId}-${version ?? '1.0.0'}+${loader}.jar` : `${modId}.jar`;
}

/** The first `key = "value"` of a `neoforge.mods.toml` (the `[[mods]]` table's comes first). */
function tomlValue(toml: string, key: string): string | undefined {
  const match = new RegExp(`^${key} = ("(?:[^"\\\\]|\\\\.)*")$`, 'm').exec(toml);
  if (match?.[1] === undefined) return undefined;
  try {
    const value: unknown = JSON.parse(match[1]);
    return typeof value === 'string' ? value : undefined;
  } catch {
    return undefined;
  }
}

/** The `version` of the `fabric.mod.json` in a Fabric jar's bytes. */
function fabricVersionOf(data: Uint8Array | undefined): string | undefined {
  if (data === undefined) return undefined;
  try {
    const entry = unzipSync(data, { filter: (file) => file.name === 'fabric.mod.json' })[
      'fabric.mod.json'
    ];
    if (entry === undefined) return undefined;
    const version: unknown = (JSON.parse(utf8.decode(entry)) as Record<string, unknown>).version;
    return typeof version === 'string' ? version : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Builds the open mod's NeoForge mod jar in memory: the exporter by `import()`, the runtime and
 * GeckoLib's NeoForge jar from main (a host without them leaves the exporter to say so in words),
 * and the elements whose kind says NeoForge cannot carry them left out (`neoforgeLeftOut`), with
 * the kinds' notes on the rest (`neoforgeNotes`, FX14).
 *
 * @param host - What the session lends.
 * @param options - The export options (`separateRuntime`).
 */
export async function buildNeoForgeJar(
  host: ModJarHost,
  options: Record<string, Json>,
): Promise<BuiltModJar> {
  const { platform } = host;
  const sink = createMemorySink();
  const piped = await host.pipeline(
    createNeoForgeContentJarExporter(),
    sink,
    options,
    async (_exporter, _project, lowered, target) =>
      createNeoForgeContentJarExporter({
        loadRuntimeJar: async () =>
          (await platform.exports.neoforgeRuntimeJar?.(target.id)) ?? undefined,
        loadGeckolibJar: async () =>
          (await platform.exports.neoforgeGeckolibJar?.(target.id)) ?? undefined,
        ...host.transpile,
        leftOut: await neoforgeLeftOut({
          project: lowered,
          kinds: host.registry,
          target,
        }),
        notes: await neoforgeNotes({ project: lowered, kinds: host.registry, target }),
      }),
  );
  const report: ExportReport = {
    ...piped.report,
    problems: await host.words(piped.report.problems, piped.target),
  };
  const written = sink.files();
  const toml = written.get(NEOFORGE_MODS_TOML);
  const text = toml === undefined ? '' : utf8.decode(toml);
  const modId = tomlValue(text, 'modId') ?? 'mod';
  const built = {
    report,
    modId,
    version: tomlValue(text, 'version'),
    project: piped.project,
    target: piped.target,
  };
  if (!report.ok || written.size === 0) return built;
  const data = createZipBytes([...written].map(([path, bytes]) => ({ path, data: bytes })));
  return { ...built, data };
}

/**
 * Builds a jar for each of `loaders` and, when none is blocked, saves each where the user
 * chooses. The reports' problems are joined; a cancelled save stops there (`cancelled`), the
 * jars saved before it kept in `locations`.
 *
 * @param host - What the session lends.
 * @param options - The export options, the same for every jar.
 * @param loaders - The loaders ticked, in the mod's order.
 */
export async function exportMod(
  host: ModJarHost,
  options: Record<string, Json>,
  loaders: readonly ProjectLoader[],
): Promise<ExportModResult> {
  const built: [ProjectLoader, BuiltModJar][] = [];
  for (const loader of loaders) {
    built.push([
      loader,
      loader === 'fabric' ? await host.fabric(options) : await buildNeoForgeJar(host, options),
    ]);
  }
  const problems = built.flatMap(([, jar]) => jar.report.problems);
  const files = built.flatMap(([, jar]) => jar.report.files);
  const ok = built.length > 0 && built.every(([, jar]) => jar.report.ok);
  const report: ExportModResult = { ok, files: ok ? files : [], problems, loaders };
  if (!ok) return report;
  const both = loaders.length > 1;
  const locations: string[] = [];
  for (const [loader, jar] of built) {
    if (jar.data === undefined) continue;
    const words = SAVE_WORDS[loader];
    const version = loader === 'fabric' ? fabricVersionOf(jar.data) : jar.version;
    const location = await host.platform.dialogs.saveFile({
      title: words.title,
      defaultName: modJarFileName(jar.modId, version, loader, both),
      filters: [{ name: words.name, extensions: ['jar'] }],
      data: jar.data,
    });
    if (location === null) return { ...report, cancelled: true, locations };
    locations.push(location);
    if (jar.project !== undefined && jar.target !== undefined) {
      await host.record(jar.project, jar.target);
    }
  }
  const location = locations[0];
  const said = modExportedLine(loaders);
  return location === undefined
    ? { ...report, locations, said }
    : { ...report, location, locations, said };
}
