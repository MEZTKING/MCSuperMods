import { beforeAll, describe, expect, it } from 'vitest';
import {
  checkNames,
  packageVersionOf,
  type SchemaNames,
  type TargetNames,
  type VanillaNames,
} from './check.ts';

let targets: TargetNames[];
let vanilla: VanillaNames;
let schemas: SchemaNames;

beforeAll(async () => {
  const cli = await import('./cli.ts');
  [targets, vanilla, schemas] = await Promise.all([
    cli.readTargetNames(),
    cli.readVanillaNames(),
    cli.readSchemaNames(),
  ]);
});

/** A target's facts with one part changed. */
function withFacts(change: (facts: TargetNames['facts']) => TargetNames['facts']): TargetNames[] {
  return targets.map((one) => ({ ...one, facts: change(structuredClone(one.facts)) }));
}

describe('the names check of the add-on facts (ADR 0155 A3)', () => {
  it('reads every target with Bedrock facts and leaves out one without them (B1383c)', async () => {
    const { builtInTargets } = await import('@msm/targets');
    const withFacts = builtInTargets
      .filter(({ target }) => target.loadBedrockAddonFacts !== undefined)
      .map(({ target }) => target.id);
    expect(targets.map((one) => one.id)).toEqual(withFacts);
    expect(builtInTargets.length).toBeGreaterThan(withFacts.length);
  });

  it('reads the installed packages at the paired version', () => {
    expect(targets.map((one) => one.id).sort()).toEqual(['mc-26.3', 'mc-26.4']);
    for (const one of targets) expect(packageVersionOf(one.pairedVersion)).toBe(vanilla.version);
    expect(schemas.version).toBe(vanilla.version);
    expect(vanilla.blocks.size).toBeGreaterThan(1000);
    expect(vanilla.biomes.size).toBeGreaterThan(50);
    expect(schemas.blockComponents.size).toBeGreaterThan(30);
    expect(schemas.itemComponents.size).toBeGreaterThan(40);
    expect(schemas.entityForms.size).toBeGreaterThan(200);
    expect(schemas.languages).toHaveLength(29);
    expect(schemas.text.length).toBeGreaterThan(1_000_000);
  });

  it("finds nothing wrong with the built-in targets' facts", () => {
    expect(checkNames(targets, vanilla, schemas)).toEqual([]);
  });

  it('fails on a biome Bedrock does not have', () => {
    const problems = checkNames(
      withFacts((facts) => ({
        ...facts,
        names: { ...facts.names, biomes: [...facts.names.biomes, 'minecraft:made_up_meadow'] },
      })),
      vanilla,
      schemas,
    );
    expect(problems).toHaveLength(2);
    expect(problems[0]).toContain('no biome called minecraft:made_up_meadow');
  });

  it('fails when a package is of another version than the paired one', () => {
    const problems = checkNames(targets, { ...vanilla, version: '1.26.70' }, schemas);
    expect(problems).toEqual(
      [
        '@minecraft/vanilla-data is 1.26.70, the paired version 1.26.60',
        '@minecraft/vanilla-data is 1.26.70, the paired version 1.26.60',
      ].map((text, index) => `${targets[index]?.id}: ${text}`),
    );
  });

  it('fails when a name said to be newer is in the paired version after all', () => {
    const problems = checkNames(
      withFacts((facts) => ({
        ...facts,
        notInPairedVersion: { ...facts.notInPairedVersion, blocks: ['minecraft:stone'] },
      })),
      vanilla,
      schemas,
    );
    expect(problems.some((problem) => problem.includes('minecraft:stone is in Bedrock'))).toBe(
      true,
    );
  });

  it('fails on a component or behaviour the schemas package does not have', () => {
    const problems = checkNames(
      withFacts((facts) => ({
        ...facts,
        blocks: {
          ...facts.blocks,
          components: { ...facts.blocks.components, friction: 'minecraft:slipperiness' },
        },
        entities: {
          ...facts.entities,
          goals: {
            ...facts.entities.goals,
            wander: { behaviour: 'minecraft:behavior.wander_about', parameters: {} },
          },
        },
      })),
      vanilla,
      schemas,
    );
    expect(problems.filter((problem) => problem.includes('minecraft:slipperiness'))).toHaveLength(
      2,
    );
    expect(
      problems.filter((problem) => problem.includes('minecraft:behavior.wander_about')),
    ).toHaveLength(2);
  });
});
