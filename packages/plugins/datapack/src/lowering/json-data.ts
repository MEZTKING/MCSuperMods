/**
 * Lowering for kinds that map one element to one JSON file under `data/<namespace>/`.
 */
import type { Element, OutputFile, Target } from '@msm/plugin-api';
import { type AnyDataFolderKey, dataFolder, dataPath, splitResourceLocation } from './paths';

/**
 * Lowers an element 1:1 into a data pack JSON file at
 * `data/<ns>/<target.folders.data[key]>[/<subfolder>]/<path>.json` (or `folders.dataSince[key]`).
 *
 * @param element - The element; its data is the file's contents.
 * @param target - The target supplying the folder name.
 * @param key - The data folder the file goes into.
 * @param schema - The schema reference recorded on the output for the validation gate.
 * @param subfolder - An optional folder below the target's folder, such as `item` for tags.
 * @returns Exactly one output file in the `datapack` layer; none for a folder only some targets
 *   have (`folders.dataSince`, ADR 0149 D4) on a target without it, which a validator says.
 * @throws {@link DataPackLoweringError} If the element id or `subfolder` is unsafe.
 */
export function lowerJsonData(
  element: Element,
  target: Target,
  key: AnyDataFolderKey,
  schema: string,
  subfolder?: string,
): OutputFile[] {
  const { namespace, path } = splitResourceLocation(element.id);
  if (dataFolder(target, key) === undefined) return [];
  return [
    {
      path: dataPath(target, key, namespace, path, '.json', subfolder),
      contents: structuredClone(element.data),
      layer: 'datapack',
      schema,
    },
  ];
}
