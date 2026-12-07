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
