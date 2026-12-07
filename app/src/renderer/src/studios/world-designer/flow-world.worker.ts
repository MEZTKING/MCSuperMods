/**
 * The recogniser's worker (ADR 0139 D8; B925 part 2): finds the worlds the old Make a world flows
 * wrote (`recogniseWorlds` of the library) off the main thread, so the recogniser is never in the
 * first paint. The fast path (a parse and one lowering per World Type) runs first; the lazy table
 * (`worldFlowTable`, every answer of the five flows lowered once, about a second) is built only
 * when a World Type the fast path did not find is in play, once per target, and kept. The lowering
 * is the `msm:world_design` kind's registered `lower()` (`lowerWorldDesign`; the kind registers
 * it as is, which `flow-world.test.tsx` checks). A Vite module worker in its own chunk, made by
 * `flow-world-client.ts`; tests call {@link recogniseFlowWorlds}.
 *
 * B1038 (ADR 0139 D22): the same worker answers the nearest preset's requests for a World Type
 * the recogniser does not match ({@link answerNearest}): step 1, the candidates lowered, and the
 * scores of their coarse maps against the old world's.
 *
 * @packageDocumentation
 */

import type { Element, Json, JsonObject, TargetFacts } from '@msm/plugin-api';
import {
  biomeShares,
  type CoarseMap,
  mapAgreement,
  type NearestCandidate,
  type NearestRead,
  type NearestReading,
  nearestBySettings,
  nearestCandidates,
  nearestChanges,
  oldWorldFiles,
  readWorldType,
  recogniseWorlds,
  type WorldElement,
  type WorldFlowTable,
  type WorldRecognition,
  worldFlowTable,
} from '@msm/plugin-library/world-recognise';
import { lowerWorldDesign } from '@msm/plugin-worldgen';

/** A request: the project's world elements, the target's facts as plain data, the open element. */
export interface FlowWorldRequest {
  readonly elements: readonly WorldElement[];
  readonly target: TargetFacts;
  /** The open element: the table is built only for a World Type it belongs to. */
  readonly open?: { readonly id: string; readonly kind: string } | undefined;
}

/**
 * The nearest preset's requests (ADR 0139 D22; B1038), in the order the app asks them:
 *
 * - `read`: step 1 (`readWorldType`), with the old world's files for the engine;
 * - `candidates`: each preset with what step 1 read laid over it, lowered to the engine's files
 *   (the shares of a `multi_noise` world's biomes from the old world's coarse maps, when drawn),
 *   and the pick from step 1 alone;
 * - `score`: each candidate's maps against the old world's, at the same seeds; the nearest with
 *   its share kept and what changes.
 *
 * The engine samples in the terrain worker (one world a worker, `terrain/worker.ts`), so this
 * worker never carries a second copy of it; the maps it scores come here as the engine gave them.
 */
export type NearestRequest =
  | {
      readonly op: 'read';
      readonly elements: readonly WorldElement[];
      readonly presetId: string;
      readonly target: TargetFacts;
      /** The engine's folders (the target's data folders and `dimension`). */
      readonly folders: readonly string[];
    }
  | {
      readonly op: 'candidates';
      readonly reading: NearestReading;
      readonly target: TargetFacts;
      readonly folders: readonly string[];
      /** The old world's coarse maps, one a seed; absent when it could not be drawn. */
      readonly oldMaps?: readonly SampledMap[];
    }
  | {
      readonly op: 'score';
      readonly reading: NearestReading;
      readonly target: TargetFacts;
      readonly candidates: readonly NearestCandidate[];
      readonly oldMaps: readonly SampledMap[];
      /** Each candidate's maps, one a seed, in the candidates' order. */
      readonly candidateMaps: readonly (readonly SampledMap[])[];
    };

/** A coarse map as the engine gave it: biome indices into a palette, and surface heights. */
export interface SampledMap {
  readonly palette: readonly string[];
  readonly cells: ArrayLike<number>;
  readonly heights: ArrayLike<number>;
}

