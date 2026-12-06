/**
 * The view preferences store (`store/preferences.ts`): an older version's block picture style
 * (`blockStyle`, ADR 0135 D5) is ignored on read and dropped at the next write, since Blockloom is
 * the only drawer (ADR 0141 D10, B964).
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

const STORAGE_KEY = 'msm.preferences.v1';

/** A local storage held in a map, for the store's module to read when imported. */
function stubStorage(initial: Record<string, string>): Map<string, string> {
  const items = new Map(Object.entries(initial));
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => {
      items.set(key, value);
    },
    removeItem: (key: string) => {
      items.delete(key);
    },
  });
  return items;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe('the preferences store (ADR 0141 D10)', () => {
  it('loads a stored classic block picture style without error and drops it at the next write', async () => {
    const items = stubStorage({
      [STORAGE_KEY]: JSON.stringify({
        blockStyle: 'classic',
        centrePreview: false,
        collapsed: ['msm/blocks'],
        showcaseClips: true,
      }),
    });
    vi.resetModules();
    const { usePreferences } = await import('../../src/renderer/src/store/preferences');
    const state = usePreferences.getState();
    expect(state.centrePreview).toBe(false);
    expect([...state.collapsed]).toEqual(['msm/blocks']);
    expect('blockStyle' in state).toBe(false);
    expect('setBlockStyle' in state).toBe(false);

    state.setShowcaseClips(false);
    const written = JSON.parse(items.get(STORAGE_KEY) ?? '{}') as Record<string, unknown>;
    expect(written).not.toHaveProperty('blockStyle');
    expect(written).toMatchObject({
      centrePreview: false,
      collapsed: ['msm/blocks'],
      showcaseClips: false,
    });
  });
});
