/**
 * What an older version leaves out by folder (ADR 0158 A4, B1394): a kind whose data folder the
 * target's game does not read has no schema there and lowers to nothing, and the data pack
 * plugin's validator says so once per element with `datapack.not-in-this-version`. Traders and
 * village jobs whose trades are data say so too.
 */
import type { Element, Problem, TargetFacts } from '@msm/plugin-api';
import { type AnyDataFolderKey, dataFolder, isVersionedDataFolder } from '@msm/plugin-datapack';

/** The validators' code for a part the target's version has not got. */
export const NOT_IN_THIS_VERSION = 'datapack.not-in-this-version';

/** Whether `kind` writes a versioned data folder (or its tags) that `target` lacks. */
export function folderMissing(kind: string, target: TargetFacts): boolean {
  const folder = kind.replace(/^minecraft:(tag\/)?/, '') as AnyDataFolderKey;
  return isVersionedDataFolder(folder) && dataFolder(target, folder) === undefined;
}

/** Whether `element`'s trades are data `target` cannot read (a trader or a village job). */
export function tradesMissing(element: Element, target: TargetFacts): boolean {
  if (dataFolder(target, 'trade_set') !== undefined) return false;
  if (element.kind === 'msm:villager_profession') return true;
  const components = (element.data as { components?: Record<string, unknown> } | null)?.components;
  return element.kind === 'msm:entity' && components?.['msm:trader'] !== undefined;
}

/**
 * The problems less one `datapack.not-in-this-version` per element left out by folder or for
 * its trades; throws when such an element is not named, so the sentence is never lost.
 */
export function lessNotInThisVersion(
  problems: readonly Problem[],
  elements: readonly Element[],
  target: TargetFacts,
): Problem[] {
  const expected = elements
    .filter((element) => folderMissing(element.kind, target) || tradesMissing(element, target))
    .map((element) => element.id)
    .sort();
  const named = problems
    .filter((problem) => problem.code === NOT_IN_THIS_VERSION)
    .map((problem) => problem.elementId ?? '')
    .sort();
  if (JSON.stringify(named) !== JSON.stringify(expected)) {
    throw new Error(
      `${NOT_IN_THIS_VERSION} named ${JSON.stringify(named)}, expected ${JSON.stringify(expected)}`,
    );
  }
  return problems.filter((problem) => problem.code !== NOT_IN_THIS_VERSION);
}
