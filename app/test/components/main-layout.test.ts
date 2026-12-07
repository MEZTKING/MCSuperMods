import { beforeEach, describe, expect, it } from 'vitest';
import { mainLayout } from '../../src/renderer/src/components/main-layout';
import type { SessionSnapshot } from '../../src/renderer/src/session/project-session';
import { useUiStore } from '../../src/renderer/src/store/ui-store';

describe('mainLayout (B970)', () => {
  it('shows the sidebar, the editor area and the dock with a mod open', () => {
    for (const homeDockOpen of [false, true]) {
      expect(mainLayout(true, homeDockOpen)).toEqual({
        sidebar: true,
        dock: true,
        columns:
          'grid-cols-[minmax(200px,280px)_minmax(0,1fr)_minmax(260px,var(--dock,360px))] min-[2200px]:[--dock:440px]',
      });
    }
  });

  it('gives Home the whole window with no mod open', () => {
    expect(mainLayout(false, false)).toEqual({
      sidebar: false,
      dock: false,
      columns: 'grid-cols-[minmax(0,1fr)]',
    });
  });

  it('widens the dock to 440 px from a 2,200-pixel window (ADR 0143 D19)', () => {
    expect(mainLayout(true, false).columns).toContain('min-[2200px]:[--dock:440px]');
    expect(mainLayout(false, true).columns).toContain('min-[2200px]:[--dock:440px]');
    expect(mainLayout(false, false).columns).not.toContain('440px');
  });

  it('puts the dock beside Home once it was opened, never the sidebar', () => {
    expect(mainLayout(false, true)).toEqual({
      sidebar: false,
      dock: true,
      columns:
        'grid-cols-[minmax(0,1fr)_minmax(260px,var(--dock,360px))] min-[2200px]:[--dock:440px]',
    });
  });
});

function snapshotOf(root: string | null): SessionSnapshot {
  return {
    root,
    project: root === null ? null : ({ name: 'Demo', namespaces: [] } as never),
    dirty: false,
    canUndo: false,
    canRedo: false,
    undoLabel: undefined,
    redoLabel: undefined,
    problems: [],
  } as SessionSnapshot;
}

describe('the dock beside Home (B970)', () => {
  beforeEach(() => {
    useUiStore.setState({ snapshot: null, rightDock: 'problems', homeDockOpen: false });
  });

  it('starts closed and opens with any dock tab', () => {
    expect(useUiStore.getState().homeDockOpen).toBe(false);
    useUiStore.getState().setRightDock('assistant');
    expect(useUiStore.getState().homeDockOpen).toBe(true);
    expect(useUiStore.getState().rightDock).toBe('assistant');
    useUiStore.getState().closeHomeDock();
    expect(useUiStore.getState().homeDockOpen).toBe(false);
    expect(useUiStore.getState().rightDock).toBe('assistant');
  });

  it('stays open across snapshots of the same Home', () => {
    useUiStore.getState().setSnapshot(snapshotOf(null));
    useUiStore.getState().setRightDock('plugins');
    useUiStore.getState().setSnapshot(snapshotOf(null));
    expect(useUiStore.getState().homeDockOpen).toBe(true);
  });

  it('closes when a mod is opened or closed, so Home comes back at full width', () => {
    useUiStore.getState().setSnapshot(snapshotOf(null));
    useUiStore.getState().setRightDock('problems');
    useUiStore.getState().setSnapshot(snapshotOf('/mods/a'));
    expect(useUiStore.getState().homeDockOpen).toBe(false);
    useUiStore.getState().setRightDock('problems');
    useUiStore.getState().setSnapshot(snapshotOf('/mods/a'));
    expect(useUiStore.getState().homeDockOpen).toBe(true);
    useUiStore.getState().setSnapshot(snapshotOf(null));
    expect(useUiStore.getState().homeDockOpen).toBe(false);
  });
});
