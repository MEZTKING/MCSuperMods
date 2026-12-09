/** B1113 spike (throwaway): the structures plugin's own NBT and schematic code, by path. */
export { readNbt, writeNbt, parseSnbt, printSnbt } from '../../../../../packages/plugins/structures/src/nbt/binary.ts';
export {
  schemFromStructureTemplate,
  structureTemplateFromSchem,
} from '../../../../../packages/plugins/structures/src/nbt/schem.ts';
export { importStructureFile } from '../../../../../packages/plugins/structures/src/importers.ts';
