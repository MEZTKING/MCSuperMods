import { describe, expect, expectTypeOf, it } from 'vitest';
import {
  API_VERSION,
  type Element,
  type ElementKind,
  type ModrinthFileFacts,
  type NeoForgeChannel,
  type NeoForgeFacts,
  type NeoForgeGeckolibFacts,
  type NeoForgeLauncherFacts,
  type NeoForgeLaunchersFacts,
  type NeoForgeOfficialLauncherFacts,
  type Target,
  type TargetFacts,
} from '../src/index';
import { testTarget } from './target-fixture';

/**
 * Plugin API 1.55.0: NeoForge as a third host of a target (ADR 0159 D1, D5). The versions here are
 * invented (`99.0`, the build `99.0.1-beta`), so no real NeoForge build is claimed.
 */

const launcher = (uid: string, offersPinned: boolean): NeoForgeLauncherFacts => ({
  uid,
  offersPinned,
});

const neoforge: NeoForgeFacts = {
  version: '99.0.1-beta',
  channel: 'beta',
  maven: { repository: 'https://maven.example/releases', group: 'net.example', artifact: 'loader' },
  buildTool: { pluginId: 'net.example.build', version: '9.9.9' },
  modsToml: { minecraft: '[99.0,99.1)', neoforge: '[99.0.1-beta,)', loaderVersion: '[1,)' },
  installer: {
    url: 'https://maven.example/releases/loader-99.0.1-beta-installer.jar',
    sha256: '0'.repeat(64),
    bytes: 1,
  },
  launchers: {
    checked: '2026-12-16',
    prism: launcher('net.example', true),
    multimc: { ...launcher('net.example', false), newest: '99.0.0-beta' },
    polymc: launcher('net.example.loader', false),
    official: { installClientArgument: '--install-client', profileFile: 'launcher_profiles.json' },
  },
  fml: '9.0.0',
};

describe('1.55.0 additions (ADR 0159)', () => {
  it('is 1.55.0', () => {
    expect(API_VERSION).toBe('1.55.0');
  });

  it('types the NeoForge facts of a target', () => {
    expectTypeOf<NeoForgeChannel>().toEqualTypeOf<'stable' | 'beta'>();
    expectTypeOf<TargetFacts['neoforge']>().toEqualTypeOf<NeoForgeChannel | undefined>();
    expectTypeOf<Target['neoforge']>().toEqualTypeOf<NeoForgeChannel | undefined>();
    expectTypeOf<Target['loadNeoForgeFacts']>().toEqualTypeOf<
      (() => Promise<NeoForgeFacts>) | undefined
    >();
    expectTypeOf<NeoForgeFacts['launchers']>().toEqualTypeOf<NeoForgeLaunchersFacts>();
    expectTypeOf<
      NeoForgeLaunchersFacts['official']
    >().toEqualTypeOf<NeoForgeOfficialLauncherFacts>();
    expectTypeOf<NeoForgeFacts['geckolib']>().toEqualTypeOf<NeoForgeGeckolibFacts | undefined>();
    expectTypeOf<NeoForgeGeckolibFacts['file']>().toEqualTypeOf<ModrinthFileFacts>();
    expectTypeOf<NeoForgeGeckolibFacts['channel']>().toEqualTypeOf<'release' | 'beta' | 'alpha'>();
    expectTypeOf<NeoForgeLauncherFacts['newest']>().toEqualTypeOf<string | undefined>();
  });

  it('keeps a target without NeoForge as it was, and loads the facts of one with it', async () => {
    expect(testTarget.neoforge).toBeUndefined();
    const withNeoForge: Target = {
      ...testTarget,
      neoforge: neoforge.channel,
      loadNeoForgeFacts: async () => neoforge,
    };
    expect(withNeoForge.neoforge).toBe('beta');
    const loaded = await withNeoForge.loadNeoForgeFacts?.();
    expect(loaded?.channel).toBe(withNeoForge.neoforge);
    expect(loaded?.geckolib).toBeUndefined();
  });

  it('lets a kind leave out nothing, a whole kind, or a part on one version only', () => {
    expectTypeOf<ElementKind['neoforgeLeftOut']>().toEqualTypeOf<
      string | ((element: Element, facts: TargetFacts) => string | undefined) | undefined
    >();
    type Thing = { glows: boolean };
    const element: Element<Thing> = {
      formatVersion: 1,
      id: 'demo:thing',
      kind: 'demo:thing',
      data: { glows: true },
      meta: { createdAt: '2026-12-16T00:00:00.000Z' },
    };
    const sayNothing: ElementKind<Thing> = {
      id: 'demo:thing',
      schema: '::demo::Thing',
      folder: 'thing',
      lower: () => [],
    };
    const whole: ElementKind<Thing> = {
      ...sayNothing,
      neoforgeLeftOut: 'NeoForge has no such thing.',
    };
    const part: ElementKind<Thing> = {
      ...sayNothing,
      neoforgeLeftOut: (one, facts) =>
        facts.neoforge === 'beta' && one.data.glows
          ? "NeoForge's test build cannot make it glow yet."
          : undefined,
    };
    expect(sayNothing.neoforgeLeftOut).toBeUndefined();
    expect(whole.neoforgeLeftOut).toBe('NeoForge has no such thing.');
    const said = part.neoforgeLeftOut;
    if (typeof said !== 'function') throw new Error('unreachable');
    expect(said(element, { ...testTarget, neoforge: 'beta' })).toContain('glow');
    expect(said(element, { ...testTarget, neoforge: 'stable' })).toBeUndefined();
    expect(said(element, testTarget)).toBeUndefined();
  });
});
