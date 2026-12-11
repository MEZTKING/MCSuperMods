// @vitest-environment happy-dom
/**
 * The timeline (ADR 0153 D4, D5; B1278) over a stubbed `window.msm.history`: rows with their
 * words, marks and counts; days; **Only named points**; what changed since the point before;
 * **Save a point…** and **Name it**; **Delete this point** for named points only; a damaged
 * point listed as damaged; the arrow keys; a save's point added without reopening; the actions
 * registry.
 */

import { ElementKindRegistry, type HistoryPoint, type HistoryPointKind } from '@msm/core';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import {
  collectActions,
  type HistoryAction,
} from '../../../src/renderer/src/components/history/actions';
import HistoryView from '../../../src/renderer/src/components/history/HistoryView';
import {
  hideHistory,
  showHistory,
  useHistoryView,
} from '../../../src/renderer/src/components/history/open';
import type { ProjectSession } from '../../../src/renderer/src/session/project-session';
import type {
  HistoryChanged,
  HistoryDamagedPoint,
  HistoryListAnswer,
  HistoryPlatform,
  HistoryPointView,
  HistoryReadAnswer,
} from '../../../src/shared/history';

afterEach(() => {
  cleanup();
  hideHistory();
  localStorage.clear();
});

const SHA = (n: number): string => n.toString(16).padStart(64, '0');

/** A made-up point: `files` maps paths to a content number (same number, same bytes). */
function point(
  sequence: number,
  createdAt: string,
  kind: HistoryPointKind,
  label: string,
  files: Record<string, number>,
  name?: string,
): HistoryPoint {
  const elements = Object.keys(files).filter((path) => path.startsWith('content/')).length;
  const pictures = Object.keys(files).filter((path) => path.endsWith('.png')).length;
  return {
    formatVersion: 1,
    id: `p${sequence}`,
    sequence,
    createdAt,
    kind,
    label,
    ...(name === undefined ? {} : { name }),
    project: {
      name: 'Ruby Tools',
      targets: ['mc-26.4'],
      namespaces: ['ruby'],
      plugins: [],
      settings: {},
    },
    files: Object.fromEntries(
      Object.entries(files).map(([path, n]) => [path, { sha256: SHA(n), size: 10 }]),
    ),
    counts: { elements, kinds: {}, pictures, sounds: 0, otherAssets: 0 },
  };
}

function view(p: HistoryPoint): HistoryPointView {
  return {
    id: p.id,
    sequence: p.sequence,
    createdAt: p.createdAt,
    kind: p.kind,
    label: p.label,
    ...(p.name === undefined ? {} : { name: p.name }),
    project: { name: p.project.name, targets: p.project.targets, namespaces: p.project.namespaces },
    counts: p.counts,
    files: Object.keys(p.files).length,
    bytes: 10 * Object.keys(p.files).length,
  };
}

const today = new Date();
const at = (daysAgo: number, hour: number): string => {
  const date = new Date(today);
  date.setDate(today.getDate() - daysAgo);
  date.setHours(hour, 5, 0, 0);
  return date.toISOString();
};

const BLOCK = 'content/ruby/msm/block/ruby_block.json';
const SWORD = 'content/ruby/msm/item/ruby_sword.json';
const PICTURE = 'assets/ruby/textures/block/ruby_block.png';

function samplePoints(): HistoryPoint[] {
  return [
    point(1, at(3, 9), 'save', 'History starts here', { 'msm.project.json': 1, [BLOCK]: 2 }),
    point(
      2,
      at(1, 10),
      'named',
      'Ruby sword added',
      { 'msm.project.json': 1, [BLOCK]: 2, [SWORD]: 3 },
      'Before the new mob',
    ),
    point(3, at(0, 11), 'before', 'Before Apply the AI helper’s changes', {
      'msm.project.json': 1,
      [BLOCK]: 2,
      [SWORD]: 3,
    }),
    point(4, at(0, 12), 'save', 'Ruby block changed, Ruby block picture added', {
      'msm.project.json': 1,
      [BLOCK]: 4,
      [SWORD]: 3,
      [PICTURE]: 5,
    }),
  ];
}

