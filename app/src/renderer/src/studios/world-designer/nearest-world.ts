/**
 * **Open in the World designer (nearest)** (ADR 0139 D22; B1038, reserve B935): the search for
 * the nearest preset of a World Type the Make a world flows did not write. Loaded only with the
 * card (`NearestWorldCard.tsx`), so none of it is in the first paint.
 *
 * Every step but the engine's runs in the recogniser's worker (`flow-world.worker.ts`
 * `answerNearest`, through `flow-world-client.ts` `askNearest`); the engine samples in a terrain
 * worker of its own (`terrain/worker.ts`, one world a worker), so neither the reading, the
 * lowering, the engine nor the scoring runs on the main thread, and the recogniser's worker
 * carries no second copy of the engine. This module only passes the answers on:
 *
 * 1. `read`: step 1, or why the World Type is not offered;
 * 2. the old world's coarse map at {@link NEAREST_SEEDS} (the D14 coarse pass: biomes and the
 *    surface every {@link NEAREST_STEP} blocks over {@link NEAREST_REGION}), when Minecraft's files
 *    are there;
 * 3. `candidates`: the presets with step 1 laid over them, lowered (a `multi_noise` world's biome
 *    shares from the old map);
 * 4. each candidate's map at the same seeds, then `score`: the nearest, its share kept and what
 *    changes.
 *
 * Without Minecraft's files the maps are drawn over MCSuperMods' stand-ins for the seven ids a
 * design of its own names (`terrain/stand-ins.ts`, as the designer's map, ADR 0139 D3); a world
 * that names anything else of Minecraft's (a world on vanilla's settings) cannot be drawn, so the
 * nearest is picked from step 1 alone and the result says so (`drawn: false`, D22).
 *
 * @packageDocumentation
 */

import type { Json, Project } from '@msm/core';
import type { Target } from '@msm/plugin-api';
import type {
  NearestElementRef,
  NearestReading,
  NearestRefusal,
  WorldElement,
  WorldRecognition,
} from '@msm/plugin-library/world-recognise';
import {
  type MapRegion,
  type PaletteGrid,
  TerrainClient,
  type TerrainFacts,
  type WorldgenFileMap,
} from '../../terrain/client';
import { factsOf } from '../../terrain/files';
import { standInFiles } from '../../terrain/stand-ins';
import { type DesignerVanilla, designFolders } from './design-files';
import type { LoweredCandidate, SampledMap } from './flow-world.worker';
import { askNearest } from './flow-world-client';

/** The seeds the maps are compared at (D22: three). */
export const NEAREST_SEEDS: readonly string[] = ['12345', '271828', '-4096'];

/** The coarse grid's step in blocks (the designer's coarse Height step while dragging, D14). */
export const NEAREST_STEP = 32;

/** The area compared: 1,024 blocks square around the middle (a 32 by 32 grid). */
export const NEAREST_REGION: MapRegion = {
  x0: -512,
  z0: -512,
  width: 1024,
  depth: 1024,
  step: NEAREST_STEP,
};

/** The overworld, the stem compared (L14: a Nether or End of its own is not offered). */
const OVERWORLD = 'minecraft:overworld';

/** The kinds the search reads: every world generation kind, tags, dimensions and names. */
function readsKind(kind: string): boolean {
  return (
    kind.startsWith('minecraft:worldgen/') ||
    kind.startsWith('minecraft:tag/worldgen/') ||
    kind === 'minecraft:tag/block' ||
    kind === 'minecraft:dimension_type' ||
    kind === 'minecraft:dimension' ||
    kind === 'minecraft:lang'
  );
}

/** The project's elements the search reads (only those are sent to the worker). */
export function nearestElementsOf(project: Project): WorldElement[] {
  return project.namespaces.flatMap((namespace) =>
    namespace.elements
      .filter((element) => readsKind(element.kind))
      .map((element) => ({ id: element.id, kind: element.kind, data: element.data })),
  );
}

/** A world for the engine: its files over vanilla's, the World Type to draw and a seed. */
export interface NearestWorld {
  readonly project: WorldgenFileMap;
  readonly vanilla: WorldgenFileMap | null;
  readonly vanillaKey: string | null;
  readonly presetId: string;
  readonly facts: TerrainFacts;
}

