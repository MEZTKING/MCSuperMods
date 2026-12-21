import { describe, expect, expectTypeOf, it } from 'vitest';
import {
  API_VERSION,
  type Element,
  type ElementKind,
  type NeoForgeFacts,
  type TargetFacts,
} from '../src/index';
import { testTarget } from './target-fixture';

/**
 * Plugin API 1.57.0: NeoForge notes (ADR 0159 F13, answered in ADR 0163; FX14). The versions here
 * are invented (`99.0`, the build `99.0.1`), so no real NeoForge build is claimed.
 */

const neoforge: NeoForgeFacts = {
  version: '99.0.1',
  channel: 'stable',
  maven: { repository: 'https://maven.example/releases', group: 'net.example', artifact: 'loader' },
  buildTool: { pluginId: 'net.example.build', version: '9.9.9' },
  modsToml: { minecraft: '[99.0,99.1)', neoforge: '[99.0.1,)', loaderVersion: '[1,)' },
  installer: { url: 'https://maven.example/loader.jar', sha256: '0'.repeat(64), bytes: 1 },
  launchers: {
    checked: '2026-12-20',
    prism: { uid: 'net.example', offersPinned: true },
    multimc: { uid: 'net.example', offersPinned: true },
    polymc: { uid: 'net.example.loader', offersPinned: true },
    official: { installClientArgument: '--install-client', profileFile: 'launcher_profiles.json' },
  },
  fml: '9.0.0',
};

describe('1.57.0 additions (ADR 0163, FX14)', () => {
  it('is version 1.57.0 or a later minor of 1', () => {
    const [major, minor] = API_VERSION.split('.').map(Number);
    expect(major).toBe(1);
    expect(minor).toBeGreaterThanOrEqual(57);
  });

  it('types the note and the fact', () => {
    expectTypeOf<ElementKind['neoforgeNote']>().toEqualTypeOf<
      | string
      | ((element: Element, facts: TargetFacts, neoforge: NeoForgeFacts) => string | undefined)
      | undefined
    >();
    expectTypeOf<NeoForgeFacts['vanillaFluidLooks']>().toEqualTypeOf<boolean | undefined>();
  });

  it('lets a kind say a note on one NeoForge version only', () => {
    type Liquid = { like: 'water' | 'none' };
    const element: Element<Liquid> = {
      formatVersion: 1,
      id: 'demo:goo',
      kind: 'demo:liquid',
      data: { like: 'water' },
      meta: { createdAt: '2026-12-20T00:00:00.000Z' },
    };
    const kind: ElementKind<Liquid> = {
      id: 'demo:liquid',
      schema: '::demo::Liquid',
      folder: 'liquid',
      lower: () => [],
      neoforgeNote: (one, _facts, facts) =>
        facts.vanillaFluidLooks === true && one.data.like === 'water'
          ? 'It looks like water on NeoForge here.'
          : undefined,
    };
    const note = kind.neoforgeNote;
    if (typeof note !== 'function') throw new Error('unreachable');
    expect(note(element, testTarget, { ...neoforge, vanillaFluidLooks: true })).toContain('water');
    expect(note(element, testTarget, neoforge)).toBeUndefined();
    expect(
      note({ ...element, data: { like: 'none' } }, testTarget, {
        ...neoforge,
        vanillaFluidLooks: true,
      }),
    ).toBeUndefined();
  });
});
