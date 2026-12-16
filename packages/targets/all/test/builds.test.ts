import { readFile } from 'node:fs/promises';
import { describe, expect, expectTypeOf, it } from 'vitest';
import * as complete from '../src/index';
import * as renderer from '../src/renderer';

/**
 * The two builds of `@msm/targets` (ADR 0158 A2): the complete one (`index.ts`, Node) and the
 * renderer one (`renderer.ts`, the `browser` export condition) export the same names with the same
 * types, and they answer the same for the current targets, and for an older one once loaded.
 */
describe('the complete and renderer builds', () => {
  it('are chosen by the browser export condition, with Node and types on the complete build', async () => {
    const manifest = JSON.parse(
      await readFile(new URL('../package.json', import.meta.url), 'utf8'),
    ) as { exports: Record<string, Record<string, string>> };
    // Vite's renderer and worker builds resolve `browser`; Node, vitest's runs (Node and
    // happy-dom alike) and the app's main build take `default`. The key order matters: the first
    // matching condition wins.
    expect(Object.entries(manifest.exports['.'] ?? {})).toEqual([
      ['types', './src/index.ts'],
      ['browser', './src/renderer.ts'],
      ['default', './src/index.ts'],
    ]);
  });

  it('export the same names', () => {
    expect(Object.keys(renderer).sort()).toEqual(Object.keys(complete).sort());
  });

  it('export the same types', () => {
    expectTypeOf<typeof renderer.builtInTargets>().toEqualTypeOf<typeof complete.builtInTargets>();
    expectTypeOf<typeof renderer.releaseTargets>().toEqualTypeOf<typeof complete.releaseTargets>();
    expectTypeOf<typeof renderer.targetChoices>().toEqualTypeOf<typeof complete.targetChoices>();
    expectTypeOf<typeof renderer.defaultTargetId>().toEqualTypeOf<
      typeof complete.defaultTargetId
    >();
    expectTypeOf<typeof renderer.targetById>().toEqualTypeOf<typeof complete.targetById>();
    expectTypeOf<typeof renderer.loadTarget>().toEqualTypeOf<typeof complete.loadTarget>();
    expectTypeOf<typeof renderer.targetFacts>().toEqualTypeOf<typeof complete.targetFacts>();
    expectTypeOf<typeof renderer.readVendoredJson>().toEqualTypeOf<
      typeof complete.readVendoredJson
    >();
    expectTypeOf<typeof renderer.CHANGE_SET_VENDORED_KEYS>().toEqualTypeOf<
      typeof complete.CHANGE_SET_VENDORED_KEYS
    >();
    expectTypeOf<renderer.TargetBundle>().toEqualTypeOf<complete.TargetBundle>();
    expectTypeOf<renderer.TargetIdentity>().toEqualTypeOf<complete.TargetIdentity>();
    expectTypeOf<renderer.VendoredKey>().toEqualTypeOf<complete.VendoredKey>();
    expectTypeOf<renderer.ChangeSetVendoredKey>().toEqualTypeOf<complete.ChangeSetVendoredKey>();
  });

  it('list, find and describe the current targets alike, and the older ones once loaded', async () => {
    const current = complete.builtInTargets.filter((bundle) => bundle.target.support !== 'older');
    const older = complete.builtInTargets.filter((bundle) => bundle.target.support === 'older');
    // Before any older target is loaded, the renderer build answers the current ones only.
    expect(renderer.builtInTargets).toEqual(current);
    expect(renderer.releaseTargets.map((b) => b.target.id)).toEqual(
      complete.releaseTargets.filter((b) => b.target.support !== 'older').map((b) => b.target.id),
    );
    for (const { target } of older) {
      expect(renderer.targetById(target.id)).toBeUndefined();
      expect(renderer.targetFacts(target.id)).toBeUndefined();
    }
    expect(renderer.targetChoices).toEqual(complete.targetChoices);
    expect(renderer.defaultTargetId).toBe(complete.defaultTargetId);
    for (const { target } of complete.builtInTargets) {
      expect((await renderer.loadTarget(target.id))?.target).toBe(target);
      expect((await complete.loadTarget(target.id))?.target).toBe(target);
      expect(renderer.targetById(target.id)?.target).toBe(target);
      expect(renderer.targetFacts(target.id)).toEqual(complete.targetFacts(target.id));
    }
    // Once loaded, the live bindings list every target as the complete build does.
    expect(renderer.builtInTargets.map((bundle) => bundle.target)).toEqual(
      complete.builtInTargets.map((bundle) => bundle.target),
    );
    expect(renderer.releaseTargets.map((b) => b.target.id)).toEqual(
      complete.releaseTargets.map((b) => b.target.id),
    );
    expect(await renderer.loadTarget('mc-0.0')).toBeUndefined();
    expect(await complete.loadTarget('mc-0.0')).toBeUndefined();
  });

  it('list every older target after every current one, and never as the default', () => {
    const older = complete.targetChoices.map((identity) => identity.support === 'older');
    expect(older).toEqual([...older].sort((a, b) => Number(a) - Number(b)));
    expect(complete.targetById(complete.defaultTargetId)?.target.support).toBeUndefined();
  });

  it('give every target a different id', () => {
    const ids = complete.targetChoices.map((identity) => identity.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('give each target an identity that is its own facts', () => {
    expect(complete.targetChoices.map((identity) => identity.id)).toEqual(
      complete.builtInTargets.map((bundle) => bundle.target.id),
    );
    for (const identity of complete.targetChoices) {
      const target = complete.targetById(identity.id)?.target;
      expect(identity.mcVersion).toBe(target?.mcVersion);
      expect(identity.channel).toBe(target?.channel);
      expect(identity.support).toBe(target?.support);
      expect(identity.dataVersion).toBe(target?.dataVersion);
      expect(identity.java).toBe(target?.java);
      expect(identity.packFormats).toEqual(target?.packFormats);
      expect(identity.folders).toEqual(target?.folders);
      expect(Object.keys(identity).sort()).toEqual(
        [
          'channel',
          'dataVersion',
          'folders',
          'id',
          'java',
          'mcVersion',
          'packFormats',
          ...(identity.support === undefined ? [] : ['support']),
        ].sort(),
      );
      expect(structuredClone(identity)).toEqual(identity);
    }
  });

  it('names the same older targets in both lists (ADR 0158 A2)', async () => {
    const { OLDER_BUNDLES } = await import('../src/older-bundles');
    const { OLDER_SOURCES } = await import('../src/older-sources');
    expect(OLDER_SOURCES.map((source) => source.identity.id)).toEqual(
      OLDER_BUNDLES.map((bundle) => bundle.target.id),
    );
    for (const bundle of OLDER_BUNDLES) expect(bundle.target.support).toBe('older');
    for (const source of OLDER_SOURCES) {
      expect(source.identity.support).toBe('older');
      const module = await source.load();
      // The full module spreads the identity, so the two never disagree.
      expect(module.target.id).toBe(source.identity.id);
      expect(module.target).toMatchObject(source.identity);
    }
  });
});
