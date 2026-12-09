/**
 * A project building's mesh in block colours (ADR 0145 A8; B1128), shared by the Building Studio
 * and the preview panel's live view, so one walk through main's `copyBuilding:mesh` serves both.
 *
 * - One session for every building view of the window (one worker in main, B1123b), forgotten a
 *   minute after the last view closes.
 * - A building's pieces go to main by key ({@link pieceKey}): the contents of a piece are sent
 *   once (when main answers `missing`), and only again after the piece changes.
 * - An edit of a piece re-meshes that piece and its neighbours (`only`); a change of the
 *   building's size or pieces walks the whole building, the old picture kept until the first new
 *   piece arrives. Walks of one building run one after the other, so the view always ends on the
 *   project's latest pieces.
 *
 * @packageDocumentation
 */

import type { BuildingData } from '@msm/buildings';
import type { Project } from '@msm/plugin-api';
import { useEffect, useMemo, useSyncExternalStore } from 'react';
import type {
  CopyBuildingMeshRequest,
  CopyBuildingPlatform,
} from '../../../../../shared/copy-building';
import { CopyClient, newSessionId, sentencesOf } from '../../../copybuilding/client';
import { MeshSet } from '../../../copybuilding/view/mesh-set';
import {
  changedPlaces,
  elementsById,
  meshSubject,
  type PieceRef,
  pieceBytes,
  piecesOf,
  projectContext,
} from './model';

/** What a view of one building shows. */
export interface BuildingMeshState {
  set: MeshSet;
  /** The pieces the project holds, in the building's order. */
  pieces: PieceRef[];
  progress: { done: number; total: number } | null;
  coloured: boolean;
  /** Main's refusal, in plain sentences. */
  refused: string[];
  /** Bumped by every change, for React. */
  version: number;
}

interface Entry {
  state: BuildingMeshState;
  listeners: Set<() => void>;
  what: CopyBuildingMeshRequest['what'] | null;
  last: PieceRef[] | null;
  lastKey: string;
  pending: Set<number> | 'all';
  running: boolean;
}

/** How long the session outlives the last view. */
const FORGET_MS = 60_000;

let client: CopyClient | null = null;
let clientTarget = '';
let contextKey = '';
let users = 0;
let forget: ReturnType<typeof setTimeout> | undefined;
const entries = new Map<string, Entry>();

/** The window's Copy a building service, or `undefined` where there is none (tests, previews). */
export function windowPlatform(): CopyBuildingPlatform | undefined {
  return (globalThis as { msm?: { copyBuilding?: CopyBuildingPlatform } }).msm?.copyBuilding;
}

function clientFor(platform: CopyBuildingPlatform, targetId: string): CopyClient {
  if (client === null || client.platform !== platform || clientTarget !== targetId) {
    if (client !== null) void client.cancel(true).catch(() => {});
    client = new CopyClient(platform, targetId, undefined, newSessionId('building'));
    clientTarget = targetId;
    contextKey = '';
    entries.clear();
  }
  return client;
}

function changed(entry: Entry): void {
  entry.state = { ...entry.state, version: entry.state.version + 1 };
  for (const listener of entry.listeners) listener();
}

/** Walks what is pending, then again while edits came in meanwhile. */
async function walk(entry: Entry, copy: CopyClient): Promise<void> {
  if (entry.running || entry.what === null) return;
  const pending = entry.pending;
  if (pending !== 'all' && pending.size === 0) return;
  entry.running = true;
  entry.pending = new Set();
  const { set } = entry.state;
  const what = entry.what;
  const byKey = new Map(entry.state.pieces.map((piece) => [piece.key, piece]));
  const whole = pending === 'all';
  if (whole) set.round();
  let done = 0;
  try {
    if (what.type === 'pieces' && what.pieces.length === 0) {
      set.clear();
    } else {
      await copy.meshAll(
        what,
        (part) => {
          for (const piece of part.pieces) set.put(piece);
          done += part.pieces.length;
          set.size = part.size;
          if (whole) set.expected = part.total.pieces;
          entry.state.coloured = part.coloured;
          entry.state.progress = whole ? { done, total: part.total.pieces } : null;
          changed(entry);
        },
        {
          ...(whole ? {} : { only: [...pending] }),
          pieceData: (key) => {
            const piece = byKey.get(key);
            return piece === undefined ? undefined : pieceBytes(piece);
          },
        },
      );
      if (whole && done === 0) set.clear();
    }
    entry.state.refused = [];
  } catch (error) {
    entry.state.refused = sentencesOf(error);
    // What this walk did not draw is drawn by the next one.
    entry.pending = 'all';
  } finally {
    entry.running = false;
    changed(entry);
  }
  if (entry.state.refused.length === 0) await walk(entry, copy);
}

