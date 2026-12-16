/**
 * The words of `datapack.not-in-this-version` (ADR 0149 D4, ADR 0158 A4 and A7), loaded by
 * `import()` from `validators.ts` only on a target that lacks one of the versioned folders and for
 * a project with an element of such a kind, a trader or a village job (B1394).
 */
import type { Element, Json, Problem, TargetFacts, VersionedDataFolderKey } from '@msm/plugin-api';

const isRecord = (value: unknown): value is Record<string, Json> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * The folders only some targets have (`folders.dataSince`, ADR 0149 D4 and ADR 0158 A4), with
 * what the elements of their kinds are called in the error's words.
 */
const WHAT: Readonly<Record<VersionedDataFolderKey, string>> = {
  dispense_behavior: 'dispense behaviours',
  villager_trade: 'villager trades made as data',
  trade_set: 'trade sets',
  cat_sound_variant: 'sets of cat sounds',
  pig_sound_variant: 'sets of pig sounds',
  cow_sound_variant: 'sets of cow sounds',
  chicken_sound_variant: 'sets of chicken sounds',
  world_clock: 'world clocks',
  decorated_pot_pattern: 'pot patterns made as data',
  block_transformer: 'block transformers',
  sulfur_cube_archetype: 'sulfur cubes',
  context_int_provider: 'whole number providers made as data',
  context_float_provider: 'decimal number providers made as data',
  // The world generation plugin's kinds of the three `worldgen/` folders (ADR 0158 A4).
  'worldgen/block_state_provider': 'block state providers as files of their own',
  'worldgen/material_condition': 'surface rule conditions as files of their own',
  'worldgen/material_rule': 'surface rules as files of their own',
};

/** The folder of a versioned kind (`minecraft:<folder>`, or the trade tags) and its words. */
function versioned(kind: string): { folder: VersionedDataFolderKey; what: string } | undefined {
  if (kind === 'minecraft:tag/villager_trade') {
    return { folder: 'villager_trade', what: 'villager trade tags' };
  }
  const folder = kind.replace(/^minecraft:/, '') as VersionedDataFolderKey;
  const what = WHAT[folder];
  return what === undefined ? undefined : { folder, what };
}

/** One error for each element of a kind the target has no folder for (ADR 0149 D4). */
function notInThisVersion(elements: readonly Element[], target: TargetFacts): Problem[] {
  const problems: Problem[] = [];
  for (const element of elements) {
    const kind = versioned(element.kind);
    if (kind === undefined || target.folders.dataSince?.[kind.folder] !== undefined) continue;
    const what = kind.what;
    problems.push({
      severity: 'error',
      code: 'datapack.not-in-this-version',
      elementId: element.id,
      elementKind: element.kind,
      path: '',
      message: `Minecraft ${target.mcVersion} has no ${what}: they are new in a later version, so this one is left out of the mod. Move your mod to a newer Minecraft with File, Move to another Minecraft version… to use it.`,
    });
  }
  return problems;
}

/** The other plugins' kinds whose trades are data (ADR 0098), read by kind string only. */
const TRADER_ENTITY = 'msm:entity';
const TRADER_COMPONENT = 'msm:trader';
const PROFESSION = 'msm:villager_profession';

/**
 * One error for each trader and village job on a target whose game has no trade sets (an older
 * version, ADR 0158 A4 and A7: trades are the game's code there, and the data-driven traders are
 * left out). The mob or job comes; its trades do not.
 */
function tradesNotInThisVersion(elements: readonly Element[], target: TargetFacts): Problem[] {
  if (target.folders.dataSince?.trade_set !== undefined) return [];
  const problems: Problem[] = [];
  for (const element of elements) {
    const trader =
      element.kind === TRADER_ENTITY &&
      isRecord(element.data) &&
      isRecord(element.data.components) &&
      element.data.components[TRADER_COMPONENT] !== undefined;
    if (!trader && element.kind !== PROFESSION) continue;
    problems.push({
      severity: 'error',
      code: 'datapack.not-in-this-version',
      elementId: element.id,
      elementKind: element.kind,
      path: trader ? `/components/${TRADER_COMPONENT}` : '',
      message: `Minecraft ${target.mcVersion} has no trades made as data: they are new in a later version, so ${trader ? "this mob's trades are" : "this job's trade levels are"} left out of the mod. Move your mod to a newer Minecraft with File, Move to another Minecraft version… to use them.`,
    });
  }
  return problems;
}

/** Every `datapack.not-in-this-version` error of `elements` on `target`. */
export function versionProblems(elements: readonly Element[], target: TargetFacts): Problem[] {
  return [...notInThisVersion(elements, target), ...tradesNotInThisVersion(elements, target)];
}
