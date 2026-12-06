/**
 * The recipe table (ADR 0092 D7 as amended by ADR 0141 D2): every picture slot's row, in table
 * order, with whether Blockloom draws it (`drawn`), built from `recipes.ts`.
 *
 * @packageDocumentation
 */

import { blockloomDraws } from './blockloom/style';
import type { ArtRecipeEntry, ArtRecipeId, ArtRecipeInfo, RecipeRow } from './info';
import { RECIPE_ROWS } from './recipes';

/**
 * A table entry from a row: 16 by 16, one frame, one colour, no finish unless the row says
 * otherwise; `drawn` is true exactly when Blockloom draws the recipe (with any finish).
 */
function entryOf(row: RecipeRow): ArtRecipeEntry {
  return Object.freeze({
    info: Object.freeze({
      id: row.id,
      label: row.label,
      kind: row.kind,
      width: row.width ?? 16,
      height: row.height ?? 16,
      frames: row.frames ?? 1,
      colours: row.colours ?? 1,
      finishes: Object.freeze([...(row.finishes ?? [])]),
      tiles: row.tiles ?? false,
      outline: row.outline ?? row.kind === 'item',
      drawn: blockloomDraws(row.id),
    }),
    fallback: row.fallback,
    layout: row.layout,
  });
}

/** Every slot, in table order. */
export const ART_TABLE: readonly ArtRecipeEntry[] = Object.freeze(RECIPE_ROWS.map(entryOf));

/** Every slot's row, in table order: what the Draw dialog and the AI helper name. */
export const ART_RECIPE_INFO: readonly ArtRecipeInfo[] = Object.freeze(
  ART_TABLE.map((entry) => entry.info),
);

const BY_ID: ReadonlyMap<string, ArtRecipeEntry> = new Map(
  ART_TABLE.map((entry) => [entry.info.id, entry]),
);

/** The table entry of a recipe; throws for an id that is not in the table. */
export function artRecipe(id: ArtRecipeId): ArtRecipeEntry {
  const entry = BY_ID.get(id);
  if (entry === undefined) throw new Error(`Unknown art recipe ${String(id)}.`);
  return entry;
}

/** The row of a recipe; throws for an id that is not in the table. */
export function artRecipeInfo(id: ArtRecipeId): ArtRecipeInfo {
  return artRecipe(id).info;
}
