/**
 * Machine recipes of `msm:block` (ADR 0075 D2, D8): the element's editor-only `recipes` list,
 * lowered to data pack files `data/<ns>/recipe/<machine path>/<name>.json` whose `type` is the
 * machine's own id (the recipe type and serialiser the runtime registers for it). The files
 * are checked against MSM's `::msm::recipe::MachineRecipe`, not vanilla's recipe dispatch,
 * which does not know the type. Vanilla data packs leave them out (ADR 0066, ADR 0075 D10).
 * Since ADR 0142 D3 an entry may list `ingredients` (several inputs, shapeless) and `results`
 * (several outputs with chances) instead of `ingredient` and `result`; a bare-id result item
 * becomes `{ "id": ... }` in either shape.
 */
import type { Json, JsonObject, OutputFile, Target } from '@msm/plugin-api';
import { MSM_SCHEMA_REFS } from '@msm/schemas';
import { BlocksItemsLoweringError, dataPath, isRecord, splitResourceLocation } from './paths';
import { type BlockTypeName, blockStateFlag } from './types';

/** The element field holding the machine recipes. */
export const MACHINE_RECIPES_FIELD = 'recipes';

/** The fields of a recipe entry copied into the file as they are, in the format's order. */
const COPIED_FIELDS = ['ingredient', 'count', 'ingredients', 'time', 'experience'] as const;

/** The recipe entries of block data: the objects of `recipes`, others skipped. */
export function machineRecipeEntries(data: Json | undefined): JsonObject[] {
  const recipes = isRecord(data) ? data[MACHINE_RECIPES_FIELD] : undefined;
  return Array.isArray(recipes) ? recipes.filter((entry) => isRecord(entry)) : [];
}

/** The item id of a result value: a bare id or `id` of a stack. */
function resultValueId(result: Json | undefined): string | undefined {
  if (typeof result === 'string') return result.length > 0 ? result : undefined;
  if (isRecord(result) && typeof result.id === 'string' && result.id.length > 0) return result.id;
  return undefined;
}

/**
 * The results of a recipe entry with their place in the entry: `result` (the bare id or the
 * stack), else every `results[i].item` (ADR 0142 D3), the main result first.
 */
export function machineRecipeResults(
  entry: JsonObject,
): { id: string; keys: (string | number)[] }[] {
  const found: { id: string; keys: (string | number)[] }[] = [];
  if (entry.result !== undefined) {
    const id = resultValueId(entry.result);
    if (id !== undefined) {
      found.push({ id, keys: typeof entry.result === 'string' ? ['result'] : ['result', 'id'] });
    }
    return found;
  }
  if (!Array.isArray(entry.results)) return found;
  entry.results.forEach((output, index) => {
    const item = isRecord(output) ? output.item : undefined;
    const id = resultValueId(item);
    if (id === undefined) return;
    found.push({
      id,
      keys:
        typeof item === 'string' ? ['results', index, 'item'] : ['results', index, 'item', 'id'],
    });
  });
  return found;
}

/**
 * The main result item id of a recipe entry: a bare id or `result.id`, else the first of
 * `results` (ADR 0142 D3).
 */
export function machineRecipeResultId(entry: JsonObject): string | undefined {
  return machineRecipeResults(entry)[0]?.id;
}

/** A result value in vanilla's `ItemStackTemplate` form: a bare id becomes `{ "id": ... }`. */
function stackTemplate(result: Json | undefined): JsonObject | undefined {
  if (typeof result === 'string') return result.length > 0 ? { id: result } : undefined;
  return isRecord(result) ? structuredClone(result) : undefined;
}

/** `results` of an entry with every bare-id `item` written as a stack (ADR 0142 D3). */
function resultsTemplate(entry: JsonObject): Json[] | undefined {
  if (!Array.isArray(entry.results)) return undefined;
  return entry.results.map((output) => {
    if (!isRecord(output)) return structuredClone(output);
    const copy = structuredClone(output);
    const item = stackTemplate(output.item);
    if (item !== undefined) copy.item = item;
    return copy;
  });
}

/**
 * The file names of `entries`, without `.json`: `name` when set, else the result's path
 * (`minecraft:iron_ingot` gives `iron_ingot`), with `_2`, `_3` added to the second and later
 * uses of a name, in list order.
 *
 * @throws {@link BlocksItemsLoweringError} If an entry has neither a name nor a result.
 */
export function machineRecipeNames(entries: readonly JsonObject[], elementId = 'block'): string[] {
  const used = new Set<string>();
  return entries.map((entry, index) => {
    const named = typeof entry.name === 'string' && entry.name.length > 0 ? entry.name : undefined;
    const resultId = machineRecipeResultId(entry);
    const base =
      named ??
      (resultId === undefined
        ? undefined
        : splitResourceLocation(resultId.includes(':') ? resultId : `minecraft:${resultId}`).path);
    if (base === undefined) {
      throw new BlocksItemsLoweringError(
        `Element ${elementId}: machine recipe ${index + 1} has no name and no result.`,
      );
    }
    let name = base;
    for (let n = 2; used.has(name); n += 1) name = `${base}_${n}`;
    used.add(name);
    return name;
  });
}

/**
 * The machine recipe files of a block of `type` (ADR 0075 D8): one per entry of `recipes`, at
 * `data/<ns>/recipe/<path>/<name>.json` (layer `datapack`, schema `msm:machine_recipe`), with
 * `type` the block's id and the entry's fields; a bare-id `result` (or `results[i].item`, ADR
 * 0142 D3) becomes `{ "id": ... }`.
 * None unless the block is a machine on a type that takes one (elsewhere the runtime has no
 * recipe type for it, so the files could not load).
 *
 * @throws {@link BlocksItemsLoweringError} If a file name is not a valid resource path.
 */
export function lowerMachineRecipes(
  type: BlockTypeName,
  blockId: string,
  data: JsonObject,
  target: Target,
): OutputFile[] {
  if (blockStateFlag(type, data) !== 'lit') return [];
  const entries = machineRecipeEntries(data);
  if (entries.length === 0) return [];
  const { namespace, path } = splitResourceLocation(blockId);
  const names = machineRecipeNames(entries, blockId);
  return entries.map((entry, index) => {
    const name = names[index] as string;
    // Checks the name forms a safe resource path.
    splitResourceLocation(`${namespace}:${path}/${name}`);
    const contents: JsonObject = { type: blockId };
    for (const field of COPIED_FIELDS) {
      const value = entry[field];
      if (value !== undefined) contents[field] = structuredClone(value);
    }
    const result = stackTemplate(entry.result);
    if (result !== undefined) contents.result = result;
    const results = resultsTemplate(entry);
    if (results !== undefined) contents.results = results;
    return {
      path: dataPath(target, 'recipe', namespace, `${path}/${name}`),
      contents,
      layer: 'datapack',
      schema: MSM_SCHEMA_REFS.machineRecipe,
    };
  });
}
