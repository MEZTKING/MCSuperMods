// @vitest-environment happy-dom
/**
 * A search result's preview shows that result (ADR 0143 D27, B1060): a flow line whose words do
 * not name the thing shows its own card still, never a picture built with the flow's default name (the
 * Weapon flow's "Ruby Spear" under the line "Weapon: Sword.").
 */

import type { Json } from '@msm/core';
import { libraryStarters } from '@msm/plugin-library';
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ResultPreview } from '../../../src/renderer/src/search/ResultPreview';
import { FLOW_CARDS } from '../../../src/renderer/src/showcase/flow-clips';
import { host, previewHit } from './preview-fixtures';

describe('a flow line without a name of the user shows its own card still', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  /** Runs the clock past the rest and lets the build's promises settle. */
  async function advance(ms: number): Promise<void> {
    await act(async () => {
      vi.advanceTimersByTime(ms);
      for (let i = 0; i < 10; i += 1) await Promise.resolve();
    });
  }

  const weapon = libraryStarters.find((starter) => starter.id === 'weapon');
  const library = { starters: weapon === undefined ? [] : [weapon], templates: [], examples: [] };
  const weaponHit = (answers: Record<string, Json>) =>
    previewHit('flow:weapon', 'flow', 'Weapon', { type: 'flow', starter: 'weapon' }, { answers });

  it('shows the Weapon flow itself for "sword", not the Ruby Spear', async () => {
    expect(weapon).toBeDefined();
    expect(FLOW_CARDS.weapon?.picture).toBeDefined();
    render(
      <ResultPreview
        webgl={false}
        hit={weaponHit({ weapon_type: 'sword' })}
        host={host({ library })}
      />,
    );
    await advance(150);
    const look = screen.getByTestId('search-preview-look');
    expect(look.dataset.of).toBe('weapon');
    expect(screen.queryByTestId('search-preview-creator')).toBeNull();
    expect(screen.getByTestId('search-result-preview').textContent).not.toContain('Ruby Spear');
    expect(screen.getByTestId('search-result-preview').dataset.state).toBe('drawn');
  });

  it('builds it once the words name the thing', async () => {
    render(
      <ResultPreview
        webgl={false}
        hit={weaponHit({ weapon_type: 'sword', weapon_name: 'Blue Sword' })}
        host={host({ library })}
      />,
    );
    await advance(150);
    expect(screen.queryByTestId('search-preview-look')).toBeNull();
    expect(screen.getByTestId('search-preview-makes').textContent).toBe('Makes Blue Sword.');
  });
});
