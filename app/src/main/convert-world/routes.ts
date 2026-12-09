/**
 * Convert a world's routes (B1145; ADR 0146 A1, A2): which version a source is, which **To**
 * the plan offers for it, and how each goes (the converter, the game's own upgrade, or both).
 * Pure: every version, data version and format name comes from the targets' conversion facts.
 *
 * - A Java world is read with the facts of the oldest target whose game wrote it or newer (a
 *   newer target's world with that target's, which prune its copy and replace its blocks the converter's Java
 *   format lacks). A world newer than every target is refused.
 * - A Bedrock world is read when its version lies between the oldest and the newest Bedrock
 *   format of the facts.
 * - **To** a target's Java: the converter when it writes that target's format (or an older
 *   one, a step back); the game's own upgrade when the source is older; both (the converter to
 *   the nearest format, then the game) for a Bedrock world going to a target the converter
 *   cannot write.
 *
 * @packageDocumentation
 */

import type { BuildingSaveFacts, ConversionFacts } from '@msm/plugin-api';
import type {
  ConvertWorldEdition,
  ConvertWorldHow,
  ConvertWorldRoute,
} from '../../shared/convert-world';

/** A target as the routes see it. */
export interface RouteTarget {
  id: string;
  mcVersion: string;
  /** The Java release its game needs. */
  java: number;
  /** The Fabric Loader its server runs (the upgrade's server). */
  loader: string;
  facts: ConversionFacts;
  /** The target's save layout (its building facts' `save`), which a Java world's count reads. */
  save?(): Promise<BuildingSaveFacts>;
}

/** What is known of a source's version. */
export type SourceVersion =
  | {
      edition: 'java';
      /** `Data.DataVersion`, or `null` for a world from before data versions. */
      dataVersion: number | null;
      versionName: string | null;
      /** Whether its region files are Anvil (`.mca`); `false` when it has only McRegion's. */
      anvil: boolean;
    }
  | {
      edition: 'bedrock';
      /** `lastOpenedWithVersion`'s first three parts, or `null`. */
      version: number[] | null;
      versionName: string | null;
    };

/** A source read: the target whose facts read it, and its version in words. */
export interface DetectedSource {
  edition: ConvertWorldEdition;
  /** The target whose facts count and copy it. */
  target: RouteTarget;
  /** As the dialog shows it: the edition, then the version name. */
  display: string;
  /** The facts' format name the version matches, for skipping the route to the same version. */
  sameAs: string | null;
}

/** One route with what a run needs of it. */
export interface PlannedRoute extends ConvertWorldRoute {
  /** The converter's output format, or `null` for the game's upgrade alone. */
  format: string | null;
  /** The target whose server opens the result once, or `null`. */
  upgradeWith: RouteTarget | null;
  /** The target whose facts count the result. */
  resultTarget: RouteTarget;
}

/** The refusal of a source whose version no route reads. */
export interface UnsupportedSource {
  ok: false;
  message: string;
}

/** The numbers of a version name, in order, with the edition left out. */
export function versionNumbers(name: string): number[] {
  const match = /(\d+(?:\.\d+)*)\s*$/.exec(name);
  return match === null ? [] : (match[1] as string).split('.').map(Number);
}

