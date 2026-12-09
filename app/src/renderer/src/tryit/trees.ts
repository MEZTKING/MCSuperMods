/**
 * Saplings grow into trees in the view (ADR 0147 D12 as amended by A17; B1172). Grow on a sapling
 * at its last stage asks the source's tree grower ({@link treeGrowerFor}, given to the source by
 * `TryItView` through `LocalWorldSource.setTreeGrower`), which asks the terrain worker to place
 * the sapling's tree feature at the sapling (`@msm/terrain` `placeFeatureAt`, through
 * `TerrainClient.featureAt`) and lays the blocks in quietly when the answer comes.
 *
 * - **The feature:** a project sapling's definition names it (`tree`); a vanilla sapling's is
 *   Minecraft's tree for that sapling ({@link VANILLA_TREES}), placed only with the Minecraft
 *   folder set up (vanilla's files are read then).
 * - **The files:** the project's lowered files in the target's terrain preview folders (feature,
 *   placed feature, block state provider, block tags, ...), over vanilla's from the jar cache (the
 *   same folders and the same read as the live world map, `terrain/files.ts` `vanillaWorldgen`).
 * - **The window:** the area's blocks, built on the first Grow (one walk of the area) and kept in
 *   step with every change after it (the world's change listener), so later Grows send it as it
 *   is. Under it, the area's drawn floor stands for soil.
 * - **What the user sees:** the tree appears a moment after the Grow (the worker's answer; the
 *   engine places a vanilla tree in under 2 ms, B1157), with one line in "What happened" saying it
 *   grew about right. No room, a missing feature or a type the preview does not draw (huge
 *   mushrooms and fungi, TL9) says so; the sapling stays.
 * - **One worker** for the trees of every area, started on the first Grow and kept for the run.
 */

import type { Target } from '@msm/plugin-api';
import {
  type BlockPos,
  type BlockState,
  GROUND_AIR,
  groundState,
  type SimFiles,
  type TreeGrower,
} from '@msm/sim';
import { bridge } from '../session/bridge-fs';
import {
  type FeatureAtAnswer,
  type FeatureAtQuery,
  type FeatureAtSpotResult,
  TerrainClient,
  type WorldgenFileMap,
} from '../terrain/client';
import { factsOf, folderAndId, type ReadVanillaWorldgen, vanillaWorldgen } from '../terrain/files';
import { hashText, stableKey } from '../terrain/keys';
import type { TryItArea } from './session-source';

/**
 * Minecraft's tree for each vanilla sapling (the configured feature it most often grows; the
 * game's other choices, such as an oak's fancy oak or two by two saplings' big trees, are left
 * out: the tree is about right).
 */
export const VANILLA_TREES: Readonly<Record<string, string>> = Object.freeze({
  'minecraft:oak_sapling': 'minecraft:oak',
  'minecraft:birch_sapling': 'minecraft:birch',
  'minecraft:spruce_sapling': 'minecraft:spruce',
  'minecraft:jungle_sapling': 'minecraft:jungle_tree_no_vine',
  'minecraft:acacia_sapling': 'minecraft:acacia',
  'minecraft:dark_oak_sapling': 'minecraft:dark_oak',
  'minecraft:cherry_sapling': 'minecraft:cherry',
  'minecraft:pale_oak_sapling': 'minecraft:pale_oak',
  'minecraft:mangrove_propagule': 'minecraft:mangrove',
  'minecraft:azalea': 'minecraft:azalea_tree',
  'minecraft:flowering_azalea': 'minecraft:azalea_tree',
});

/** The block standing for the area's drawn floor under the window (soil for a sapling on it). */
export const FLOOR_SOIL = 'minecraft:dirt';

/** The line said with every tree grown. */
export const TREE_ABOUT_RIGHT = 'about right; the game’s tree may differ';

/** The part of the terrain client the grower uses (tests pass a fake). */
export interface TreeClient {
  featureAt(query: FeatureAtQuery): Promise<FeatureAtAnswer | null>;
}

