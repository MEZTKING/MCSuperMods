import type { Project } from '@msm/core';
import { describe, expect, it } from 'vitest';
import { firstPlayLoader, playLoaders } from '../../src/renderer/src/session/project-session';

/**
 * The loaders Play and Test in Minecraft run a mod on (ADR 0159 D6, B1414): the mod's
 * `msm.loaders` in its order, the names Play knows once each, else Fabric alone.
 */

function project(loaders?: unknown): Project {
  return {
    formatVersion: 1,
    name: 'Demo',
    targets: ['mc-26.3'],
    plugins: [],
    settings: loaders === undefined ? {} : { 'msm.loaders': loaders },
    namespaces: [],
  } as unknown as Project;
}

describe('playLoaders', () => {
  it('is Fabric alone without the setting, a usable one or a project', () => {
    expect(playLoaders(null)).toEqual(['fabric']);
    expect(playLoaders(project())).toEqual(['fabric']);
    expect(playLoaders(project('neoforge'))).toEqual(['fabric']);
    expect(playLoaders(project(['quilt']))).toEqual(['fabric']);
    expect(firstPlayLoader(project())).toBe('fabric');
  });

  it("keeps the mod's order and each known name once", () => {
    expect(playLoaders(project(['neoforge']))).toEqual(['neoforge']);
    expect(playLoaders(project(['neoforge', 'fabric', 'neoforge']))).toEqual([
      'neoforge',
      'fabric',
    ]);
    expect(playLoaders(project(['quilt', 'neoforge']))).toEqual(['neoforge']);
    expect(firstPlayLoader(project(['fabric', 'neoforge']))).toBe('fabric');
    expect(firstPlayLoader(project(['neoforge', 'fabric']))).toBe('neoforge');
  });
});
