/**
 * Try it over the project's changes to Minecraft itself (ADR 0150 D7, B1228): what the preview
 * reads of Minecraft's own data follows the project's change of it, as the game does.
 *
 * - **Names:** a vanilla thing in the hotbar, the props list and the screens' slots takes its name
 *   from the project's change of Minecraft's English words (`minecraft:en_us`, lowered to
 *   `assets/minecraft/<lang>/en_us.json` with only the changed lines) where the change names it.
 * - **Recipes taken out:** the pack settings' `filter` (`take-out.ts`) hides Minecraft's recipes
 *   from the crafting table and its book, as it hides them in the game (spike S6). A recipe the
 *   project changes at Minecraft's id already replaces Minecraft's (`buildRecipeBook`, S11).
 *
 * Loot tables need nothing here: a container's table is read from the project's files first, so a
 * change of Minecraft's table is what a chest rolls.
 *
 * @packageDocumentation
 */

import type { Json } from '@msm/core';
import type { SimFiles } from '@msm/sim';

type JsonObject = { [key: string]: Json };

const isObject = (value: Json | undefined): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function readJson(files: SimFiles, path: string): Json | undefined {
  const raw = files.get(path);
  if (raw === undefined) return undefined;
  try {
    return JSON.parse(typeof raw === 'string' ? raw : new TextDecoder().decode(raw)) as Json;
  } catch {
    return undefined;
  }
}

/** The pack's `pack.mcmeta` at the root of the lowered files. */
const PACK_MCMETA = 'pack.mcmeta';

/** The project's changed English lines of Minecraft's words, kept per file set. */
const linesHeld = new WeakMap<SimFiles, Readonly<Record<string, string>>>();

function changedLines(files: SimFiles, langFolder: string): Readonly<Record<string, string>> {
  const held = linesHeld.get(files);
  if (held !== undefined) return held;
  const json = readJson(files, `assets/minecraft/${langFolder}/en_us.json`);
  const lines: Record<string, string> = {};
  if (isObject(json)) {
    for (const [key, value] of Object.entries(json))
      if (typeof value === 'string') lines[key] = value;
  }
  linesHeld.set(files, lines);
  return lines;
}

/**
 * The name the project's change of Minecraft's words gives the vanilla thing `id` (its block's
 * line, else its item's), or `undefined` when the change does not name it.
 */
export function changedMinecraftName(
  files: SimFiles,
  langFolder: string,
  id: string,
): string | undefined {
  if (!id.startsWith('minecraft:')) return undefined;
  const path = id.slice('minecraft:'.length).replaceAll('/', '.');
  const lines = changedLines(files, langFolder);
  const name = lines[`block.minecraft.${path}`] ?? lines[`item.minecraft.${path}`];
  return name === undefined || name.trim() === '' ? undefined : name;
}

/** `thing` with its name from the project's change of Minecraft's words, when it has one. */
export function withChangedName<T extends { readonly id: string; readonly name: string }>(
  thing: T,
  files: SimFiles,
  langFolder: string,
): T {
  const name = changedMinecraftName(files, langFolder, thing.id);
  return name === undefined || name === thing.name ? thing : { ...thing, name };
}

/** One `filter.block` rule as the game reads it: patterns over the namespace and the path. */
interface Rule {
  readonly namespace: RegExp | null;
  readonly path: RegExp | null;
}

/**
 * A pattern as the game reads it, or `null` when there is none or it cannot be read: found anywhere
 * in the text, not matched whole (B1247 G5: `recipe/probe_prefix` also hides `probe_prefix_more`),
 * so a rule hides in Try it exactly what it hides in the game.
 */
function gamePattern(pattern: Json | undefined): RegExp | null | false {
  if (typeof pattern !== 'string') return null;
  try {
    return new RegExp(pattern);
  } catch {
    return false;
  }
}

/** The data pack's filter rules in the lowered files (none without `pack.mcmeta`). */
export function packFilterRules(files: SimFiles): Rule[] {
  const pack = readJson(files, PACK_MCMETA);
  const filter = isObject(pack) ? pack.filter : undefined;
  const block = isObject(filter) && Array.isArray(filter.block) ? filter.block : [];
  return block.flatMap((rule) => {
    if (!isObject(rule)) return [];
    const namespace = gamePattern(rule.namespace);
    const path = gamePattern(rule.path);
    return namespace === false || path === false ? [] : [{ namespace, path }];
  });
}

/** The text the filter rules are keyed by in the lowered files (their `pack.mcmeta`). */
export function packFilterKey(files: SimFiles): string {
  const raw = files.get(PACK_MCMETA);
  return raw === undefined ? '' : typeof raw === 'string' ? raw : new TextDecoder().decode(raw);
}

/**
 * Minecraft's recipes (`minecraft:<path>` or `<path>` to JSON) without those the project's filter
 * takes out of the game; the same object when it takes none.
 */
export function withoutTakenOut(
  recipes: Readonly<Record<string, Json>>,
  files: SimFiles,
  recipeFolder: string,
): Readonly<Record<string, Json>> {
  const rules = packFilterRules(files);
  if (rules.length === 0) return recipes;
  const out: Record<string, Json> = {};
  let dropped = false;
  for (const [id, recipe] of Object.entries(recipes)) {
    const colon = id.indexOf(':');
    const namespace = colon < 0 ? 'minecraft' : id.slice(0, colon);
    const path = `${recipeFolder}/${colon < 0 ? id : id.slice(colon + 1)}.json`;
    const hidden = rules.some(
      (rule) =>
        (rule.namespace === null || rule.namespace.test(namespace)) &&
        (rule.path === null || rule.path.test(path)),
    );
    if (hidden) dropped = true;
    else out[id] = recipe;
  }
  return dropped ? out : recipes;
}