/** A stubbed `window.msm.history` over `points`, with `push` sending `history:changed`. */
function stubHistory(points: HistoryPoint[], damaged: HistoryDamagedPoint[] = []) {
  const listeners = new Set<(change: HistoryChanged) => void>();
  const history = {
    list: vi.fn(
      async (): Promise<HistoryListAnswer> => ({
        ok: true as const,
        enabled: true,
        writable: true,
        notice: null,
        points: points.map(view).reverse(),
        damaged,
      }),
    ),
    read: vi.fn(async ({ id }: { id: string }): Promise<HistoryReadAnswer> => {
      const found = points.find((p) => p.id === id);
      return found === undefined
        ? { ok: false as const, code: 'not-found' as const, message: 'That point is gone.' }
        : { ok: true as const, point: found, files: [] };
    }),
    name: vi.fn(async ({ id, name }: { id: string; name: string | null }) => {
      const found = points.find((p) => p.id === id) as HistoryPoint;
      if (name === null) delete found.name;
      else found.name = name;
      return { ok: true as const, point: view(found) };
    }),
    delete: vi.fn(async () => ({ ok: true as const, blobsDeleted: 1, bytesFreed: 10 })),
    onChanged: vi.fn((listener: (change: HistoryChanged) => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    }),
  };
  const push = (change: HistoryChanged): void => {
    for (const listener of listeners) listener(change);
  };
  return { history: history as unknown as HistoryPlatform & typeof history, push, listeners };
}

function session(savePoint = vi.fn(async () => null)) {
  return { registry: new ElementKindRegistry(), savePoint } as unknown as ProjectSession & {
    savePoint: typeof savePoint;
  };
}

function renderView(
  history: HistoryPlatform,
  options: {
    session?: ProjectSession;
    actions?: HistoryAction[];
    intent?: 'name';
    asked?: number;
  } = {},
) {
  const onClose = vi.fn();
  render(
    <HistoryView
      session={options.session ?? session()}
      history={history}
      modName="Ruby Tools"
      actions={options.actions ?? []}
      {...(options.intent === undefined
        ? {}
        : { intent: options.intent, asked: options.asked ?? 1 })}
      onClose={onClose}
    />,
  );
  return { onClose };
}

const rowsText = (): string[] =>
  screen.getAllByTestId(/^history-point-p\d+$/).map((row) => row.textContent ?? '');