/** The engine's map of folder to id to JSON. */
export type NearestFiles = Readonly<Record<string, Readonly<Record<string, Json>>>>;

/** A candidate with its lowered files (the engine's folders only). */
export interface LoweredCandidate extends NearestCandidate {
  readonly files: NearestFiles;
}

/** What each nearest request answers. */
export type NearestAnswer =
  | {
      readonly op: 'read';
      readonly read: NearestRead;
      /** The old world's files for the engine (empty when it is not offered). */
      readonly files: NearestFiles;
    }
  | {
      readonly op: 'candidates';
      readonly candidates: readonly LoweredCandidate[];
      /** The pick from step 1 alone (the preset's value). */
      readonly bySettings: string;
      /** The shares the biome lists took (per cent by biome), when the old maps were given. */
      readonly shares: Readonly<Record<string, number>> | null;
    }
  | {
      readonly op: 'score';
      /** Each candidate's share of the map kept, 0 to 1, in the candidates' order. */
      readonly scores: readonly number[];
      /** The nearest (the first of the best). */
      readonly nearest: number;
      /** What opening it changes, in plain words. */
      readonly changes: readonly string[];
    };

/** The answer of a request. */
export type FlowWorldAnswer =
  | { readonly id: number; readonly worlds: WorldRecognition[] }
  | { readonly id: number; readonly nearest: NearestAnswer }
  | { readonly id: number; readonly error: string };

const WORLD_PRESET_KIND = 'minecraft:worldgen/world_preset';

/** The lowering: the design kind's registered `lower()`. */
export const designLowering = (design: Element, target: TargetFacts) =>
  lowerWorldDesign(design, target);

const tables = new Map<string, Promise<WorldFlowTable>>();

/** The lazy table of a target, built once. */
function tableOf(target: TargetFacts): Promise<WorldFlowTable> {
  let table = tables.get(target.id);
  if (table === undefined) {
    table = worldFlowTable(target, designLowering);
    tables.set(target.id, table);
    table.catch(() => tables.delete(target.id));
  }
  return table;
}

/** Whether `open` belongs to the World Type `presetId` (its own folder, or a dimension type). */
function touches(open: { id: string; kind: string }, presetId: string): boolean {
  return (
    open.id === presetId ||
    open.id.startsWith(`${presetId}/`) ||
    open.kind === 'minecraft:dimension_type'
  );
}

/** The worlds of the request's elements that one of the old flows wrote, byte for byte. */
export async function recogniseFlowWorlds(request: FlowWorldRequest): Promise<WorldRecognition[]> {
  const { elements, target, open } = request;
  if (target.worldgen.designer === undefined) return [];
  const found = await recogniseWorlds(elements, target, designLowering, { table: false });
  const known = new Set(found.map((entry) => entry.presetId));
  const missing = elements.some(
    (entry) =>
      entry.kind === WORLD_PRESET_KIND &&
      !known.has(entry.id) &&
      (open === undefined || touches(open, entry.id)),
  );
  if (!missing) return found;
  return recogniseWorlds(elements, target, designLowering, { prebuilt: await tableOf(target) });
}

/** A sampled map as the scoring reads it (a biome id and a height a cell). */
function coarseOf(map: SampledMap): CoarseMap {
  const biomes: string[] = [];
  for (let i = 0; i < map.cells.length; i += 1) {
    biomes.push(map.palette[map.cells[i] as number] ?? '');
  }
  return { biomes, heights: map.heights };
}

/** The design element a candidate is lowered as (its id the World Type's). */
function candidateElement(presetId: string, design: JsonObject): Element {
  return {
    formatVersion: 1,
    id: presetId as Element['id'],
    kind: 'msm:world_design',
    data: design,
    meta: { createdAt: '2026-12-07T00:00:00.000Z' },
  };
}

