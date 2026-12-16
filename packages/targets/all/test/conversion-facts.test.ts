import { readFile } from 'node:fs/promises';
import type { ConversionFacts } from '@msm/plugin-api';
import { describe, expect, it } from 'vitest';
import { builtInTargets } from '../src/index';

// The current targets: an older one (ADR 0158 A1) leaves these measured facts out, as its own
// target test says.
const targets = builtInTargets
  .filter((bundle) => bundle.target.support !== 'older')
  .map((bundle) => bundle.target);

/** The Bedrock facts without their loader, which is a function of each target's own. */
function bedrockOf(facts: ConversionFacts): object {
  return JSON.parse(JSON.stringify(facts.bedrock)) as object;
}

describe('the conversion facts of the built-in targets (ADR 0146 A9)', () => {
  it('every current target gives them', async () => {
    expect(targets.length).toBeGreaterThanOrEqual(2);
    for (const target of targets) {
      expect(typeof target.loadConversionFacts, target.id).toBe('function');
      const facts = await target.loadConversionFacts?.();
      expect(facts?.chunker.sha256, target.id).toMatch(/^[0-9a-f]{64}$/);
    }
  });

  it('keeps the shared module the same file in every target', async () => {
    const sources = await Promise.all(
      targets.map((target) =>
        readFile(
          new URL(`../../${target.id}/src/conversion-facts/shared.ts`, import.meta.url),
          'utf8',
        ),
      ),
    );
    for (const source of sources) expect(source).toBe(sources[0]);
  });

  it('shares the release, the run, the formats offered and what is left out', async () => {
    const all = await Promise.all(
      targets.map(async (target) => (await target.loadConversionFacts?.()) as ConversionFacts),
    );
    const first = all[0] as ConversionFacts;
    for (const facts of all) {
      expect(facts.chunker).toEqual(first.chunker);
      expect(facts.run).toEqual(first.run);
      expect(facts.leftOut).toEqual(first.leftOut);
      expect(facts.formats.java).toEqual(first.formats.java);
      expect(facts.formats.bedrock).toEqual(first.formats.bedrock);
      expect(facts.formats.olderJava).toEqual(first.formats.olderJava);
      expect(facts.formats.olderBedrock).toEqual(first.formats.olderBedrock);
      expect(facts.save.chunkerDataVersion).toBe(first.save.chunkerDataVersion);
      expect(facts.bedrock.biomeIds).toEqual(first.bedrock.biomeIds);
      // The layout is shared; only the list of biomes without a Bedrock biome is a target's own.
      expect({ ...bedrockOf(facts), biomesWithoutId: [] }).toEqual({
        ...bedrockOf(first),
        biomesWithoutId: [],
      });
    }
  });

  it('has exactly one target whose worlds are the format Chunker writes', async () => {
    const own: string[] = [];
    for (const target of targets) {
      const facts = (await target.loadConversionFacts?.()) as ConversionFacts;
      if (facts.formats.javaIsOwn) {
        own.push(target.id);
        expect(Object.keys(facts.standIns.blocks)).toEqual([]);
        expect(facts.save.remakesOlderBiomes).toBe(false);
      } else {
        expect(facts.formats.copyFixes.length).toBeGreaterThan(0);
        expect(facts.formats.upgradeAfterWrite).toBe(true);
      }
    }
    expect(own).toHaveLength(1);
  });
});
