import { describe, expect, it } from 'vitest';
import { noFabricReason } from '../../src/renderer/src/studios/export-state';

describe('the Fabric routes on a version without Fabric mods (ADR 0158 D9; B1379)', () => {
  it('names the older version and the newest one with Fabric mods', () => {
    expect(noFabricReason({ mcVersion: '1.90.1', support: 'older' }, '2.0')).toBe(
      'Minecraft 1.90.1 (older version) cannot have Fabric mods in MCSuperMods yet: move your mod to Minecraft 2.0 with File, Move to another Minecraft version… to make one.',
    );
    expect(noFabricReason({ mcVersion: '1.90.1', support: 'older' }, null)).toBe(
      'Minecraft 1.90.1 (older version) cannot have Fabric mods in MCSuperMods yet.',
    );
  });

  it('says nothing for a version with Fabric mods or with no mod open', () => {
    expect(
      noFabricReason({ mcVersion: '2.0', fabric: { loader: '1', api: '1' } as never }, null),
    ).toBeNull();
    expect(noFabricReason(null, '2.0')).toBeNull();
  });
});