/** A world names files that are not there (Minecraft's own, without the folder). */
export class MissingFilesError extends Error {
  readonly files: readonly string[];
  constructor(files: readonly string[]) {
    super(`it names files that are not here: ${[...new Set(files)].slice(0, 3).join(', ')}`);
    this.files = files;
  }
}

/** Samples one world's coarse map at a seed (the engine, in its worker); rejects with
 * {@link MissingFilesError} when the world names a file that is not there. */
export interface NearestSampler {
  map(world: NearestWorld, seed: string): Promise<SampledMap>;
  /** Stops the sampler's worker. */
  dispose?(): void;
}

/** The default sampler: a terrain worker of its own, coarse biomes and surface heights. */
export function terrainSampler(client: TerrainClient = new TerrainClient()): NearestSampler {
  let next = 0;
  return {
    async map(world, seed) {
      next += 1;
      const filesHash = `nearest-${next}`;
      const summary = await client.setWorld(
        {
          files: { vanilla: world.vanilla, project: world.project },
          source: { preset: world.presetId, dimension: OVERWORLD },
          seed,
          facts: world.facts,
        },
        filesHash,
        world.vanillaKey,
      );
      const missing = summary.unsupported.filter((part) => part.kind === 'file');
      if (missing.length > 0) {
        throw new MissingFilesError(missing.map((part) => part.type));
      }
      const biomes = await client.sample('nearest-biomes', {
        type: 'biomes',
        region: NEAREST_REGION,
        once: true,
      });
      const heights = await client.sample('nearest-heights', {
        type: 'heights',
        region: NEAREST_REGION,
        fn: 'surface',
        once: true,
      });
      if (biomes === null || heights === null) throw new Error('the map was not drawn');
      const grid = biomes.data as PaletteGrid;
      return { palette: grid.palette, cells: grid.cells, heights: heights.data as Int16Array };
    },
    dispose: () => client.dispose(),
  };
}

/** One candidate with its share of the map kept (`null` when not drawn). */
export interface ScoredCandidate extends LoweredCandidate {
  readonly share: number | null;
}

let defaultSampler: (() => NearestSampler) | null = null;

/** Replaces the default engine (tests run it in their own thread); `null` puts the worker back. */
export function setNearestSampler(make: (() => NearestSampler) | null): void {
  defaultSampler = make;
}

/** What {@link findNearestWorld} found. */
export type NearestResult =
  | { readonly ok: false; readonly refusal: NearestRefusal }
  | {
      readonly ok: true;
      readonly reading: NearestReading;
      readonly replaces: readonly NearestElementRef[];
      readonly shared: WorldRecognition['shared'];
      /** The old world's files for the engine (the card's left map). */
      readonly oldFiles: WorldgenFileMap;
      readonly candidates: readonly ScoredCandidate[];
      /** The nearest candidate's index. */
      readonly nearest: number;
      /** Its share of the map kept, 0 to 1; `null` when picked from step 1 alone. */
      readonly share: number | null;
      /** What changes, in plain words. */
      readonly changes: readonly string[];
      /** False when the maps were not compared (no Minecraft folder, or the old world failed). */
      readonly drawn: boolean;
      /** Why the maps were not compared, when {@link drawn} is false. */
      readonly why: string | null;
    };

/** What {@link findNearestWorld} needs. */
export interface FindNearestInput {
  readonly project: Project;
  readonly presetId: string;
  readonly target: Target;
  /** Vanilla's files (`design-files.ts` `designerVanilla`). */
  readonly vanilla: DesignerVanilla;
  /** The engine (default: {@link terrainSampler}, disposed afterwards). */
  readonly sampler?: NearestSampler;
}

/** Whether a sampled map has any cell (an empty answer is no map). */
const hasCells = (map: SampledMap) => map.cells.length > 0;

/**
 * Finds the nearest preset of the World Type `presetId` (see the module comment). Rejects only
 * when the worker cannot answer; a World Type not offered gives `ok: false` with the sentence.
 */
