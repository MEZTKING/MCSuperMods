/**
 * The groups of **What this pack is made of** (ADR 0151 D4): the picker's groups of Minecraft's
 * files (ADR 0150 D1, `minecraft-files/groups.ts`) with **Functions** and **The pack's own
 * settings and picture** added before **Other files**, so a brought-in pack reads in the words
 * Change something in Minecraft uses. Words only; where a file goes is `places.ts`'s. Pure.
 *
 * @packageDocumentation
 */

import { groupOfKind, MINECRAFT_GROUPS, type MinecraftGroupId } from '../minecraft-files/groups';

/** The groups in the order the report shows them, with their words. */
export const BRING_IN_GROUPS = [
  ...MINECRAFT_GROUPS.filter((group) => group.id !== 'other'),
  { id: 'functions', label: 'Functions' },
  { id: 'pack', label: "The pack's own settings and picture" },
  { id: 'other', label: 'Other files' },
] as const;

/** A group id of the report. */
export type BringInGroupId = MinecraftGroupId | 'functions' | 'pack';

/** The words of a group. */
export function bringInGroupLabel(group: BringInGroupId): string {
  return BRING_IN_GROUPS.find((entry) => entry.id === group)?.label ?? group;
}

/** The position of a group in {@link BRING_IN_GROUPS}. */
export function bringInGroupOrder(group: BringInGroupId): number {
  const index = BRING_IN_GROUPS.findIndex((entry) => entry.id === group);
  return index < 0 ? BRING_IN_GROUPS.length : index;
}

/** The kind of a function file, whose group the picker does not name. */
const FUNCTION_KIND = 'minecraft:function';

/**
 * The group of an element of `kindId`, placed with `merge` (`OutputFile.merge` of the kind's
 * files): tags by how they merge, language files by theirs, the rest by kind as the picker
 * groups them, and functions apart.
 */
export function groupOfElement(kindId: string, merge?: string): BringInGroupId {
  if (kindId === FUNCTION_KIND) return 'functions';
  if (merge === 'tag') return 'tags';
  if (merge === 'object') return 'words';
  return groupOfKind(kindId);
}

/**
 * The group of an asset by the folder it is in below `assets/<namespace>/` (`textures`,
 * `sounds`, `font`, `texts`, `shaders`); a folder the table does not name goes to **Other files**.
 */
export function groupOfAssetFolder(folder: string): BringInGroupId {
  switch (folder) {
    case 'textures':
      return 'pictures';
    case 'sounds':
      return 'sounds';
    case 'texts':
      return 'words';
    case 'font':
      return 'fonts';
    case 'shaders':
      return 'screen-effects';
    default:
      return 'other';
  }
}
