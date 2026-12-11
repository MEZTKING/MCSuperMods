// @vitest-environment happy-dom
/**
 * **Compare** (ADR 0153 D7; B1280) over a stubbed `window.msm.history` and MSM's own made-up
 * points: the list of what changed between two points, grouped and counted in words; a block's
 * pair drawn from each side's project; a biome through the world pair's host stub; a picture; a
 * text difference for a kind without a view; one pair open at a time; the mod now as a side; and
 * the two actions in the timeline's registry.
 *
 * The preview panel and the world map are stubs that show what they were given: the views
 * themselves are tested where they live.
 */

import { createHash } from 'node:crypto';
import {
  ElementKindRegistry,
  type HistoryPoint,
  projectOfPointFiles,
  stableStringify,
} from '@msm/core';
import type { Element, ElementKind, Project } from '@msm/plugin-api';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { HISTORY_ACTIONS } from '../../../src/renderer/src/components/history/actions';
import {
  changedGroups,
  countWords,
} from '../../../src/renderer/src/components/history/compare/ChangedList';
import CompareView from '../../../src/renderer/src/components/history/compare/CompareView';
import type { CompareViewsHost } from '../../../src/renderer/src/components/history/compare/pairs';
import type { CompareSide } from '../../../src/renderer/src/components/history/compare/point-project';
import { setOpenPair } from '../../../src/renderer/src/components/upgrade/before-after/sides';
import type { ProjectSession } from '../../../src/renderer/src/session/project-session';
import type {
  HistoryPlatform,
  HistoryPointView,
  HistoryReadAnswer,
} from '../../../src/shared/history';

vi.mock('../../../src/renderer/src/preview/PreviewPanel', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('../../../src/renderer/src/preview/PreviewPanel')>();
  return {
    ...actual,
    PreviewPanel: (props: {
      project: Project;
      element: Element;
      terrainSession?: { target: { mcVersion: string } };
    }) => (
      <div data-testid="stub-panel" data-version={props.terrainSession?.target.mcVersion ?? ''}>
        {JSON.stringify(props.element.data)}
      </div>
    ),
  };
});

vi.mock('../../../src/renderer/src/terrain/WorldMap', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('../../../src/renderer/src/terrain/WorldMap')>();
  const handle = () => ({
    client: { dispose: () => undefined },
    files: { dispose: () => undefined },
    subscribe: () => () => undefined,
    getSnapshot: () => ({ state: null, error: null }),
    changedAt: () => null,
  });
  return {
    ...actual,
    createTerrainSession: handle,
    default: (props: { element: Element; compareWith?: { label: string; note?: string } }) => (
      <div data-testid="stub-map" data-compare={props.compareWith?.label ?? ''}>
        {JSON.stringify(props.element.data)}
      </div>
    ),
  };
});

afterEach(() => {
  cleanup();
  setOpenPair(null);
});

const encoder = new TextEncoder();
const sha = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex');

/** MSM's own made-up kinds: a block (drawn by the panel), a biome (the map), a note (no view). */
function registry(): ElementKindRegistry {
  const out = new ElementKindRegistry();
  const kind = (id: string, folder: string, previewKind?: string) =>
    ({ id, folder, ...(previewKind === undefined ? {} : { previewKind }) }) as ElementKind;
  out.register(kind('msm:block', 'msm/block'));
  out.register(kind('minecraft:worldgen/biome', 'worldgen/biome', 'worldgen_map'));
  out.register(kind('msm:made_up_note', 'msm/made_up_note'));
  return out;
}

const PROJECT = 'msm.project.json';
const BLOCK = 'content/ruby/msm/block/ruby_block.json';
const ORE = 'content/ruby/msm/block/ruby_ore.json';
const BIOME = 'content/ruby/worldgen/biome/ruby_fields.json';
const NOTE = 'content/ruby/msm/made_up_note/ideas.json';
const PICTURE = 'assets/ruby/textures/block/ruby_block.png';

const element = (kind: string, id: string, data: Record<string, unknown>): Uint8Array =>
  encoder.encode(
    stableStringify({
      data,
      formatVersion: 1,
      id,
      kind,
      meta: { createdAt: '2026-12-10T09:00:00.000Z' },
    } as never),
  );

const projectFile = (): Uint8Array =>
  encoder.encode(
    stableStringify({
      formatVersion: 1,
      name: 'Ruby Tools',
      namespaces: ['ruby'],
      plugins: [],
      settings: {},
      targets: ['mc-26.4'],
    } as never),
  );

