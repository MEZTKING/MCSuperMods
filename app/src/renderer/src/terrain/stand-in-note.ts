/**
 * The note shown wherever a world was drawn with MCSuperMods' stand-ins for Minecraft's own files
 * (`stand-ins.ts`, ADR 0139 D3 as amended by B937 and B938): the World designer's map, the preview
 * panel's world map and Try it's **My world generation**. A module of its own so the views that
 * show it do not carry the stand-ins themselves (those are read only when needed).
 */

/** The note under a map or ground drawn with the stand-ins. */
export const STAND_IN_NOTE =
  "Approximate without your Minecraft folder: the bedrock floor, the ore veins and the water underground are MCSuperMods' stand-ins for Minecraft's own. Set up your Minecraft folder in Settings to draw them as the game makes them.";
