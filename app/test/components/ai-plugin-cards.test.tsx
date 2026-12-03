// @vitest-environment happy-dom
/**
 * A plugin's proposal in the AI helper's tray (B854; ADR 0137 D14): the card is the helper's own
 * card, and names the plugin whose tool proposed it. The helper's own cards name nobody. The
 * state line names the plugin while its tool runs.
 */
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { ChangeItem } from '../../src/renderer/src/changeset/changeset';
import { AiProposalCards } from '../../src/renderer/src/components/ai/AiProposalCards';
import { statusWords } from '../../src/renderer/src/components/ai/ai-words';
import { proposalThings } from '../../src/renderer/src/components/ai/proposal-things';

afterEach(cleanup);

const item = (id: string, source?: string): ChangeItem => ({
  itemId: id,
  op: 'create',
  elementId: `demo:${id}` as `${string}:${string}`,
  kind: 'msm:item',
  after: { name: id === 'gem' ? 'Gem' : 'Ring' },
  accepted: true,
  problems: [],
  ...(source === undefined ? {} : { source }),
});

describe('a plugin’s card in the tray', () => {
  it('names the plugin; the helper’s own card names nobody', () => {
    const things = proposalThings([item('gem', 'Board tools'), item('ring')]);
    render(<AiProposalCards things={things} onToggle={() => {}} />);
    expect(screen.getByTestId('ai-thing-1-from').textContent).toBe('From Board tools');
    expect(screen.queryByTestId('ai-thing-2-from')).toBeNull();
  });

  it('is named on the state line while its tool runs', () => {
    const words = statusWords({
      state: 'thinking',
      things: 0,
      changes: 0,
      seconds: 2,
      action: 'stop',
      empty: false,
      plugin: 'Board tools',
    });
    expect(words.text).toBe('Asking Board tools… (2 s)');
    expect(words.action?.id).toBe('stop');
  });
});