/** Brings a building's entry up to the project's pieces and starts a walk when they changed. */
function update(entry: Entry, copy: CopyClient, project: Project, building: BuildingData): void {
  const context = projectContext(project);
  const key = JSON.stringify(context);
  if (key !== contextKey) {
    contextKey = key;
    copy.setContext(context);
  }
  const pieces = piecesOf(building, elementsById(project));
  const stamp = `${building.size}|${pieces.map((piece) => `${piece.key}@${piece.offset}`).join(';')}`;
  if (stamp === entry.lastKey) return;
  const places = changedPlaces(entry.last, pieces);
  const before = new Set(entry.last?.map((piece) => piece.key));
  entry.last = pieces;
  entry.lastKey = stamp;
  entry.what = meshSubject(building, pieces);
  // An edit sends the edited pieces' contents with its first call: main would only answer
  // `missing` for them (a round trip of about half a second on the town, B1128).
  if (places !== null && entry.what.type === 'pieces') {
    const fresh = new Map(
      pieces.filter((piece) => !before.has(piece.key)).map((piece) => [piece.key, piece]),
    );
    entry.what = {
      ...entry.what,
      pieces: entry.what.pieces.map((one) => {
        const piece = fresh.get(one.key);
        const data = piece === undefined ? undefined : pieceBytes(piece);
        return data === undefined ? one : { ...one, data };
      }),
    };
  }
  entry.state.pieces = pieces;
  if (places === null || entry.pending === 'all') entry.pending = 'all';
  else for (const place of places) entry.pending.add(place);
  changed(entry);
  void walk(entry, copy);
}

function entryOf(targetId: string, id: string): Entry {
  const key = `${targetId}|${id}`;
  let entry = entries.get(key);
  if (entry === undefined) {
    entry = {
      state: {
        set: new MeshSet(),
        pieces: [],
        progress: null,
        coloured: true,
        refused: [],
        version: 0,
      },
      listeners: new Set(),
      what: null,
      last: null,
      lastKey: '',
      pending: 'all',
      running: false,
    };
    entries.set(key, entry);
  }
  return entry;
}

/**
 * The mesh of a project building, following the project; `null` where the window has no Copy a
 * building service.
 */
export function useBuildingMesh(
  targetId: string,
  id: string,
  project: Project,
  building: BuildingData | null,
  platform: CopyBuildingPlatform | undefined = windowPlatform(),
): BuildingMeshState | null {
  const copy = useMemo(
    () => (platform === undefined ? null : clientFor(platform, targetId)),
    [platform, targetId],
  );
  const entry = useMemo(() => (copy === null ? null : entryOf(targetId, id)), [copy, targetId, id]);
  useEffect(() => {
    if (copy === null) return;
    users += 1;
    clearTimeout(forget);
    return () => {
      users -= 1;
      if (users > 0) return;
      forget = setTimeout(() => {
        if (users > 0 || client !== copy) return;
        void copy.cancel(true).catch(() => {});
        client = null;
        entries.clear();
      }, FORGET_MS);
    };
  }, [copy]);
  useEffect(() => {
    if (entry !== null && copy !== null && building !== null)
      update(entry, copy, project, building);
  }, [entry, copy, project, building]);
  return useSyncExternalStore(
    (listener) => {
      entry?.listeners.add(listener);
      return () => entry?.listeners.delete(listener);
    },
    () => entry?.state ?? null,
  );
}