/** A design's lowered JSON files as the engine's map (others, as its lang file, left out). */
function filesOfDesign(
  presetId: string,
  design: JsonObject,
  target: TargetFacts,
  folders: readonly string[],
): NearestFiles {
  const out: Record<string, Record<string, Json>> = {};
  for (const file of lowerWorldDesign(candidateElement(presetId, design), target)) {
    if (file.contents instanceof Uint8Array) continue;
    const match = /^data\/([^/]+)\/(.+)\.json$/.exec(file.path);
    if (match === null) continue;
    const [, namespace, rest] = match as unknown as [string, string, string];
    let best: string | null = null;
    for (const folder of folders) {
      if (rest.startsWith(`${folder}/`) && (best === null || folder.length > best.length)) {
        best = folder;
      }
    }
    if (best === null) continue;
    out[best] ??= {};
    (out[best] as Record<string, Json>)[`${namespace}:${rest.slice(best.length + 1)}`] =
      file.contents as Json;
  }
  return out;
}

/**
 * One nearest request (see {@link NearestRequest}); the worker's handler and the tests call it.
 * A candidate the lowering refuses is left out.
 */
export function answerNearest(request: NearestRequest): NearestAnswer {
  switch (request.op) {
    case 'read': {
      const read = readWorldType(request.elements, request.presetId, request.target);
      return {
        op: 'read',
        read,
        files: read.ok ? oldWorldFiles(request.elements, request.folders) : {},
      };
    }
    case 'candidates': {
      const shares =
        request.oldMaps === undefined || request.reading.biomes.kind !== 'points'
          ? null
          : biomeShares(request.oldMaps.map(coarseOf));
      const candidates: LoweredCandidate[] = [];
      for (const candidate of nearestCandidates(request.reading, request.target, shares)) {
        try {
          const files = filesOfDesign(
            request.reading.presetId,
            candidate.design,
            request.target,
            request.folders,
          );
          candidates.push({ ...candidate, files });
        } catch {
          // A design this target cannot lower is not a candidate.
        }
      }
      const bySettings =
        candidates.length === 0 ? 'blank' : nearestBySettings(request.reading, candidates).preset;
      return { op: 'candidates', candidates, bySettings, shares };
    }
    case 'score': {
      const old = request.oldMaps.map(coarseOf);
      const scores = request.candidateMaps.map((maps) => {
        if (maps.length === 0 || maps.length !== old.length) return 0;
        let sum = 0;
        maps.forEach((map, at) => {
          sum += mapAgreement(old[at] as CoarseMap, coarseOf(map));
        });
        return sum / maps.length;
      });
      let nearest = 0;
      scores.forEach((score, at) => {
        if (score > (scores[nearest] ?? -1)) nearest = at;
      });
      const chosen = request.candidates[nearest];
      return {
        op: 'score',
        scores,
        nearest,
        changes:
          chosen === undefined ? [] : nearestChanges(request.reading, chosen, request.target),
      };
    }
  }
}

interface WorkerScope {
  postMessage(message: FlowWorldAnswer): void;
  onmessage:
    | ((event: { data: (FlowWorldRequest | NearestRequest) & { id: number } }) => void)
    | null;
}

// Wired only inside a worker.
if (typeof (globalThis as { WorkerGlobalScope?: unknown }).WorkerGlobalScope !== 'undefined') {
  const scope = globalThis as unknown as WorkerScope;
  const failed = (id: number) => (error: unknown) =>
    scope.postMessage({ id, error: error instanceof Error ? error.message : String(error) });
  scope.onmessage = (event) => {
    const { id, ...request } = event.data;
    if ('op' in request) {
      try {
        scope.postMessage({ id, nearest: answerNearest(request) });
      } catch (error) {
        failed(id)(error);
      }
      return;
    }
    recogniseFlowWorlds(request).then((worlds) => scope.postMessage({ id, worlds }), failed(id));
  };
}