/** A 1 by 1 PNG header with a colour byte, enough for the picture's size. */
function png(colour: number): Uint8Array {
  const bytes = new Uint8Array(40);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const view = new DataView(bytes.buffer);
  view.setUint32(16, 16);
  view.setUint32(20, 16);
  bytes[39] = colour;
  return bytes;
}

interface MadeUpPoint {
  readonly manifest: HistoryPoint;
  readonly view: HistoryPointView;
  readonly bytes: Map<string, Uint8Array>;
}

function madeUpPoint(
  sequence: number,
  label: string,
  files: Record<string, Uint8Array>,
): MadeUpPoint {
  const manifest: HistoryPoint = {
    formatVersion: 1,
    id: `p${sequence}`,
    sequence,
    createdAt: new Date(2026, 11, 10, 9 + sequence, 5).toISOString(),
    kind: 'save',
    label,
    project: {
      name: 'Ruby Tools',
      targets: ['mc-26.4'],
      namespaces: ['ruby'],
      plugins: [],
      settings: {},
    },
    files: Object.fromEntries(
      Object.entries(files).map(([path, bytes]) => [
        path,
        { sha256: sha(bytes), size: bytes.length },
      ]),
    ),
    counts: { elements: 0, kinds: {}, pictures: 0, sounds: 0, otherAssets: 0 },
  };
  return {
    manifest,
    bytes: new Map(Object.entries(files)),
    view: {
      id: manifest.id,
      sequence,
      createdAt: manifest.createdAt,
      kind: 'save',
      label,
      project: { name: 'Ruby Tools', targets: ['mc-26.4'], namespaces: ['ruby'] },
      counts: manifest.counts,
      files: Object.keys(files).length,
      bytes: 10,
    },
  };
}

/** Two points: the block and the biome changed, the ore added, the note changed, a picture. */
function pointsPair(): [MadeUpPoint, MadeUpPoint] {
  const older = madeUpPoint(1, 'History starts here', {
    [PROJECT]: projectFile(),
    [BLOCK]: element('msm:block', 'ruby:ruby_block', { hardness: 3 }),
    [BIOME]: element('minecraft:worldgen/biome', 'ruby:ruby_fields', { temperature: 0.5 }),
    [NOTE]: element('msm:made_up_note', 'ruby:ideas', { text: 'a red block\nshiny' }),
    [PICTURE]: png(1),
  });
  const newer = madeUpPoint(2, 'Ruby block changed', {
    [PROJECT]: projectFile(),
    [BLOCK]: element('msm:block', 'ruby:ruby_block', { hardness: 5 }),
    [ORE]: element('msm:block', 'ruby:ruby_ore', { hardness: 2 }),
    [BIOME]: element('minecraft:worldgen/biome', 'ruby:ruby_fields', { temperature: 0.9 }),
    [NOTE]: element('msm:made_up_note', 'ruby:ideas', { text: 'a red block\nvery shiny' }),
    [PICTURE]: png(2),
  });
  return [older, newer];
}

function stubHistory(points: readonly MadeUpPoint[]) {
  const read = vi.fn(
    async ({ id, paths }: { id: string; paths?: string[] }): Promise<HistoryReadAnswer> => {
      const found = points.find((p) => p.manifest.id === id);
      if (found === undefined) {
        return { ok: false, code: 'not-found', message: 'That point is no longer in the history.' };
      }
      const wanted = paths ?? [...found.bytes.keys()];
      return {
        ok: true,
        point: found.manifest,
        files: wanted.flatMap((path) => {
          const bytes = found.bytes.get(path);
          return bytes === undefined ? [] : [{ path, bytes }];
        }),
      };
    },
  );
  return { read } as unknown as HistoryPlatform & { read: typeof read };
}

const host: CompareViewsHost = {
  minecraftStatus: async () => ({ cache: null }),
  readVanillaAsset: async () => null,
  onSetup: () => undefined,
  projectRoot: null,
  webgl: false,
};

function sessionOf(kinds: ElementKindRegistry, project: Project | null = null): ProjectSession {
  return {
    registry: kinds,
    snapshot: { project, root: null },
    readAsset: async () => png(9),
  } as unknown as ProjectSession;
}

function renderCompare(
  sides: [CompareSide, CompareSide],
  history: HistoryPlatform,
  session: ProjectSession,
) {
  render(<CompareView session={session} history={history} sides={sides} host={host} />);
}

