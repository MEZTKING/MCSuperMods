/**
 * The pack settings' `filter` as every exporter writes it (ADR 0150 D3, F5; spikes B1223 S6 and
 * B1247 G5). Pure.
 *
 * The game matches a filter pattern anywhere in a path, so **Take it out of the game** writes
 * rules anchored at both ends (`^minecraft$`, `^recipe/stone(\.json)?$`). MCSuperMods 1.5.32
 * wrote them unanchored (`minecraft`, `recipe/stone(\.json)?`), which also took out
 * `recipe/stone_bricks`. {@link anchoredFilterRule} re-anchors exactly that form on export and
 * leaves every other rule, the user's own, as written.
 *
 * @packageDocumentation
 */

import { utf8 } from '@msm/core';
import type { Json, JsonObject, OutputFile } from '@msm/plugin-api';

/** The namespace MCSuperMods' own rules name, unanchored as 1.5.32 wrote it. */
const MINECRAFT_NAMESPACE = 'minecraft';

/** The end of every rule MCSuperMods writes: the file with or without its extension. */
const JSON_SUFFIX = '(\\.json)?';

/**
 * A path written as 1.5.32 escaped it: only characters outside the regular expression's
 * special set, or a special character escaped with one backslash. Never empty.
 */
const ESCAPED_PATH = /^(?:[^.*+?^${}()|[\]\\]|\\[.*+?^${}()|[\]\\])+$/;

const isObject = (value: Json | undefined): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * One filter rule as it is written: MCSuperMods' own unanchored rule of 1.5.32 (namespace
 * exactly `minecraft`, path exactly an escaped path followed by `(\.json)?`) becomes
 * `^minecraft$` and `^<path>(\.json)?$`; any other rule is returned as it is.
 *
 * @param rule - One entry of `filter.block`.
 */
export function anchoredFilterRule(rule: Json): Json {
  if (!isObject(rule)) return rule;
  const { namespace, path } = rule;
  if (namespace !== MINECRAFT_NAMESPACE || typeof path !== 'string') return rule;
  if (!path.endsWith(JSON_SUFFIX)) return rule;
  const body = path.slice(0, -JSON_SUFFIX.length);
  if (!ESCAPED_PATH.test(body)) return rule;
  return { ...rule, namespace: `^${MINECRAFT_NAMESPACE}$`, path: `^${body}${JSON_SUFFIX}$` };
}

/**
 * A `pack.mcmeta`'s contents with each `filter.block` rule passed through
 * {@link anchoredFilterRule}; the same value when there is nothing to change.
 *
 * @param contents - The parsed `pack.mcmeta`.
 */
export function withAnchoredFilter(contents: Json): Json {
  if (!isObject(contents) || !isObject(contents.filter)) return contents;
  const block = contents.filter.block;
  if (!Array.isArray(block)) return contents;
  const rules = block.map(anchoredFilterRule);
  if (rules.every((rule, i) => rule === block[i])) return contents;
  return { ...contents, filter: { ...contents.filter, block: rules } };
}

/** The parsed JSON of an output file, or `undefined` when it cannot be read as JSON. */
function jsonOf(file: OutputFile): Json | undefined {
  if (!(file.contents instanceof Uint8Array)) return file.contents;
  try {
    return JSON.parse(utf8.decode(file.contents)) as Json;
  } catch {
    return undefined;
  }
}

/**
 * A lowered `pack.mcmeta` with its filter rules re-anchored ({@link withAnchoredFilter}); the
 * same file when nothing changes or the file is not JSON.
 *
 * @param file - A `pack.mcmeta` at a pack's root.
 */
export function packMcmetaWithAnchoredFilter(file: OutputFile): OutputFile {
  const json = jsonOf(file);
  if (json === undefined) return file;
  const anchored = withAnchoredFilter(json);
  return anchored === json ? file : { ...file, contents: anchored };
}

/**
 * The `pack.mcmeta` a Fabric mod (the content jar, the ejected project's resources) carries
 * for the project's filter: the data pack's `pack` section and its `filter` with the rules
 * re-anchored, or `undefined` when the project's pack settings take nothing out (no
 * `filter.block` rule), so a mod without a filter keeps Fabric's own metadata. The game
 * honours a mod's own filter when the mod has data or assets (spike B1223 S6, both targets).
 *
 * @param file - The data pack layer's `pack.mcmeta`, or `undefined` when the project has none.
 */
export function modPackMcmeta(file: OutputFile | undefined): JsonObject | undefined {
  if (file === undefined) return undefined;
  const json = jsonOf(file);
  if (!isObject(json) || !isObject(json.filter)) return undefined;
  const { block } = json.filter;
  if (!Array.isArray(block) || block.length === 0) return undefined;
  const anchored = withAnchoredFilter(json) as JsonObject;
  const out: JsonObject = { filter: anchored.filter as Json };
  if (isObject(json.pack)) out.pack = json.pack;
  return out;
}

/**
 * Fabric gives a mod a pack, and so reads its `pack.mcmeta`, only when the mod has data or
 * assets (spike B1223 S6): a mod whose only content is the filter gets one empty block tag of
 * its own, `data/<mod id>/tags/block/msm_pack_filter.json`, as the spike's probe had. Returns
 * `undefined` when a path is already under `data/` or `assets/`.
 *
 * @param paths - The mod's resource paths (relative to the jar root or `src/main/resources/`).
 * @param modJson - The mod's `fabric.mod.json`, for its id.
 */
export function filterKeeperTag(
  paths: readonly string[],
  modJson: JsonObject,
): OutputFile | undefined {
  if (paths.some((path) => path.startsWith('data/') || path.startsWith('assets/'))) {
    return undefined;
  }
  const id = typeof modJson.id === 'string' ? modJson.id : 'msm_mod';
  return {
    path: `data/${id}/tags/block/msm_pack_filter.json`,
    contents: { values: [] },
    layer: 'datapack',
  };
}
