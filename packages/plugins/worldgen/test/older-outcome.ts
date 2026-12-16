/**
 * What an older target does instead with a worldgen sample it cannot take (ADR 0158 A4, A5): a
 * kind of a folder its game does not read lowers to no file (`msm.datapack.not-in-this-version`
 * in the data pack plugin says why), and a part only the current formats have is refused by the
 * target's converter with a sentence. Chosen by the facts (`folders.dataSince`, `support`), never
 * by a target's id.
 */
import type { ElementKind, TargetFacts } from '@msm/plugin-api';
import { VERSIONED_WORLDGEN_REGISTRIES } from '../src/index';

/** Whether `kind` writes a world generation folder `target`'s game does not read. */
export function folderMissing(kind: ElementKind, target: TargetFacts): boolean {
  const registry = kind.id.slice('minecraft:'.length);
  return (
    (VERSIONED_WORLDGEN_REGISTRIES as readonly string[]).includes(registry) &&
    target.folders.dataSince?.[registry as (typeof VERSIONED_WORLDGEN_REGISTRIES)[number]] ===
      undefined
  );
}

/**
 * The kinds whose default an older target refuses, with words its sentence holds: the default
 * carver is a 26.x cave carver (count, thickness and room size), which 1.21.11 cannot hold.
 */
const REFUSED_DEFAULTS: Readonly<Record<string, string>> = {
  'minecraft:worldgen/carver': 'cave carver',
};

/** The words of the sentence `target` refuses `kind`'s default with, or `undefined`. */
export function refusedDefault(kind: ElementKind, target: TargetFacts): string | undefined {
  return target.support === 'older' ? REFUSED_DEFAULTS[kind.id] : undefined;
}