/** Compares two versions part by part; a missing part counts as 0. */
export function compareVersions(a: readonly number[], b: readonly number[]): number {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const diff = (a[i] ?? 0) - (b[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

/** The target whose Java format the converter writes (its own), else the first. */
export function ownTarget(targets: readonly RouteTarget[]): RouteTarget {
  const own = targets.find((target) => target.facts.formats.javaIsOwn) ?? targets[0];
  if (own === undefined) throw new Error('No target can convert worlds.');
  return own;
}

/** Targets by their game's data version, oldest first. */
function byDataVersion(targets: readonly RouteTarget[]): RouteTarget[] {
  return [...targets].sort((a, b) => a.facts.save.dataVersion - b.facts.save.dataVersion);
}

/** Which target reads a source, or why none does. */
export function detectSource(
  source: SourceVersion,
  targets: readonly RouteTarget[],
): ({ ok: true } & DetectedSource) | UnsupportedSource {
  const own = ownTarget(targets);
  if (source.edition === 'java') {
    if (!source.anvil) {
      return {
        ok: false,
        message:
          'This world is older than any version the converter reads (its land is in the old McRegion files). Open it once in Minecraft Java 1.8 or newer first.',
      };
    }
    const dataVersion = source.dataVersion;
    const ordered = byDataVersion(targets);
    const newest = ordered[ordered.length - 1] as RouteTarget;
    if (dataVersion !== null && dataVersion > newest.facts.save.dataVersion) {
      return {
        ok: false,
        message: `This world was saved by a newer Minecraft (${source.versionName ?? `data version ${dataVersion}`}) than MSM knows (Java ${newest.mcVersion}). Update MSM, then try again.`,
      };
    }
    const target =
      dataVersion === null
        ? own
        : (ordered.find((candidate) => dataVersion <= candidate.facts.save.dataVersion) ?? own);
    const exact = dataVersion !== null && dataVersion === target.facts.save.dataVersion;
    const display = exact
      ? `Java ${target.mcVersion}`
      : source.versionName === null
        ? 'Java (an older version)'
        : `Java ${source.versionName}`;
    return {
      ok: true,
      edition: 'java',
      target,
      display,
      sameAs: exact
        ? `java:${target.id}`
        : (own.facts.formats.olderJava.find((format) => format.name === display)?.format ?? null),
    };
  }
  const { formats } = own.facts;
  const newest = versionNumbers(formats.bedrock.name);
  const oldest = versionNumbers(formats.olderBedrock[0]?.name ?? formats.bedrock.name);
  if (source.version === null) {
    return {
      ok: false,
      message:
        'This Bedrock world does not say which version saved it. Open it once in Minecraft Bedrock, then try again.',
    };
  }
  const version = source.version.slice(0, 3);
  if (compareVersions(version, newest) > 0) {
    return {
      ok: false,
      message: `This world was saved by a newer Minecraft Bedrock (${version.join('.')}) than the converter knows (${formats.bedrock.name}). Update MSM, then try again.`,
    };
  }
  if (compareVersions(version, oldest) < 0) {
    return {
      ok: false,
      message: `This world is older (Bedrock ${version.join('.')}) than any version the converter reads. Open it once in a newer Minecraft Bedrock first.`,
    };
  }
  const display = `Bedrock ${version.join('.')}`;
  const same = [formats.bedrock, ...formats.olderBedrock].find(
    (format) => compareVersions(versionNumbers(format.name), version) === 0,
  );
  return { ok: true, edition: 'bedrock', target: own, display, sameAs: same?.format ?? null };
}

const NOTE_UPGRADE = (mcVersion: string): string =>
  `Minecraft's own server opens the new world once to bring it up to Java ${mcVersion}. The first time, it downloads the game's server files.`;

/**
 * The routes offered for a source: each target's Java, the newest Bedrock, then the older
 * formats (under **More options**). The source's own version is left out.
 *
 * @param defaultTargetId - The app's default target: a Bedrock world goes to its Java unless
 *   the user picks another.
 */
export function routesFor(
  source: DetectedSource,
  targets: readonly RouteTarget[],
  defaultTargetId: string,
): PlannedRoute[] {
  const own = ownTarget(targets);
  const routes: PlannedRoute[] = [];
  const add = (
    route: Omit<PlannedRoute, 'default' | 'older' | 'note'> & {
      older?: boolean;
      note?: string | null;
    },
  ): void => {
    routes.push({ older: false, note: null, default: false, ...route });
  };
  for (const target of byDataVersion(targets)) {
    if (source.sameAs === `java:${target.id}`) continue;
    const name = `Java ${target.mcVersion}`;
    const base = { id: `java:${target.id}`, edition: 'java' as const, name, resultTarget: target };
    if (source.edition === 'java') {
      const sourceVersion = source.target.facts.save.dataVersion;
      const older = source.target.id !== target.id && sourceVersion > target.facts.save.dataVersion;
      if (older) {
        // A step back: only to a format the converter writes.
        if (!target.facts.formats.javaIsOwn) continue;
        add({
          ...base,
          how: 'converter',
          format: target.facts.formats.java.format,
          upgradeWith: null,
        });
      } else {
        add({
          ...base,
          how: 'game',
          format: null,
          upgradeWith: target,
          note: NOTE_UPGRADE(target.mcVersion),
        });
      }
      continue;
    }
    if (target.facts.formats.javaIsOwn) {
      add({
        ...base,
        how: 'converter',
        format: target.facts.formats.java.format,
        upgradeWith: null,
      });
    } else if (target.facts.formats.upgradeAfterWrite) {
      add({
        ...base,
        how: 'converter-and-game',
        format: target.facts.formats.java.format,
        upgradeWith: target,
        note: NOTE_UPGRADE(target.mcVersion),
      });
    }
  }
  const { formats } = own.facts;
  const how: ConvertWorldHow = 'converter';
  if (source.sameAs !== formats.bedrock.format) {
    add({
      id: `format:${formats.bedrock.format}`,
      edition: 'bedrock',
      name: formats.bedrock.name,
      how,
      format: formats.bedrock.format,
      upgradeWith: null,
      resultTarget: own,
    });
  }
  for (const format of [...formats.olderBedrock].reverse()) {
    if (source.sameAs === format.format) continue;
    add({
      id: `format:${format.format}`,
      edition: 'bedrock',
      name: format.name,
      how,
      format: format.format,
      upgradeWith: null,
      resultTarget: own,
      older: true,
    });
  }
  for (const format of [...formats.olderJava].reverse()) {
    if (source.sameAs === format.format) continue;
    add({
      id: `format:${format.format}`,
      edition: 'java',
      name: format.name,
      how,
      format: format.format,
      upgradeWith: null,
      resultTarget: own,
      older: true,
    });
  }
  const wanted =
    source.edition === 'java'
      ? routes.find((route) => route.id === `format:${formats.bedrock.format}`)
      : (routes.find((route) => route.id === `java:${defaultTargetId}`) ??
        routes.find((route) => route.edition === 'java' && !route.older));
  const chosen = wanted ?? routes.find((route) => !route.older) ?? routes[0];
  if (chosen !== undefined) chosen.default = true;
  return routes;
}
