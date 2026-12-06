/**
 * The core fetched on first use (B954): with `#blockloom-core` resolved as in the app's
 * renderer (no core at the start), the library loads, works out every starter's and example's
 * kinds without the core, refuses to draw before `loadArt()`, and its builds wait for the core.
 * Isolated (`vitest.config.ts`): it mocks the package import.
 */
import { describe, expect, it, vi } from 'vitest';

vi.mock('#blockloom-core', () => ({ eagerBlockloomCore: null }));

const library = await import('../src/index');

describe('the core fetched on first use (B954)', () => {
  it('loads the library and works out kinds without the core', () => {
    expect(library.artLoaded()).toBe(false);
    expect(library.libraryStarters.length).toBeGreaterThan(50);
    expect(library.libraryExamples.length).toBeGreaterThan(200);
    expect(library.blockPictureCacheKey()).toMatch(/^blockloom@/);
  });

  it('refuses to draw before loadArt and draws after it', async () => {
    const look = { recipe: 'stone', colour: [120, 120, 120] as const, seed: 1 } as const;
    expect(() => library.artLookPng(look)).toThrow(/loadArt/);
    const starter = library.libraryStarters.find((entry) => entry.id === 'wood-set');
    expect(starter).toBeDefined();
    const { builtInTargets } = await import('@msm/targets');
    const target = (builtInTargets[0] as (typeof builtInTargets)[number]).target;
    const built = starter?.build({
      namespace: 'lazy',
      projectName: 'lazy',
      target,
      values: {},
    });
    expect(built).toBeInstanceOf(Promise);
    const bundle = await built;
    expect(library.artLoaded()).toBe(true);
    expect(bundle?.assets?.length ?? 0).toBeGreaterThan(0);
    expect(library.artLookPng(look).length).toBeGreaterThan(0);
  });
});
