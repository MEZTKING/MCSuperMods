/**
 * The NeoForge content jar's own metadata (ADR 0159 D5, the spike B1400's NQ7): the
 * `META-INF/neoforge.mods.toml` of a `lowcodefml` mod (no code) and the jar-in-jar list
 * `META-INF/jarjar/metadata.json` naming the jars nested beside it. Pure; every range comes from
 * the target's NeoForge facts or the runtime's version, never from a literal here.
 *
 * Owner: B1409.
 *
 * @packageDocumentation
 */

import type { JsonObject } from '@msm/plugin-api';

/** The mod metadata file a NeoForge jar carries. */
export const NEOFORGE_MODS_TOML_FILE = 'META-INF/neoforge.mods.toml';

/** The folder NeoForge reads nested jars from. */
export const JARJAR_FOLDER = 'META-INF/jarjar/';

/** The jar-in-jar list NeoForge reads. */
export const JARJAR_METADATA_FILE = `${JARJAR_FOLDER}metadata.json`;

/** The runtime's Maven group, as `engine-mod/gradle.properties`' `maven_group` names it. */
export const MSM_RUNTIME_GROUP = 'dev.mcsupermods';

/**
 * GeckoLib's Maven group, NeoForge's identifier for a nested GeckoLib (with the artifact taken
 * from the facts' file name). Not a version fact; checked on a NeoForge game by B1411
 * (verify at implementation).
 */
export const GECKOLIB_GROUP = 'software.bernie.geckolib';

/** The loader of a mod without code: its files are read, nothing of it runs (S7). */
export const CONTENT_MOD_LOADER = 'lowcodefml';

/**
 * NeoForge's mod id rule: a lower-case letter, then 1 to 63 lower-case letters, digits or `_`.
 * Stricter than Fabric's, which also takes `-`.
 */
export const NEOFORGE_MOD_ID_PATTERN = /^[a-z][a-z0-9_]{1,63}$/;

/** The licence written when the mod names none: nothing is given away without the maker's word. */
export const UNNAMED_LICENCE = 'All Rights Reserved';

/** What {@link neoforgeModsToml} writes. */
export interface ModsTomlInput {
  /** The `lowcodefml` loader's version range (`NeoForgeFacts.modsToml.loaderVersion`). */
  loaderVersion: string;
  /** The licence; {@link UNNAMED_LICENCE} when the mod names none. */
  licence: string;
  /** The mod id, already checked against {@link NEOFORGE_MOD_ID_PATTERN}. */
  modId: string;
  /** The mod's version. */
  version: string;
  /** The name players see. */
  displayName: string;
  /** The mod's description, when it has one. */
  description?: string | undefined;
  /** The mod's authors, when it names any (anything but text is passed over). */
  authors?: readonly unknown[];
  /** The required dependencies, each a mod id and its Maven version range, in the order written. */
  dependencies: readonly (readonly [modId: string, versionRange: string])[];
  /**
   * The dependencies this mod loads after (`ordering = "AFTER"`), so its data pack comes after
   * theirs; every other dependency has no ordering. NeoForge's own, where the jar holds NeoForge's
   * villager types data map (ADR 0159 F7; B1493).
   */
  after?: readonly string[];
}

/**
 * A TOML basic string: JSON's escapes are TOML's for every character but DEL, which TOML wants
 * escaped too; a lone surrogate becomes U+FFFD, since TOML takes Unicode scalar values only.
 */
export function tomlString(value: string): string {
  return JSON.stringify(value.toWellFormed()).replaceAll('\u007f', '\\u007F');
}

/**
 * The `META-INF/neoforge.mods.toml` of a content jar: `modLoader = "lowcodefml"`, the loader's
 * range, the licence, one `[[mods]]` table and a `[[dependencies.<mod id>]]` table a dependency,
 * each on both sides with no ordering but for the ones in `after`. Deterministic: the same input gives the same text.
 *
 * @param input - The mod's metadata and its dependencies.
 */
export function neoforgeModsToml(input: ModsTomlInput): string {
  const pair = (key: string, value: string): string => `${key} = ${tomlString(value)}`;
  const lines = [
    pair('modLoader', CONTENT_MOD_LOADER),
    pair('loaderVersion', input.loaderVersion),
    pair('license', input.licence),
    '',
    '[[mods]]',
    pair('modId', input.modId),
    pair('version', input.version),
    pair('displayName', input.displayName),
  ];
  const authors = (input.authors ?? []).filter((author) => typeof author === 'string');
  if (authors.length > 0) lines.push(pair('authors', authors.join(', ')));
  if (input.description) lines.push(pair('description', input.description));
  for (const [modId, range] of input.dependencies) {
    lines.push(
      '',
      `[[dependencies.${input.modId}]]`,
      pair('modId', modId),
      'type = "required"',
      pair('versionRange', range),
      input.after?.includes(modId) ? 'ordering = "AFTER"' : 'ordering = "NONE"',
      'side = "BOTH"',
    );
  }
  return `${lines.join('\n')}\n`;
}

/**
 * One entry of `META-INF/jarjar/metadata.json` in S7's form: the nested jar's identifier (the
 * Maven group and artifact NeoForge tells nested jars apart by), its version with the range of
 * versions that would do, its path in the content jar and `isObfuscated: false` (Mojang's names
 * are the game's own).
 */
export function jarJarEntry(
  group: string,
  artifact: string,
  version: string,
  range: string,
  path: string,
): JsonObject {
  return {
    identifier: { artifact, group },
    isObfuscated: false,
    path,
    version: { artifactVersion: version, range },
  };
}
