// @vitest-environment happy-dom
/**
 * **Go back to this point** and **Bring back one thing** (ADR 0153 D6; B1279) over a stubbed
 * session: the confirmations in words, the other Minecraft version said first, the timeline
 * closed with one status line, a failure shown, the things a point holds listed gone and
 * changed first, and the registry's order.
 */

import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HISTORY_ACTIONS } from '../../../src/renderer/src/components/history/actions';
import { action as bringBack } from '../../../src/renderer/src/components/history/actions/bring-back.action';
import { action as goBack } from '../../../src/renderer/src/components/history/actions/go-back.action';
import type { HistoryActionHost } from '../../../src/renderer/src/components/history/actions/index';
import type { BringBackChoice } from '../../../src/renderer/src/session/history-restore';
import type { ProjectSession } from '../../../src/renderer/src/session/project-session';
import { useUiStore } from '../../../src/renderer/src/store/ui-store';
import type { HistoryPlatform, HistoryPointView } from '../../../src/shared/history';

afterEach(() => {
  cleanup();
  useUiStore.getState().setMessage(null);
});

function pointView(overrides: Partial<HistoryPointView> = {}): HistoryPointView {
  return {
    id: 'p2',
    sequence: 2,
    createdAt: '2026-12-10T10:05:00Z',
    kind: 'named',
    label: 'Ruby sword added',
    name: 'Before the new mob',
    project: { name: 'Ruby Tools', targets: ['mc-26.4'], namespaces: ['ruby'] },
    counts: { elements: 2, kinds: {}, pictures: 1, sounds: 0, otherAssets: 0 },
    files: 4,
    bytes: 40,
    ...overrides,
  };
}

function hostWith(session: Partial<Record<string, unknown>>) {
  const close = vi.fn();
  const host: HistoryActionHost = {
    session: {
      snapshot: { project: { targets: ['mc-26.4'] } },
      availableTargets: [
        { id: 'mc-26.4', mcVersion: '26.4' },
        { id: 'mc-26.3', mcVersion: '26.3' },
      ],
      ...session,
    } as unknown as ProjectSession,
    history: {} as HistoryPlatform,
    points: [],
    close,
  };
  return { host, close };
}

describe('Go back to this point', () => {
  it('asks first, goes back, closes the timeline and says so in one status line', async () => {
    const restoreFromPoint = vi.fn(async () => ({
      ok: true as const,
      changed: true,
      label: 'Go back to Before the new mob',
      presentKept: true,
    }));
    const { host, close } = hostWith({ restoreFromPoint });
    const onDone = vi.fn();
    render(<goBack.Panel point={pointView()} host={host} onDone={onDone} />);
    expect(screen.getByText(/Go back to “Before the new mob”\?/)).toBeTruthy();
    expect(screen.queryByTestId('history-go-back-version')).toBeNull();
    expect(restoreFromPoint).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('history-go-back-confirm'));
    await waitFor(() => expect(close).toHaveBeenCalled());
    expect(restoreFromPoint).toHaveBeenCalledWith('p2');
    expect(useUiStore.getState().message).toEqual({
      kind: 'info',
      text: 'Go back to Before the new mob. Your mod is not saved yet; Undo brings back what you had.',
    });
  });

  it('says the other Minecraft version first', () => {
    const { host } = hostWith({});
    render(
      <goBack.Panel
        point={pointView({ project: { name: 'R', targets: ['mc-26.3'], namespaces: [] } })}
        host={host}
        onDone={vi.fn()}
      />,
    );
    expect(screen.getByTestId('history-go-back-version').textContent).toBe(
      'This point is for Minecraft 26.3. Going back moves your mod back to 26.3.',
    );
  });

  it('shows why it could not go back and keeps the timeline open', async () => {
    const restoreFromPoint = vi.fn(async () => ({
      ok: false as const,
      message: 'The file Ruby picture in that point is damaged, so nothing was changed.',
    }));
    const { host, close } = hostWith({ restoreFromPoint });
    render(<goBack.Panel point={pointView()} host={host} onDone={vi.fn()} />);
    fireEvent.click(screen.getByTestId('history-go-back-confirm'));
    expect((await screen.findByTestId('history-go-back-error')).textContent).toBe(
      'The file Ruby picture in that point is damaged, so nothing was changed.',
    );
    expect(close).not.toHaveBeenCalled();
  });

  it('says when the mod is already as it was', async () => {
    const restoreFromPoint = vi.fn(async () => ({
      ok: true as const,
      changed: false,
      label: 'Go back to Before the new mob',
      presentKept: true,
    }));
    const { host, close } = hostWith({ restoreFromPoint });
    render(<goBack.Panel point={pointView()} host={host} onDone={vi.fn()} />);
    fireEvent.click(screen.getByTestId('history-go-back-confirm'));
    expect((await screen.findByTestId('history-go-back-same')).textContent).toBe(
      'Your mod is already as it was at this point.',
    );
    expect(close).not.toHaveBeenCalled();
  });
});

