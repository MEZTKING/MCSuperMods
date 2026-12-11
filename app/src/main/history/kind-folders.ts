/**
 * The kind-folders the window names (`kindFolders`: kind-folder to kind id), as a registry
 * core's point counts can read. Main loads no plugins; it only needs to know which folder holds
 * which kind to count a point's things by kind. A folder named twice, or a kind named for two
 * folders, keeps its first entry.
 *
 * @packageDocumentation
 */

import { ElementKindRegistry } from '@msm/core';
import type { ElementKind } from '@msm/plugin-api';

/** A registry knowing only folders and kind ids (enough for `countsOf` and `elementOfPath`). */
export function registryOfKindFolders(
  kindFolders: Readonly<Record<string, string>> | undefined,
): ElementKindRegistry {
  const registry = new ElementKindRegistry();
  for (const folder of Object.keys(kindFolders ?? {}).sort()) {
    const id = (kindFolders as Record<string, string>)[folder] as string;
    if (registry.get(id) !== undefined || registry.kindForFolder(folder) !== undefined) continue;
    // Only `id` and `folder` are read by the counts; the kind is never lowered or validated here.
    registry.register({ id, folder, schema: '' } as ElementKind);
  }
  return registry;
}