describe('the timeline', () => {
  it('lists the points newest first with their words, marks and counts', async () => {
    const { history } = stubHistory(samplePoints());
    renderView(history);
    await screen.findByTestId('history-timeline');
    const rows = screen.getAllByTestId(/^history-point-p\d+$/);
    expect(rows.map((row) => row.dataset.kind)).toEqual(['save', 'before', 'named', 'save']);
    expect(rows[0]?.textContent).toContain('Ruby block changed, Ruby block picture added');
    expect(rows[0]?.textContent).toContain('2 things and 1 picture');
    expect(within(rows[0] as HTMLElement).queryByTestId('history-mark')).toBeNull();
    expect(within(rows[1] as HTMLElement).getByTestId('history-mark').textContent).toBe(
      'Before a change',
    );
    // A named point shows its name over what changed.
    expect(rows[2]?.textContent).toContain('Before the new mob');
    expect(rows[2]?.textContent).toContain('Ruby sword added');
    expect(within(rows[2] as HTMLElement).getByTestId('history-mark').textContent).toBe('Named');
    // No ids or hashes in the words.
    expect(screen.getByTestId('history-view').textContent).not.toMatch(/p\d|[0-9a-f]{16}/);
  });

  it('groups the points by day: today, yesterday, then the date', async () => {
    const { history } = stubHistory(samplePoints());
    renderView(history);
    await screen.findByTestId('history-timeline');
    const days = screen.getAllByTestId('history-day').map((day) => day.textContent);
    expect(days).toHaveLength(3);
    expect(days[0]).toBe('Today');
    expect(days[1]).toBe('Yesterday');
    expect(days[2]).not.toMatch(/Today|Yesterday/);
  });

  it('shows only named points when asked, and says when there are none', async () => {
    const { history } = stubHistory(samplePoints());
    renderView(history);
    await screen.findByTestId('history-timeline');
    fireEvent.click(screen.getByTestId('history-only-named'));
    expect(rowsText()).toHaveLength(1);
    expect(rowsText()[0]).toContain('Before the new mob');

    cleanup();
    const unnamed = stubHistory(samplePoints().filter((p) => p.kind !== 'named'));
    renderView(unnamed.history);
    await screen.findByTestId('history-timeline');
    fireEvent.click(screen.getByTestId('history-only-named'));
    expect(screen.getByTestId('history-empty').textContent).toBe(
      'No named points yet. Name a point to keep it until you delete it.',
    );
  });

  it('says what changed since the point before, in names', async () => {
    const { history } = stubHistory(samplePoints());
    renderView(history);
    fireEvent.click(await screen.findByTestId('history-point-p4'));
    const change = await screen.findByTestId('history-change');
    expect(change.textContent).toContain('Since the point before');
    expect(change.textContent).toContain('Changed (1): Ruby block');
    expect(change.textContent).toContain('Pictures and sounds added (1): Ruby block picture');
    expect(history.read).toHaveBeenCalledWith({ id: 'p4', paths: [] });
    expect(history.read).toHaveBeenCalledWith({ id: 'p3', paths: [] });
  });

  it('says so when the point before cannot be read', async () => {
    const points = samplePoints();
    const { history } = stubHistory(points);
    history.read.mockImplementation(
      async ({ id }: { id: string }): Promise<HistoryReadAnswer> =>
        id === 'p3'
          ? { ok: false as const, code: 'damaged' as const, message: 'A file is damaged.' }
          : {
              ok: true as const,
              point: points.find((p) => p.id === id) as HistoryPoint,
              files: [],
            },
    );
    renderView(history);
    fireEvent.click(await screen.findByTestId('history-point-p4'));
    expect((await screen.findByTestId('history-change-failed')).textContent).toBe(
      'A file is damaged.',
    );
  });

  it('lists a damaged point as damaged, with its sentence and no file name', async () => {
    const { history } = stubHistory(samplePoints(), [
      { file: '7.json', reason: 'This point could not be read.' },
    ]);
    renderView(history);
    const damaged = await screen.findByTestId('history-damaged');
    expect(damaged.textContent).toContain('Points that could not be read');
    expect(damaged.textContent).toContain('This point could not be read.');
    expect(damaged.textContent).not.toContain('7.json');
  });

  it('adds a save’s point without reopening', async () => {
    const points = samplePoints();
    const { history, push } = stubHistory(points);
    renderView(history);
    await screen.findByTestId('history-timeline');
    expect(rowsText()).toHaveLength(4);
    points.push(point(5, at(0, 13), 'save', 'Ruby sword removed', { 'msm.project.json': 1 }));
    await act(async () => push({ reason: 'recorded', id: 'p5' }));
    await waitFor(() => expect(rowsText()).toHaveLength(5));
    expect(rowsText()[0]).toContain('Ruby sword removed');
  });

  it('says what the history takes in its header, read again after a save (B1282)', async () => {
    const points = samplePoints();
    const { history, push, listeners } = stubHistory(points);
    let bytes = 84 * 1024 * 1024;
    const size = vi.fn(async () => ({
      ok: true as const,
      bytes,
      points: points.length,
      blobs: points.length,
    }));
    renderView(Object.assign(history, { size }));
    expect((await screen.findByTestId('history-size')).textContent).toBe(
      'History takes 84 MB for 4 points.',
    );
    // One listener: the size follows the timeline's reads.
    expect(listeners.size).toBe(1);
    points.push(point(5, at(0, 13), 'save', 'Ruby sword removed', { 'msm.project.json': 1 }));
    bytes = 85 * 1024 * 1024;
    await act(async () => push({ reason: 'recorded', id: 'p5' }));
    await waitFor(() =>
      expect(screen.getByTestId('history-size').textContent).toBe(
        'History takes 85 MB for 5 points.',
      ),
    );
  });

  it('moves between rows with the arrow keys, Home and End, and opens one with Enter', async () => {
    const { history } = stubHistory(samplePoints());
    renderView(history);
    await screen.findByTestId('history-timeline');
    const rows = screen.getAllByTestId(/^history-point-p\d+$/);
    expect(rows.map((row) => row.tabIndex)).toEqual([0, -1, -1, -1]);
    (rows[0] as HTMLElement).focus();
    fireEvent.keyDown(rows[0] as HTMLElement, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(rows[1]);
    fireEvent.keyDown(rows[1] as HTMLElement, { key: 'End' });
    expect(document.activeElement).toBe(rows[3]);
    fireEvent.keyDown(rows[3] as HTMLElement, { key: 'ArrowUp' });
    expect(document.activeElement).toBe(rows[2]);
    fireEvent.keyDown(rows[2] as HTMLElement, { key: 'Home' });
    expect(document.activeElement).toBe(rows[0]);
    const now = screen.getAllByTestId(/^history-point-p\d+$/);
    expect(now.map((row) => row.tabIndex)).toEqual([0, -1, -1, -1]);
    // A row is a button: Enter presses it.
    fireEvent.click(rows[0] as HTMLElement);
    expect(rows[0]?.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByTestId('history-point-p4-details')).toBeTruthy();
  });

  it('saves a named point from Save a point…, and when the palette asks', async () => {
    const { history } = stubHistory(samplePoints());
    const mine = session();
    renderView(history, { session: mine });
    await screen.findByTestId('history-timeline');
    fireEvent.click(screen.getByTestId('history-save-point'));
    const save = screen.getByTestId('history-name-save') as HTMLButtonElement;
    expect(save.disabled).toBe(true);
    fireEvent.change(screen.getByTestId('history-name-input'), {
      target: { value: '  Before the boss  ' },
    });
    fireEvent.click(save);
    await waitFor(() => expect(screen.queryByTestId('history-name-dialog')).toBeNull());
    expect(mine.savePoint).toHaveBeenCalledWith('Before the boss');

    cleanup();
    renderView(stubHistory(samplePoints()).history, { intent: 'name' });
    expect(await screen.findByTestId('history-name-dialog')).toBeTruthy();
  });

  it('names a point with Name it, and shows main’s sentence when it cannot', async () => {
    const { history } = stubHistory(samplePoints());
    renderView(history);
    fireEvent.click(await screen.findByTestId('history-point-p4'));
    fireEvent.click(screen.getByTestId('history-name-it'));
    fireEvent.change(screen.getByTestId('history-name-input'), { target: { value: 'Good' } });
    fireEvent.click(screen.getByTestId('history-name-save'));
    await waitFor(() => expect(screen.queryByTestId('history-name-dialog')).toBeNull());
    expect(history.name).toHaveBeenCalledWith({ id: 'p4', name: 'Good' });

    history.name.mockResolvedValueOnce({
      ok: false,
      code: 'locked',
      message: 'Another window keeps it.',
    } as never);
    fireEvent.click(screen.getByTestId('history-name-it'));
    fireEvent.change(screen.getByTestId('history-name-input'), { target: { value: 'Better' } });
    fireEvent.click(screen.getByTestId('history-name-save'));
    expect((await screen.findByTestId('history-name-error')).textContent).toBe(
      'Another window keeps it.',
    );
  });

  it('offers Delete this point under More options for named points only', async () => {
    // People start with More options closed (the tests' setup opens every one).
    const flags = window as { msmMoreOptionsOpen?: boolean };
    const was = flags.msmMoreOptionsOpen;
    flags.msmMoreOptionsOpen = false;
    onTestFinished(() => {
      if (was === undefined) delete flags.msmMoreOptionsOpen;
      else flags.msmMoreOptionsOpen = was;
    });
    const { history } = stubHistory(samplePoints());
    renderView(history);
    fireEvent.click(await screen.findByTestId('history-point-p4'));
    expect(screen.queryByTestId('more-options-history-point')).toBeNull();
    fireEvent.click(screen.getByTestId('history-point-p2'));
    expect(screen.queryByTestId('history-delete')).toBeNull();
    fireEvent.click(screen.getByTestId('more-options-history-point'));
    fireEvent.click(screen.getByTestId('history-delete'));
    fireEvent.click(screen.getByTestId('history-delete-confirm'));
    await waitFor(() => expect(history.delete).toHaveBeenCalledWith({ id: 'p2' }));
  });

  it('says when history is off for the mod, and when the folder cannot be written', async () => {
    const { history } = stubHistory(samplePoints());
    history.list.mockResolvedValueOnce({
      ok: true,
      enabled: false,
      writable: false,
      notice: "This mod's folder cannot be written to, so history cannot make points for it.",
      points: [],
      damaged: [],
    });
    renderView(history);
    expect((await screen.findByTestId('history-off')).textContent).toBe(
      'History is turned off for this mod, so no new points are made.',
    );
    expect(screen.getByTestId('history-notice').textContent).toContain('cannot be written');
    expect(screen.getByTestId('history-empty').textContent).toBe(
      'No points yet. A point is made the next time you save.',
    );
  });

  it('stops listening when it closes', async () => {
    const { history, listeners } = stubHistory(samplePoints());
    const { onClose } = renderView(history);
    await screen.findByTestId('history-timeline');
    expect(listeners.size).toBe(1);
    fireEvent.click(screen.getByTestId('history-close'));
    expect(onClose).toHaveBeenCalled();
    cleanup();
    expect(listeners.size).toBe(0);
  });
});

describe('the actions registry', () => {
  const Panel = (props: { point: HistoryPointView; onDone(): void }) => (
    <button type="button" data-testid="made-up-panel" onClick={props.onDone}>
      {props.point.label}
    </button>
  );
  const made = (id: string, order: number, shows = true): HistoryAction => ({
    id,
    order,
    title: `Do ${id}`,
    shows: () => shows,
    Panel,
  });

  it('collects action modules in order and refuses a module without one or a twice-used id', () => {
    const actions = collectActions({
      './b.action.tsx': { action: made('later', 20) },
      './a.action.tsx': { action: [made('first', 10), made('hidden', 15, false)] },
    });
    expect(actions.map((action) => action.id)).toEqual(['first', 'hidden', 'later']);
    expect(() => collectActions({ './c.action.tsx': {} })).toThrow(/must export "action"/);
    expect(() =>
      collectActions({ './a.action.tsx': { action: [made('x', 1), made('x', 2)] } }),
    ).toThrow(/two actions/);
  });

  it('shows a point’s actions and opens one panel under its row', async () => {
    const { history } = stubHistory(samplePoints());
    renderView(history, { actions: [made('first', 10), made('hidden', 15, false)] });
    fireEvent.click(await screen.findByTestId('history-point-p3'));
    expect(screen.queryByTestId('history-action-hidden')).toBeNull();
    fireEvent.click(screen.getByTestId('history-action-first'));
    const panel = screen.getByTestId('history-panel-first');
    expect(panel.textContent).toBe('Before Apply the AI helper’s changes');
    fireEvent.click(screen.getByTestId('made-up-panel'));
    expect(screen.queryByTestId('history-panel-first')).toBeNull();
  });
});

describe('opening the timeline', () => {
  it('counts each request and keeps what it was asked for', () => {
    const before = useHistoryView.getState().asked;
    showHistory('compare');
    expect(useHistoryView.getState()).toMatchObject({
      open: true,
      intent: 'compare',
      asked: before + 1,
    });
    hideHistory();
    expect(useHistoryView.getState()).toMatchObject({ open: false, intent: 'look' });
  });
});
