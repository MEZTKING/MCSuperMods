/**
 * **Add NeoForge to <mod> first** (ADR 0159 D7; B1416): `write-step.ts`' `neoforgeOffer` gives the
 * open mod's loaders with NeoForge added when a NeoForge mod goes into a mod made for Fabric only
 * on a version with NeoForge, and nothing otherwise. Made-up mods and versions only.
 */
import { createEmptyProject, LOADERS_SETTING, type Project } from '@msm/core';
import { describe, expect, it } from 'vitest';
import { neoforgeOffer } from '../../../src/renderer/src/components/bring-in/write-step';
import type { BringInOpened } from '../../../src/shared/bring-in';

/** A made-up mod on the version `99.0`, with `loaders` when given. */
function modWith(loaders?: string[]): Project {
  const project = createEmptyProject('Ruby', { targets: ['mc-99.0'], plugins: [] });
  if (loaders !== undefined) project.settings = { [LOADERS_SETTING]: loaders };
  return project;
}

const host = (project: Project | null) => ({ snapshot: { project, root: null } }) as never;
const opened = (kind: string) => ({ opened: { identity: { kind } } as BringInOpened });
const withNeoForge = [{ id: 'mc-99.0', neoforge: 'beta' as const }];

describe('Add NeoForge to <mod> first', () => {
  it('offers NeoForge beside Fabric for a NeoForge mod going into a Fabric-only mod', () => {
    const neo = opened('neoforge-mod');
    expect(neoforgeOffer({ host: host(modWith()), targets: withNeoForge }, neo)).toEqual([
      'fabric',
      'neoforge',
    ]);
    expect(neoforgeOffer({ host: host(modWith(['fabric'])), targets: withNeoForge }, neo)).toEqual([
      'fabric',
      'neoforge',
    ]);
    // Versions not known (tests and hosts without them): offered.
    expect(neoforgeOffer({ host: host(modWith()) }, neo)).toEqual(['fabric', 'neoforge']);
  });

  it('offers nothing for a mod with NeoForge, a version without it, another pack or no mod', () => {
    const neo = opened('neoforge-mod');
    for (const loaders of [['neoforge'], ['fabric', 'neoforge'], ['neoforge', 'fabric']]) {
      expect(
        neoforgeOffer({ host: host(modWith(loaders)), targets: withNeoForge }, neo),
      ).toBeNull();
    }
    expect(neoforgeOffer({ host: host(modWith()), targets: [{ id: 'mc-99.0' }] }, neo)).toBeNull();
    expect(neoforgeOffer({ host: host(modWith()), targets: [] }, neo)).toBeNull();
    for (const kind of ['fabric-mod', 'forge-mod', 'quilt-mod', 'datapack']) {
      expect(
        neoforgeOffer({ host: host(modWith()), targets: withNeoForge }, opened(kind)),
      ).toBeNull();
    }
    expect(neoforgeOffer({ host: host(null), targets: withNeoForge }, neo)).toBeNull();
  });
});