export async function findNearestWorld(input: FindNearestInput): Promise<NearestResult> {
  const facts = factsOf(input.target);
  const folders = designFolders(facts);
  const read = await askNearest({
    op: 'read',
    elements: nearestElementsOf(input.project),
    presetId: input.presetId,
    target: input.target,
    folders,
  });
  if (!read.read.ok) return { ok: false, refusal: read.read.refusal };
  const { reading, replaces, shared } = read.read;
  const oldFiles = read.files as WorldgenFileMap;

  // Vanilla's files, or MCSuperMods' stand-ins for the seven ids without them (ADR 0139 D3).
  const standIns = input.vanilla.files === null ? standInFiles(input.target) : null;
  const vanilla = input.vanilla.files ?? standIns;
  const vanillaKey =
    input.vanilla.files === null ? `nearest-stand-ins:${input.target.id}` : input.vanilla.key;
  const own = input.sampler === undefined;
  const sampler = input.sampler ?? defaultSampler?.() ?? terrainSampler();
  let why: string | null = null;
  try {
    let oldMaps: SampledMap[] | null = [];
    try {
      for (const seed of NEAREST_SEEDS) {
        oldMaps.push(
          await sampler.map(
            { project: oldFiles, vanilla, vanillaKey, presetId: input.presetId, facts },
            seed,
          ),
        );
      }
      if (!oldMaps.every(hasCells)) throw new Error('the map was empty');
    } catch (error) {
      oldMaps = null;
      why =
        error instanceof MissingFilesError && input.vanilla.files === null
          ? 'Your world uses Minecraft’s own land files, which need your Minecraft folder to be drawn, so the nearest preset was picked from its settings alone.'
          : `Your world could not be drawn (${error instanceof Error ? error.message : String(error)}), so the nearest preset was picked from its settings alone.`;
    }
    const made = await askNearest({
      op: 'candidates',
      reading,
      target: input.target,
      folders,
      ...(oldMaps === null ? {} : { oldMaps }),
    });
    const candidates = made.candidates;
    if (candidates.length === 0) {
      throw new Error('No preset of the World designer can be made on this version.');
    }
    if (oldMaps === null) {
      const nearest = Math.max(
        0,
        candidates.findIndex((entry) => entry.preset === made.bySettings),
      );
      const scored = await askNearest({
        op: 'score',
        reading,
        target: input.target,
        candidates: [candidates[nearest] as LoweredCandidate],
        oldMaps: [],
        candidateMaps: [[]],
      });
      return {
        ok: true,
        reading,
        replaces,
        shared,
        oldFiles,
        candidates: candidates.map((entry) => ({ ...entry, share: null })),
        nearest,
        share: null,
        changes: scored.changes,
        drawn: false,
        why,
      };
    }
    const candidateMaps: SampledMap[][] = [];
    for (const candidate of candidates) {
      const maps: SampledMap[] = [];
      try {
        for (const seed of NEAREST_SEEDS) {
          maps.push(
            await sampler.map(
              {
                project: candidate.files as WorldgenFileMap,
                vanilla,
                vanillaKey,
                presetId: input.presetId,
                facts,
              },
              seed,
            ),
          );
        }
      } catch {
        // A candidate the engine cannot draw scores nothing.
        maps.length = 0;
      }
      candidateMaps.push(maps);
    }
    const scored = await askNearest({
      op: 'score',
      reading,
      target: input.target,
      candidates,
      oldMaps,
      candidateMaps,
    });
    return {
      ok: true,
      reading,
      replaces,
      shared,
      oldFiles,
      candidates: candidates.map((entry, at) => ({ ...entry, share: scored.scores[at] ?? 0 })),
      nearest: scored.nearest,
      share: scored.scores[scored.nearest] ?? 0,
      changes: scored.changes,
      drawn: true,
      why: null,
    };
  } finally {
    if (own) sampler.dispose?.();
  }
}

/** "About N % of the map stays the same." for a share from 0 to 1. */
export function keptSentence(share: number): string {
  return `About ${Math.round(share * 100)} % of the map stays the same.`;
}

/** The design data of a result's nearest candidate. */
export function nearestDesign(result: Extract<NearestResult, { ok: true }>): Json {
  return (result.candidates[result.nearest]?.design ?? {}) as Json;
}