const pointSide = (p: MadeUpPoint): CompareSide => ({ type: 'point', point: p.view });

/** Opens the entry whose words include `name`. */
async function open(name: string): Promise<HTMLElement> {
  const entry = (await screen.findAllByTestId('history-compare-thing')).find((row) =>
    row.textContent?.includes(name),
  ) as HTMLElement;
  fireEvent.click(within(entry).getAllByRole('button')[0] as HTMLElement);
  return entry;
}

describe('compare', () => {
  beforeAll(async () => {
    await import('../../../src/renderer/src/components/upgrade/before-after/WorldgenPair');
  }, 60_000);

  it('lists what changed between two made-up points, grouped and counted in words', async () => {
    const kinds = registry();
    const [older, newer] = pointsPair();
    // Given newest first, the older side is still drawn first.
    renderCompare(
      [pointSide(newer), pointSide(older)],
      stubHistory([older, newer]),
      sessionOf(kinds),
    );
    const view = await screen.findByTestId('history-compare');
    await screen.findByTestId('history-compare-list');
    expect(view.dataset.before).toBe('p1');
    expect(view.dataset.after).toBe('p2');
    expect(screen.getByTestId('history-compare-counts').textContent).toBe(
      '4 things: 3 changed and 1 added; 1 picture or sound',
    );
    const groups = screen.getAllByTestId('history-compare-group');
    expect(groups.at(-1)?.dataset.group).toBe('files');
    const words = screen.getByTestId('history-compare-list').textContent ?? '';
    expect(words).toContain('Ruby block');
    expect(words).toContain('Ruby ore');
    expect(words).toContain('Ruby block picture');
    // Words, never ids or hashes.
    expect(words).not.toMatch(/ruby:|[0-9a-f]{16}/);
    const added = screen
      .getAllByTestId('history-compare-thing')
      .filter((row) => row.dataset.change === 'added');
    expect(added.map((row) => row.textContent)).toEqual(['AddedRuby ore']);
  });

  it('groups and counts by the element list (pure)', () => {
    const groups = changedGroups({
      elements: {
        added: [],
        removed: [{ path: ORE, id: 'ruby:ruby_ore', kind: 'msm:block', folder: 'msm/block' }],
        changed: [],
        renamed: [],
      },
      assets: { added: [], removed: [], changed: [] },
      namespaces: { added: [], removed: [] },
      settings: { added: [], removed: [], changed: [] },
      empty: false,
    });
    expect(groups.map((group) => group.entries.map((entry) => entry.change))).toEqual([
      ['removed'],
    ]);
    expect(countWords(groups)).toBe('1 thing: 1 removed');
  });

  it("draws a block's pair from each side's project", async () => {
    const kinds = registry();
    const [older, newer] = pointsPair();
    renderCompare(
      [pointSide(older), pointSide(newer)],
      stubHistory([older, newer]),
      sessionOf(kinds),
    );
    await open('Ruby block');
    const pair = await screen.findByTestId('history-compare-pair');
    expect(pair.dataset.view).toBe('panel');
    const panels = await within(pair).findAllByTestId('stub-panel');
    expect(panels.map((panel) => panel.textContent)).toEqual(['{"hardness":3}', '{"hardness":5}']);
    expect(panels[0]?.dataset.version).toBe('26.4');
    expect(within(pair).getByTestId('upgrade-pair-before').textContent).toContain(
      'History starts here',
    );
  });

  it("draws a biome through the world pair's host stub, the older point in the compare's place", async () => {
    const kinds = registry();
    const [older, newer] = pointsPair();
    renderCompare(
      [pointSide(older), pointSide(newer)],
      stubHistory([older, newer]),
      sessionOf(kinds),
    );
    await open('Ruby fields');
    const map = await screen.findByTestId('stub-map');
    expect(map.textContent).toBe('{"temperature":0.9}');
    expect(map.dataset.compare).toContain('History starts here');
    expect(screen.getByTestId('history-compare-pair').dataset.view).toBe('worldgen');
  });

  it('draws a picture on each side, read only when its pair opens', async () => {
    const kinds = registry();
    const [older, newer] = pointsPair();
    const history = stubHistory([older, newer]);
    renderCompare([pointSide(older), pointSide(newer)], history, sessionOf(kinds));
    await screen.findByTestId('history-compare-list');
    const asked = (): string[] =>
      history.read.mock.calls.flatMap(([request]) => request.paths ?? []);
    expect(asked()).not.toContain(PICTURE);
    await open('Ruby block picture');
    const pair = await screen.findByTestId('history-compare-pair');
    expect(pair.dataset.view).toBe('picture');
    await within(pair).findByTestId('history-compare-picture-before');
    expect(within(pair).getByTestId('history-compare-picture-after')).toBeTruthy();
    expect(asked()).toContain(PICTURE);
  });

  it('shows the text difference of the file for a kind without a view', async () => {
    const kinds = registry();
    const [older, newer] = pointsPair();
    renderCompare(
      [pointSide(older), pointSide(newer)],
      stubHistory([older, newer]),
      sessionOf(kinds),
    );
    await open('Ideas');
    const pair = await screen.findByTestId('history-compare-pair');
    expect(pair.dataset.view).toBe('none');
    const text = await within(pair).findByTestId('history-compare-text');
    const lines = [...text.querySelectorAll('[data-line]')].map(
      (line) => `${(line as HTMLElement).dataset.line} ${line.textContent}`,
    );
    expect(lines.some((line) => line.startsWith('removed') && line.includes('shiny'))).toBe(true);
    expect(lines.some((line) => line.startsWith('added') && line.includes('very shiny'))).toBe(
      true,
    );
  });

  it('keeps one pair open at a time', async () => {
    const kinds = registry();
    const [older, newer] = pointsPair();
    renderCompare(
      [pointSide(older), pointSide(newer)],
      stubHistory([older, newer]),
      sessionOf(kinds),
    );
    await open('Ruby block');
    await screen.findByTestId('history-compare-pair');
    await open('Ideas');
    await screen.findByTestId('history-compare-text');
    await waitFor(() => expect(screen.getAllByTestId('history-compare-pair')).toHaveLength(1));
    expect(screen.queryByTestId('stub-panel')).toBeNull();
  });

  it('compares a point with the mod now, loaded from the session in memory', async () => {
    const kinds = registry();
    const [older, newer] = pointsPair();
    // The mod now is the newer point's files, with the picture read from disk as it is.
    const loaded = await projectOfPointFiles(
      new Map([...newer.bytes].filter(([path]) => !path.startsWith('assets/'))),
      kinds,
    );
    const project: Project = {
      ...loaded.project,
      namespaces: loaded.project.namespaces.map((namespace) => ({
        ...namespace,
        assets: [{ path: 'textures/block/ruby_block.png', mediaType: 'image/png' }],
      })),
    };
    renderCompare(
      [{ type: 'now' }, pointSide(older)],
      stubHistory([older]),
      sessionOf(kinds, project),
    );
    const view = await screen.findByTestId('history-compare');
    await screen.findByTestId('history-compare-list');
    expect(view.dataset.after).toBe('now');
    expect(screen.getByTestId('history-compare-counts').textContent).toBe(
      '4 things: 3 changed and 1 added; 1 picture or sound',
    );
    expect(view.textContent).toContain('to Your mod now.');
  });

  it('says so when a point cannot be read', async () => {
    const kinds = registry();
    const [older, newer] = pointsPair();
    renderCompare([pointSide(older), pointSide(newer)], stubHistory([older]), sessionOf(kinds));
    expect((await screen.findByTestId('history-compare-failed')).textContent).toBe(
      'That point is no longer in the history.',
    );
  });

  it('adds Compare with now and Compare with… to the timeline, in their slots', () => {
    const compare = HISTORY_ACTIONS.filter((action) => action.id.startsWith('compare-'));
    expect(compare.map((action) => [action.id, action.order, action.title])).toEqual([
      ['compare-now', 10, 'Compare with now'],
      ['compare-with', 11, 'Compare with…'],
    ]);
    const [older, newer] = pointsPair();
    const timeline = {
      session: sessionOf(registry(), {} as Project),
      history: stubHistory([]),
      points: [newer.view, older.view],
      close: () => undefined,
    };
    expect(compare.map((action) => action.shows(older.view, timeline))).toEqual([true, true]);
    const alone = { ...timeline, points: [older.view] };
    expect(compare.map((action) => action.shows(older.view, alone))).toEqual([true, false]);
    const noMod = { ...timeline, session: sessionOf(registry(), null) };
    expect(compare.map((action) => action.shows(older.view, noMod))).toEqual([false, false]);
  });
});
