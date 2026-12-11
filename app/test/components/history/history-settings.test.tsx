// @vitest-environment happy-dom
/**
 * Settings > History (ADR 0153 D9; B1282): what the history takes, the cap's choice kept,
 * **Make it smaller** removing exactly what core's `choosePrune` chooses (a made-up store of
 * points pruned by it; main's store prunes by the same choice, `main-history.test.ts`), and
 * **Turn history off for this mod**.
 */

import { choosePrune, type PrunePoint } from '@msm/core';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import HistorySettings, {
  NOTHING_TO_REMOVE,
} from '../../../src/renderer/src/components/history/HistorySettings';
import {
  HISTORY_CAP_KEY,
  localOffsetMinutes,
} from '../../../src/renderer/src/session/history-keep';
import { HISTORY_SETTING } from '../../../src/renderer/src/session/history-points';
import type { HistoryPlatform, HistoryPruneRequest } from '../../../src/shared/history';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const MB = 1024 * 1024;

const MOD = { settings: {} };

/** A history that only answers its size. */
function sizedHistory(bytes: number, points: number): HistoryPlatform {
  return {
    size: vi.fn(async () => ({ ok: true as const, bytes, points, blobs: points })),
    onChanged: vi.fn(() => () => {}),
    prune: vi.fn(async () => ({
      ok: true as const,
      dryRun: true,
      removed: [],
      bytesBefore: bytes,
      bytesAfter: bytes,
      blobsDeleted: 0,
    })),
    list: vi.fn(async () => ({
      ok: true as const,
      enabled: true,
      writable: true,
      notice: null,
      points: [],
      damaged: [],
    })),
  } as unknown as HistoryPlatform;
}

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  cleanup();
});