/** Options of {@link treeGrowerFor}. */
export interface TreeGrowerOptions {
  /** The worker client; default one shared terrain client, made on the first Grow. */
  readonly client?: TreeClient;
  /** Reads vanilla's worldgen files; default the preload bridge, once per version. */
  readonly readVanilla?: ReadVanillaWorldgen;
  /**
   * Called with the tree's block ids before they go in, so Minecraft's props get their real
   * properties (`TryItView`'s `loadVanillaStates`); left out, they go in as they are.
   */
  readonly beforePlace?: (ids: readonly string[]) => Promise<void>;
  /** Called when a Grow has finished (tests). */
  readonly onGrown?: (result: FeatureAtSpotResult | null) => void;
}

let sharedClient: TerrainClient | null = null;

/** The trees' own terrain client (one worker for the run). */
function treeClient(): TreeClient {
  if (sharedClient === null) sharedClient = new TerrainClient({ cacheSize: 1 });
  return sharedClient;
}

/** A block state as the engine's state string (`name[key=value,...]`, keys sorted). */
export function stateText(state: BlockState | null): string {
  if (state === null) return GROUND_AIR;
  const keys = Object.keys(state.properties).sort();
  if (keys.length === 0) return state.name;
  return `${state.name}[${keys.map((key) => `${key}=${state.properties[key]}`).join(',')}]`;
}

/**
 * The area's blocks as the engine's window, kept in step with the world (see the module
 * comment). Palette index 0 is air.
 */
export class TreeWindow {
  readonly sizeX: number;
  readonly sizeY: number;
  readonly sizeZ: number;
  readonly palette: string[] = [GROUND_AIR];
  readonly blocks: Uint16Array;
  private readonly index = new Map<string, number>([[GROUND_AIR, 0]]);
  readonly stop: () => void;

  constructor(world: TryItArea['source']['world']) {
    this.sizeX = world.sizeX;
    this.sizeY = world.sizeY;
    this.sizeZ = world.sizeZ;
    this.blocks = new Uint16Array(this.sizeX * this.sizeY * this.sizeZ);
    for (const { pos, state } of world.blocks()) this.put(pos, state);
    this.stop = world.onChange((change) => this.put(change.pos, change.state));
  }

  private put(pos: BlockPos, state: BlockState | null): void {
    const text = stateText(state);
    let slot = this.index.get(text);
    if (slot === undefined) {
      slot = this.palette.length;
      this.palette.push(text);
      this.index.set(text, slot);
    }
    this.blocks[(pos.y * this.sizeZ + pos.z) * this.sizeX + pos.x] = slot;
  }

  /** A copy for one request (the worker gets its own). */
  snapshot(): FeatureAtQuery['request']['window'] {
    return {
      x0: 0,
      y0: 0,
      z0: 0,
      sizeX: this.sizeX,
      sizeY: this.sizeY,
      sizeZ: this.sizeZ,
      palette: [...this.palette],
      blocks: this.blocks.slice(),
    };
  }
}

/** The project's files in the terrain preview's folders, with their hash. */
interface ProjectWorldgen {
  readonly map: WorldgenFileMap;
  readonly hash: string;
}

const projectByFiles = new WeakMap<SimFiles, ProjectWorldgen>();

/** The project's worldgen files from the area's lowered files, once per set of files. */
export function projectWorldgen(files: SimFiles, target: Target): ProjectWorldgen {
  const known = projectByFiles.get(files);
  if (known !== undefined) return known;
  const folders = factsOf(target).dataFolders;
  const map: Record<string, Record<string, unknown>> = {};
  const decoder = new TextDecoder();
  for (const [path, content] of files) {
    const place = folderAndId(path, folders);
    if (place === null) continue;
    try {
      const text = typeof content === 'string' ? content : decoder.decode(content);
      const folder = map[place.folder] ?? {};
      map[place.folder] = folder;
      folder[place.id] = JSON.parse(text) as unknown;
    } catch {
      // A file that is not JSON is left out; the feature that needs it is said missing.
    }
  }
  const made = { map, hash: hashText(stableKey(map)) };
  projectByFiles.set(files, made);
  return made;
}

/** The words for a refused tree. */
function refusedLine(name: string, result: FeatureAtSpotResult): string {
  switch (result.outcome) {
    case 'no_room':
      return `${name} has no room or no soil to grow into a tree here`;
    case 'no_feature':
      return `${name}'s tree is not in the files, so no tree grew`;
    default:
      return `${name} grows into a tree the preview does not draw`;
  }
}

