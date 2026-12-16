import { describe, expect, it, vi } from 'vitest';

/**
 * Both builds of `@msm/targets` with a made-up older target (`mc-1.90.1`, `support: 'older'`;
 * `fixtures/older-target/`) in place of the real lists, as an older target package is wired in
 * (ADR 0158 A2): the complete build imports it whole, the renderer build its identity only and its
 * full module on `loadTarget`.
 */

vi.mock('../src/older-bundles', async () => {
  const full = await import('./fixtures/older-target/full');
  return { OLDER_BUNDLES: [full.module] };
});
vi.mock('../src/older-sources', async () => {
  const { identity } = await import('./fixtures/older-target/identity');
  const loads = { count: 0 };
  return {
    OLDER_SOURCES: [
      {
        identity,
        load: () => {
          loads.count += 1;
          return import('./fixtures/older-target/full').then((module) => module.module);
        },
      },
    ],
    loads,
  };
});

const OLDER = 'mc-1.90.1';

describe('a made-up older target in the complete build', () => {
  it('is listed last, loaded from the start, and never the default', async () => {
    const complete = await import('../src/index');
    const ids = complete.builtInTargets.map((bundle) => bundle.target.id);
    expect(ids.at(-1)).toBe(OLDER);
    expect(ids.slice(0, -1)).not.toContain(OLDER);
    expect(complete.targetChoices.map((identity) => identity.id)).toEqual(ids);
    expect(complete.releaseTargets.at(-1)?.target.id).toBe(OLDER);
    expect(complete.defaultTargetId).not.toBe(OLDER);
    expect(complete.targetById(complete.defaultTargetId)?.target.support).toBeUndefined();
    expect(complete.targetById(OLDER)?.target.support).toBe('older');
    expect((await complete.loadTarget(OLDER))?.target.id).toBe(OLDER);
  });

  it('strips the older hooks from its facts', async () => {
    const complete = await import('../src/index');
    const facts = complete.targetFacts(OLDER);
    expect(facts?.support).toBe('older');
    expect(facts?.folders.dataRenamed).toEqual({ 'worldgen/thing': 'worldgen/configured_thing' });
    expect(facts).not.toHaveProperty('convertLowered');
    expect(facts).not.toHaveProperty('migrateTo');
    expect(structuredClone(facts)).toEqual(facts);
  });
});

describe('a made-up older target in the renderer build', () => {
  it('is a choice from the start but not loaded until loadTarget', async () => {
    const renderer = await import('../src/renderer');
    const complete = await import('../src/index');
    const sources = (await import('../src/older-sources')) as unknown as {
      loads: { count: number };
    };
    // The identity is listed, last, and the default is a current target.
    expect(renderer.targetChoices).toEqual(complete.targetChoices);
    expect(renderer.targetChoices.at(-1)?.id).toBe(OLDER);
    expect(renderer.defaultTargetId).toBe(complete.defaultTargetId);
    expect(renderer.defaultTargetId).not.toBe(OLDER);
    // Nothing else answers it yet, and its module has not been imported.
    expect(renderer.builtInTargets.map((bundle) => bundle.target.id)).not.toContain(OLDER);
    expect(renderer.releaseTargets.map((bundle) => bundle.target.id)).not.toContain(OLDER);
    expect(renderer.targetById(OLDER)).toBeUndefined();
    expect(renderer.targetFacts(OLDER)).toBeUndefined();
    expect(sources.loads.count).toBe(0);
    const before = renderer.builtInTargets;

    // Loaded on first use, once, however many ask at the same time.
    const [first, second] = await Promise.all([
      renderer.loadTarget(OLDER),
      renderer.loadTarget(OLDER),
    ]);
    expect(first?.target.id).toBe(OLDER);
    expect(second).toBe(first);
    expect(sources.loads.count).toBe(1);
    expect(await renderer.loadTarget(OLDER)).toBe(first);
    expect(sources.loads.count).toBe(1);

    // The live bindings now list it last; a copy taken before does not.
    expect(renderer.builtInTargets.at(-1)).toBe(first);
    expect(renderer.builtInTargets.map((bundle) => bundle.target.id)).toEqual(
      complete.builtInTargets.map((bundle) => bundle.target.id),
    );
    expect(renderer.releaseTargets.at(-1)).toBe(first);
    expect(before.map((bundle) => bundle.target.id)).not.toContain(OLDER);
    expect(renderer.targetById(OLDER)).toBe(first);
    expect(renderer.targetFacts(OLDER)).toEqual(complete.targetFacts(OLDER));
    expect(renderer.defaultTargetId).not.toBe(OLDER);
  });
});
