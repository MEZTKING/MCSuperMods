/**
 * A design's world for the designer's own map (ADR 0139 D7, D12; B926): the design is lowered by
 * its kind (the worldgen plugin's `lower`, a stub until B923), its files are sorted into the
 * engine's map of folder to id to JSON as the live map does it (`terrain/files.ts`
 * `folderAndId`), vanilla's files are read once a version (only Minecraft's land, Like
 * Minecraft and Compare with vanilla need them), and the world drawn is the dimension the map
 * shows of the World Type (the world preset with the design's own id): its overworld, its Nether
 * or its End (ADR 0139 D18; B1035).
 *
 * The design's own files are drawn, with the project's own biome, carver and carver tag files
 * the design reaches laid under them (B1048; `terrain/reach.ts` `projectFilesForDesign`): a
 * Minecraft biome the project replaces, and the carvers its biomes name, as the game would read
 * them; nothing else of the project. Without vanilla's files, the seven Minecraft ids a design of its own names
 * are read from MCSuperMods' stand-ins (`terrain/stand-ins.ts`, ADR 0139 D3 as amended by B937),
 * and the prepared design lists the ones used so the map can say so.
 */

import type { Element, MaybePromise, OutputFile, Target } from '@msm/plugin-api';
import type { VanillaWorldgenFiles } from '../../../../shared/platform';
import { bridge } from '../../session/bridge-fs';
import { hashText, stableKey, type TerrainFacts, type WorldgenFileMap } from '../../terrain/client';
import {
  factsOf,
  folderAndId,
  RESOLVED_BIOME_LISTS_FOLDER,
  type ReadVanillaWorldgen,
  vanillaWorldgen,
} from '../../terrain/files';
import { DESIGN_STEMS, type DesignDimension, withNamespace } from '../../terrain/hosts';
import { layFiles, projectFilesForDesign } from '../../terrain/reach';
import { standInFiles, standInsNamed } from '../../terrain/stand-ins';
import { type DesignLand, landOf, netherKind } from './design-model';
import type { PreparedWorld } from './map-requests';

/** The part of the kind the designer lowers with. */
export interface DesignKindLike {
  lower(element: Element, target: Target): MaybePromise<OutputFile[]>;
}

/** Vanilla's files as the engine reads them, with a key for the worker. */
export interface DesignerVanilla {
  readonly files: WorldgenFileMap | null;
  readonly key: string | null;
  /** True when the target has the fact but Minecraft's files are not set up. */
  readonly needsSetUp: boolean;
}

/** The folders the design's files are sorted into: the target's data folders and dimensions. */
export function designFolders(facts: TerrainFacts): string[] {
  return [...new Set([...facts.dataFolders, 'dimension'])];
}

/** The engine's map of the design's lowered JSON files (others, as its lang file, left out). */
export function designFileMap(
  files: readonly OutputFile[],
  folders: readonly string[],
): WorldgenFileMap {
  const map: Record<string, Record<string, unknown>> = {};
  for (const file of files) {
    if (file.contents instanceof Uint8Array) continue;
    const where = folderAndId(file.path, folders);
    if (where === null) continue;
    map[where.folder] ??= {};
    (map[where.folder] as Record<string, unknown>)[where.id] = file.contents;
  }
  return map;
}

/** Vanilla's files for `target` (read once a version, `terrain/files.ts` `vanillaWorldgen`). */
export async function designerVanilla(
  target: Target,
  read: ReadVanillaWorldgen = (version) => bridge().minecraft.readWorldgenFiles(version),
): Promise<DesignerVanilla> {
  const facts = factsOf(target);
  if (facts.dataFolders.length === 0) return { files: null, key: null, needsSetUp: false };
  let vanilla: VanillaWorldgenFiles | null = null;
  try {
    vanilla = await vanillaWorldgen(target.mcVersion, read);
  } catch {
    vanilla = null;
  }
  if (vanilla === null) return { files: null, key: null, needsSetUp: true };
  const lists = vanilla.resolvedBiomeLists;
  const files =
    lists === null ? vanilla.files : { ...vanilla.files, [RESOLVED_BIOME_LISTS_FOLDER]: lists };
  const key = `designer:${target.id}:${vanilla.version}:${vanilla.fileCount}:${
    lists === null ? 'no-lists' : `lists-${Object.keys(lists).sort().join(',')}`
  }`;
  return { files, key, needsSetUp: false };
}