const HUGE_TYPES = /huge_(red_mushroom|brown_mushroom|fungus)$/;

/**
 * The tree grower of an area (see the module comment): true when it took the sapling (the tree
 * comes a moment later, or a line says why not); false when the sapling has no tree to ask for.
 */
export function treeGrowerFor(area: TryItArea, options: TreeGrowerOptions = {}): TreeGrower {
  let window: TreeWindow | null = null;
  const growing = new Set<string>();
  const source = area.source;
  const log = source.log;

  const grow = async (
    pos: BlockPos,
    sapling: BlockState,
    feature: string,
    vanillaSapling: boolean,
  ) => {
    const name = source.catalogue.blockFor(sapling.name)?.displayName ?? sapling.name;
    const target = area.target;
    const facts = factsOf(target);
    const project = projectWorldgen(area.files, target);
    const read =
      options.readVanilla ?? ((version: string) => bridge().minecraft.readWorldgenFiles(version));
    const vanilla =
      facts.dataFolders.length === 0
        ? null
        : // No Minecraft folder (or no bridge): the project's files alone.
          await Promise.resolve()
            .then(() => vanillaWorldgen(target.mcVersion, read))
            .catch(() => null);
    if (vanilla === null && vanillaSapling) {
      log.onlyInMinecraft(`${name} grows into a tree (set up the Minecraft folder to see it here)`);
      return null;
    }
    window ??= new TreeWindow(source.world);
    const answer = await (options.client ?? treeClient()).featureAt({
      request: {
        feature,
        spot: [pos.x, pos.y, pos.z],
        window: window.snapshot(),
        seed: 0,
        floor: FLOOR_SOIL,
      },
      project: project.map,
      filesHash: project.hash,
      vanilla: vanilla?.files ?? null,
      vanillaKey: vanilla === null ? null : `trees:${vanilla.version}`,
    });
    if (answer === null) return null;
    const result = answer.result;
    const now = source.world.get(pos);
    if (now === null || stateText(now) !== stateText(sapling)) {
      log.info(`${name} was gone before its tree grew`);
      return result;
    }
    if (!result.placed) {
      const huge = result.notes.some((note) => HUGE_TYPES.test(note.type));
      if (huge) log.onlyInMinecraft(`${name} grows into a huge mushroom or fungus`);
      else log.info(refusedLine(name, result));
      return result;
    }
    const states = result.changes.map((change) => groundState(change.state));
    await options.beforePlace?.([...new Set(states.map((state) => state.name))]);
    const catalogue = source.catalogue;
    source.loadQuietly(() => {
      result.changes.forEach((change, i) => {
        const state = states[i] as BlockState;
        const next = state.name === GROUND_AIR ? null : catalogue.normalise(state);
        if (state.name !== GROUND_AIR && next === null) return;
        source.world.set({ x: change.x, y: change.y, z: change.z }, next);
      });
    });
    log.info(`${name} grew into a tree (${TREE_ABOUT_RIGHT})`);
    for (const note of result.notes) {
      if (note.aboutRight !== true) log.info(`${name}'s tree: ${note.drawnInstead}`);
    }
    return result;
  };

  return (pos, feature) => {
    const sapling = source.world.get(pos);
    if (sapling === null) return false;
    const vanillaSapling = feature === undefined;
    const id = feature ?? VANILLA_TREES[sapling.name];
    if (id === undefined) return false;
    const key = `${pos.x},${pos.y},${pos.z}`;
    // A Grow while this sapling's tree is on its way: nothing more to do.
    if (growing.has(key)) return true;
    growing.add(key);
    void grow(pos, sapling, id, vanillaSapling).then(
      (result) => {
        growing.delete(key);
        options.onGrown?.(result);
      },
      (error: unknown) => {
        growing.delete(key);
        const name = source.catalogue.blockFor(sapling.name)?.displayName ?? sapling.name;
        const message = error instanceof Error ? error.message : String(error);
        log.info(`${name} could not grow into a tree here: ${message}`);
        options.onGrown?.(null);
      },
    );
    return true;
  };
}
