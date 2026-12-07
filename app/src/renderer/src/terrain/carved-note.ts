/**
 * The words of carved caves (ADR 0139 D19, D20 as amended; B1037): the **Carved caves** switch
 * under the Side cut and the lines that say how they are drawn, on the preview panel's world map,
 * the World designer's map and Try it's **My world generation**. A module of its own so the
 * ground's notes and the map's share them without carrying either view. The engine's own label
 * (`@msm/terrain` `CARVED_ABOUT_RIGHT`, which only the worker imports) has the same words; a test
 * holds them in step. The full Height pass and every coarse pass never carve (B1030 S27).
 */

/** The switch's label. */
export const CARVED_SWITCH = 'Carved caves';

/** Carved caves are drawn, about right (the engine's `CARVED_ABOUT_RIGHT.drawnInstead`). */
export const CARVED_ABOUT_RIGHT_NOTE =
  'Carved caves and ravines are about right here: the right amount and size, but the game carves them in other places.';

/** The switch is off. */
export const CARVED_OFF_NOTE =
  'Carved caves are switched off: the cut shows the land without them. Turn on Carved caves to draw them.';

/** A map from above, which never carves (Biomes, Height). */
export const CARVED_NOT_HERE_NOTE =
  'Carved caves are not drawn on this map: the Side cut and Try it draw them.';

/** What still shows only in the game once carved caves are drawn. */
export const BUILDINGS_ONLY_NOTE = 'Buildings show only in the game.';

/** Nothing carves: the biome or carver files the world names are missing (B1048). */
export const CARVED_NONE_MISSING_NOTE =
  "Nothing is carved here: the biome or carver files that name its carvers are missing (listed below). Set up your Minecraft folder in Settings to draw Minecraft's own, or add the files to your project.";

/** Nothing carves: none of the world's biomes names a carver (B1048). */
export const CARVED_NONE_NAMED_NOTE =
  "Nothing is carved here: none of this world's biomes names a carver.";

/** What the Side cut found of its world's carvers (`reach.ts` `CarvingCheck`). */
export interface CarvingFound {
  readonly known: boolean;
  readonly carvers: readonly string[];
  readonly missing: readonly { type: string; where: string; drawnInstead: string }[];
}

/**
 * The line under the **Carved caves** switch: off, about right, or (B1048) why nothing is carved
 * when the world's biomes name no carver or only carvers with no file.
 */
export function carvedNoteFor(on: boolean, carving: CarvingFound | null | undefined): string {
  if (!on) return CARVED_OFF_NOTE;
  if (carving?.known === true && carving.carvers.length === 0) {
    return carving.missing.length > 0 ? CARVED_NONE_MISSING_NOTE : CARVED_NONE_NAMED_NOTE;
  }
  return CARVED_ABOUT_RIGHT_NOTE;
}

/**
 * The missing files in the words of the views' notes (`WorldMap.tsx` `unsupportedLine`): one line
 * a file, the first place it is named in and how many more.
 */
export function missingCarverLines(carving: CarvingFound | null | undefined): string[] {
  const groups = new Map<
    string,
    { type: string; where: string; drawnInstead: string; more: number }
  >();
  for (const part of carving?.missing ?? []) {
    const known = groups.get(part.type);
    if (known === undefined) groups.set(part.type, { ...part, more: 0 });
    else known.more += 1;
  }
  return [...groups.values()].map((group) => {
    const where =
      group.more === 0
        ? group.where
        : `${group.where} and ${group.more} more ${group.more === 1 ? 'place' : 'places'}`;
    return `${group.type} is missing (named in ${where}). ${group.drawnInstead}`;
  });
}
