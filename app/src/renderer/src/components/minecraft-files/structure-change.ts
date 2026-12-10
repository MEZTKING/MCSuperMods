/**
 * Minecraft's buildings in the picker (ADR 0150 D6, B1229): a structure template's **Start from**
 * and **Change** read the `.nbt` through the reader (B1221) and turn it into a
 * `minecraft:structure_template` element with the structure importer (`importStructureFile`, the
 * one Import uses), so it opens in the Structure Studio like any building of the user's.
 *
 * The game reads a template by its `DataVersion` (spike B1223, S8: a template at Minecraft's own
 * path is the one a newly placed village piece and `place template` use; palette entries are
 * `id`, not `Name`, from data version 5006). MSM's lowering always writes the target's data
 * version and the palette keys that go with it, and MSM has no way to bring an older file's
 * blocks up to date; so a file saved by another data version than the target's is not copied:
 * {@link importMinecraftTemplate} says so in plain words instead of writing a building the game
 * would read wrongly. The copy keeps the template's own id (Change) or takes the user's (Start
 * from): the id is the element's, never the importer's file name.
 *
 * The project's change is then drawn over the cache's piece wherever pieces are gathered (the
 * assembly view, Try it's buildings on land and the processor view all read the project's
 * templates before `vanilla-pieces.ts`).
 *
 * @packageDocumentation
 */

import type { Json } from '@msm/core';
import type { TargetFacts } from '@msm/plugin-api';
import {
  importStructureFile,
  readNbt,
  STRUCTURE_TEMPLATE_KIND,
  StructureFormatError,
} from '@msm/plugin-structures';
import { MINECRAFT_NAMESPACE, type MinecraftEntry } from '../../minecraft-files/catalogue';
import { type ImportStructure, MinecraftCopyError } from '../../minecraft-files/copy-model';

/** The kind of a building template (`minecraft:structure_template`). */
export const TEMPLATE_KIND: string = STRUCTURE_TEMPLATE_KIND;

/** Whether `entry` is one of Minecraft's building templates (an `.nbt` of the template kind). */
export function isStructureTemplateEntry(entry: Pick<MinecraftEntry, 'kindId' | 'packPath'>) {
  return entry.kindId === TEMPLATE_KIND && entry.packPath.endsWith('.nbt');
}

/** What {@link importMinecraftTemplate} read. */
export interface ImportedTemplate {
  /** The element's data (`size`, `palette`, `blocks`, jigsaws and block entities). */
  readonly data: Json;
  /** The file's `DataVersion` (the target's, or the import is refused). */
  readonly dataVersion: number;
}

/** The words when a building was saved by an older Minecraft than the project's. */
export const OLDER_TEMPLATE_WORDS =
  'This building was saved by an older Minecraft than your mod is made for, and MSM cannot bring its blocks up to date, so it cannot be copied.';

/** The words when a building was saved by a newer Minecraft than the project's. */
export const NEWER_TEMPLATE_WORDS =
  'This building was saved by a newer Minecraft than your mod is made for, so it cannot be copied.';

/** The words when the file is not a building the importer can read. */
export const UNREADABLE_TEMPLATE_WORDS = 'This building could not be read.';

/** The `DataVersion` of a template's bytes, or `undefined` when it has none. */
function dataVersionOf(bytes: Uint8Array): number | undefined {
  const tag = readNbt(bytes).root.get('DataVersion');
  return tag?.isNumber() === true ? tag.getAsNumber() : undefined;
}

/**
 * Minecraft's template `bytes` as the element data of a `minecraft:structure_template` on
 * `target`, through the structure importer.
 *
 * @throws MinecraftCopyError When the file is not a template, or was saved by another data
 *   version than the target's (see the module comment).
 */
export function importMinecraftTemplate(
  bytes: Uint8Array,
  target: Pick<TargetFacts, 'dataVersion'>,
): ImportedTemplate {
  let dataVersion: number | undefined;
  try {
    dataVersion = dataVersionOf(bytes);
  } catch {
    throw new MinecraftCopyError(UNREADABLE_TEMPLATE_WORDS);
  }
  if (dataVersion === undefined) throw new MinecraftCopyError(UNREADABLE_TEMPLATE_WORDS);
  if (dataVersion < target.dataVersion) throw new MinecraftCopyError(OLDER_TEMPLATE_WORDS);
  if (dataVersion > target.dataVersion) throw new MinecraftCopyError(NEWER_TEMPLATE_WORDS);
  let result: ReturnType<typeof importStructureFile>;
  try {
    result = importStructureFile({ name: 'template.nbt', bytes }, MINECRAFT_NAMESPACE, 'nbt', {
      targetDataVersion: target.dataVersion,
    });
  } catch (error) {
    if (error instanceof StructureFormatError) {
      throw new MinecraftCopyError(UNREADABLE_TEMPLATE_WORDS);
    }
    throw error;
  }
  const data = result.elements[0]?.data;
  if (data === undefined) throw new MinecraftCopyError(UNREADABLE_TEMPLATE_WORDS);
  return { data, dataVersion };
}

/**
 * The importer the picker's **Start from** and **Change** hand to the copy model for a building
 * on `target` (`copy-model.ts` `ImportStructure`). Without a target nothing can be checked, so
 * nothing is copied.
 *
 * @throws MinecraftCopyError As {@link importMinecraftTemplate}.
 */
export function structureChangeImporter(
  target: Pick<TargetFacts, 'dataVersion'> | null,
): ImportStructure {
  return (bytes) => {
    if (target === null) throw new MinecraftCopyError('Open or make a mod first.');
    return importMinecraftTemplate(bytes, target).data;
  };
}
