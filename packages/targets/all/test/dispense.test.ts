import { readFile } from 'node:fs/promises';
import type { TargetFacts, VanillaDispenseBehaviourFacts } from '@msm/plugin-api';
import { describe, expect, it } from 'vitest';
import { builtInTargets } from '../src/index';
import { clientJarPath, zipJsonEntries } from './client-jar';

/**
 * `folders.dataSince` and `items.dispenseBehaviours` (ADR 0149 D4; plugin API 1.49.0) against each
 * target's vendored data: the registries and files list of mcmeta and the vanilla-mcdoc symbols,
 * and, when Fabric Loom has cached it, the client jar's `data/minecraft/dispense_behavior/` files
 * (data files only; skipped without a jar: MSM never bundles Mojang files).
 */

type Json = Record<string, unknown>;

const vendored = async (target: TargetFacts, file: string): Promise<Json> =>
  JSON.parse(
    await readFile(new URL(`../../${target.id}/vendor/${file}`, import.meta.url), 'utf8'),
  ) as Json;

const unprefixed = (id: string): string => id.replace(/^minecraft:/, '');

/** The vanilla items a behaviour's patterns name, over the item registry. */
function expandItems(
  behaviour: VanillaDispenseBehaviourFacts,
  items: readonly string[],
): Set<string> {
  const out = new Set<string>();
  for (const pattern of behaviour.items) {
    if (pattern.startsWith('!')) out.delete(pattern.slice(1));
    else if (pattern.startsWith('*'))
      for (const item of items) {
        if (item.endsWith(pattern.slice(1))) out.add(item);
      }
    else out.add(pattern);
  }
  return out;
}

describe.each(builtInTargets.map((bundle) => [bundle.target.id, bundle.target] as const))(
  'dispense behaviours of %s',
  (id, target) => {
    const facts = target.items?.dispenseBehaviours;
    const folder = target.folders.dataSince?.dispense_behavior;

    it('has the folder and the facts exactly where the registry exists', async () => {
      const registries = (await vendored(target, 'mcmeta/registries.json')) as Record<
        string,
        string[]
      >;
      const files = (await vendored(target, 'mcmeta/files.json')).files as Record<string, string>;
      const has = registries.dispense_behavior !== undefined;
      expect(facts !== undefined, 'facts').toBe(has);
      expect(folder !== undefined, 'folder').toBe(has);
      if (folder === undefined) return;
      expect(
        Object.keys(files).filter((path) => path.startsWith(`data/minecraft/${folder}/`)),
      ).toHaveLength(registries.dispense_behavior?.length ?? -1);
    });

    it.skipIf(facts === undefined)('lists the registry types with their settings', async () => {
      const registries = (await vendored(target, 'mcmeta/registries.json')) as Record<
        string,
        string[]
      >;
      expect(facts?.types.map((type) => type.id)).toEqual(registries.dispense_behavior_type);
      const symbols = await vendored(target, 'vanilla-mcdoc/symbols.json');
      const mcdoc = symbols.mcdoc as Record<string, Json>;
      const dispatcher = (symbols['mcdoc/dispatcher'] as Record<string, Record<string, Json>>)[
        'minecraft:dispense_behavior'
      ];
      for (const type of facts?.types ?? []) {
        const ref = dispatcher?.[type.id];
        const struct = ref === undefined ? undefined : mcdoc[ref.path as string];
        const fields = ((struct?.fields as Json[] | undefined) ?? []).filter(
          (field) => field.kind === 'pair',
        );
        expect(
          fields.map((field) => field.key),
          type.id,
        ).toEqual(type.settings);
        expect(
          fields.filter((field) => field.optional === true).map((field) => field.key),
          type.id,
        ).toEqual(type.optional ?? []);
      }
      // The component exists and takes a behaviour's id or a list in place.
      expect(registries.data_component_type).toContain(facts?.component);
      const component = (symbols['mcdoc/dispatcher'] as Record<string, Record<string, Json>>)[
        'minecraft:data_component'
      ]?.[facts?.component ?? ''];
      expect(component?.path).toBe('::java::data::dispense_behavior::DispenseBehaviorsRef');
    });

    it.skipIf(facts === undefined)('lists every vanilla behaviour and its items', async () => {
      const registries = (await vendored(target, 'mcmeta/registries.json')) as Record<
        string,
        string[]
      >;
      expect(facts?.vanilla.map((one) => one.id)).toEqual(registries.dispense_behavior);
      const types = new Set(facts?.types.map((type) => type.id));
      const items = registries.item ?? [];
      const named = new Map<string, string>();
      for (const behaviour of facts?.vanilla ?? []) {
        for (const type of behaviour.types) expect(types.has(type), type).toBe(true);
        const expanded = expandItems(behaviour, items);
        for (const item of expanded) {
          expect(items, behaviour.id).toContain(item);
          expect(named.get(item), `${item} named twice`).toBeUndefined();
          named.set(item, behaviour.id);
        }
        if (behaviour.id === facts?.fallback) {
          expect(behaviour.items).toEqual([]);
          continue;
        }
        expect(expanded.size, behaviour.id).toBe(behaviour.itemCount);
      }
      // The fallback's count is every item no pattern names.
      const fallback = facts?.vanilla.find((one) => one.id === facts.fallback);
      expect(fallback?.itemCount).toBe(items.length - named.size);
      expect(facts?.vanilla.map((one) => one.id)).toContain(facts?.dropper);
    });

    const jar = clientJarPath(id, target.mcVersion);
    it.skipIf(facts === undefined || jar === undefined)(
      "reads each vanilla behaviour's entries from the client jar",
      async () => {
        const files = await zipJsonEntries(jar ?? '', [`data/minecraft/${folder}/`]);
        expect(files.size).toBe(facts?.vanilla.length);
        for (const behaviour of facts?.vanilla ?? []) {
          const entries = files.get(`data/minecraft/${folder}/${behaviour.id}.json`) as
            | Json[]
            | undefined;
          expect(
            entries?.map((entry) => unprefixed(String(entry.type))),
            behaviour.id,
          ).toEqual(behaviour.types);
        }
      },
    );
  },
);