/** What {@link prepareDesign} needs. */
export interface PrepareInput {
  readonly element: Element;
  readonly data: unknown;
  readonly kind: DesignKindLike;
  readonly target: Target;
  readonly vanilla: DesignerVanilla;
  readonly seed: string;
  /** The dimension drawn (the overworld when left out). */
  readonly dimension?: DesignDimension;
  /**
   * The project's lowered worldgen files (`terrain/files.ts`, the preview panel's): the biome,
   * carver and carver tag files the design reaches are laid under its own (B1048).
   */
  readonly projectFiles?: WorldgenFileMap | null;
}

/**
 * How a round asks for a dimension (`map-requests.ts` `planFor`): the overworld by its land; a
 * MCSuperMods Nether as MCSuperMods land (the Height while dragging); a Nether or End on
 * Minecraft's own land as Minecraft's land (the biomes only while dragging).
 */
export function planLandOf(data: unknown, dimension: DesignDimension): DesignLand {
  if (dimension === 'overworld') return landOf(data);
  if (dimension === 'nether' && netherKind(data) === 'msm') return 'msm';
  return 'minecraft';
}

/** A design's world, ready for the worker, and the files it was made of. */
export interface PreparedDesign extends PreparedWorld {
  readonly files: WorldgenFileMap;
  readonly facts: TerrainFacts;
  /**
   * The Minecraft ids drawn from MCSuperMods' stand-ins (no Minecraft files and the design names
   * them), in the facts' order; empty when vanilla's files are there or none is named.
   */
  readonly standIns: readonly string[];
}

/** Lowers the design with `data` and makes its world's spec (the dimension asked of its World Type). */
export async function prepareDesign(input: PrepareInput): Promise<PreparedDesign> {
  const dimension = input.dimension ?? 'overworld';
  const facts = factsOf(input.target);
  const element = { ...input.element, data: input.data } as Element;
  const lowered = await input.kind.lower(element, input.target);
  const own = designFileMap(lowered, designFolders(facts));
  const id = withNamespace(input.element.id);
  if (own['worldgen/world_preset']?.[id] === undefined) {
    throw new Error('The design made no world type to draw.');
  }
  // The project's own biomes, carvers and carver tags the design reaches, under its files (B1048).
  const files =
    input.projectFiles == null
      ? own
      : layFiles(projectFilesForDesign(own, input.projectFiles, id), own);
  // Without vanilla's files, the stand-ins for the ids the design names (none for a flow preset).
  const standIns = input.vanilla.files === null ? standInsNamed(files, input.target) : [];
  const standInMap = standIns.length > 0 ? standInFiles(input.target) : null;
  const vanillaFiles = standInMap ?? input.vanilla.files;
  const vanillaKey =
    standInMap === null ? input.vanilla.key : `designer-stand-ins:${input.target.id}`;
  const filesHash = hashText(`${vanillaKey ?? 'none'}|${stableKey(facts)}|${stableKey(files)}`);
  return {
    spec: {
      files: { vanilla: vanillaFiles, project: files },
      source: { preset: id, dimension: DESIGN_STEMS[dimension] },
      seed: input.seed,
      facts,
    },
    filesHash,
    vanillaKey,
    land: planLandOf(input.data, dimension),
    files,
    facts,
    standIns,
  };
}

/** A dimension's JSON of the design's World Type (the overworld by default), or `null`. */
export function designDimension(
  files: WorldgenFileMap,
  id: string,
  dimension: DesignDimension = 'overworld',
): Record<string, unknown> | null {
  const preset = files['worldgen/world_preset']?.[withNamespace(id)] as
    | { dimensions?: Record<string, unknown> }
    | undefined;
  const json = preset?.dimensions?.[DESIGN_STEMS[dimension]];
  return typeof json === 'object' && json !== null && !Array.isArray(json)
    ? (json as Record<string, unknown>)
    : null;
}