describe('Settings > History', () => {
  it('says what the history takes and keeps the cap chosen', async () => {
    const history = sizedHistory(84 * MB, 312);
    const first = render(<HistorySettings history={history} project={MOD} />);
    expect((await screen.findByTestId('history-size')).textContent).toBe(
      'History takes 84 MB for 312 points.',
    );
    const cap = screen.getByTestId('settings-history-cap') as HTMLSelectElement;
    expect(cap.value).toBe('1gb');
    expect([...cap.options].map((option) => option.textContent)).toEqual([
      '250 MB',
      '1 GB',
      '4 GB',
      'No limit',
    ]);
    await userEvent.setup().selectOptions(cap, '4gb');
    expect(localStorage.getItem(HISTORY_CAP_KEY)).toBe('4gb');
    first.unmount();

    render(<HistorySettings history={history} project={MOD} />);
    expect((screen.getByTestId('settings-history-cap') as HTMLSelectElement).value).toBe('4gb');
  });

  it('removes what core chose, after saying what would go first', async () => {
    const now = Date.parse('2026-12-10T12:00:00.000Z');
    const start = now - 12 * DAY;
    // A made-up store of 24 points over 12 days, one named, pruned by core's own choice.
    let points: PrunePoint[] = [];
    for (let day = 0; day < 12; day++) {
      for (const hour of [9, 15]) {
        const sequence = points.length + 1;
        points.push({
          id: `p${sequence}`,
          sequence,
          createdAt: new Date(start + day * DAY + hour * HOUR).toISOString(),
          kind: day === 1 && hour === 9 ? 'named' : 'save',
          ...(day === 1 && hour === 9 ? { name: 'Before the new mob' } : {}),
          files: { 'msm.project.json': { sha256: `${sequence}`.padStart(64, '0'), size: MB } },
        });
      }
    }
    const asked: HistoryPruneRequest[] = [];
    const history = {
      ...sizedHistory(24 * MB, 24),
      list: vi.fn(async () => ({
        ok: true as const,
        enabled: true,
        writable: true,
        notice: null,
        points: [...points].reverse().map((point) => ({
          id: point.id,
          sequence: point.sequence,
          createdAt: point.createdAt,
          kind: point.kind,
          label: `Saved ${point.sequence}`,
          ...(point.name === undefined ? {} : { name: point.name }),
          project: { name: 'Ruby Mod', targets: ['mc-26.4'], namespaces: ['ruby'] },
          counts: { elements: 1, kinds: {}, pictures: 0, sounds: 0, otherAssets: 0 },
          files: 1,
          bytes: MB,
        })),
        damaged: [],
      })),
      prune: vi.fn(async (request: HistoryPruneRequest) => {
        asked.push(request);
        const choice = choosePrune(points, {
          now,
          capBytes: request.capBytes ?? null,
          sizes: new Map(),
          ...(request.utcOffsetMinutes === undefined
            ? {}
            : { utcOffsetMinutes: request.utcOffsetMinutes }),
        });
        if (request.dryRun !== true) {
          const gone = new Set(choice.remove.map((point) => point.id));
          points = points.filter((point) => !gone.has(point.id));
        }
        return {
          ok: true as const,
          dryRun: request.dryRun === true,
          removed: choice.remove,
          bytesBefore: choice.bytesBefore,
          bytesAfter: choice.bytesAfter,
          blobsDeleted: choice.blobs.length,
        };
      }),
    } as unknown as HistoryPlatform;

    localStorage.setItem(HISTORY_CAP_KEY, '250mb');
    const expected = choosePrune(points, {
      now,
      capBytes: 250 * MB,
      sizes: new Map(),
      utcOffsetMinutes: localOffsetMinutes(),
    });
    expect(expected.remove.length).toBeGreaterThan(3);

    render(<HistorySettings history={history} project={MOD} />);
    const user = userEvent.setup();
    await user.click(screen.getByTestId('settings-history-smaller'));
    const proposal = await screen.findByTestId('settings-history-proposal');
    expect(asked[0]).toEqual({
      capBytes: 250 * MB,
      utcOffsetMinutes: localOffsetMinutes(),
      dryRun: true,
    });
    expect(proposal.textContent).toContain(
      `This would remove ${expected.remove.length} points, the oldest first:`,
    );
    expect(proposal.textContent).toContain(`(“Saved ${expected.remove[0]?.sequence}”)`);
    expect(proposal.textContent).toContain(`and ${expected.remove.length - 3} more.`);
    expect(points).toHaveLength(24);

    await user.click(screen.getByTestId('settings-history-remove'));
    await waitFor(() =>
      expect(screen.getByTestId('settings-history-result').textContent).toMatch(
        new RegExp(`^Removed ${expected.remove.length} points\\. History now takes .+\\.$`),
      ),
    );
    expect(asked[1]?.dryRun).toBe(false);
    expect(points.map((point) => point.id)).toEqual(expected.keep);
    expect(points.some((point) => point.name === 'Before the new mob')).toBe(true);

    // Again: nothing more can go.
    await user.click(screen.getByTestId('settings-history-smaller'));
    await waitFor(() =>
      expect(screen.getByTestId('settings-history-result').textContent).toBe(NOTHING_TO_REMOVE),
    );
  });

  it('keeps the points when asked to', async () => {
    const history = sizedHistory(10 * MB, 5);
    vi.mocked(history.prune).mockResolvedValue({
      ok: true,
      dryRun: true,
      removed: [{ id: 'a', sequence: 1, reason: 'cap' }],
      bytesBefore: 10 * MB,
      bytesAfter: 2 * MB,
      blobsDeleted: 0,
    });
    render(<HistorySettings history={history} project={MOD} />);
    const user = userEvent.setup();
    await user.click(screen.getByTestId('settings-history-smaller'));
    expect((await screen.findByTestId('settings-history-proposal')).textContent).toContain(
      'This would remove 1 point, the oldest first: an unknown time (“A point”). History would then take 2 MB.',
    );
    await user.click(screen.getByTestId('settings-history-keep'));
    expect(screen.queryByTestId('settings-history-proposal')).toBeNull();
    expect(history.prune).toHaveBeenCalledTimes(1);
    expect(vi.mocked(history.prune).mock.calls[0]?.[0]).toMatchObject({
      capBytes: 1024 * MB,
      dryRun: true,
    });
  });

  it('turns history off and on for the open mod', async () => {
    const setEnabled = vi.fn();
    const history = sizedHistory(0, 0);
    const view = render(
      <HistorySettings history={history} project={MOD} setEnabled={setEnabled} />,
    );
    const off = screen.getByTestId('settings-history-off') as HTMLInputElement;
    expect(off.checked).toBe(false);
    await userEvent.setup().click(off);
    expect(setEnabled).toHaveBeenCalledWith(false);
    view.rerender(
      <HistorySettings
        history={history}
        project={{ settings: { [HISTORY_SETTING]: { enabled: false } } }}
        setEnabled={setEnabled}
      />,
    );
    const again = screen.getByTestId('settings-history-off') as HTMLInputElement;
    expect(again.checked).toBe(true);
    await userEvent.setup().click(again);
    expect(setEnabled).toHaveBeenLastCalledWith(true);
  });

  it('with no mod open, offers only the cap', () => {
    render(<HistorySettings history={sizedHistory(0, 0)} project={null} setEnabled={vi.fn()} />);
    expect(screen.getByTestId('settings-history-no-mod').textContent).toBe(
      'Open a mod to see what its history takes and to make it smaller.',
    );
    expect(screen.queryByTestId('history-size')).toBeNull();
    expect(screen.queryByTestId('settings-history-smaller')).toBeNull();
    expect(screen.queryByTestId('settings-history-off')).toBeNull();
    expect(screen.getByTestId('settings-history-cap')).not.toBeNull();
  });
});