describe('Bring back one thing', () => {
  const choices: BringBackChoice[] = [
    {
      thing: { type: 'element', id: 'ruby:wave', kind: 'minecraft:function' },
      name: 'Wave',
      now: 'gone',
    },
    {
      thing: { type: 'asset', path: 'assets/ruby/textures/item/ruby.png' },
      name: 'Ruby picture',
      now: 'changed',
    },
    {
      thing: { type: 'element', id: 'ruby:greet', kind: 'minecraft:function' },
      name: 'Greet',
      now: 'same',
    },
  ];

  it('lists what differs from now, asks first and brings the chosen thing back', async () => {
    const bringBackFromPoint = vi.fn(async () => ({
      ok: true as const,
      name: 'Wave',
      changed: true,
    }));
    const { host } = hostWith({
      bringBackChoices: vi.fn(async () => ({ ok: true as const, choices })),
      bringBackFromPoint,
    });
    render(<bringBack.Panel point={pointView()} host={host} onDone={vi.fn()} />);
    const list = await screen.findByTestId('history-bring-back-list');
    expect(list.textContent).toContain('WaveGone now');
    expect(list.textContent).toContain('Ruby pictureChanged since');
    expect(list.textContent).not.toContain('Greet');
    fireEvent.click(screen.getByTestId('history-bring-back-same'));
    expect(screen.getByTestId('history-bring-back-list').textContent).toContain('Greet');

    fireEvent.click(screen.getByTestId('history-bring-back-0'));
    expect(
      screen.getByText('Bring back Wave? It is gone now; it comes back as it was at this point.'),
    ).toBeTruthy();
    expect(bringBackFromPoint).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent.click(screen.getByTestId('history-bring-back-confirm'));
    });
    expect(bringBackFromPoint).toHaveBeenCalledWith('p2', choices[0]?.thing);
    expect((await screen.findByTestId('history-bring-back-done')).textContent).toBe(
      'Wave is back as it was at this point. Undo puts it as it was.',
    );
    expect(useUiStore.getState().message?.text).toBe(
      'Wave is back as it was at this point. Undo puts it as it was.',
    );
  });

  it('shows why a point cannot be read', async () => {
    const { host } = hostWith({
      bringBackChoices: vi.fn(async () => ({
        ok: false as const,
        message: 'That point is no longer in the history.',
      })),
    });
    render(<bringBack.Panel point={pointView()} host={host} onDone={vi.fn()} />);
    expect((await screen.findByTestId('history-bring-back-error')).textContent).toBe(
      'That point is no longer in the history.',
    );
  });
});

describe('the registry', () => {
  it('offers both in the slots 20 to 29, on MSM points but not on Git rows', () => {
    const ids = HISTORY_ACTIONS.map((entry) => entry.id);
    expect(ids).toContain('go-back');
    expect(ids).toContain('bring-back');
    for (const entry of [goBack, bringBack]) {
      expect(entry.order).toBeGreaterThanOrEqual(20);
      expect(entry.order).toBeLessThanOrEqual(29);
    }
    const { host } = hostWith({});
    expect(goBack.shows(pointView(), host)).toBe(true);
    expect(bringBack.shows(pointView({ kind: 'git' }), host)).toBe(false);
  });
});
