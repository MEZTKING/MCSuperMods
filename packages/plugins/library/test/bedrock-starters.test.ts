/**
 * The starters made for Bedrock and their examples (ADR 0160 D2; B1440): their written-out kinds
 * match what they build on every target that offers them, their names keep to Bedrock's rule, each
 * has its example, and in the window (where the bundles are
 * not loaded at first) they build after loading the same bundle as in Node. Whether Bedrock takes
 * them with nothing left out is `tools/check-bedrock-addon`'s floor and marks.
 */
import type { BundleContext, ContentBundle, TargetFacts } from '@msm/plugin-api';
import { builtInTargets } from '@msm/targets';
import { describe, expect, it, vi } from 'vitest';
import { kindsOf } from '../src/content/bundle';
import { FLOW_EXAMPLE_IDS } from '../src/examples/flows';
import { libraryExamples, libraryStarters } from '../src/index';
import { bedrockExamples, bedrockStarters } from '../src/starters/bedrock/index';

const SLUGS = ['blocks', 'tools', 'creature', 'crafting', 'structure'];

const context = (target: TargetFacts): BundleContext => ({
  namespace: 'demo',
  projectName: 'Demo',
  target,
  values: {},
});

const current = builtInTargets;

describe('the starters made for Bedrock', () => {
  it('are five starters and five examples in the library, each starter with its example', () => {
    expect(bedrockStarters.map((one) => one.id)).toEqual(SLUGS.map((slug) => `bedrock-${slug}`));
    expect(bedrockExamples.map((one) => one.id)).toEqual(
      SLUGS.map((slug) => `example_bedrock_${slug}`),
    );
    for (const [i, starter] of bedrockStarters.entries()) {
      expect(libraryStarters).toContain(starter);
      expect(libraryExamples).toContain(bedrockExamples[i]);
      expect(FLOW_EXAMPLE_IDS[starter.id]).toBe(bedrockExamples[i]?.id);
      expect(starter.title).toBe(bedrockExamples[i]?.title);
    }
  });

  it('write out the kinds they build on every target', async () => {
    expect(current.length).toBeGreaterThan(0);
    for (const { target } of current) {
      for (const entry of [...bedrockStarters, ...bedrockExamples]) {
        const bundle = (await entry.build(context(target))) as ContentBundle;
        expect(entry.requiresKinds, `${entry.id} on ${target.id}`).toEqual(kindsOf(bundle).sort());
      }
    }
  });

  it('build at once in Node, and their examples leave out the pack and the mod', async () => {
    const target = (current[0] as (typeof current)[number]).target;
    for (const [i, starter] of bedrockStarters.entries()) {
      const built = starter.build(context(target));
      expect(built instanceof Promise, starter.id).toBe(false);
      const example = bedrockExamples[i];
      const bundle = (await example?.build(context(target))) as ContentBundle;
      const kinds = bundle.elements.map((one) => one.kind);
      expect(kinds).not.toContain('minecraft:pack_mcmeta');
      expect(kinds).not.toContain('msm:mod');
      expect(kinds).toContain(example?.kind);
      for (const one of bundle.elements) expect(one.tags).toEqual(['example', 'made-for-bedrock']);
      expect(bundle.elements.length).toBe(
        (built as ContentBundle).elements.length - (i === 4 ? 1 : 2),
      );
    }
  });

  it("name every element by Bedrock's rule, but for the models that go with what uses them", () => {
    const target = (current[0] as (typeof current)[number]).target;
    for (const starter of bedrockStarters) {
      const bundle = starter.build(context(target)) as ContentBundle;
      for (const one of bundle.elements) {
        if (one.kind === 'minecraft:model') continue;
        expect(one.id, starter.id).toMatch(/^demo:[a-z0-9_]+$/);
      }
    }
  });

  it('load their bundles on the first build in the window, then build the same', async () => {
    const target = (current[0] as (typeof current)[number]).target;
    const eager = bedrockStarters.map((one) => one.build(context(target)) as ContentBundle);
    vi.resetModules();
    vi.doMock('#bedrock-starters', () => ({ eagerBedrockBundles: null }));
    try {
      const lazy = await import('../src/starters/bedrock/index');
      for (const [i, starter] of lazy.bedrockStarters.entries()) {
        const built = starter.build(context(target));
        if (i === 0) expect(built instanceof Promise).toBe(true);
        expect(await built, starter.id).toEqual(eager[i]);
      }
    } finally {
      vi.doUnmock('#bedrock-starters');
      vi.resetModules();
    }
  });
});
