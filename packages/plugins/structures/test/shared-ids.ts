/**
 * The clash fixture of ADR 0156 (`packages/core/test/fixtures/shared-ids/`, B1242b) read as the
 * elements a validator, an expander or the compiler receives: a block state and an item
 * definition `demo:ruby`, block and item tags `demo:ores`, a configured and a placed feature
 * `demo:spring`, a loot table and a recipe `demo:ruby_block`, and a function naming `demo:ruby`.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Element, Problem } from '@msm/plugin-api';

const CONTENT = fileURLToPath(
  new URL('../../../core/test/fixtures/shared-ids/content/', import.meta.url),
);

const byIdThenKind = (a: Element, b: Element): number =>
  a.id < b.id ? -1 : a.id > b.id ? 1 : a.kind < b.kind ? -1 : a.kind > b.kind ? 1 : 0;

/**
 * The fixture's stand-in kind for a configured feature and the built-in kind it stands for: the
 * worldgen plugin's configured feature is `minecraft:worldgen/feature` (folder `worldgen/feature`).
 */
const KIND_OF_STAND_IN: Readonly<Record<string, string>> = {
  'minecraft:worldgen/configured_feature': 'minecraft:worldgen/feature',
};

/** The fixture's elements, by id then kind, as the host hands them in. */
export function sharedIdElements(): Element[] {
  const out: Element[] = [];
  const walk = (folder: string): void => {
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      const path = join(folder, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (entry.name.endsWith('.json')) {
        const element = JSON.parse(readFileSync(path, 'utf8')) as Element;
        out.push({ ...element, kind: KIND_OF_STAND_IN[element.kind] ?? element.kind });
      }
    }
  };
  walk(CONTENT);
  return out.sort(byIdThenKind);
}

/**
 * The problems on an id that two elements share and that do not name which kind they mean, or
 * name a kind no element of that id has (ADR 0156 D6).
 */
export function problemsWithoutTheirKind(
  problems: readonly Problem[],
  elements: readonly Element[],
): Problem[] {
  const kinds = new Map<string, string[]>();
  for (const element of elements)
    kinds.set(element.id, [...(kinds.get(element.id) ?? []), element.kind]);
  return problems.filter((problem) => {
    if (problem.elementId === undefined) return false;
    const held = kinds.get(problem.elementId) ?? [];
    if (problem.elementKind !== undefined) return !held.includes(problem.elementKind);
    return held.length > 1;
  });
}
