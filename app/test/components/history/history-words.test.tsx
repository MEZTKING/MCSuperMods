// @vitest-environment happy-dom
/**
 * The timeline's words and the status bar's **History** link (ADR 0153 D5; B1278).
 */

import { ElementKindRegistry, type HistoryPoint } from '@msm/core';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readChange } from '../../../src/renderer/src/components/history/history-store';
import {
  changeGroups,
  countsWords,
  dayWords,
  kindMark,
} from '../../../src/renderer/src/components/history/history-words';
import { StatusBar } from '../../../src/renderer/src/components/StatusBar';
import type { SessionSnapshot } from '../../../src/renderer/src/session/project-session';
import type { HistoryPlatform } from '../../../src/shared/history';

afterEach(cleanup);

const counts = (elements: number, pictures = 0, sounds = 0, otherAssets = 0) => ({
  elements,
  kinds: {},
  pictures,
  sounds,
  otherAssets,
});

describe('the timeline’s words', () => {
  it('says what a point held', () => {
    expect(countsWords(counts(1))).toBe('1 thing');
    expect(countsWords(counts(12, 3))).toBe('12 things and 3 pictures');
    expect(countsWords(counts(2, 1, 1, 2))).toBe('2 things, 1 picture, 1 sound and 2 other files');
  });

  it('marks every kind but a save', () => {
    expect(kindMark('save')).toBeNull();
    expect(kindMark('named')).toBe('Named');
    expect(kindMark('before')).toBe('Before a change');
    expect(kindMark('published')).toBe('Published');
    expect(kindMark('outside')).toBe('Changed outside');
    expect(kindMark('git')).toBe('From Git');
  });

  it('names days as today, yesterday or the date', () => {
    const now = new Date(2026, 11, 11, 15, 0);
    expect(dayWords(new Date(2026, 11, 11, 0, 1), now)).toBe('Today');
    expect(dayWords(new Date(2026, 11, 10, 23, 59), now)).toBe('Yesterday');
    const date = dayWords(new Date(2026, 11, 1, 9, 0), now, 'en-GB');
    expect(date).toContain('Tuesday');
    expect(date).toContain('1 December 2026');
    // Across a month's end.
    expect(dayWords(new Date(2026, 10, 30, 12, 0), new Date(2026, 11, 1, 8, 0))).toBe('Yesterday');
  });

  it('groups what changed in names, with counts, and the mod’s own changes last', async () => {
    const point = (id: string, files: Record<string, string>, name = 'Ruby'): HistoryPoint => ({
      formatVersion: 1,
      id,
      sequence: Number(id.slice(1)),
      createdAt: '2026-12-11T10:00:00Z',
      kind: 'save',
      label: 'x',
      project: { name, targets: ['mc-26.4'], namespaces: ['ruby'], plugins: [], settings: {} },
      files: Object.fromEntries(
        Object.entries(files).map(([path, sha]) => [path, { sha256: sha.repeat(64), size: 1 }]),
      ),
      counts: counts(0),
    });
    const a = point('p1', {
      'content/ruby/msm/block/old_block.json': 'a',
      'content/ruby/msm/item/ruby_gem.json': 'b',
      'assets/ruby/sounds/hit.ogg': 'c',
    });
    const b = point(
      'p2',
      {
        'content/ruby/msm/item/ruby_gem.json': 'd',
        'content/ruby/msm/item/ruby_sword.json': 'e',
        'assets/ruby/sounds/hit.ogg': 'f',
      },
      'Ruby Tools',
    );
    const history = {
      read: vi.fn(async ({ id }: { id: string }) => ({
        ok: true as const,
        point: id === 'p1' ? a : b,
        files: [],
      })),
    } as unknown as HistoryPlatform;
    const change = await readChange(history, new ElementKindRegistry(), b, a);
    expect(change.ok).toBe(true);
    if (!change.ok) return;
    expect(changeGroups(change.diff)).toEqual([
      { heading: 'Added (1)', names: ['Ruby sword'] },
      { heading: 'Changed (1)', names: ['Ruby gem'] },
      { heading: 'Removed (1)', names: ['Old block'] },
      { heading: 'Pictures and sounds changed (1)', names: ['Hit sound'] },
      { heading: 'The mod', names: ['Renamed to Ruby Tools'] },
    ]);
    // The first point is compared with an empty mod.
    const first = await readChange(history, new ElementKindRegistry(), a, undefined);
    expect(first.ok && first.first).toBe(true);
    expect(first.ok && changeGroups(first.diff)[0]).toEqual({
      heading: 'Added (2)',
      names: ['Old block', 'Ruby gem'],
    });
  });
});

describe('the status bar’s History link', () => {
  const snapshot = (open: boolean) =>
    ({
      root: open ? '/projects/demo' : null,
      project: open ? ({ name: 'Ruby Tools', targets: ['mc-1.0'] } as never) : null,
      dirty: false,
      problems: [],
    }) as unknown as SessionSnapshot;

  it('sits beside the saved state and opens the timeline', () => {
    const onHistory = vi.fn();
    render(<StatusBar snapshot={snapshot(true)} onHistory={onHistory} />);
    const link = screen.getByTestId('status-history');
    expect(link.textContent).toBe('History');
    expect(link.previousElementSibling?.textContent).toBe('Saved');
    fireEvent.click(link);
    expect(onHistory).toHaveBeenCalledOnce();
  });

  it('is left out without a mod or without history', () => {
    render(<StatusBar snapshot={snapshot(false)} onHistory={() => {}} />);
    expect(screen.queryByTestId('status-history')).toBeNull();
    cleanup();
    render(<StatusBar snapshot={snapshot(true)} />);
    expect(screen.queryByTestId('status-history')).toBeNull();
  });
});
