import type { BedrockAddonFacts, Target } from '@msm/plugin-api';
import { describe, expect, it } from 'vitest';
import { builtInTargets } from '../src/index';

/**
 * Plugin API 1.56.0: the Bedrock project facts (ADR 0160 D4 and D6, B1429). The facts are tested
 * on the targets that give them (`targetsWith`, ADR 0158's rule), never by a target id, and a
 * target without them is shown to read as one with none.
 */

const targetsWith = (fact: (target: Target) => unknown): readonly Target[] =>
  builtInTargets.map((bundle) => bundle.target).filter((target) => fact(target) !== undefined);

const WITH_BEDROCK = targetsWith((target) => target.loadBedrockAddonFacts);

async function factsOf(target: Target): Promise<BedrockAddonFacts> {
  const facts = await target.loadBedrockAddonFacts?.();
  if (facts === undefined) throw new Error(`${target.id} has no add-on facts`);
  return facts;
}

describe("the targets' Bedrock project facts (ADR 0160 D4, D6)", () => {
  it('are given by every target with add-on facts', async () => {
    expect(WITH_BEDROCK.length).toBeGreaterThanOrEqual(2);
    for (const target of WITH_BEDROCK) {
      const facts = await factsOf(target);
      expect(facts.components, target.id).toBeDefined();
      expect(facts.behaviourFiles, target.id).toBeDefined();
    }
  });

  it("hold B1426's counts of components, names without minecraft:", async () => {
    for (const target of WITH_BEDROCK) {
      const components = (await factsOf(target)).components;
      if (components === undefined) throw new Error(target.id);
      expect(Object.keys(components.blocks)).toHaveLength(53);
      expect(Object.keys(components.items)).toHaveLength(44);
      expect(components.entities).toHaveLength(411);
      const names = [
        ...Object.keys(components.blocks),
        ...Object.keys(components.items),
        ...components.entities,
      ];
      for (const name of names) expect(name, target.id).toMatch(/^[a-z0-9_.]+$/);
      for (const shape of [
        ...Object.values(components.blocks),
        ...Object.values(components.items),
      ]) {
        expect(shape.kinds.length).toBeGreaterThan(0);
        for (const one of [shape, ...Object.values(shape.fields ?? {})]) {
          expect(one.kinds.length).toBeGreaterThan(0);
          if (one.values !== undefined) {
            expect(one.values.length).toBeGreaterThan(0);
            expect(one.values.length).toBeLessThanOrEqual(12);
          }
        }
      }
      // A behaviour goal is named as an entity component.
      expect(components.entities.some((name) => name.startsWith('behavior.'))).toBe(true);
    }
  });

  it('name every folder the add-on writes, with the endings it writes there', async () => {
    for (const target of WITH_BEDROCK) {
      const facts = await factsOf(target);
      const files = facts.behaviourFiles;
      if (files === undefined) throw new Error(target.id);
      const paths = files.folders.map((folder) => folder.path);
      expect(paths, target.id).toEqual([...paths].sort());
      expect(new Set(paths).size).toBe(paths.length);
      const b = facts.paths.behaviour;
      const own = [b.blocks, b.items, b.entities, b.spawnRules, b.recipes, b.lootTables];
      const byPath = new Map(files.folders.map((folder) => [folder.path, folder]));
      for (const folder of own) {
        expect(byPath.get(folder)?.fromElements, folder).toBe(true);
        expect(byPath.get(folder)?.endings, folder).toEqual(['.json']);
      }
      expect(byPath.get(b.functions)?.endings).toEqual([facts.paths.extensions.function]);
      expect(`${b.functions}/${byPath.get(b.functions)?.files?.[0]}`).toBe(b.tickList);
      expect(byPath.get(b.structures)?.endings).toEqual([facts.paths.extensions.structure]);
      const texts = byPath.get(facts.paths.texts);
      expect(texts?.endings).toEqual([facts.paths.extensions.lang]);
      expect(texts?.flat).toBe(true);
      expect(`${facts.paths.texts}/${texts?.files?.[0]}`).toBe(facts.paths.languagesList);
      // The folders without an element: B1426's ten (BPQ4).
      expect(files.folders.filter((folder) => !folder.fromElements)).toHaveLength(10);
    }
  });

  it('keep the paths the add-on writes, scripts and the binary files apart', async () => {
    for (const target of WITH_BEDROCK) {
      const facts = await factsOf(target);
      const files = facts.behaviourFiles;
      if (files === undefined) throw new Error(target.id);
      expect(files.rootFiles).toEqual([facts.paths.manifest, facts.paths.icon].sort());
      for (const path of [
        facts.paths.manifest,
        facts.paths.icon,
        facts.paths.behaviour.tickList,
        `${facts.paths.texts}/`,
      ]) {
        expect(files.written, path).toContain(path);
      }
      expect(files.refused).toEqual([facts.reading?.behaviourFolders.scripts]);
      const folders = files.folders.map((folder) => folder.path);
      for (const refused of files.refused) expect(folders).not.toContain(refused);
      expect(files.binary).toEqual([facts.paths.extensions.structure]);
    }
  });

  it('read as none on a target without them', async () => {
    const without = builtInTargets
      .map((bundle) => bundle.target)
      .filter((target) => target.loadBedrockAddonFacts === undefined);
    for (const target of without) {
      expect(await target.loadBedrockAddonFacts?.()).toBeUndefined();
    }
    // A made-up older target's facts: the members are optional, so a host reads them as absent.
    const facts = await factsOf(WITH_BEDROCK[0] as Target);
    const { components: _c, behaviourFiles: _b, ...older } = facts;
    const made: BedrockAddonFacts = older;
    expect(made.components ?? null).toBeNull();
    expect(made.behaviourFiles ?? null).toBeNull();
  });
});
